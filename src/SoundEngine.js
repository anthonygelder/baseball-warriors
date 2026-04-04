// Procedural sound engine using Web Audio API.
// No external assets — every sound is synthesised at runtime.
// All methods are safe to call before a user gesture; they silently no-op
// until the AudioContext is allowed to run.
const SoundEngine = (() => {
  let _ctx = null;
  let _masterGain = null;
  let _muted = false;

  function _ctx_() {
    if (_ctx) return _ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    _ctx = new AC();
    return _ctx;
  }

  function _getMaster(c) {
    if (_masterGain) return _masterGain;
    _masterGain = c.createGain();
    _masterGain.gain.value = 1;
    _masterGain.connect(c.destination);
    return _masterGain;
  }

  function _resume() {
    const c = _ctx_();
    if (!c) return null;
    if (c.state === 'suspended') c.resume();
    return c;
  }

  // Oscillator tone that sweeps frequency
  function _tone(freq, type, dur, vol, freqEnd) {
    const c = _resume();
    if (!c) return;
    const osc  = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (freqEnd != null) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(freqEnd, 0.001), c.currentTime + dur
      );
    }
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    osc.connect(gain);
    gain.connect(_getMaster(c));
    osc.start(c.currentTime);
    osc.stop(c.currentTime + dur + 0.01);
  }

  // Short white-noise burst
  function _noise(dur, vol) {
    const c = _resume();
    if (!c) return;
    const len = Math.ceil(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d   = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src  = c.createBufferSource();
    src.buffer = buf;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    src.connect(gain);
    gain.connect(_getMaster(c));
    src.start(c.currentTime);
  }

  return {
    // ── Melee ────────────────────────────────────────────────────────────────
    lightHit() {
      _tone(300, 'square',   0.08, 0.22, 120);
      _noise(0.06, 0.08);
    },
    heavyHit() {
      _tone(140, 'sawtooth', 0.14, 0.32, 55);
      _noise(0.12, 0.16);
    },

    // ── Ball ─────────────────────────────────────────────────────────────────
    ballThrow() {
      _tone(580, 'sine',   0.12, 0.13, 220);
      _noise(0.09, 0.07);
    },
    ballReflect() {
      _tone(420, 'square', 0.09, 0.26, 180);
      _noise(0.07, 0.10);
    },
    perfectHit() {
      _tone(540, 'square',   0.05, 0.28, 270);
      _tone(270, 'sawtooth', 0.12, 0.22, 100);
      _noise(0.08, 0.12);
    },
    coopBlast() {
      _tone(780, 'square',   0.05, 0.32, 390);
      _tone(390, 'sawtooth', 0.14, 0.28, 140);
      _noise(0.11, 0.18);
    },

    // ── Characters ───────────────────────────────────────────────────────────
    jump() {
      _tone(200, 'sine', 0.11, 0.10, 360);
    },
    playerHurt() {
      _tone(190, 'square',   0.14, 0.28, 75);
      _noise(0.10, 0.14);
    },
    enemyDeath() {
      _tone(280, 'sawtooth', 0.18, 0.26, 55);
      _noise(0.14, 0.10);
    },
    bossHit() {
      _tone(170, 'sawtooth', 0.20, 0.30, 65);
      _noise(0.15, 0.14);
    },
    bossDeath() {
      _tone(220, 'sawtooth', 0.40, 0.35, 40);
      _noise(0.30, 0.20);
      setTimeout(() => _tone(440, 'square', 0.20, 0.20), 100);
      setTimeout(() => _tone(880, 'sine',   0.15, 0.15), 220);
    },

    // ── Combo milestone fanfare ───────────────────────────────────────────────
    // level: 0=1B  1=2B  2=3B  3=HR
    milestone(level) {
      const bases = [330, 440, 550, 880];
      const f = bases[Math.min(level, 3)];
      _tone(f,       'square', 0.06, 0.18);
      _tone(f * 1.5, 'square', 0.06, 0.14);
      if (level === 3) {
        setTimeout(() => _tone(f * 2,   'square', 0.10, 0.18), 80);
        setTimeout(() => _tone(f * 2.5, 'sine',   0.14, 0.14), 180);
      }
    },

    // ── Volume control ───────────────────────────────────────────────────────
    toggleMute() {
      _muted = !_muted;
      const c = _ctx_();
      if (c) _getMaster(c).gain.setValueAtTime(_muted ? 0 : 1, c.currentTime);
      return _muted;
    },
    isMuted() { return _muted; },
  };
})();
