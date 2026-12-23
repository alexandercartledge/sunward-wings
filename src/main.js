import * as THREE from 'three';
import {
  DEFAULT_SETTINGS,
  METERS_TO_FEET,
  MISSIONS,
  PLANES,
  RADIO_STATIONS,
  RESCUE_BOAT_POS,
  RUNWAYS,
  UPGRADES,
  VOLCANO_POS,
  WILDFIRE_POS,
  getPlaneById,
  getRunwayById,
} from './config.js';
import { CareerManager } from './career.js';
import { ArchipelagoChart } from './mapChart.js';
import { World } from './world.js';
import { AircraftVisual } from './aircraft.js';
import { FlightPhysics } from './flightPhysics.js';
import { InputManager } from './input.js';
import { MissionManager } from './missions.js';
import { FlightAudio } from './audio.js';
import { HudController } from './hud.js';

const SETTINGS_KEY = 'sunward_wings_settings_v4';

const CAMERA_MODES = [
  { id: 'chase', label: 'Chase' },
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'wing', label: 'Wing' },
];

const MENU_TABS = ['missions', 'hangar', 'freeflight', 'controls'];

const FREE_FLIGHT_OPTIONS = [
  ...RUNWAYS.map((r) => ({
    key: r.id,
    code: r.code,
    name: r.name,
    subtitle: `RWY ${r.rwyLabel}`,
    description: r.description,
    metaLeft: `${r.length} m strip`,
    metaRight: `${Math.round(r.elevation * METERS_TO_FEET)} ft MSL`,
    runwayId: r.id,
  })),
  {
    key: 'airborne',
    code: 'AIR',
    name: 'Airborne Over Harbor Bay',
    subtitle: 'Cruise Spawn',
    description: 'Start aloft at 1,200 ft overlooking Sunward Bay with a live sunrise-to-nighttime sky cycle.',
    metaLeft: '110 kts cruise',
    metaRight: '1,200 ft MSL',
    runwayId: 'harbor',
  },
];

function formatHourTag(hour) {
  if (hour >= 5 && hour < 8.5) return 'Dawn';
  if (hour >= 8.5 && hour < 16.5) return 'Day';
  if (hour >= 16.5 && hour < 20) return 'Sunset';
  return 'Night';
}

