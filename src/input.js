/**
 * Unified PC Gamepad (Web Gamepad API) + Keyboard input manager.
 * Supports Xbox, PlayStation, and generic USB/Bluetooth PC controllers.
 */
export class InputManager {
  constructor(settings) {
    this.settings = settings;
    this.keys = new Set();
    this.prevKeys = new Set();
    this.queuedKeys = new Set();

    this.gamepadIndex = null;
    this.gamepadName = '';
    this.gamepadConnected = false;
    this.prevButtons = [];
    this.lastInputSource = 'keyboard'; // 'gamepad' | 'keyboard'

    // Menu directional auto-repeat state (D-Pad, Left Stick, Arrow/WASD)
    this._navHeldDir = null;
    this._navRepeatTimer = 0;

    this.liveGamepad = {
      connected: false,
      name: '',
      lx: 0,
      ly: 0,
      rx: 0,
      ry: 0,
      lt: 0,
      rt: 0,
      pressedNames: [],
    };

    this._onKeyDown = (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        if (document.activeElement?.tagName !== 'SELECT' && document.activeElement?.tagName !== 'INPUT') {
          e.preventDefault();
        }
      }
      if (!e.repeat && !this.keys.has(e.code)) {
        this.queuedKeys.add(e.code);
      }
      this.keys.add(e.code);
      this.lastInputSource = 'keyboard';
    };

    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };

    this._onBlur = () => {
      this.keys.clear();
    };

    this._onGamepadConnected = (e) => {
      this.gamepadIndex = e.gamepad.index;
      this.gamepadName = this._cleanName(e.gamepad.id);
      this.gamepadConnected = true;
      this.lastInputSource = 'gamepad';
    };

    this._onGamepadDisconnected = (e) => {
      if (e.gamepad.index === this.gamepadIndex) {
        this.gamepadIndex = null;
        this.gamepadName = '';
        this.gamepadConnected = false;
        this.prevButtons = [];
      }
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('gamepadconnected', this._onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this._onGamepadDisconnected);
  }

  _cleanName(raw) {
    if (!raw) return 'PC Gamepad';
    const trimmed = raw.replace(/\s*\(STANDARD GAMEPAD.*?\)/i, '').trim();
    return trimmed.length > 34 ? trimmed.slice(0, 34) + '…' : trimmed;
  }

  _applyDeadzone(value, dz) {
    const abs = Math.abs(value);
    if (abs < dz) return 0;
    const norm = (abs - dz) / (1 - dz);
    return Math.sign(value) * Math.pow(norm, 1.4);
  }

  _getActiveGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];

    // If any connected gamepad currently has active input, prefer it immediately
    // (handles PCs with virtual/secondary gamepads sitting idle at index 0)
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const hasBtn = p.buttons && p.buttons.some((b) => b && (b.pressed || (b.value || 0) > 0.15));
      const hasAxis = p.axes && p.axes.some((a) => Math.abs(a || 0) > 0.25);
      if (hasBtn || hasAxis) {
        this.gamepadIndex = p.index;
        this.gamepadName = this._cleanName(p.id);
        this.gamepadConnected = true;
        return p;
      }
    }

    if (this.gamepadIndex !== null && pads[this.gamepadIndex] && pads[this.gamepadIndex].connected) {
      return pads[this.gamepadIndex];
    }
    for (const p of pads) {
      if (p && p.connected) {
        this.gamepadIndex = p.index;
        this.gamepadName = this._cleanName(p.id);
        this.gamepadConnected = true;
        return p;
      }
    }
    this.gamepadConnected = false;
    return null;
  }

  _btnVal(pad, idx) {
    if (!pad || !pad.buttons || idx >= pad.buttons.length) return 0;
    const b = pad.buttons[idx];
    if (typeof b === 'object' && b !== null) {
      const v = Number(b.value) || 0;
      return v > 0 ? v : b.pressed ? 1 : 0;
    }
    return Number(b) || 0;
  }

  _readTriggers(pad) {
    let lt = this._btnVal(pad, 6);
    let rt = this._btnVal(pad, 7);

    // Fallback for non-standard DirectInput PC controllers where triggers sit on axes 4/5
    if (pad.mapping !== 'standard' && lt < 0.02 && rt < 0.02 && pad.axes && pad.axes.length >= 6) {
      const a4 = pad.axes[4];
      const a5 = pad.axes[5];
      if (typeof a4 === 'number' && a4 > -0.95) lt = Math.max(0, Math.min(1, (a4 + 1) * 0.5));
      if (typeof a5 === 'number' && a5 > -0.95) rt = Math.max(0, Math.min(1, (a5 + 1) * 0.5));
    }

    // Ignore tiny resting analog trigger drift (< 4%)
    return {
      lt: lt > 0.04 ? lt : 0,
      rt: rt > 0.04 ? rt : 0,
    };
  }

  _btnPressed(pad, idx) {
    if (!pad || !pad.buttons || idx >= pad.buttons.length) return false;
    const b = pad.buttons[idx];
    return typeof b === 'object' ? Boolean(b.pressed || b.value > 0.5) : b > 0.5;
  }

  _btnJustPressed(pad, idx) {
    const now = this._btnPressed(pad, idx);
    const prev = Boolean(this.prevButtons[idx]);
    return now && !prev;
  }

  _keyJustPressed(code) {
    return this.queuedKeys.has(code) || (this.keys.has(code) && !this.prevKeys.has(code));
  }

  /**
   * Poll all flight and menu inputs for the current frame.
   */
  poll(dt = 0.016) {
    const pad = this._getActiveGamepad();
    const dz = this.settings.deadzone;
    const sens = this.settings.sensitivity;
    const invertSign = this.settings.invertPitch ? 1 : -1;

    // Keyboard axes
    let kbPitch = 0;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbPitch += 1; // pull back -> climb
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbPitch -= 1; // push forward -> dive
    kbPitch *= invertSign;

    let kbRoll = 0;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbRoll += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbRoll -= 1;

    let kbYaw = 0;
    if (this.keys.has('KeyQ')) kbYaw += 1; // left rudder
    if (this.keys.has('KeyE')) kbYaw -= 1; // right rudder

    let kbThrottleDelta = 0;
    if (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('Equal')) {
      kbThrottleDelta += 1;
    }
    if (this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('Minus')) {
      kbThrottleDelta -= 1;
    }

    let gpPitch = 0;
    let gpRoll = 0;
    let gpYaw = 0;
    let gpThrottleDelta = 0;
    let gpBrake = false;
    let gpTrimDelta = 0;

    let toggleGear = this._keyJustPressed('KeyG');
    let cycleFlaps = this._keyJustPressed('KeyF');
    let cycleCamera = this._keyJustPressed('KeyC');
    let toggleSmoke = this._keyJustPressed('KeyL');
    let cycleRadio = this._keyJustPressed('KeyN');
    let levelAssist = this._keyJustPressed('KeyT');
    let pausePressed = this._keyJustPressed('Escape') || this._keyJustPressed('KeyP');
    let restartPressed = this._keyJustPressed('KeyR');
    let confirmPressed = this._keyJustPressed('Enter') || this._keyJustPressed('Space');
    let backPressed = this._keyJustPressed('Escape') || this._keyJustPressed('Backspace');
    let tabPrev = this._keyJustPressed('KeyQ') || this._keyJustPressed('BracketLeft');
    let tabNext = this._keyJustPressed('KeyE') || this._keyJustPressed('BracketRight') || this._keyJustPressed('Tab');
    let muteToggle = this._keyJustPressed('KeyM');
    let trimUp = this.keys.has('BracketRight');
    let trimDown = this.keys.has('BracketLeft');

    // Determine currently held OR freshly tapped menu navigation direction
    let rawDir = null;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW') || this.queuedKeys.has('ArrowUp') || this.queuedKeys.has('KeyW')) rawDir = 'up';
    else if (this.keys.has('ArrowDown') || this.keys.has('KeyS') || this.queuedKeys.has('ArrowDown') || this.queuedKeys.has('KeyS')) rawDir = 'down';
    else if (this.keys.has('ArrowLeft') || this.keys.has('KeyA') || this.queuedKeys.has('ArrowLeft') || this.queuedKeys.has('KeyA')) rawDir = 'left';
    else if (this.keys.has('ArrowRight') || this.keys.has('KeyD') || this.queuedKeys.has('ArrowRight') || this.queuedKeys.has('KeyD')) rawDir = 'right';

    const tappedDir =
      this.queuedKeys.has('ArrowUp') || this.queuedKeys.has('KeyW')
        ? 'up'
        : this.queuedKeys.has('ArrowDown') || this.queuedKeys.has('KeyS')
          ? 'down'
          : this.queuedKeys.has('ArrowLeft') || this.queuedKeys.has('KeyA')
            ? 'left'
            : this.queuedKeys.has('ArrowRight') || this.queuedKeys.has('KeyD')
              ? 'right'
              : null;

    if (pad) {
      const rawLX = pad.axes[0] || 0;
      const rawLY = pad.axes[1] || 0;
      const rawRX = pad.axes[2] || 0;
      const rawRY = pad.axes[3] || 0;
      const { lt, rt } = this._readTriggers(pad);
      const lb = this._btnPressed(pad, 4);
      const rb = this._btnPressed(pad, 5);

      const lx = this._applyDeadzone(rawLX, dz);
      const ly = this._applyDeadzone(rawLY, dz);
      const rx = this._applyDeadzone(rawRX, dz);
      const ry = this._applyDeadzone(rawRY, dz);

      // Detect active gamepad usage to auto-switch HUD & menu hints
      if (
        Math.abs(lx) > 0.05 ||
        Math.abs(ly) > 0.05 ||
        lt > 0.05 ||
        rt > 0.05 ||
        pad.buttons.some((b) => b && (b.pressed || (b.value || 0) > 0.15))
      ) {
        this.lastInputSource = 'gamepad';
      }

      // Gamepad menu navigation direction (D-Pad has priority, then Left Stick)
      const dUp = this._btnPressed(pad, 12);
      const dDown = this._btnPressed(pad, 13);
      const dLeft = this._btnPressed(pad, 14);
      const dRight = this._btnPressed(pad, 15);
      if (dUp) rawDir = 'up';
      else if (dDown) rawDir = 'down';
      else if (dLeft) rawDir = 'left';
      else if (dRight) rawDir = 'right';
      else if (Math.abs(rawLY) > 0.52 || Math.abs(rawLX) > 0.52) {
        if (Math.abs(rawLY) >= Math.abs(rawLX)) {
          rawDir = rawLY < 0 ? 'up' : 'down';
        } else {
          rawDir = rawLX < 0 ? 'left' : 'right';
        }
      }

      gpRoll = lx;
      gpPitch = ly * invertSign;

      if (this.settings.layout === 'pedals') {
        gpYaw = lt - rt;
        gpThrottleDelta = -ry;
      } else {
        // Classic layout: RT = throttle up, LT = throttle down (Right Stick Y also adjusts throttle if nudged)
        const trigThrottle = rt - lt;
        gpThrottleDelta = Math.abs(trigThrottle) > 0.02 ? trigThrottle : -ry;
        const bumperYaw = (lb ? 1 : 0) - (rb ? 1 : 0);
        gpYaw = Math.abs(bumperYaw) > 0.05 ? bumperYaw : -rx;
      }

      // Face & shoulder buttons
      gpBrake = this._btnPressed(pad, 1);
      if (this._btnJustPressed(pad, 1)) backPressed = true;
      if (this._btnJustPressed(pad, 3)) {
        toggleGear = true;
        muteToggle = true;
      }
      if (this._btnJustPressed(pad, 2)) cycleFlaps = true;
      if (this._btnJustPressed(pad, 4)) tabPrev = true;
      if (this._btnJustPressed(pad, 5)) tabNext = true;
      if (this._btnJustPressed(pad, 8) || this._btnJustPressed(pad, 11)) cycleCamera = true;
      if (this._btnJustPressed(pad, 15)) toggleSmoke = true; // D-Pad Right = Smoke & Lights
      if (this._btnJustPressed(pad, 14)) cycleRadio = true; // D-Pad Left = Cycle Cockpit Radio Station
      if (this._btnJustPressed(pad, 0)) {
        levelAssist = true;
        confirmPressed = true;
      }
      if (this._btnJustPressed(pad, 9)) pausePressed = true;

      // D-Pad Up / Down = Elevator Trim Up / Down (no accidental mid-flight restart on D-Pad!)
      if (this._btnPressed(pad, 12)) gpTrimDelta += 1;
      if (this._btnPressed(pad, 13)) gpTrimDelta -= 1;

      const btnLabels = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Up', 'Dn', 'Lt', 'Rt'];
      const pressedNames = [];
      for (let i = 0; i < Math.min(pad.buttons.length, btnLabels.length); i++) {
        if (this._btnPressed(pad, i)) pressedNames.push(btnLabels[i]);
      }

      this.liveGamepad = {
        connected: true,
        name: this.gamepadName,
        lx: rawLX,
        ly: rawLY,
        rx: rawRX,
        ry: rawRY,
        lt,
        rt,
        pressedNames,
      };

      this.prevButtons = pad.buttons.map((b) => Boolean(b && (b.pressed || b.value > 0.5)));
    } else {
      this.liveGamepad = {
        connected: false,
        name: '',
        lx: 0,
        ly: 0,
        rx: 0,
        ry: 0,
        lt: 0,
        rt: 0,
        pressedNames: [],
      };
      this.prevButtons = [];
    }

    // Menu directional trigger with smooth initial delay & instant rapid-tap response
    let navTrigger = null;
    if (tappedDir) {
      this._navHeldDir = tappedDir;
      this._navRepeatTimer = 0.30;
      navTrigger = tappedDir;
    } else if (rawDir !== this._navHeldDir) {
      this._navHeldDir = rawDir;
      this._navRepeatTimer = 0.30;
      navTrigger = rawDir;
    } else if (rawDir !== null) {
      this._navRepeatTimer -= dt;
      if (this._navRepeatTimer <= 0) {
        this._navRepeatTimer = 0.13;
        navTrigger = rawDir;
      }
    }

    this.prevKeys = new Set(this.keys);
    this.queuedKeys.clear();

    const clamp = (v) => Math.max(-1, Math.min(1, v));
    const pitch = clamp((Math.abs(gpPitch) > 0.01 ? gpPitch : kbPitch) * sens);
    const roll = clamp((Math.abs(gpRoll) > 0.01 ? gpRoll : kbRoll) * sens);
    const yaw = clamp((Math.abs(gpYaw) > 0.01 ? gpYaw : kbYaw) * sens);
    const throttleDelta = clamp(Math.abs(gpThrottleDelta) > 0.02 ? gpThrottleDelta : kbThrottleDelta);
    const trimDelta = clamp(gpTrimDelta + (trimUp ? 1 : 0) - (trimDown ? 1 : 0));

    return {
      pitch,
      roll,
      yaw,
      throttleDelta,
      brake: gpBrake || this.keys.has('Space'),
      trimDelta,
      toggleGear,
      cycleFlaps,
      cycleCamera,
      toggleSmoke,
      cycleRadio,
      levelAssist,
      pausePressed,
      restartPressed,
      confirmPressed,
      usingGamepad: this.lastInputSource === 'gamepad' && this.gamepadConnected,
      menuNav: {
        up: navTrigger === 'up',
        down: navTrigger === 'down',
        left: navTrigger === 'left',
        right: navTrigger === 'right',
        confirm: confirmPressed,
        back: backPressed,
        tabPrev,
        tabNext,
        muteToggle,
        switchCol: cycleFlaps,
      },
    };
  }
}
