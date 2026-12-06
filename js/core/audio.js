/* =========================================================================
   SÍNTESIS DE AUDIO (WEB AUDIO API) + MÚSICA AMBIENTAL GENERATIVA
   ========================================================================= */

(function (App) {
  let audioOn = false;
  let audioCtx = null;

  const ambientState = {
    running: false,
    masterGain: null,
    padOscs: [],
    lfo: null,
    chordTimer: null,
    noteTimer: null,
    chordIdx: 0
  };

  // Progresión armónica suave (Dm9 → Bbmaj7 → C6/9 → Am7)
  const AMBIENT_CHORDS = [
    [146.83, 220.00, 261.63, 329.63],
    [116.54, 174.61, 220.00, 293.66],
    [130.81, 196.00, 220.00, 293.66],
    [110.00, 164.81, 196.00, 261.63]
  ];

  // Escala pentatónica suave para destellos melódicos espaciados
  const AMBIENT_NOTES = [587.33, 698.46, 783.99, 880.00, 1046.50];

  function getAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function startAmbientMusic() {
    if (ambientState.running) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, now);
      master.gain.linearRampToValueAtTime(0.06, now + 1.8);
      master.connect(ctx.destination);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);
      filter.Q.setValueAtTime(1.2, now);
      filter.connect(master);

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.07, now);
      lfoGain.gain.setValueAtTime(180, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start(now);

      const delay = ctx.createDelay(1.0);
      delay.delayTime.setValueAtTime(0.42, now);
      const feedback = ctx.createGain();
      feedback.gain.setValueAtTime(0.28, now);
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.setValueAtTime(1200, now);
      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(master);

      const initChord = AMBIENT_CHORDS[ambientState.chordIdx % AMBIENT_CHORDS.length];
      const padOscs = initChord.map((freq, idx) => {
        const osc = ctx.createOscillator();
        const voiceGain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime((idx - 1.5) * 4, now);
        voiceGain.gain.setValueAtTime(idx === 0 ? 0.34 : 0.18, now);
        osc.connect(voiceGain);
        voiceGain.connect(filter);
        osc.start(now);
        return osc;
      });

      const chordTimer = setInterval(() => {
        if (!ambientState.running || !audioCtx) return;
        ambientState.chordIdx = (ambientState.chordIdx + 1) % AMBIENT_CHORDS.length;
        const nextChord = AMBIENT_CHORDS[ambientState.chordIdx];
        const t = audioCtx.currentTime;
        ambientState.padOscs.forEach((osc, i) => {
          try {
            osc.frequency.cancelScheduledValues(t);
            osc.frequency.setValueAtTime(osc.frequency.value, t);
            osc.frequency.exponentialRampToValueAtTime(nextChord[i], t + 2.6);
          } catch (e) {}
        });
      }, 8000);

      const playSoftPluck = () => {
        if (!ambientState.running || !audioCtx) return;
        try {
          const t = audioCtx.currentTime;
          const freq = AMBIENT_NOTES[Math.floor(Math.random() * AMBIENT_NOTES.length)];
          const osc = audioCtx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.14, t + 0.16);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
          osc.connect(g);
          g.connect(master);
          g.connect(delay);
          osc.start(t);
          osc.stop(t + 2.7);
        } catch (e) {}
      };

      const noteTimer = setInterval(() => {
        if (Math.random() < 0.72) playSoftPluck();
      }, 3200);
      setTimeout(playSoftPluck, 1200);

      ambientState.running = true;
      ambientState.masterGain = master;
      ambientState.padOscs = padOscs;
      ambientState.lfo = lfo;
      ambientState.chordTimer = chordTimer;
      ambientState.noteTimer = noteTimer;
    } catch (e) {}
  }

  function stopAmbientMusic() {
    if (!ambientState.running) return;
    ambientState.running = false;
    clearInterval(ambientState.chordTimer);
    clearInterval(ambientState.noteTimer);

    const master = ambientState.masterGain;
    const oscs = ambientState.padOscs;
    const lfo = ambientState.lfo;
    ambientState.masterGain = null;
    ambientState.padOscs = [];
    ambientState.lfo = null;

    try {
      if (audioCtx && master) {
        const now = audioCtx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
        master.gain.linearRampToValueAtTime(0.0001, now + 0.55);
      }
      setTimeout(() => {
        oscs.forEach(o => { try { o.stop(); } catch (e) {} });
        try { if (lfo) lfo.stop(); } catch (e) {}
      }, 600);
    } catch (e) {}
  }

  function playSound(type) {
    if (!audioOn) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      if (type === 'click') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.045);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.055);
      } else if (type === 'pulse') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(460, now);
        osc.frequency.exponentialRampToValueAtTime(840, now + 0.06);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (type === 'ping') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1180, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.14);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      } else if (type === 'geiger') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(1600 + Math.random() * 600, now);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.02);
      } else if (type === 'lock' || type === 'success') {
        [660, 990].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + idx * 0.07;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.08, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.15);
        });
      } else if (type === 'alert') {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.linearRampToValueAtTime(140, now + 0.16);
        gain.gain.setValueAtTime(0.065, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.19);
      } else if (type === 'victory') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = now + i * 0.09;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.085, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.34);
        });
      }
    } catch (e) {}
  }

  function toggleAudio() {
    audioOn = !audioOn;
    const btn = document.getElementById('audioToggleBtn');
    const dot = document.getElementById('audioDot');
    const label = document.getElementById('audioLabel');

    if (btn) btn.setAttribute('aria-pressed', String(audioOn));
    if (audioOn) {
      if (dot) dot.className = 'w-2 h-2 rounded-full bg-lab-cyan glow-cyan';
      if (label) label.textContent = 'SONIDO: ON';
      if (btn) btn.classList.add('border-lab-cyan/60', 'text-lab-cyan');
      startAmbientMusic();
      playSound('pulse');
    } else {
      if (dot) dot.className = 'w-2 h-2 rounded-full bg-slate-500';
      if (label) label.textContent = 'SONIDO: OFF';
      if (btn) btn.classList.remove('border-lab-cyan/60', 'text-lab-cyan');
      stopAmbientMusic();
    }
  }

  App.audio = { playSound, toggleAudio, startAmbientMusic, stopAmbientMusic };
  window.playSound = playSound;
  window.toggleAudio = toggleAudio;
})(window.Cronicas = window.Cronicas || {});
