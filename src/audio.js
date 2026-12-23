import { RADIO_STATIONS } from './config.js';

/**
 * Real Live Internet Lo-Fi Radio + Procedural Aviation Soundscape
 * Features automatic stream failover + offline synth backup, AND
 * altitude/approach-aware engine ducking (engine fades way down in cruise,
 * then smoothly fades back in as you descend / configure to land!).
 */

const FALLBACK_SYNTH = {
  sunward: {
    bpm: 84,
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
    bass: [130.81, 110.0, 87.31, 98.0],
    melody: [523.25, 0, 659.25, 587.33, 493.88, 0, 523.25, 440.0, 392.0, 0, 440.0, 523.25, 587.33, 0, 493.88, 0],
    padWave: 'triangle',
    leadWave: 'sine',
    hatGain: 0.02,
  },
  horizon: {
    bpm: 108,
    chords: [
      [196.0, 246.94, 293.66, 392.0],
      [220.0, 277.18, 329.63, 440.0],
      [164.81, 196.0, 246.94, 329.63],
      [261.63, 329.63, 392.0, 493.88],
    ],
    bass: [98.0, 110.0, 82.41, 130.81],
    melody: [587.33, 659.25, 783.99, 659.25, 739.99, 659.25, 587.33, 0, 493.88, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33],
    padWave: 'triangle',
    leadWave: 'triangle',
    hatGain: 0.026,
  },
  nightwatch: {
    bpm: 74,
    chords: [
      [220.0, 261.63, 329.63, 493.88],
      [174.61, 220.0, 261.63, 392.0],
      [261.63, 329.63, 392.0, 493.88],
      [196.0, 246.94, 293.66, 392.0],
    ],
    bass: [110.0, 87.31, 130.81, 98.0],
    melody: [659.25, 0, 587.33, 0, 523.25, 493.88, 440.0, 0, 523.25, 0, 659.25, 783.99, 587.33, 0, 493.88, 0],
    padWave: 'sine',
    leadWave: 'sine',
    hatGain: 0.015,
  },
};

export class FlightAudio {
  constructor(muted = false, radioStation = 'lofi') {
    this.ctx = null;
    this.muted = muted;
    this.radioStation = radioStation;
    this.initialized = false;

    this.masterGain = null;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.engineFilter = null;

    this.windGain = null;
    this.windFilter = null;
    this.rainGain = null;
    this.rainFilter = null;

    // Fallback offline synth music bus
    this.musicGain = null;
    this.musicFilter = null;
    this._musicStep = 0;
    this._musicTimer = 0;
    this._noiseBuffer = null;

    // Real live HTML5 <audio> streaming radio player
    this.streamEl = typeof Audio !== 'undefined' ? new Audio() : null;
    this.streamState = 'off'; // 'off' | 'tuning' | 'live' | 'fallback'
    this._streamUrlIdx = 0;
    this._streamVol = 0;
    this._cruiseBlend = 0; // 0 = ground/landing approach, 1 = high cruise!

    if (this.streamEl) {
      this.streamEl.preload = 'none';
      this.streamEl.volume = 0;
      this.streamEl.addEventListener('playing', () => {
        if (this.radioStation !== 'off') {
          this.streamState = 'live';
        }
      });
      this.streamEl.addEventListener('error', () => {
        this._tryNextStreamUrl();
      });
    }

    this.warnTimer = 0;
  }

  _getStationConfig() {
    return RADIO_STATIONS.find((s) => s.id === this.radioStation) || RADIO_STATIONS[0];
  }

  getRadioStatus() {
    if (this.radioStation === 'off' || this.muted) return 'OFF';
    if (this._streamVol < 0.012) return 'STANDBY';
    if (this.streamState === 'live') return 'LIVE';
    if (this.streamState === 'tuning') return 'TUNING';
    return 'LO-FI';
  }

  _startLiveStream() {
    if (!this.streamEl || !this.initialized) return;
    const cfg = this._getStationConfig();
    if (!cfg || cfg.id === 'off' || !cfg.streams || cfg.streams.length === 0) {
      this._stopLiveStream();
      return;
    }

    this._streamUrlIdx = 0;
    this._loadStreamUrl(cfg.streams[0]);
  }

