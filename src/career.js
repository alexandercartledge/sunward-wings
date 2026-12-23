import { AIRCRAFT_CONFIG, MISSIONS, PLANES, UPGRADES, getPlaneById } from './config.js';

const CAREER_KEY = 'sunward_wings_career_v1';

const DEFAULT_CAREER = {
  money: 60, // Small starter fuel/maintenance fund
  ownedPlanes: ['sunbird'],
  equippedPlane: 'sunbird',
  upgrades: {
    engine: 0,
    wings: 0,
    brakes: 0,
    avionics: 0,
  },
  completedMissions: [],
};

export class CareerManager {
  constructor() {
    this.data = this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(CAREER_KEY);
      if (!raw) return structuredClone(DEFAULT_CAREER);
      const parsed = JSON.parse(raw);
      return {
        money: typeof parsed.money === 'number' ? parsed.money : DEFAULT_CAREER.money,
        ownedPlanes: Array.isArray(parsed.ownedPlanes) && parsed.ownedPlanes.length > 0
          ? parsed.ownedPlanes
          : ['sunbird'],
        equippedPlane: parsed.equippedPlane || 'sunbird',
        upgrades: { ...DEFAULT_CAREER.upgrades, ...(parsed.upgrades || {}) },
        completedMissions: Array.isArray(parsed.completedMissions) ? parsed.completedMissions : [],
      };
    } catch {
      return structuredClone(DEFAULT_CAREER);
    }
  }

  save() {
    try {
      localStorage.setItem(CAREER_KEY, JSON.stringify(this.data));
    } catch {
      // ignore storage errors
    }
  }

  getMoney() {
    return this.data.money;
  }

  getEquippedPlane() {
    return getPlaneById(this.data.equippedPlane);
  }

  ownsPlane(planeId) {
    return this.data.ownedPlanes.includes(planeId);
  }

  buyOrEquipPlane(planeId) {
    const plane = getPlaneById(planeId);
    if (!plane) return { ok: false, reason: 'Unknown plane' };

    if (this.ownsPlane(planeId)) {
      this.data.equippedPlane = planeId;
      this.save();
      return { ok: true, action: 'equipped', plane };
    }

    if (this.data.money < plane.price) {
      return { ok: false, reason: `Need $${plane.price - this.data.money} more` };
    }

    this.data.money -= plane.price;
    this.data.ownedPlanes.push(planeId);
    this.data.equippedPlane = planeId;
    this.save();
    return { ok: true, action: 'purchased', plane };
  }

  getUpgradeLevel(upgradeId) {
    return this.data.upgrades[upgradeId] || 0;
  }

  getUpgradeCost(upgradeId) {
    const up = UPGRADES.find((u) => u.id === upgradeId);
    if (!up) return null;
    const lvl = this.getUpgradeLevel(upgradeId);
    if (lvl >= up.maxLevel) return null;
    return up.costs[lvl];
  }

  buyUpgrade(upgradeId) {
    const up = UPGRADES.find((u) => u.id === upgradeId);
    if (!up) return { ok: false, reason: 'Unknown upgrade' };
    const lvl = this.getUpgradeLevel(upgradeId);
    if (lvl >= up.maxLevel) return { ok: false, reason: 'Max level reached' };
    const cost = up.costs[lvl];
    if (this.data.money < cost) {
      return { ok: false, reason: `Need $${cost - this.data.money} more` };
    }
    this.data.money -= cost;
    this.data.upgrades[upgradeId] = lvl + 1;
    this.save();
    return { ok: true, level: lvl + 1, cost };
  }

  awardMission(mission, touchdownGrade = null) {
    const alreadyDone = this.data.completedMissions.includes(mission.id);
    // Full payout on first completion, 60% repeat charter pay on replay
    let payout = alreadyDone ? Math.round(mission.reward * 0.6) : mission.reward;
    let bonus = 0;
    if (touchdownGrade === 'BUTTER!') bonus = 25;
    else if (touchdownGrade === 'SMOOTH') bonus = 10;

    if (!alreadyDone) {
      this.data.completedMissions.push(mission.id);
    }
    this.data.money += payout + bonus;
    this.save();
    return { payout, bonus, total: payout + bonus, firstTime: !alreadyDone };
  }

  isMissionCleared(missionId) {
    return this.data.completedMissions.includes(missionId);
  }

  getNextRecommendedMissionIndex() {
    const idx = MISSIONS.findIndex((m) => !this.isMissionCleared(m.id));
    return idx === -1 ? 0 : idx;
  }

  getPilotRank() {
    const n = this.data.completedMissions.length;
    if (n === 0) return 'Rookie Charter Pilot';
    if (n <= 2) return 'Island Courier';
    if (n <= 4) return 'City Commuter Pilot';
    if (n <= 6) return 'Rescue & Fire Aviator';
    if (n <= 8) return 'Alpine & Night-Ops Pilot';
    return 'Grand Archipelago Captain';
  }

  /**
   * Computes final flight physics spec combining equipped aircraft + all upgrades.
   */
  getEffectivePhysicsSpec(planeIdOverride = null) {
    const plane = planeIdOverride ? getPlaneById(planeIdOverride) : this.getEquippedPlane();
    const p = plane.physics;
    const uEng = this.getUpgradeLevel('engine');
    const uWing = this.getUpgradeLevel('wings');
    const uBrk = this.getUpgradeLevel('brakes');
    const uAvi = this.getUpgradeLevel('avionics');

    const stallFactor = Math.pow(0.92, uWing);
    return {
      ...AIRCRAFT_CONFIG,
      planeId: plane.id,
      engineType: plane.engineType,
      amphibious: Boolean(plane.amphibious),
      maxThrust: p.maxThrust * (1 + uEng * 0.12),
      baseDrag: p.baseDrag * (1 - uEng * 0.04),
      maxSpeedMps: p.maxSpeedMps * (1 + uEng * 0.08),
      stallSpeedsMps: p.stallSpeedsMps.map((s) => s * stallFactor),
      rollRate: p.rollRate * (1 + uAvi * 0.12),
      pitchRate: p.pitchRate * (1 + uAvi * 0.11),
      yawRate: p.yawRate * (1 + uAvi * 0.1),
      wheelBrakeDecel: p.wheelBrakeDecel * (1 + uBrk * 0.2),
      hardLandingLimitFpm: 850 + uBrk * 120,
      stormDamping: 1 - uAvi * 0.18,
    };
  }

  getDisplayStats(planeId = null) {
    const plane = planeId ? getPlaneById(planeId) : this.getEquippedPlane();
    const uEng = this.getUpgradeLevel('engine');
    const uWing = this.getUpgradeLevel('wings');
    const uBrk = this.getUpgradeLevel('brakes');
    const uAvi = this.getUpgradeLevel('avionics');

    const clamp100 = (v) => Math.min(100, Math.round(v));
    return {
      speed: clamp100(plane.stats.speedRating + uEng * 6),
      climb: clamp100(plane.stats.climbRating + uEng * 5 + uWing * 4),
      agility: clamp100(plane.stats.agilityRating + uAvi * 5),
      shortField: clamp100(plane.stats.shortFieldRating + uWing * 4 + uBrk * 5),
    };
  }
}
