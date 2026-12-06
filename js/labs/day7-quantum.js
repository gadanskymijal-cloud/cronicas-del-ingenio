/* =========================================================================
   DÍA 07: COMPUTADORAS CUÁNTICAS (QUBIT + CÁMARA CRIOGÉNICA Q-LAB)
   ========================================================================= */

(function (App) {
  let qmW = 400;
  let qmH = 128;
  let qmSuper = true;
  let qmVal = 0;
  let qm0 = 0;
  let qm1 = 0;
  let qmPhase = 0;

  let qlW = 400;
  let qlH = 176;
  let qTarget = 11;
  let qSuper = false;
  let qPulses = 0;
  let qTemp = 15;
  let qProb = 6;
  let qWon = false;

  function resizeQubitMiniCanvas() {
    const c = document.getElementById('qubitMiniCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    qmW = Math.max(200, Math.floor(r.width));
    qmH = Math.max(96, Math.floor(r.height));
    c.width = Math.floor(qmW * dpr);
    c.height = Math.floor(qmH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setMiniQubitSuper() {
    qmSuper = true;
    App.audio.playSound('pulse');
  }

  function measureMiniQubit() {
    qmSuper = false;
    qmVal = Math.random() < 0.5 ? 0 : 1;
    if (qmVal === 0) qm0++;
    else qm1++;
    document.getElementById('qubitMiniStats').textContent = `0s: ${qm0} · 1s: ${qm1} (Último: ${qmVal})`;
    App.audio.playSound('lock');
  }

  function resizeQuantumCanvas() {
    const c = document.getElementById('quantumCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    qlW = Math.max(200, Math.floor(r.width));
    qlH = Math.max(130, Math.floor(r.height));
    c.width = Math.floor(qlW * dpr);
    c.height = Math.floor(qlH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateQuantumUI() {
    document.getElementById('qProbVal').textContent = qProb + '%';
    document.getElementById('qTempVal').textContent = Math.round(qTemp) + ' mK';
    document.getElementById('qPulseVal').textContent = `${qPulses} / 2`;
  }

  function qStepSuper() {
    qSuper = true;
    qPulses = 0;
    qProb = 6;
    qWon = false;
    qTemp = 15;
    qTarget = Math.floor(Math.random() * 16);
    document.getElementById('qVictoryBox').classList.add('hidden');
    document.getElementById('qFeed').textContent = '16 estados en superposición. Paso 2: Pulsa "Amplificar (A)" dos veces.';
    App.audio.playSound('pulse');
    updateQuantumUI();
  }

  function qStepAmplify() {
    if (!qSuper) {
      qStepSuper();
      return;
    }
    qPulses = Math.min(2, qPulses + 1);
    qProb = qPulses === 1 ? 52 : 96;
    qTemp = Math.min(55, qTemp + 16);
    App.audio.playSound('pulse');
    document.getElementById('qFeed').textContent = qPulses === 2
      ? '¡Onda amplificada al 96%! Enfría si supera 30 mK y pulsa "Medir (M)".'
      : 'Pulso 1/2 aplicado (52%). Pulsa "Amplificar (A)" una vez más.';
    updateQuantumUI();
  }

  function qStepCool() {
    qTemp = Math.max(15, qTemp - 18);
    App.audio.playSound('click');
    updateQuantumUI();
  }

  function qStepMeasure() {
    if (!qSuper) {
      qStepSuper();
      return;
    }
    if (qTemp > 38) {
      qSuper = false;
      qProb = 6;
      qPulses = 0;
      document.getElementById('qFeed').textContent = '⚠ Decoherencia térmica (>38 mK). Enfría con E antes de medir y reintenta.';
      App.audio.playSound('alert');
      updateQuantumUI();
      return;
    }
    if (qProb >= 85) {
      qWon = true;
      document.getElementById('qFeed').textContent = `¡Éxito! Estado oculto #${qTarget} capturado con 96% de probabilidad.`;
      document.getElementById('qVictoryBox').classList.remove('hidden');
      App.audio.playSound('victory');
      App.blog.markDayCompleted(7);
    } else {
      document.getElementById('qFeed').textContent = 'Probabilidad aún baja. Amplifica 2 veces antes de medir.';
      App.audio.playSound('alert');
    }
  }

  function drawQuantumLab() {
    const c = document.getElementById('quantumCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, qlW, qlH);
    const bw = (qlW - 40) / 16;
    for (let i = 0; i < 16; i++) {
      const isT = i === qTarget;
      const hPct = !qSuper ? 0.08 : (isT ? qProb / 100 : (100 - qProb) / 1500 + 0.06);
      const bh = Math.max(8, hPct * (qlH - 36));
      ctx.fillStyle = isT && (qPulses > 0 || qWon) ? '#00F0B5' : 'rgba(148,163,184,0.35)';
      ctx.fillRect(20 + i * bw + 3, qlH - 18 - bh, Math.max(4, bw - 6), bh);
    }
  }

  App.blog.registerLab(7, {
    init() {
      updateQuantumUI();
    },
    onEnter() {
      resizeQubitMiniCanvas();
      resizeQuantumCanvas();
      drawQuantumLab();
    },
    resize() {
      resizeQubitMiniCanvas();
      resizeQuantumCanvas();
    },
    tick() {
      const c = document.getElementById('qubitMiniCanvas');
      if (c) {
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, qmW, qmH);
        qmPhase += 0.09;
        const cx = qmW / 2;
        const cy = qmH / 2;
        ctx.strokeStyle = qmSuper ? '#00F0B5' : '#FF9F1C';
        ctx.lineWidth = 2.5;
        const rx = qmSuper ? Math.max(4, Math.abs(Math.cos(qmPhase)) * 34) : 34;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, 34, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(qmSuper ? '0 | 1' : String(qmVal), cx, cy);
      }
      drawQuantumLab();
    },
    onKeyDown(e) {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      if (k === 'q') setMiniQubitSuper();
      else if (k === 's') qStepSuper();
      else if (k === 'a') qStepAmplify();
      else if (k === 'm') { measureMiniQubit(); qStepMeasure(); }
      else if (k === 'e' || e.key === ' ') { e.preventDefault(); qStepCool(); }
    }
  });

  window.setMiniQubitSuper = setMiniQubitSuper;
  window.measureMiniQubit = measureMiniQubit;
  window.qStepSuper = qStepSuper;
  window.qStepAmplify = qStepAmplify;
  window.qStepCool = qStepCool;
  window.qStepMeasure = qStepMeasure;
})(window.Cronicas = window.Cronicas || {});
