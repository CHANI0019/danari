/**
 * DANARI UNIVERSE — Galactic BGM Audio Engine
 * Plays "./audio/celestial-ascent.mp3" with smooth fade-in/out, seamless looping,
 * perceptual volume control, and subtle harmonic starlight chimes on planet selection.
 */

const TRACK_URL = './audio/celestial-ascent.mp3';
const TRACK_TITLE = 'Celestial Ascent';
const STORAGE_VOL_KEY = 'danari_bgm_volume';
const STORAGE_MUTED_KEY = 'danari_bgm_muted';

// D Major / Bm harmonic scale matching Celestial Ascent for subtle planet-click chimes
const CHIME_NOTES = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];

export class GalacticAudioEngine {
  constructor() {
    this.audioEl = null;
    this.chimeCtx = null;
    this.isPlaying = false;
    this.userManuallyPaused = this._loadMutedPref();
    this.volume = this._loadVolumePref(); // 0..1 (default 0.55)
    this._fadeRaf = null;
    this.onStateChange = null;
  }

  _loadVolumePref() {
    try {
      const saved = parseFloat(localStorage.getItem(STORAGE_VOL_KEY));
      if (!Number.isNaN(saved) && saved >= 0 && saved <= 1) return saved;
    } catch {
      // Ignore storage errors
    }
    return 0.55;
  }

  _loadMutedPref() {
    try {
      return localStorage.getItem(STORAGE_MUTED_KEY) === 'true';
    } catch {
      return false;
    }
  }

  _savePrefs() {
    try {
      localStorage.setItem(STORAGE_VOL_KEY, String(this.volume));
      localStorage.setItem(STORAGE_MUTED_KEY, String(this.userManuallyPaused));
    } catch {
      // Ignore storage errors
    }
  }

  _effectiveVolume() {
    // Perceptual curve so low BGM settings remain finely controllable
    return Math.min(1, Math.max(0, Math.pow(this.volume, 1.35)));
  }

  _ensureAudioElement() {
    if (this.audioEl) return this.audioEl;

    const el = new Audio(TRACK_URL);
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0;

    el.addEventListener('error', (err) => {
      console.warn('Galactic BGM audio load warning:', err);
    });

    this.audioEl = el;
    return el;
  }

  _cancelFade() {
    if (this._fadeRaf !== null) {
      cancelAnimationFrame(this._fadeRaf);
      this._fadeRaf = null;
    }
  }

  _fadeVolume(targetVol, durationMs, onComplete = null) {
    this._cancelFade();
    if (!this.audioEl) return;

    const startVol = this.audioEl.volume;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / Math.max(1, durationMs));
      // Smooth cubic ease-out curve
      const eased = 1 - Math.pow(1 - progress, 3);
      if (this.audioEl) {
        this.audioEl.volume = Math.min(1, Math.max(0, startVol + (targetVol - startVol) * eased));
      }

      if (progress < 1) {
        this._fadeRaf = requestAnimationFrame(step);
      } else {
        this._fadeRaf = null;
        if (typeof onComplete === 'function') onComplete();
      }
    };

    this._fadeRaf = requestAnimationFrame(step);
  }

  _notifyState() {
    if (typeof this.onStateChange === 'function') {
      this.onStateChange({
        isPlaying: this.isPlaying,
        volume: this.volume,
        trackTitle: TRACK_TITLE
      });
    }
  }

  /**
   * Start or resume Celestial Ascent with a silky 2.2s fade-in
   */
  async start(fromUserToggle = false) {
    if (fromUserToggle) {
      this.userManuallyPaused = false;
      this._savePrefs();
    }
    if (this.isPlaying) return true;

    const el = this._ensureAudioElement();
    this._cancelFade();

    try {
      await el.play();
    } catch {
      return false;
    }

    this.isPlaying = true;
    this._fadeVolume(this._effectiveVolume(), 2200);
    this._notifyState();
    return true;
  }

  /**
   * Smoothly fade out (0.9s) and pause playback
   */
  stop(fromUserToggle = false) {
    if (fromUserToggle) {
      this.userManuallyPaused = true;
      this._savePrefs();
    }
    if (!this.isPlaying || !this.audioEl) return;

    this.isPlaying = false;
    this._notifyState();

    const el = this.audioEl;
    this._fadeVolume(0, 900, () => {
      if (!this.isPlaying) {
        el.pause();
      }
    });
  }

  toggle() {
    if (this.isPlaying) {
      this.stop(true);
    } else {
      this.start(true);
    }
  }

  setVolume(val) {
    const clamped = Math.min(1, Math.max(0, Number(val)));
    if (Number.isNaN(clamped)) return;
    this.volume = clamped;
    this._savePrefs();

    if (this.audioEl && this.isPlaying) {
      this._cancelFade();
      this.audioEl.volume = this._effectiveVolume();
    }
    this._notifyState();
  }

  /**
   * Feather-soft consonant chime in D Major / Bm when interacting with planets
   */
  playPlanetChime(isReset = false) {
    if (!this.isPlaying || this.volume <= 0.02) return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.chimeCtx) {
        this.chimeCtx = new AudioCtx();
      }
      if (this.chimeCtx.state === 'suspended') {
        this.chimeCtx.resume().catch(() => {});
      }

      const ctx = this.chimeCtx;
      const now = ctx.currentTime;
      const gainLevel = 0.024 * this._effectiveVolume();

      const freqs = isReset
        ? [CHIME_NOTES[4], CHIME_NOTES[0]]
        : [
            CHIME_NOTES[Math.floor(Math.random() * 3)],
            CHIME_NOTES[3 + Math.floor(Math.random() * 3)]
          ];

      freqs.forEach((freq, idx) => {
        const startT = now + idx * 0.16;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, startT);
        gain.gain.linearRampToValueAtTime(gainLevel, startT + 0.045);
        gain.gain.exponentialRampToValueAtTime(0.0001, startT + 2.2);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startT);
        osc.stop(startT + 2.3);
        osc.onended = () => {
          try {
            osc.disconnect();
            gain.disconnect();
          } catch {
            // ignore
          }
        };
      });
    } catch {
      // Non-critical UI chime; ignore audio context errors
    }
  }

  /**
   * Auto-starts BGM on first user interaction anywhere on the page unless manually muted
   */
  bindAutoUnlock() {
    if (this.userManuallyPaused) return;

    const unlock = async (e) => {
      if (e.target && e.target.closest && e.target.closest('#bgm-control')) {
        cleanup();
        return;
      }
      if (this.userManuallyPaused || this.isPlaying) {
        cleanup();
        return;
      }
      const started = await this.start(false);
      if (started) {
        cleanup();
      }
    };

    const cleanup = () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };

    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
  }
}