function formatWeatherTag(w) {
  return { clear: 'Clear', cloudy: 'Cloudy', rain: 'Squall', mist: 'Mist' }[w] || 'Clear';
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

class PlaneGameApp {
  constructor() {
    this.settings = loadSettings();
    this.career = new CareerManager();
    this.chart = new ArchipelagoChart();
    this.state = 'MENU'; // 'MENU' | 'PLAYING' | 'PAUSED' | 'RESULT'
    this.cameraModeIndex = 0;

    // Controller / Keyboard menu navigation focus state
    this.menuView = 'title'; // 'title' | 'binder'
    this.titleFocusIdx = 0; // 0=Continue, 1=Dispatch, 2=Hangar, 3=FreeFlight, 4=Controls
    this.activeTab = 'missions';
    this.menuZone = 'content'; // 'pause' | 'content'
    this.pauseFocusIdx = 0;
    this.missionFocusIdx = this.career.getNextRecommendedMissionIndex();
    this.hangarCol = 0; // 0 = Fleet list, 1 = Upgrades list
    this.planeFocusIdx = Math.max(0, PLANES.findIndex((p) => p.id === this.career.getEquippedPlane().id));
    this.upgradeFocusIdx = 0;
    this.freeFlightFocusIdx = 0;
    this.settingFocusIdx = 0;
    this.resultFocusIdx = 0;
    this._lastUsingGamepad = null;
    this._flightInputGrace = 0;

    // Interactive Hangar camera inspection angles (controlled by Right Stick or mouse drag)
    this.hangarYawOffset = 0.62;
    this.hangarPitchOffset = 0.16;
    this._isDraggingHangar = false;
    this._lastDragX = 0;
    this._lastDragY = 0;
    this._menuCamTargetPos = new THREE.Vector3();
    this._menuCamTargetLook = new THREE.Vector3();
    this._menuCamInitialized = false;

    // Three.js renderer, scene, camera (prefer discrete GPU & smart resolution scaling)
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this._applyGraphicsQuality();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    // Detect if browser is using CPU software WebGL (SwiftShader / Basic Render Driver)
    this.isSoftwareWebGL = this._detectSoftwareRenderer();
    if (this.isSoftwareWebGL && this.settings.graphicsQuality !== 'fast') {
      this.settings.graphicsQuality = 'fast';
      this._applyGraphicsQuality();
    }

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.4, 18000);

    // Core subsystems
    this.world = new World(this.scene, this.renderer);
    this.aircraftVisual = new AircraftVisual(this.scene, this.career.getEquippedPlane());
    this.physics = new FlightPhysics();
    this.physics.setSpec(this.career.getEffectivePhysicsSpec());
    this.input = new InputManager(this.settings);
    this.missions = new MissionManager(this.career);
    this.audio = new FlightAudio(this.settings.muted, this.settings.radioStation);
    this.hud = new HudController(this.chart);

    this.camPos = new THREE.Vector3(-390, 22, 18);
    this.camLook = new THREE.Vector3(-340, 8, 0);

    // Scenic backdrop: park aircraft on Harbor Field at golden morning
    const initialSpawn = this.missions.startMission(MISSIONS[this.missionFocusIdx].id);
    this.physics.reset(initialSpawn);
    this.world.setEnvironment(MISSIONS[this.missionFocusIdx].timeOfDay, MISSIONS[this.missionFocusIdx].weather, false);
    this.aircraftVisual.update(0.016, 0, this.physics, false, this.world.nightFactor);

    this._bindUI();
    this._refreshAllMenuViews();
    this._syncPromptLabels(false);
    this._applyMenuFocusVisuals();

    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('pointerdown', () => this.audio.unlock(), { once: false });

    this.lastTime = performance.now();
    this.elapsed = 0;
    requestAnimationFrame((t) => this._loop(t));
  }

  _detectSoftwareRenderer() {
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
      return /swiftshader|llvmpipe|software|basic render/i.test(String(name));
    } catch {
      return false;
    }
  }

  _applyGraphicsQuality() {
    const dpr = window.devicePixelRatio || 1;
    const q = this.settings.graphicsQuality || 'balanced';
    // Cap internal pixel ratio cleanly so 1440p/4K/HiDPI browsers stay buttery smooth!
    const targetRatio =
      q === 'high' ? Math.min(dpr, 1.75) : q === 'fast' ? 0.78 : Math.min(dpr, 1.15);
    this.renderer.setPixelRatio(targetRatio);

    // Enable crisp PCFSoftShadowMap on balanced & high (skip on fast/software WebGL)
    const enableShadows = q !== 'fast' && !this.isSoftwareWebGL;
    this.renderer.shadowMap.enabled = enableShadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.needsUpdate = true;
  }

  _bindUI() {
    this.overlayEl = document.getElementById('overlay');
    this.titleScreenEl = document.getElementById('title-screen');
    this.binderScreenEl = document.getElementById('binder-screen');
    this.btnBackTitle = document.getElementById('btn-back-title');
    this.backBtnLabel = document.getElementById('back-btn-label');
    this.titleCash = document.getElementById('title-cash');
    this.titlePlaneName = document.getElementById('title-plane-name');
    this.titlePilotLine = document.getElementById('title-pilot-line');
    this.titleContinueLabel = document.getElementById('title-continue-label');
    this.titleContinueSub = document.getElementById('title-continue-sub');
    this.titleDispatchSub = document.getElementById('title-dispatch-sub');

    this.pauseBanner = document.getElementById('pause-banner');
    this.btnResume = document.getElementById('btn-resume');
    this.btnRestart = document.getElementById('btn-restart');
    this.btnLaunchMission = document.getElementById('btn-launch-mission');
    this.btnLaunchFF = document.getElementById('btn-launch-freeflight');
    this.btnMute = document.getElementById('btn-mute');
    this.muteLabel = document.getElementById('mute-label');
    this.menuCash = document.getElementById('menu-cash');
    this.pilotRank = document.getElementById('pilot-rank');
    this.progressCounter = document.getElementById('progress-counter');
    this.footerPlanePill = document.getElementById('footer-plane-pill');
    this.hangarToast = document.getElementById('hangar-toast');
    this.hangarFleetPanel = document.getElementById('hangar-fleet-panel');
    this.hangarUpgradesPanel = document.getElementById('hangar-upgrades-panel');

    // Title Screen menu buttons
    this.titleItems = [...document.querySelectorAll('#title-menu-list .title-item')];
    this.titleItems.forEach((btn, idx) => {
      btn.addEventListener('mouseenter', () => {
        this.titleFocusIdx = idx;
        this._applyMenuFocusVisuals();
      });
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.titleFocusIdx = idx;
        this._activateTitleItem(btn.dataset.titleAction);
      });
    });

    // Back button in binder topbar (returns to Title Screen, or Resumes when paused)
    this.btnBackTitle.addEventListener('click', () => {
      this.audio.unlock();
      if (this.state === 'PAUSED') {
        this.audio.playMenuConfirm();
        this.resumeFlight();
      } else {
        this._setMenuView('title', true);
      }
    });

    // Interactive mouse drag to inspect aircraft in Hangar
    this.overlayEl.addEventListener('pointerdown', (e) => {
      if (
        this.menuView === 'binder' &&
        this.activeTab === 'hangar' &&
        !e.target.closest('.workshop-plate, .paper-board, .binder-topbar, .binder-footer, .pause-strip')
      ) {
        this._isDraggingHangar = true;
        this._lastDragX = e.clientX;
        this._lastDragY = e.clientY;
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (!this._isDraggingHangar) return;
      const dx = e.clientX - this._lastDragX;
      const dy = e.clientY - this._lastDragY;
      this._lastDragX = e.clientX;
      this._lastDragY = e.clientY;
      this.hangarYawOffset -= dx * 0.008;
      this.hangarPitchOffset = Math.max(0.04, Math.min(0.55, this.hangarPitchOffset + dy * 0.005));
    });
    window.addEventListener('pointerup', () => {
      this._isDraggingHangar = false;
    });

    this.dispatchChartCanvas = document.getElementById('dispatch-chart');
    this.freeFlightChartCanvas = document.getElementById('freeflight-chart');

    this.resultModal = document.getElementById('result-modal');
    this.resultKicker = document.getElementById('result-kicker');
    this.resultTitle = document.getElementById('result-title');
    this.resultSummary = document.getElementById('result-summary');
    this.resultStats = document.getElementById('result-stats');
    this.btnResultNext = document.getElementById('btn-result-next');
    this.btnResultRetry = document.getElementById('btn-result-retry');
    this.btnResultMenu = document.getElementById('btn-result-menu');

    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this._setTab(btn.dataset.tab, true);
      });
    });

    // Sound toggle
    this.btnMute.addEventListener('click', () => {
      this.audio.unlock();
      this._toggleMute();
    });

    // Pause actions
    this.btnResume.addEventListener('mouseenter', () => {
      if (this.state === 'PAUSED') {
        this.menuZone = 'pause';
        this.pauseFocusIdx = 0;
        this._applyMenuFocusVisuals();
      }
    });
    this.btnRestart.addEventListener('mouseenter', () => {
      if (this.state === 'PAUSED') {
        this.menuZone = 'pause';
        this.pauseFocusIdx = 1;
        this._applyMenuFocusVisuals();
      }
    });
    this.btnResume.addEventListener('click', () => this.resumeFlight());
    this.btnRestart.addEventListener('click', () => this.restartCurrent());

    // Launch CTAs
    this.btnLaunchMission.addEventListener('click', () => {
      const m = MISSIONS[this.missionFocusIdx] || MISSIONS[0];
      this.launchMission(m.id);
    });
    this.btnLaunchFF.addEventListener('click', () => {
      const opt = FREE_FLIGHT_OPTIONS[this.freeFlightFocusIdx] || FREE_FLIGHT_OPTIONS[0];
      this.launchFreeFlight(opt.key);
    });

    // Result modal buttons
    [this.btnResultNext, this.btnResultRetry, this.btnResultMenu].forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        const visible = this._getVisibleResultButtons();
        const idx = visible.indexOf(btn);
        if (idx !== -1) {
          this.resultFocusIdx = idx;
          this._applyResultFocusVisuals();
        }
      });
    });
    this.btnResultNext.addEventListener('click', () => {
      const nextId = this.missions.getNextMissionId();
      if (nextId) this.launchMission(nextId);
      else this.openMenu(false);
    });
    this.btnResultRetry.addEventListener('click', () => this.restartCurrent());
    this.btnResultMenu.addEventListener('click', () => this.openMenu(false));
  }

  _refreshAllMenuViews() {
    this._syncHeaderCareerStats();
    this._renderMissionList();
    this._updateBriefingPanel();
    this._renderHangarFleet();
    this._renderHangarUpgrades();
    this._updateHangarShowcase();
    this._renderFreeFlightList();
    this._updateFreeFlightSheet();
    this._renderSettingsList();
    this._renderBindingsTable();
  }

  _syncHeaderCareerStats() {
    const plane = this.career.getEquippedPlane();
    const moneyStr = `$${this.career.getMoney()}`;
    const cleared = MISSIONS.filter((m) => this.career.isMissionCleared(m.id)).length;
    const nextIdx = this.career.getNextRecommendedMissionIndex();
    const nextMission = MISSIONS[nextIdx] || MISSIONS[0];

    this.menuCash.textContent = moneyStr;
    this.pilotRank.textContent = this.career.getPilotRank();
    this.footerPlanePill.textContent = `Active Aircraft: ${plane.name}`;
    this.muteLabel.textContent = this.settings.muted ? 'Audio Off' : 'Audio On';
    this.progressCounter.textContent = `${cleared} / ${MISSIONS.length}`;

    if (this.titleCash) this.titleCash.textContent = moneyStr;
    if (this.titlePlaneName) this.titlePlaneName.textContent = plane.name;
    if (this.titlePilotLine) this.titlePilotLine.textContent = `Sunward Air Charter · ${this.career.getPilotRank()}`;
    if (this.titleContinueLabel) this.titleContinueLabel.textContent = cleared > 0 ? 'Continue Career' : 'Start Career';
    if (this.titleContinueSub) this.titleContinueSub.textContent = `Ch. ${nextMission.number} · ${nextMission.title}`;
    if (this.titleDispatchSub) this.titleDispatchSub.textContent = `${MISSIONS.length} Charter Contracts · ${cleared} / ${MISSIONS.length} Cleared`;
    if (this.backBtnLabel) this.backBtnLabel.textContent = this.state === 'PAUSED' ? 'Resume' : 'Title';
  }

  _setMenuView(view, playSound = false) {
    this.menuView = view;
    const isTitle = view === 'title';
    this.overlayEl.classList.toggle('mode-title', isTitle);
    this.overlayEl.classList.toggle('mode-binder', !isTitle);
    this.titleScreenEl.classList.toggle('hidden', !isTitle);
    this.binderScreenEl.classList.toggle('hidden', isTitle);

    if (isTitle) {
      this.aircraftVisual.setPlane(this.career.getEquippedPlane());
      this.world.setEnvironment(7.8, 'clear', false);
      this.world.setRescueFlareVisible(false);
      this.world.setWildfireLevel(0);
    }

    if (playSound) this.audio.playMenuTab();
    this._syncHeaderCareerStats();
    this._applyMenuFocusVisuals();
  }

  _activateTitleItem(action) {
    this.audio.playMenuConfirm();
    if (action === 'continue') {
      const nextIdx = this.career.getNextRecommendedMissionIndex();
      this.launchMission(MISSIONS[nextIdx].id);
      return;
    }
    this._setMenuView('binder', false);
    this._setTab(action, false);
  }

  _toggleMute() {
    this.settings.muted = !this.settings.muted;
    this.audio.setMuted(this.settings.muted);
    saveSettings(this.settings);
    this._syncHeaderCareerStats();
    this._renderSettingsList();
    this._applyMenuFocusVisuals();
  }

  _cycleRadioStation() {
    const idx = RADIO_STATIONS.findIndex((s) => s.id === this.settings.radioStation);
    const next = RADIO_STATIONS[(idx + 1) % RADIO_STATIONS.length];
    this.settings.radioStation = next.id;
    this.audio.setRadioStation(next.id);
    this.audio.playRadioSquelch();
    saveSettings(this.settings);
    this._renderSettingsList();
  }

  _setTab(tabId, playSound = false) {
    if (!MENU_TABS.includes(tabId)) return;
    const changed = this.activeTab !== tabId;
    this.activeTab = tabId;
    if (this.state !== 'PAUSED' || changed) {
      this.menuZone = 'content';
    }

    document.querySelectorAll('.tab-btn').forEach((b) => {
      const active = b.dataset.tab === tabId;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tabId}`);
    });

    // When entering Hangar, preview the focused plane in bright sunlit 3D!
    // When leaving Hangar, restore the actually equipped plane in 3D!
    if (tabId === 'hangar') {
      this._updateHangarShowcase();
      if (this.state === 'MENU') {
        this.world.setEnvironment(9.5, 'clear', false);
      }
    } else {
      this.aircraftVisual.setPlane(this.career.getEquippedPlane());
      if (tabId === 'missions' && this.state === 'MENU') {
        const m = MISSIONS[this.missionFocusIdx] || MISSIONS[0];
        this.world.setEnvironment(m.timeOfDay, m.weather, false);
      } else if (tabId === 'freeflight') {
        if (this.state === 'MENU') this.world.setEnvironment(9.0, this.settings.freeFlightWeather || 'clear', false);
        this._updateFreeFlightSheet();
      }
    }

    if (changed && playSound) this.audio.playMenuTab();
    this._applyMenuFocusVisuals();
  }

  // ---------------- TAB 1: DISPATCH (STORY MISSIONS) ----------------
  _renderMissionList() {
    const list = document.getElementById('mission-list');
    list.innerHTML = '';
    const flyTag = this._lastUsingGamepad ? 'A · Fly' : 'Enter · Fly';

    MISSIONS.forEach((m, idx) => {
      const cleared = this.career.isMissionCleared(m.id);
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'paper-row';
      row.dataset.missionIdx = String(idx);
      row.setAttribute('role', 'option');
      const envTag = `${formatHourTag(m.timeOfDay)} · ${formatWeatherTag(m.weather)}`;
      row.innerHTML = `
        <div class="row-left">
          <div class="paper-num">${String(m.number).padStart(2, '0')}</div>
          <div class="row-text">
            <div class="row-title">${m.title}</div>
            <div class="row-sub">${envTag} · ${m.client.split('·')[0].trim()}</div>
          </div>
        </div>
        <div class="row-right">
          <span class="paper-pay ${cleared ? 'done' : ''}">${cleared ? 'Done' : `$${m.reward}`}</span>
          <kbd class="focus-action-pill">${flyTag}</kbd>
        </div>
      `;
      row.addEventListener('mouseenter', () => {
        if (this.menuZone !== 'content' || this.missionFocusIdx !== idx) {
          this.menuZone = 'content';
          this.missionFocusIdx = idx;
          this._updateBriefingPanel();
          this._applyMenuFocusVisuals();
        }
      });
      row.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuConfirm();
        this.launchMission(m.id);
      });
      list.appendChild(row);
    });
  }

  _updateBriefingPanel() {
    const m = MISSIONS[this.missionFocusIdx] || MISSIONS[0];
    const cleared = this.career.isMissionCleared(m.id);
    const startRwy = getRunwayById(m.startRunway);
    const lastLeg = m.legs[m.legs.length - 1];
    const destRwy = getRunwayById(lastLeg.runwayId || m.startRunway);

    document.getElementById('brief-meta').textContent =
      `${m.chapter} · ${formatHourTag(m.timeOfDay)} · ${formatWeatherTag(m.weather)}`;
    document.getElementById('brief-title').textContent = m.title;
    document.getElementById('brief-reward').textContent = cleared ? `Replay $${Math.round(m.reward * 0.6)}` : `$${m.reward}`;
    document.getElementById('brief-client').textContent = m.client;
    document.getElementById('brief-desc').textContent = m.briefing;

    const specs = [
      { label: 'Departure', value: startRwy.code },
      { label: 'Destination', value: `${destRwy.code} (${Math.round(destRwy.elevation * METERS_TO_FEET)} ft)` },
      { label: 'Conditions', value: m.timeLimitSec ? 'Timed · Urgent' : formatWeatherTag(m.weather) },
    ];
    document.getElementById('brief-specs').innerHTML = specs
      .map(
        (s) => `
        <div class="brief-spec">
          <div class="brief-spec-label">${s.label}</div>
          <div class="brief-spec-val">${s.value}</div>
        </div>`
      )
      .join('');

    // Render REAL island contour chart with flight path!
    this.chart.render(this.dispatchChartCanvas, { mission: m });

    // Smoothly preview this mission's sky/time/weather behind the menu!
    if (this.state === 'MENU' && this.activeTab === 'missions') {
      this.world.transitionEnvironment(m.timeOfDay, m.weather, false);
    }
  }

  // ---------------- TAB 2: HANGAR & FLEET (4 PLANES + 4 UPGRADES) ----------------
  _renderHangarFleet() {
    const list = document.getElementById('plane-list');
    list.innerHTML = '';
    const equippedId = this.career.getEquippedPlane().id;

    PLANES.forEach((p, idx) => {
      const owned = this.career.ownsPlane(p.id);
      const isEquipped = p.id === equippedId;
      const canBuy = this.career.getMoney() >= p.price;
      const pillLabel = isEquipped
        ? 'Active'
        : owned
          ? (this._lastUsingGamepad ? 'A · Equip' : 'Enter · Use')
          : (this._lastUsingGamepad ? `A · $${p.price}` : `Buy $${p.price}`);

      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'plate-row';
      row.dataset.planeIdx = String(idx);
      const badgeMap = {
        biplane: 'BIPL',
        floatplane: 'AMP',
        tanker: 'FIRE',
        viper: 'JET',
        pelican: '2×P',
      };
      const badgeCode = badgeMap[p.id] || '1×P';
      row.innerHTML = `
        <div class="row-left">
          <div class="plate-badge-code">${badgeCode}</div>
          <div class="row-text">
            <div class="row-title">${p.name}</div>
            <div class="row-sub">${p.role}</div>
          </div>
        </div>
        <div class="row-right">
          <span class="plate-price ${isEquipped ? '' : owned ? 'done' : ''}">
            ${isEquipped ? 'Active' : owned ? 'Owned' : `$${p.price}`}
          </span>
          <kbd class="focus-action-pill">${canBuy || owned ? pillLabel : `$${p.price}`}</kbd>
        </div>
      `;
      row.addEventListener('mouseenter', () => {
        this.menuZone = 'content';
        this.hangarCol = 0;
        this.planeFocusIdx = idx;
        this._updateHangarShowcase();
        this._applyMenuFocusVisuals();
      });
      row.addEventListener('click', () => {
        this.audio.unlock();
        this.hangarCol = 0;
        this.planeFocusIdx = idx;
        this._activateHangarSelection();
      });
      list.appendChild(row);
    });
  }

  _renderHangarUpgrades() {
    const list = document.getElementById('upgrade-list');
    list.innerHTML = '';
    const cash = this.career.getMoney();

    UPGRADES.forEach((u, idx) => {
      const lvl = this.career.getUpgradeLevel(u.id);
      const cost = this.career.getUpgradeCost(u.id);
      const isMax = cost === null;
      const canAfford = !isMax && cash >= cost;

      let pipsHtml = '';
      for (let i = 0; i < u.maxLevel; i++) {
        pipsHtml += `<span class="up-pip ${i < lvl ? 'filled' : ''}"></span>`;
      }

      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'upgrade-row';
      row.dataset.upgradeIdx = String(idx);
      row.innerHTML = `
        <div class="up-top">
          <span class="up-name">${u.name}</span>
          <span class="up-cost ${isMax ? 'max' : canAfford ? '' : 'cant'}">
            ${isMax ? 'MAX' : `$${cost}`}
          </span>
        </div>
        <div class="up-effect">${u.effectText}</div>
        <div class="up-bottom">
          <div class="up-pips">${pipsHtml}</div>
          <kbd class="focus-action-pill">${isMax ? 'Maxed' : canAfford ? (this._lastUsingGamepad ? 'A · Upgrade' : 'Enter · Buy') : 'Low Funds'}</kbd>
        </div>
      `;
      row.addEventListener('mouseenter', () => {
        this.menuZone = 'content';
        this.hangarCol = 1;
        this.upgradeFocusIdx = idx;
        this._applyMenuFocusVisuals();
      });
      row.addEventListener('click', () => {
        this.audio.unlock();
        this.hangarCol = 1;
        this.upgradeFocusIdx = idx;
        this._activateHangarSelection();
      });
      list.appendChild(row);
    });
  }

  _updateHangarShowcase() {
    const p = PLANES[this.planeFocusIdx] || PLANES[0];
    const owned = this.career.ownsPlane(p.id);
    const equipped = this.career.getEquippedPlane().id === p.id;
    const stats = this.career.getDisplayStats(p.id);

    // Hot-swap the live 3D aircraft on Harbor Field so the player inspects the real model!
    this.aircraftVisual.setPlane(p);

    document.getElementById('hangar-plane-role').textContent = p.role;
    document.getElementById('hangar-plane-name').textContent = p.name;
    document.getElementById('hangar-plane-desc').textContent = p.description;

    const badge = document.getElementById('hangar-plane-badge');
    badge.textContent = equipped ? 'Equipped' : owned ? 'Owned' : `$${p.price}`;
    badge.className = `showcase-badge ${owned ? '' : 'locked'}`;

    const rows = [
      ['Top Speed', stats.speed],
      ['Climb Rate', stats.climb],
      ['Agility', stats.agility],
      ['Short-Field', stats.shortField],
    ];
    document.getElementById('hangar-plane-stats').innerHTML = rows
      .map(
        ([label, val]) => `
        <div class="stat-bar-row">
          <div class="stat-bar-head"><span>${label}</span><span>${val}</span></div>
          <div class="stat-bar-track"><div class="stat-bar-fill" style="transform:scaleX(${(val / 100).toFixed(2)})"></div></div>
        </div>`
      )
      .join('');
  }

  _activateHangarSelection() {
    if (this.hangarCol === 0) {
      const p = PLANES[this.planeFocusIdx];
      const res = this.career.buyOrEquipPlane(p.id);
      if (res.ok) {
        this.physics.setSpec(this.career.getEffectivePhysicsSpec());
        this.aircraftVisual.setPlane(this.career.getEquippedPlane());
        if (res.action === 'purchased') {
          this.audio.playCashRegister();
          this.hangarToast.textContent = `Purchased & equipped ${p.name}!`;
        } else {
          this.audio.playMenuConfirm();
          this.hangarToast.textContent = `Equipped ${p.name}`;
        }
      } else {
        this.audio.playMenuMove();
        this.hangarToast.textContent = res.reason;
      }
    } else {
      const u = UPGRADES[this.upgradeFocusIdx];
      const res = this.career.buyUpgrade(u.id);
      if (res.ok) {
        this.physics.setSpec(this.career.getEffectivePhysicsSpec());
        this.audio.playCashRegister();
        this.hangarToast.textContent = `${u.short} upgraded to Tier ${res.level}!`;
      } else {
        this.audio.playMenuMove();
        this.hangarToast.textContent = res.reason;
      }
    }
    this._syncHeaderCareerStats();
    this._renderHangarFleet();
    this._renderHangarUpgrades();
    this._updateHangarShowcase();
    this._applyMenuFocusVisuals();
  }

  // ---------------- TAB 3: FREE FLIGHT ----------------
  _renderFreeFlightList() {
    const list = document.getElementById('runway-grid');
    list.innerHTML = '';
    const flyTag = this._lastUsingGamepad ? 'A · Fly' : 'Enter · Fly';

    FREE_FLIGHT_OPTIONS.forEach((opt, idx) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'paper-row';
      row.dataset.runwayIdx = String(idx);
      row.setAttribute('role', 'option');
      row.innerHTML = `
        <div class="row-left">
          <div class="paper-num">${opt.code}</div>
          <div class="row-text">
            <div class="row-title">${opt.name}</div>
            <div class="row-sub">${opt.subtitle} · ${opt.metaRight}</div>
          </div>
        </div>
        <div class="row-right">
          <span class="paper-pay done">${opt.metaLeft}</span>
          <kbd class="focus-action-pill">${flyTag}</kbd>
        </div>
      `;
      row.addEventListener('mouseenter', () => {
        this.menuZone = 'content';
        this.freeFlightFocusIdx = idx;
        this._updateFreeFlightSheet();
        this._applyMenuFocusVisuals();
      });
      row.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuConfirm();
        this.launchFreeFlight(opt.key);
      });
      list.appendChild(row);
    });
  }

  _cycleFreeFlightWeather(dir = 1) {
    const order = ['clear', 'cloudy', 'mist', 'rain'];
    const cur = this.settings.freeFlightWeather || 'clear';
    const next = order[(order.indexOf(cur) + dir + order.length) % order.length];
    this.settings.freeFlightWeather = next;
    saveSettings(this.settings);
    if (this.state === 'MENU') {
      this.world.transitionEnvironment(this.world.targetTimeOfDay, next, false);
    }
    this._updateFreeFlightSheet();
    this._renderSettingsList();
  }

  _updateFreeFlightSheet() {
    const opt = FREE_FLIGHT_OPTIONS[this.freeFlightFocusIdx] || FREE_FLIGHT_OPTIONS[0];
    document.getElementById('ff-meta').textContent = `${opt.code} · ${opt.subtitle}`;
    document.getElementById('ff-title').textContent = opt.name;
    document.getElementById('ff-desc').textContent = opt.description;

    const weatherLabel = formatWeatherTag(this.settings.freeFlightWeather || 'clear');
    const specs = [
      { label: 'Strip / Mode', value: opt.metaLeft, isWeather: false },
      { label: 'Elevation', value: opt.metaRight, isWeather: false },
      { label: 'Weather (← / →)', value: `‹ ${weatherLabel} ›`, isWeather: true },
    ];
    const specsEl = document.getElementById('ff-specs');
    specsEl.innerHTML = specs
      .map(
        (s) => `
        <div class="brief-spec${s.isWeather ? ' interactive-spec' : ''}"${s.isWeather ? ' id="ff-weather-cycle" title="Click or press Left/Right to change weather"' : ''}>
          <div class="brief-spec-label">${s.label}</div>
          <div class="brief-spec-val">${s.value}</div>
        </div>`
      )
      .join('');

    const weatherBtn = document.getElementById('ff-weather-cycle');
    if (weatherBtn) {
      weatherBtn.style.cursor = 'pointer';
      weatherBtn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playMenuMove();
        this._cycleFreeFlightWeather(1);
      });
    }

    if (this.state === 'MENU' && this.activeTab === 'freeflight') {
      this.world.transitionEnvironment(9.2, this.settings.freeFlightWeather || 'clear', false);
    }

    this.chart.render(this.freeFlightChartCanvas, { highlightRunwayId: opt.runwayId });
  }

  // ---------------- TAB 4: CONTROLS, RADIO & SETTINGS ----------------
  _getSettingsSchema() {
    const stObj = RADIO_STATIONS.find((s) => s.id === this.settings.radioStation) || RADIO_STATIONS[0];
    return [
      {
        id: 'radioStation',
        label: 'Cockpit Radio Station',
        type: 'cycle',
        display: stObj.name,
        adjust: (dir) => {
          const idx = RADIO_STATIONS.findIndex((s) => s.id === this.settings.radioStation);
          const next = RADIO_STATIONS[(idx + dir + RADIO_STATIONS.length) % RADIO_STATIONS.length];
          this.settings.radioStation = next.id;
          this.audio.setRadioStation(next.id);
        },
      },
      {
        id: 'autoNextMission',
        label: 'Auto-Continue Story Missions',
        type: 'toggle',
        value: this.settings.autoNextMission,
        adjust: () => {
          this.settings.autoNextMission = !this.settings.autoNextMission;
        },
      },
      {
        id: 'timeCycleFreeFlight',
        label: 'Dynamic Day/Night Cycle (Free)',
        type: 'toggle',
        value: this.settings.timeCycleFreeFlight,
        adjust: () => {
          this.settings.timeCycleFreeFlight = !this.settings.timeCycleFreeFlight;
        },
      },
      {
        id: 'freeFlightWeather',
        label: 'Free Flight Weather',
        type: 'cycle',
        display: formatWeatherTag(this.settings.freeFlightWeather || 'clear'),
        adjust: (dir) => {
          const order = ['clear', 'cloudy', 'mist', 'rain'];
          const cur = this.settings.freeFlightWeather || 'clear';
          this.settings.freeFlightWeather = order[(order.indexOf(cur) + dir + order.length) % order.length];
          if (this.state === 'MENU') {
            this.world.transitionEnvironment(this.world.targetTimeOfDay, this.settings.freeFlightWeather, false);
          }
        },
      },
      {
        id: 'layout',
        label: 'Controller Layout',
        type: 'cycle',
        display: this.settings.layout === 'classic' ? 'Classic (RT Thr)' : 'Rudder Pedals',
        adjust: () => {
          this.settings.layout = this.settings.layout === 'classic' ? 'pedals' : 'classic';
          this._renderBindingsTable();
        },
      },
      {
        id: 'invertPitch',
        label: 'Invert Pitch (Pull = Climb)',
        type: 'toggle',
        value: this.settings.invertPitch,
        adjust: () => {
          this.settings.invertPitch = !this.settings.invertPitch;
        },
      },
      {
        id: 'deadzone',
        label: 'Stick Deadzone',
        type: 'range',
        value: Math.round(this.settings.deadzone * 100),
        min: 2,
        max: 28,
        unit: '%',
        adjust: (dir) => {
          const next = Math.max(2, Math.min(28, Math.round(this.settings.deadzone * 100) + dir * 2));
          this.settings.deadzone = next / 100;
        },
      },
      {
        id: 'sensitivity',
        label: 'Control Sensitivity',
        type: 'range',
        value: Math.round(this.settings.sensitivity * 100),
        min: 50,
        max: 150,
        unit: '%',
        adjust: (dir) => {
          const next = Math.max(50, Math.min(150, Math.round(this.settings.sensitivity * 100) + dir * 10));
          this.settings.sensitivity = next / 100;
        },
      },
      {
        id: 'graphicsQuality',
        label: 'Graphics & Resolution',
        type: 'cycle',
        display:
          this.settings.graphicsQuality === 'high'
            ? 'High (HiDPI)'
            : this.settings.graphicsQuality === 'fast'
              ? 'Fast (Max FPS)'
              : 'Balanced (60 FPS)',
        adjust: (dir) => {
          const order = ['fast', 'balanced', 'high'];
          const idx = order.indexOf(this.settings.graphicsQuality || 'balanced');
          this.settings.graphicsQuality = order[(idx + dir + order.length) % order.length];
          this._applyGraphicsQuality();
        },
      },
      {
        id: 'autoCoord',
        label: 'Coordinated Turn Assist',
        type: 'toggle',
        value: this.settings.autoCoord,
        adjust: () => {
          this.settings.autoCoord = !this.settings.autoCoord;
        },
      },
    ];
  }

  _renderSettingsList() {
    const container = document.getElementById('settings-list');
    container.innerHTML = '';
    const items = this._getSettingsSchema();

    items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'setting-item';
      row.dataset.settingIdx = String(idx);

      let controlHtml = '';
      if (item.type === 'range') {
        const pct = ((item.value - item.min) / (item.max - item.min)) * 100;
        controlHtml = `
          <button type="button" class="setting-arrow" data-dir="-1" aria-label="Decrease ${item.label}">‹</button>
          <div class="setting-bar"><div class="setting-bar-fill" style="transform:scaleX(${(pct / 100).toFixed(3)})"></div></div>
          <span class="setting-val">${item.value}${item.unit}</span>
          <button type="button" class="setting-arrow" data-dir="1" aria-label="Increase ${item.label}">›</button>
        `;
      } else if (item.type === 'toggle') {
        controlHtml = `
          <button type="button" class="setting-arrow" data-dir="-1" aria-label="Toggle ${item.label}">‹</button>
          <span class="setting-val ${item.value ? 'on' : 'off'}">${item.value ? 'On' : 'Off'}</span>
          <button type="button" class="setting-arrow" data-dir="1" aria-label="Toggle ${item.label}">›</button>
        `;
      } else {
        controlHtml = `
          <button type="button" class="setting-arrow" data-dir="-1" aria-label="Previous ${item.label}">‹</button>
          <span class="setting-val">${item.display}</span>
          <button type="button" class="setting-arrow" data-dir="1" aria-label="Next ${item.label}">›</button>
        `;
      }

      row.innerHTML = `
        <span class="setting-label">${item.label}</span>
        <div class="setting-control">${controlHtml}</div>
      `;

      row.addEventListener('mouseenter', () => {
        this.menuZone = 'content';
        this.settingFocusIdx = idx;
        this._applyMenuFocusVisuals();
      });

      row.addEventListener('click', (e) => {
        this.audio.unlock();
        const arrow = e.target.closest('.setting-arrow');
        const dir = arrow ? Number(arrow.dataset.dir) : 1;
        this.settingFocusIdx = idx;
        this._adjustSetting(idx, dir);
      });

      container.appendChild(row);
    });
  }

  _adjustSetting(idx, dir) {
    const schema = this._getSettingsSchema();
    const item = schema[idx];
    if (!item) return;
    item.adjust(dir);
    saveSettings(this.settings);
    this.audio.playMenuMove();
    this._renderSettingsList();
    this._applyMenuFocusVisuals();
  }

  _renderBindingsTable() {
    const isPedals = this.settings.layout === 'pedals';
    const rows = [
      ['Pitch (Climb / Dive)', 'Left Stick ↑ / ↓', 'W / S or ↑ / ↓'],
      ['Roll (Ailerons)', 'Left Stick ← / →', 'A / D or ← / →'],
      ['Rudder / Ground Steer', isPedals ? 'LT / RT Triggers' : 'LB / RB or R-Stick X', 'Q / E'],
      ['Throttle Up / Down', isPedals ? 'Right Stick ↑ / ↓' : 'RT / LT (or R-Stick Y)', 'Shift / Ctrl'],
      ['Landing Gear', 'Y (Triangle)', 'G'],
      ['Flaps (0° / 15° / 30°)', 'X (Square)', 'F'],
      ['Wheel Brakes / Airbrake', 'Hold B (Circle)', 'Hold Space'],
      ['Level Assist / Reset Trim', 'A (Cross)', 'T'],
      ['Elevator Trim', 'D-Pad ↑ / ↓', '[ / ]'],
      ['Cockpit Radio Station', 'D-Pad ←', 'N'],
      ['Smoke Trail & Lights', 'D-Pad →', 'L'],
      ['Camera View', 'View / R3 Click', 'C'],
      ['Pause / Hangar Menu', 'Menu', 'Esc / P'],
    ];

    const tbody = document.getElementById('bindings-tbody');
    tbody.innerHTML = rows
      .map(([ctrl, gp, kb]) => `<tr><td>${ctrl}</td><td>${gp}</td><td>${kb}</td></tr>`)
      .join('');
  }

  // ---------------- CONTROLLER & KEYBOARD MENU NAVIGATION ----------------
  _syncPromptLabels(usingGamepad) {
    if (this._lastUsingGamepad === usingGamepad) return;
    this._lastUsingGamepad = usingGamepad;

    document.getElementById('tab-hint-prev').textContent = usingGamepad ? 'LB' : 'Q';
    document.getElementById('tab-hint-next').textContent = usingGamepad ? 'RB' : 'E';
    document.getElementById('hint-back-btn').textContent = usingGamepad ? 'B' : 'Esc';
    document.getElementById('hint-mute').textContent = usingGamepad ? 'Y' : 'M';
    document.getElementById('hint-launch-mission').textContent = usingGamepad ? 'A' : 'Enter';
    document.getElementById('hint-launch-ff').textContent = usingGamepad ? 'A' : 'Enter';

    const confirmTag = usingGamepad ? 'A' : 'Enter';
    const flyTag = usingGamepad ? 'A · Fly' : 'Enter · Fly';
    document.querySelectorAll('.title-confirm-key').forEach((el) => {
      el.textContent = confirmTag;
    });
    document.querySelectorAll('#mission-list .focus-action-pill, #runway-grid .focus-action-pill').forEach((el) => {
      el.textContent = flyTag;
    });
    document.querySelectorAll('#pause-banner .focus-action-pill, #result-modal .focus-action-pill').forEach((el) => {
      el.textContent = confirmTag;
    });

    const footerHints = document.getElementById('footer-hints');
    const titleHints = document.getElementById('title-hints');
    if (usingGamepad) {
      if (titleHints) {
        titleHints.innerHTML = `
          <span class="legend-pair"><kbd class="kbd-cap">D-Pad / Stick</kbd> Move</span>
          <span class="legend-pair"><kbd class="kbd-cap">A</kbd> Select</span>
          <span class="legend-pair"><kbd class="kbd-cap">Y</kbd> Audio</span>
        `;
      }
      footerHints.innerHTML = `
        <span class="legend-pair"><kbd class="kbd-cap">D-Pad / Stick</kbd> Navigate</span>
        <span class="legend-pair"><kbd class="kbd-cap">A</kbd> Select / Fly</span>
        <span class="legend-pair"><kbd class="kbd-cap">LB / RB</kbd> Flip Page</span>
        <span class="legend-pair"><kbd class="kbd-cap">← / →</kbd> Switch / Adjust</span>
        <span class="legend-pair"><kbd class="kbd-cap">B</kbd> Back</span>
      `;
      document.getElementById('result-nav-hint').textContent = '← / → Select · A Confirm · B Menu';
    } else {
      if (titleHints) {
        titleHints.innerHTML = `
          <span class="legend-pair"><kbd class="kbd-cap">↑ / ↓</kbd> Move</span>
          <span class="legend-pair"><kbd class="kbd-cap">Enter</kbd> Select</span>
          <span class="legend-pair"><kbd class="kbd-cap">M</kbd> Audio</span>
        `;
      }
      footerHints.innerHTML = `
        <span class="legend-pair"><kbd class="kbd-cap">↑ ↓ ← →</kbd> Navigate</span>
        <span class="legend-pair"><kbd class="kbd-cap">Enter</kbd> Select / Fly</span>
        <span class="legend-pair"><kbd class="kbd-cap">Q / E</kbd> Flip Page</span>
        <span class="legend-pair"><kbd class="kbd-cap">Esc</kbd> Back</span>
        <span class="legend-pair"><kbd class="kbd-cap">M</kbd> Audio</span>
      `;
      document.getElementById('result-nav-hint').textContent = '← / → Select · Enter Confirm · Esc Menu';
    }
  }

  _applyMenuFocusVisuals() {
    document.querySelectorAll('#overlay .gp-focused').forEach((el) => {
      el.classList.remove('gp-focused');
      el.setAttribute('aria-selected', 'false');
    });

    if (this.menuView === 'title' && this.state === 'MENU') {
      const btn = this.titleItems[this.titleFocusIdx];
      if (btn) {
        btn.classList.add('gp-focused');
        btn.setAttribute('aria-selected', 'true');
      }
      return;
    }

    let activeEl = null;
    if (this.state === 'PAUSED' && this.menuZone === 'pause') {
      activeEl = this.pauseFocusIdx === 0 ? this.btnResume : this.btnRestart;
    } else if (this.activeTab === 'missions') {
      activeEl = document.querySelector(`.paper-row[data-mission-idx="${this.missionFocusIdx}"]`);
    } else if (this.activeTab === 'hangar') {
      activeEl =
        this.hangarCol === 0
          ? document.querySelector(`.plate-row[data-plane-idx="${this.planeFocusIdx}"]`)
          : document.querySelector(`.upgrade-row[data-upgrade-idx="${this.upgradeFocusIdx}"]`);
    } else if (this.activeTab === 'freeflight') {
      activeEl = document.querySelector(`.paper-row[data-runway-idx="${this.freeFlightFocusIdx}"]`);
    } else if (this.activeTab === 'controls') {
      activeEl = document.querySelector(`.setting-item[data-setting-idx="${this.settingFocusIdx}"]`);
    }

    if (this.activeTab === 'hangar' && this.hangarFleetPanel && this.hangarUpgradesPanel) {
      const inPause = this.state === 'PAUSED' && this.menuZone === 'pause';
      this.hangarFleetPanel.classList.toggle('col-active', !inPause && this.hangarCol === 0);
      this.hangarFleetPanel.classList.toggle('col-inactive', inPause || this.hangarCol !== 0);
      this.hangarUpgradesPanel.classList.toggle('col-active', !inPause && this.hangarCol === 1);
      this.hangarUpgradesPanel.classList.toggle('col-inactive', inPause || this.hangarCol !== 1);
    }

    if (activeEl) {
      activeEl.classList.add('gp-focused');
      activeEl.setAttribute('aria-selected', 'true');
      activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  _getVisibleResultButtons() {
    return [this.btnResultNext, this.btnResultRetry, this.btnResultMenu].filter(
      (btn) => !btn.classList.contains('hidden')
    );
  }

  _applyResultFocusVisuals() {
    const visible = this._getVisibleResultButtons();
    this.resultFocusIdx = Math.max(0, Math.min(visible.length - 1, this.resultFocusIdx));
    [this.btnResultNext, this.btnResultRetry, this.btnResultMenu].forEach((b) => b.classList.remove('gp-focused'));
    if (visible[this.resultFocusIdx]) {
      visible[this.resultFocusIdx].classList.add('gp-focused');
    }
  }

  _handleMenuInput(nav) {
    if (nav.muteToggle) {
      this._toggleMute();
      return;
    }

    // Screen 0: Classic Title Screen vertical navigation
    if (this.state === 'MENU' && this.menuView === 'title') {
      const count = this.titleItems.length;
      if (nav.up) {
        this.titleFocusIdx = (this.titleFocusIdx - 1 + count) % count;
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.down) {
        this.titleFocusIdx = (this.titleFocusIdx + 1) % count;
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.confirm) {
        const btn = this.titleItems[this.titleFocusIdx];
        if (btn) this._activateTitleItem(btn.dataset.titleAction);
      }
      return;
    }

    if (nav.tabPrev || nav.tabNext) {
      const idx = MENU_TABS.indexOf(this.activeTab);
      const nextIdx = (idx + (nav.tabNext ? 1 : -1) + MENU_TABS.length) % MENU_TABS.length;
      this._setTab(MENU_TABS[nextIdx], true);
      return;
    }

    if (nav.back) {
      if (this.state === 'PAUSED') {
        this.audio.playMenuConfirm();
        this.resumeFlight();
        return;
      }
      this._setMenuView('title', true);
      return;
    }

    if (this.state === 'PAUSED' && this.menuZone === 'pause') {
      if (nav.left || nav.right) {
        this.pauseFocusIdx = this.pauseFocusIdx === 0 ? 1 : 0;
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.down) {
        this.menuZone = 'content';
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.confirm) {
        this.audio.playMenuConfirm();
        if (this.pauseFocusIdx === 0) this.resumeFlight();
        else this.restartCurrent();
      }
      return;
    }

    if (this.activeTab === 'missions') {
      if (nav.up) {
        if (this.missionFocusIdx === 0 && this.state === 'PAUSED') this.menuZone = 'pause';
        else {
          this.missionFocusIdx = (this.missionFocusIdx - 1 + MISSIONS.length) % MISSIONS.length;
          this._updateBriefingPanel();
        }
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.down) {
        this.missionFocusIdx = (this.missionFocusIdx + 1) % MISSIONS.length;
        this._updateBriefingPanel();
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.confirm) {
        this.audio.playMenuConfirm();
        this.launchMission(MISSIONS[this.missionFocusIdx].id);
      }
    } else if (this.activeTab === 'hangar') {
      if (nav.left || nav.right || nav.switchCol) {
        this.hangarCol = this.hangarCol === 0 ? 1 : 0;
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.up) {
        const idx = this.hangarCol === 0 ? this.planeFocusIdx : this.upgradeFocusIdx;
        if (idx === 0 && this.state === 'PAUSED') {
          this.menuZone = 'pause';
        } else if (this.hangarCol === 0) {
          this.planeFocusIdx = (this.planeFocusIdx - 1 + PLANES.length) % PLANES.length;
          this._updateHangarShowcase();
        } else {
          if (this.upgradeFocusIdx === 0) {
            this.hangarCol = 0;
            this.planeFocusIdx = PLANES.length - 1;
            this._updateHangarShowcase();
          } else {
            this.upgradeFocusIdx -= 1;
          }
        }
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.down) {
        if (this.hangarCol === 0) {
          if (this.planeFocusIdx === PLANES.length - 1) {
            this.hangarCol = 1;
            this.upgradeFocusIdx = 0;
          } else {
            this.planeFocusIdx += 1;
            this._updateHangarShowcase();
          }
        } else {
          this.upgradeFocusIdx = (this.upgradeFocusIdx + 1) % UPGRADES.length;
        }
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.confirm) {
        this._activateHangarSelection();
      }
    } else if (this.activeTab === 'freeflight') {
      const count = FREE_FLIGHT_OPTIONS.length;
      if (nav.up) {
        if (this.freeFlightFocusIdx === 0 && this.state === 'PAUSED') this.menuZone = 'pause';
        else {
          this.freeFlightFocusIdx = (this.freeFlightFocusIdx - 1 + count) % count;
          this._updateFreeFlightSheet();
        }
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.down) {
        this.freeFlightFocusIdx = (this.freeFlightFocusIdx + 1) % count;
        this._updateFreeFlightSheet();
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.left) {
        this.audio.playMenuMove();
        this._cycleFreeFlightWeather(-1);
      } else if (nav.right) {
        this.audio.playMenuMove();
        this._cycleFreeFlightWeather(1);
      } else if (nav.confirm) {
        this.audio.playMenuConfirm();
        this.launchFreeFlight(FREE_FLIGHT_OPTIONS[this.freeFlightFocusIdx].key);
      }
    } else if (this.activeTab === 'controls') {
      const count = this._getSettingsSchema().length;
      if (nav.up) {
        if (this.settingFocusIdx === 0 && this.state === 'PAUSED') this.menuZone = 'pause';
        else this.settingFocusIdx = (this.settingFocusIdx - 1 + count) % count;
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.down) {
        this.settingFocusIdx = (this.settingFocusIdx + 1) % count;
        this.audio.playMenuMove();
        this._applyMenuFocusVisuals();
      } else if (nav.left) {
        this._adjustSetting(this.settingFocusIdx, -1);
      } else if (nav.right) {
        this._adjustSetting(this.settingFocusIdx, 1);
      } else if (nav.confirm) {
        const item = this._getSettingsSchema()[this.settingFocusIdx];
        if (item && (item.type === 'toggle' || item.id === 'radioStation')) {
          this._adjustSetting(this.settingFocusIdx, 1);
        }
      }
    }
  }

  _handleResultInput(nav) {
    const visible = this._getVisibleResultButtons();
    if (visible.length === 0) return;

    if (nav.left || nav.up) {
      this.resultFocusIdx = (this.resultFocusIdx - 1 + visible.length) % visible.length;
      this.audio.playMenuMove();
      this._applyResultFocusVisuals();
    } else if (nav.right || nav.down) {
      this.resultFocusIdx = (this.resultFocusIdx + 1) % visible.length;
      this.audio.playMenuMove();
      this._applyResultFocusVisuals();
    } else if (nav.confirm) {
      this.audio.playMenuConfirm();
      visible[this.resultFocusIdx].click();
    } else if (nav.back) {
      this.audio.playMenuMove();
      this.openMenu(false);
    }
  }

  // ---------------- SESSION LAUNCH & SEAMLESS HANDOFF ----------------
  launchMission(missionId, keepCurrentPosition = false) {
    this.audio.unlock();
    const idx = MISSIONS.findIndex((m) => m.id === missionId);
    if (idx !== -1) this.missionFocusIdx = idx;
    const m = MISSIONS[this.missionFocusIdx] || MISSIONS[0];

    const spawn = this.missions.startMission(m.id, keepCurrentPosition);
    this.physics.setSpec(this.career.getEffectivePhysicsSpec());
    this.aircraftVisual.setPlane(this.career.getEquippedPlane());

    if (keepCurrentPosition) {
      // Seamless automatic transition: stay right on the tarmac, glide sky to next chapter's time/weather!
      this.world.transitionEnvironment(m.timeOfDay, m.weather, false);
    } else {
      this.world.setEnvironment(m.timeOfDay, m.weather, false);
      this.physics.reset(spawn);
      this.aircraftVisual.clearParticles();
      this._snapCameraToAircraft();
    }

    this.world.setRescueFlareVisible(this.missions.needsRescueFlare());
    this.world.setWildfireLevel(this.missions.getWildfireLevel());
    this.world.setDestinationBeacon(this.missions.getCurrentTarget());
    this.audio.playRadioSquelch();

    this.state = 'PLAYING';
    this._flightInputGrace = 0.22;
    this.overlayEl.classList.add('hidden');
    this.resultModal.classList.add('hidden');
    this.hud.setVisible(true);
  }

  launchFreeFlight(spawnKey) {
    this.audio.unlock();
    const idx = FREE_FLIGHT_OPTIONS.findIndex((o) => o.key === spawnKey);
    if (idx !== -1) this.freeFlightFocusIdx = idx;

    const spawn = this.missions.startFreeFlight(spawnKey);
    this.physics.setSpec(this.career.getEffectivePhysicsSpec());
    this.aircraftVisual.setPlane(this.career.getEquippedPlane());
    this.world.setEnvironment(8.5, this.settings.freeFlightWeather || 'clear', this.settings.timeCycleFreeFlight);
    this.world.setRescueFlareVisible(false);
    this.world.setWildfireLevel(0);
    this.world.setDestinationBeacon(null);

    this.physics.reset(spawn);
    this.aircraftVisual.clearParticles();
    this._snapCameraToAircraft();

    this.state = 'PLAYING';
    this._flightInputGrace = 0.22;
    this.overlayEl.classList.add('hidden');
    this.resultModal.classList.add('hidden');
    this.hud.setVisible(true);
  }

  restartCurrent() {
    this.audio.unlock();
    if (this.missions.mode === 'freeflight') {
      this.launchFreeFlight(this.missions.freeFlightSpawn);
    } else if (this.missions.activeMission) {
      this.launchMission(this.missions.activeMission.id, false);
    }
  }

  pauseFlight() {
    this.state = 'PAUSED';
    this.pauseFocusIdx = 0;
    this.pauseBanner.classList.remove('hidden');
    this.overlayEl.classList.remove('hidden');
    this.hud.setVisible(false);
    this._setTab(this.missions.mode === 'freeflight' ? 'freeflight' : 'missions', false);
    this.menuZone = 'pause';
    this._setMenuView('binder', false);
    this._refreshAllMenuViews();
    this._applyMenuFocusVisuals();
  }

  resumeFlight() {
    this.audio.unlock();
    this.aircraftVisual.setPlane(this.career.getEquippedPlane());
    this.physics.setSpec(this.career.getEffectivePhysicsSpec());
    this.state = 'PLAYING';
    this._flightInputGrace = 0.22;
    this.overlayEl.classList.add('hidden');
    this.hud.setVisible(true);
  }

  openMenu(showPauseBanner = false) {
    this.state = showPauseBanner ? 'PAUSED' : 'MENU';
    this.menuZone = showPauseBanner ? 'pause' : 'content';
    this.pauseFocusIdx = 0;
    this.resultModal.classList.add('hidden');
    this.pauseBanner.classList.toggle('hidden', !showPauseBanner);
    this.overlayEl.classList.remove('hidden');
    this.hud.setVisible(false);
    this._setMenuView(showPauseBanner ? 'binder' : 'title', false);
    this._refreshAllMenuViews();
    this._applyMenuFocusVisuals();
  }

  _showResultModal({ success, title, summary, payout = null }) {
    this.state = 'RESULT';
    this.resultKicker.textContent = success ? 'Contract Complete' : 'Flight Ended';
    this.resultKicker.classList.toggle('fail', !success);
    this.resultTitle.textContent = title;
    this.resultSummary.textContent = summary;

    const td = this.missions.bestTouchdown;
    const stats = [
      { label: 'Flight Time', value: this.hud.formatTime(this.missions.elapsed) },
      { label: 'Touchdown', value: td ? td.grade : '—' },
      { label: 'Earned', value: payout ? `+$${payout.total}` : `$${this.career.getMoney()}` },
    ];
    this.resultStats.innerHTML = stats
      .map(
        (s) => `
        <div class="stat-cell">
          <div class="stat-label">${s.label}</div>
          <div class="stat-value">${s.value}</div>
        </div>`
      )
      .join('');

    const hasNext = success && Boolean(this.missions.getNextMissionId());
    this.btnResultNext.classList.toggle('hidden', !hasNext);
    this.resultFocusIdx = 0;
    this.resultModal.classList.remove('hidden');
    this._applyResultFocusVisuals();
  }

  // ---------------- CAMERA RIG ----------------
  _snapCameraToAircraft() {
    const back = new THREE.Vector3(0, 4.2, 14.5).applyQuaternion(this.physics.quaternion);
    this.camPos.copy(this.physics.position).add(back);
    this.camLook.copy(this.physics.position);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  _getCinematicMenuShot() {
    const swayX = Math.sin(this.elapsed * 0.24) * 3.2;
    const swayY = Math.cos(this.elapsed * 0.19) * 1.1;

    // 0. Title Screen: Wide-open hero sunlit shot framing your aircraft on Harbor Field with tower & coast!
    if (this.state === 'MENU' && this.menuView === 'title') {
      return {
        pos: new THREE.Vector3(-344 + swayX * 0.5, 8.8 + swayY * 0.35, 16.5),
        look: new THREE.Vector3(-355, 7.6, -12),
        snap: true,
      };
    }

    // 1. Hangar & Fleet: Composed low three-quarter studio framing right on the aircraft!
    //    No boring dizzy auto-orbit — user can gently inspect with Right Stick or mouse drag!
    if (this.activeTab === 'hangar') {
      const dist = 15.2;
      const yaw = this.hangarYawOffset;
      const pitch = this.hangarPitchOffset;
      const px = this.physics.position.x;
      const py = this.physics.position.y;
      const pz = this.physics.position.z;
      return {
        pos: new THREE.Vector3(
          px + Math.cos(yaw) * Math.cos(pitch) * dist + swayX * 0.15,
          py + Math.sin(pitch) * dist + 1.4 + swayY * 0.12,
          pz + Math.sin(yaw) * Math.cos(pitch) * dist
        ),
        look: new THREE.Vector3(px, py + 0.55, pz),
        snap: true,
      };
    }

    // 2. Dispatch Tab: Live dramatic establishing vista of each story chapter's real location!
    if (this.activeTab === 'missions' && this.state === 'MENU') {
      const m = MISSIONS[this.missionFocusIdx] || MISSIONS[0];
      this.world.setRescueFlareVisible(m.id === 'ch5-sunset-rescue');
      this.world.setWildfireLevel(m.id === 'ch6-wildfire-bomber' ? 2 : 0);

      if (m.id === 'ch2-mesa-medicine') {
        return {
          pos: new THREE.Vector3(2260 + swayX * 3, 56 + swayY * 2, -2160),
          look: new THREE.Vector3(2500, 26, -1960),
          snap: true,
        };
      }
      if (m.id === 'ch3-city-commuter') {
        // Port Sol City glowing skyscraper skyline & suspension bridge vista!
        return {
          pos: new THREE.Vector3(3360 + swayX * 3, 95 + swayY * 2, 1280),
          look: new THREE.Vector3(3760, 68, 920),
          snap: true,
        };
      }
      if (m.id === 'ch4-squall-transponder') {
        return {
          pos: new THREE.Vector3(3520 + swayX * 3, 72 + swayY * 2, 1240),
          look: new THREE.Vector3(3680, 42, 920),
          snap: true,
        };
      }
      if (m.id === 'ch5-sunset-rescue') {
        return {
          pos: new THREE.Vector3(RESCUE_BOAT_POS.x + 150 + swayX * 3, 46 + swayY * 2, RESCUE_BOAT_POS.z + 185),
          look: new THREE.Vector3(RESCUE_BOAT_POS.x, 16, RESCUE_BOAT_POS.z),
          snap: true,
        };
      }
      if (m.id === 'ch6-wildfire-bomber') {
        // Dramatic shot of the burning pine ridge & dark smoke column!
        return {
          pos: new THREE.Vector3(WILDFIRE_POS.x + 180 + swayX * 3, WILDFIRE_POS.y + 72 + swayY * 2, WILDFIRE_POS.z + 210),
          look: new THREE.Vector3(WILDFIRE_POS.x, WILDFIRE_POS.y + 28, WILDFIRE_POS.z),
          snap: true,
        };
      }
      if (m.id === 'ch7-volcano-coral-photo') {
        // Turquoise Coral Atoll Resort with over-water bungalows & palms!
        return {
          pos: new THREE.Vector3(-260 + swayX * 3, 58 + swayY * 2, 3420),
          look: new THREE.Vector3(-560, 12, 3680),
          snap: true,
        };
      }
      if (m.id === 'ch8-alpine-relief') {
        // Snow-capped Frostpeak Alpine peaks & glowing mountain ski lodge!
        return {
          pos: new THREE.Vector3(-3360 + swayX * 3, 138 + swayY * 2, 620),
          look: new THREE.Vector3(-3680, 86, 440),
          snap: true,
        };
      }
      if (m.id === 'ch9-night-carrier' || m.id === 'ch10-sky-festival-finale') {
        return {
          pos: new THREE.Vector3(1445 + swayX * 2, 42 + swayY * 1.5, 2240),
          look: new THREE.Vector3(1560, 20, 2035),
          snap: true,
        };
      }
      return {
        pos: new THREE.Vector3(-332 + swayX * 0.45, 9.6 + swayY * 0.35, 19.5),
        look: new THREE.Vector3(-355, 8.2, -16),
        snap: true,
      };
    }

    // 3. Free Flight Tab: Live 3D establishing preview of whichever departure strip is focused!
    if (this.activeTab === 'freeflight' && this.state === 'MENU') {
      const opt = FREE_FLIGHT_OPTIONS[this.freeFlightFocusIdx] || FREE_FLIGHT_OPTIONS[0];
      if (opt.key === 'airborne') {
        return {
          pos: new THREE.Vector3(-560 + swayX * 5, 210 + swayY * 3, 520),
          look: new THREE.Vector3(240, 45, -240),
          snap: true,
        };
      }
      const rwy = getRunwayById(opt.runwayId);
      const rad = (rwy.headingDeg * Math.PI) / 180;
      const fwdX = Math.sin(rad);
      const fwdZ = -Math.cos(rad);
      const rightX = Math.cos(rad);
      const rightZ = Math.sin(rad);
      return {
        pos: new THREE.Vector3(
          rwy.x - fwdX * (rwy.length * 0.46) - rightX * 82 + swayX * 2,
          rwy.elevation + 34 + swayY * 1.5,
          rwy.z - fwdZ * (rwy.length * 0.46) - rightZ * 82
        ),
        look: new THREE.Vector3(rwy.x + fwdX * 80, rwy.elevation + 8, rwy.z + fwdZ * 80),
        snap: true,
      };
    }

    // 4. Controls & Radio Tab: Calm wing-side view across Harbor Field
    return {
      pos: new THREE.Vector3(
        this.physics.position.x + 16 + swayX * 0.3,
        this.physics.position.y + 4.8 + swayY * 0.2,
        this.physics.position.z + 12
      ),
      look: new THREE.Vector3(this.physics.position.x - 4, this.physics.position.y + 1.5, this.physics.position.z - 8),
      snap: false,
    };
  }

  _updateCamera(dt) {
    if (this.state === 'MENU' || (this.state === 'PAUSED' && this.activeTab === 'hangar')) {
      // Allow Right Stick to smoothly rotate Hangar showcase camera!
      if (this.activeTab === 'hangar' && this.input.liveGamepad.connected) {
        const rx = Math.abs(this.input.liveGamepad.rx) > 0.14 ? this.input.liveGamepad.rx : 0;
        const ry = Math.abs(this.input.liveGamepad.ry) > 0.14 ? this.input.liveGamepad.ry : 0;
        this.hangarYawOffset += rx * 1.8 * dt;
        this.hangarPitchOffset = Math.max(0.04, Math.min(0.55, this.hangarPitchOffset - ry * 1.1 * dt));
      }

      const shot = this._getCinematicMenuShot();
      const jumpDist = this.camera.position.distanceTo(shot.pos);
      if (!this._menuCamInitialized || (shot.snap && jumpDist > 260)) {
        // Crisp cinematic camera cut when switching between far-apart islands!
        this.camera.position.copy(shot.pos);
        this.camLook.copy(shot.look);
        this._menuCamInitialized = true;
      } else {
        const smooth = 1 - Math.exp(-5.0 * dt);
        this.camera.position.lerp(shot.pos, smooth);
        this.camLook.lerp(shot.look, smooth);
      }
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(this.camLook);
      return;
    }

    const mode = CAMERA_MODES[this.cameraModeIndex].id;

    if (mode === 'cockpit') {
      const eyeOffset = new THREE.Vector3(0, 0.92, -0.35).applyQuaternion(this.physics.quaternion);
      const lookOffset = new THREE.Vector3(0, 0.72, -30).applyQuaternion(this.physics.quaternion);
      this.camera.position.copy(this.physics.position).add(eyeOffset);
      this.camera.up.set(0, 1, 0).applyQuaternion(this.physics.quaternion);
      this.camera.lookAt(this.physics.position.clone().add(lookOffset));
      return;
    }

    this.camera.up.set(0, 1, 0);

    if (mode === 'wing') {
      const wingPos = new THREE.Vector3(10.8, 2.8, 7.6).applyQuaternion(this.physics.quaternion);
      const targetPos = this.physics.position.clone().add(wingPos);
      this.camPos.lerp(targetPos, Math.min(1, dt * 8));
      const lookTarget = this.physics.position
        .clone()
        .add(new THREE.Vector3(0, 0, -14).applyQuaternion(this.physics.quaternion));
      this.camLook.lerp(lookTarget, Math.min(1, dt * 10));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    const speedStretch = Math.min(4.8, this.physics.airspeed * 0.055);
    const localOffset = new THREE.Vector3(0, 4.2, 14.0 + speedStretch);
    const desiredPos = localOffset.applyQuaternion(this.physics.quaternion).add(this.physics.position);
    desiredPos.y = Math.max(desiredPos.y, 1.8);

    const lookAhead = new THREE.Vector3(0, 1.0, -18).applyQuaternion(this.physics.quaternion).add(this.physics.position);

    const smooth = 1 - Math.exp(-7.5 * dt);
    this.camPos.lerp(desiredPos, smooth);
    this.camLook.lerp(lookAhead, 1 - Math.exp(-10 * dt));

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------------- MAIN LOOP ----------------
  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    const input = this.input.poll(dt);
    // Only update Controls tab live gamepad monitor DOM when visible or on connect change!
    if ((this.state !== 'PLAYING' && this.activeTab === 'controls') || this._lastGpConnected !== this.input.liveGamepad.connected) {
      this._lastGpConnected = this.input.liveGamepad.connected;
      this.hud.updateGamepadMonitor(this.input.liveGamepad);
    }
    this._syncPromptLabels(input.usingGamepad);

    if (input.usingGamepad && !this.audio.initialized) {
      this.audio.unlock();
    }

    const activeEngineType = this.career.getEquippedPlane().engineType;

    if (this.state === 'PLAYING') {
      if (this._flightInputGrace > 0) {
        this._flightInputGrace = Math.max(0, this._flightInputGrace - dt);
        input.brake = false;
        input.levelAssist = false;
        input.toggleGear = false;
      }

      if (input.pausePressed) {
        this.pauseFlight();
      } else if (input.restartPressed) {
        this.restartCurrent();
      } else {
        if (input.cycleCamera) {
          this.cameraModeIndex = (this.cameraModeIndex + 1) % CAMERA_MODES.length;
        }
        if (input.cycleRadio) {
          this._cycleRadioStation();
        }
        // During automatic next-mission tarmac countdown, pressing A/Enter skips the wait immediately
        if (this.missions.handoffActive && input.confirmPressed) {
          this.missions.handoffTimer = 0;
        }

        const weatherWind = this.world.getWeatherWind(this.elapsed);
        const physEvents = this.physics.step(dt, input, this.settings, weatherWind);

        if (physEvents.gearToggled) this.audio.playGearToggle();
        if (physEvents.flapsChanged) this.audio.playFlaps();
        if (physEvents.touchdown) {
          this.audio.playTouchdown();
          this.aircraftVisual.emitTouchdownSmoke(physEvents.touchdown.onWater);
          this.hud.showTouchdownToast(physEvents.touchdown);
        }

        const mEvents = this.missions.update(dt, this.physics, physEvents, this.settings);
        if (mEvents.radioTriggered) {
          this.audio.playRadioSquelch();
        }
        if (mEvents.waterDropped) {
          this.audio.playWaterDrop();
          this.aircraftVisual.emitWaterDrop();
        }
        if (mEvents.photoTaken) {
          this.audio.playCameraShutter();
        }
        if (mEvents.legAdvanced) {
          if (!mEvents.waterDropped && !mEvents.photoTaken) this.audio.playGatePass();
          this.world.setRescueFlareVisible(this.missions.needsRescueFlare());
          this.world.setWildfireLevel(this.missions.getWildfireLevel());
          this.world.setDestinationBeacon(this.missions.getCurrentTarget());
        }

        if (physEvents.crashed) {
          this.audio.playCrash();
          this._showResultModal({
            success: false,
            title: 'Aircraft Damaged',
            summary: this.physics.crashReason,
          });
        } else if (mEvents.timedOut) {
          this.audio.playCrash();
          this._showResultModal({
            success: false,
            title: 'Delivery Expired',
            summary: 'The chilled medicine pack warmed before reaching Canyon Mesa. Try upgrading your engine or taking a direct climb!',
          });
        } else if (mEvents.missionComplete) {
          this.audio.playMissionComplete();
          this.audio.playCashRegister();
          if (this.missions.bestTouchdown && this.missions.lastPayout) {
            this.hud.showTouchdownToast(this.missions.bestTouchdown, this.missions.lastPayout);
          }

          // If auto-continue is OFF or this was the grand finale (Chapter 6), show the completion modal!
          if (!this.missions.handoffActive) {
            const m = this.missions.activeMission;
            this._showResultModal({
              success: true,
              title: `${m.title} Complete!`,
              summary: m.radioComplete,
              payout: this.missions.lastPayout,
            });
          }
        } else if (mEvents.autoStartNext) {
          // Seamless automatic next chapter transition!
          // If the next chapter starts at the SAME runway we're parked on, stay right on the strip!
          const nextM = mEvents.autoStartNext;
          const sameRunway = this.physics.currentRunway && this.physics.currentRunway.id === nextM.startRunway;
          this.launchMission(nextM.id, sameRunway);
        }

        const isCockpit = CAMERA_MODES[this.cameraModeIndex].id === 'cockpit';
        this.aircraftVisual.update(dt, this.elapsed, this.physics, isCockpit, this.world.nightFactor);
        const worldEv = this.world.update(dt, this.elapsed, this.physics.position, this.physics.velocity);
        if (worldEv && worldEv.thunderIntensity > 0) {
          this.audio.playThunder(worldEv.thunderIntensity);
        }
        this._updateCamera(dt);
        this.hud.update(
          dt,
          this.physics,
          this.missions,
          this.world,
          this.career,
          this.camera,
          CAMERA_MODES[this.cameraModeIndex].label,
          input.usingGamepad,
          this.settings,
          this.audio.getRadioStatus()
        );
      }
    } else {
      if (this.state === 'MENU' || this.state === 'PAUSED') {
        if (this.state === 'PAUSED' && input.pausePressed) {
          this.resumeFlight();
        } else {
          this._handleMenuInput(input.menuNav);
        }
      } else if (this.state === 'RESULT') {
        this._handleResultInput(input.menuNav);
      }

      this.aircraftVisual.update(dt, this.elapsed, this.physics, false, this.world.nightFactor);
      const shadowFocus =
        this.state === 'MENU' && this.menuView === 'binder' && (this.activeTab === 'missions' || this.activeTab === 'freeflight')
          ? this.camLook
          : this.physics.position;
      this.world.update(dt, this.elapsed, shadowFocus);
      this._updateCamera(dt);
    }

    this.audio.update(dt, this.state === 'PLAYING', this.physics, this.world.weather, activeEngineType);
    this.renderer.render(this.scene, this.camera);
  }
}

new PlaneGameApp();