  _loadStreamUrl(url) {
    if (!this.streamEl) return;
    this.streamState = 'tuning';
    try {
      this.streamEl.src = url;
      this.streamEl.muted = this.muted;
      const p = this.streamEl.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          this._tryNextStreamUrl();
        });
      }
    } catch {
      this._tryNextStreamUrl();
    }
  }

  _tryNextStreamUrl() {
    if (this.radioStation === 'off') return;
    const cfg = this._getStationConfig();
    this._streamUrlIdx += 1;
    if (cfg && cfg.streams && this._streamUrlIdx < cfg.streams.length) {
      this._loadStreamUrl(cfg.streams[this._streamUrlIdx]);
    } else {
      // Offline / blocked fallback to warm built-in synth radio
      this.streamState = 'fallback';
    }
  }

  _stopLiveStream() {
    this.streamState = 'off';
    if (this.streamEl) {
      try {
        this.streamEl.pause();
        this.streamEl.removeAttribute('src');
        this.streamEl.load();
      } catch {
        // ignore
      }
    }
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.radioStation !== 'off' && this.streamState === 'off') {
        this._startLiveStream();
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.5;
    this.masterGain.connect(this.ctx.destination);

    // Engine channel
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 240;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 54;

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 108;

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc1.start();
    this.engineOsc2.start();

    // Shared white noise buffer
    const bufSize = this.ctx.sampleRate * 2;
    this._noiseBuffer = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = this._noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

    // Wind rush
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this._noiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 500;
    this.windFilter.Q.value = 0.8;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // Rain ambiance
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this._noiseBuffer;
    rainSrc.loop = true;
    this.rainFilter = this.ctx.createBiquadFilter();
    this.rainFilter.type = 'highpass';
    this.rainFilter.frequency.value = 1600;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.masterGain);
    rainSrc.start();

    // Offline fallback synth music bus (warm, subtle background tone)
    this.musicFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1400;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.0;
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(this.masterGain);

    this.initialized = true;
    if (this.radioStation !== 'off') {
      this._startLiveStream();
    }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    }
    if (this.streamEl) {
      this.streamEl.muted = muted;
    }
  }

  setRadioStation(stationId) {
    this.radioStation = stationId;
    this._musicTimer = 0;
    if (!this.initialized) return;
    if (stationId === 'off') {
      this._stopLiveStream();
    } else {
      this._startLiveStream();
    }
  }

  _playFallbackStep(station) {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const beatDur = 60 / station.bpm;
    const stepDur = beatDur * 0.5;
    const barIdx = Math.floor(this._musicStep / 8) % station.chords.length;
    const stepInBar = this._musicStep % 8;

    if (stepInBar === 0 || stepInBar === 4) {
      const chord = station.chords[barIdx];
      const dur = stepInBar === 0 ? stepDur * 4.4 : stepDur * 3.6;
      const vol = stepInBar === 0 ? 0.08 : 0.048;
      for (const freq of chord) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = station.padWave;
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(vol, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
        osc.connect(g);
        g.connect(this.musicFilter);
        osc.start(now);
        osc.stop(now + dur + 0.05);
      }
      const bassFreq = station.bass[barIdx];
      const bOsc = this.ctx.createOscillator();
      const bG = this.ctx.createGain();
      bOsc.type = 'sine';
      bOsc.frequency.setValueAtTime(bassFreq, now);
      bG.gain.setValueAtTime(0.001, now);
      bG.gain.linearRampToValueAtTime(0.13, now + 0.04);
      bG.gain.exponentialRampToValueAtTime(0.001, now + stepDur * 3.5);
      bOsc.connect(bG);
      bG.connect(this.musicFilter);
      bOsc.start(now);
      bOsc.stop(now + stepDur * 3.6);
    }

    const melNote = station.melody[this._musicStep % station.melody.length];
    if (melNote > 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = station.leadWave;
      osc.frequency.setValueAtTime(melNote, now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.068, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, now + stepDur * 1.8);
      osc.connect(g);
      g.connect(this.musicFilter);
      osc.start(now);
      osc.stop(now + stepDur * 1.9);
    }

    this._musicStep = (this._musicStep + 1) % 64;
  }

  update(dt, active, physics, weather = 'clear', engineType = 'prop') {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    const cfg = this._getStationConfig();
    const radioEnabled = cfg && cfg.id !== 'off' && !this.muted;

    // ---- COMPUTE CRUISE vs TAKEOFF/LANDING BLEND (0 = menu/ground/landing, 1 = aloft cruising!) ----
    let targetCruise = 0;
    if (active && !physics.onGround && !physics.crashed) {
      const aglFt = physics.getAglFeet();
      const vsiFpm = physics.getVsiFpm();

      // Detect landing preparation: low altitude, descending toward ground,
      // or gear/landing flaps deployed while descending / cutting throttle
      const preparingToLand =
        aglFt < 150 ||
        (aglFt < 380 && vsiFpm < -160) ||
        (aglFt < 560 && (physics.gearDown || physics.flapLevel >= 2) && (vsiFpm < -60 || physics.throttle < 0.42));

      if (!preparingToLand && aglFt > 110) {
        // Smooth S-curve climb-in from 110 ft -> 300 ft AGL
        const t = Math.max(0, Math.min(1, (aglFt - 110) / 190));
        targetCruise = t * t * (3 - 2 * t);
      }
    }

    // Slow, gentle fade-in when climbing aloft (~3.5s); clean fade-out when getting ready to land (~1.8s)
    const blendRate = targetCruise > this._cruiseBlend ? 0.45 : 0.95;
    this._cruiseBlend += (targetCruise - this._cruiseBlend) * Math.min(1, dt * blendRate);
    if (this._cruiseBlend < 0.004 && targetCruise === 0) this._cruiseBlend = 0;

    // ---- SUBTLE AIRBORNE-ONLY LIVE RADIO VOLUME (0 on menus, 0 on runway, 0 on landing approach!) ----
    const maxSubtleRadioVol = 0.24;
    const targetRadioVol = radioEnabled && active ? this._cruiseBlend * maxSubtleRadioVol : 0;
    const volRate = targetRadioVol > this._streamVol ? 0.55 : 1.15;
    this._streamVol += (targetRadioVol - this._streamVol) * Math.min(1, dt * volRate);
    if (this._streamVol < 0.002 && targetRadioVol === 0) this._streamVol = 0;

    const livePlaying = this.streamState === 'live' && radioEnabled;
    if (this.streamEl) {
      this.streamEl.volume = livePlaying ? Math.max(0, Math.min(maxSubtleRadioVol, this._streamVol)) : 0;
    }

    // Play subtle fallback synth ONLY when airborne radio is faded in and live stream isn't active
    if (radioEnabled && !livePlaying && this._streamVol > 0.004 && cfg.fallbackSynth && FALLBACK_SYNTH[cfg.fallbackSynth]) {
      this.musicGain.gain.setTargetAtTime(this._streamVol * 0.55, now, 0.3);
      const st = FALLBACK_SYNTH[cfg.fallbackSynth];
      const stepDur = (60 / st.bpm) * 0.5;
      this._musicTimer -= dt;
      if (this._musicTimer <= 0) {
        this._musicTimer = stepDur;
        this._playFallbackStep(st);
      }
    } else {
      this.musicGain.gain.setTargetAtTime(0, now, 0.25);
    }

    if (!active || physics.crashed) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      this.rainGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }

    // ---- ENGINE FADE: Quiet warm hum in cruise -> smoothly fades back IN on landing approach! ----
    const enginePresence = radioEnabled ? 1.0 - this._cruiseBlend * 0.76 : 1.0 - this._cruiseBlend * 0.22;
    const filterWarmth = radioEnabled ? 1.0 - this._cruiseBlend * 0.55 : 1.0;

    const rpm = 0.22 + physics.throttle * 0.78 + Math.min(0.18, physics.airspeed / 320);
    if (engineType === 'jet') {
      this.engineOsc1.type = 'sine';
      this.engineOsc2.type = 'triangle';
      this.engineOsc1.frequency.setTargetAtTime(190 + rpm * 340, now, 0.07);
      this.engineOsc2.frequency.setTargetAtTime(95 + rpm * 120, now, 0.07);
      this.engineFilter.frequency.setTargetAtTime((240 + 700 * filterWarmth) + rpm * 320, now, 0.12);
      this.engineGain.gain.setTargetAtTime((0.055 + physics.throttle * 0.095) * enginePresence, now, 0.15);
    } else if (engineType === 'twin') {
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'sawtooth';
      this.engineOsc1.frequency.setTargetAtTime(42 + rpm * 62, now, 0.06);
      this.engineOsc2.frequency.setTargetAtTime(44.2 + rpm * 63.5, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime((135 + 160 * filterWarmth) + rpm * 280 * filterWarmth, now, 0.12);
      this.engineGain.gain.setTargetAtTime((0.075 + physics.throttle * 0.12) * enginePresence, now, 0.15);
    } else {
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.engineOsc1.frequency.setTargetAtTime(44 + rpm * 66, now, 0.06);
      this.engineOsc2.frequency.setTargetAtTime(88 + rpm * 132, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime((130 + 160 * filterWarmth) + rpm * 310 * filterWarmth, now, 0.12);
      this.engineGain.gain.setTargetAtTime((0.075 + physics.throttle * 0.12) * enginePresence, now, 0.15);
    }

    const speedNorm = Math.min(1, physics.airspeed / 85);
    const windPresence = radioEnabled ? 1.0 - this._cruiseBlend * 0.55 : 1.0;
    this.windGain.gain.setTargetAtTime(speedNorm * speedNorm * 0.13 * windPresence, now, 0.1);
    this.windFilter.frequency.setTargetAtTime(340 + speedNorm * 760, now, 0.1);

    this.rainGain.gain.setTargetAtTime(weather === 'rain' ? 0.065 : 0, now, 0.35);

    if (physics.isStalling || physics.gearWarning) {
      this.warnTimer -= dt;
      if (this.warnTimer <= 0) {
        this.warnTimer = physics.isStalling ? 0.34 : 0.52;
        this._beep(physics.isStalling ? 920 : 640, 0.13, 'square', 0.085);
      }
    } else {
      this.warnTimer = 0;
    }
  }

  _beep(freq, dur, type = 'sine', vol = 0.14, freqEnd = null) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playRadioSquelch() {
    if (!this.initialized || !this.ctx || this.muted || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1850;
    bp.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.12);
    setTimeout(() => this._beep(1180, 0.06, 'sine', 0.055), 60);
  }

  playWaterDrop() {
    if (!this.initialized || !this.ctx || this.muted || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, now);
    lp.frequency.exponentialRampToValueAtTime(280, now + 0.85);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.95);
  }

  /**
   * Distant rolling low-pass storm thunder triggered after lightning flashes.
   */
  playThunder(intensity = 0.7) {
    if (!this.initialized || !this.ctx || this.muted || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(210 + intensity * 120, now);
    lp.frequency.exponentialRampToValueAtTime(58, now + 2.5);

    const g = this.ctx.createGain();
    const peak = Math.min(0.26, 0.09 + intensity * 0.15);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.18);
    g.gain.exponentialRampToValueAtTime(peak * 0.48, now + 0.78);
    g.gain.linearRampToValueAtTime(peak * 0.72, now + 1.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.68);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 2.75);
  }

  playCameraShutter() {
    this._beep(1800, 0.035, 'square', 0.08, 600);
    setTimeout(() => this._beep(1200, 0.045, 'triangle', 0.07, 450), 55);
  }

  playCashRegister() {
    this._beep(880, 0.08, 'triangle', 0.13);
    setTimeout(() => this._beep(1318.5, 0.18, 'triangle', 0.14), 75);
  }

  playGearToggle() {
    this._beep(210, 0.28, 'sawtooth', 0.08, 120);
  }

  playFlaps() {
    this._beep(320, 0.16, 'triangle', 0.08, 410);
  }

  playTouchdown() {
    this._beep(140, 0.18, 'triangle', 0.18, 65);
    setTimeout(() => this._beep(780, 0.09, 'sawtooth', 0.06, 480), 25);
  }

  playGatePass() {
    this._beep(587.33, 0.14, 'sine', 0.14);
    setTimeout(() => this._beep(880, 0.22, 'sine', 0.14), 90);
  }

  playMissionComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this._beep(n, 0.28, 'triangle', 0.15), idx * 110);
    });
  }

  playCrash() {
    this._beep(115, 0.45, 'sawtooth', 0.24, 38);
  }

  playMenuMove() {
    this._beep(520, 0.045, 'sine', 0.055, 620);
  }

  playMenuTab() {
    this._beep(440, 0.06, 'triangle', 0.07, 560);
  }

  playMenuConfirm() {
    this._beep(587.33, 0.08, 'triangle', 0.09);
    setTimeout(() => this._beep(880, 0.11, 'triangle', 0.09), 55);
  }
}
