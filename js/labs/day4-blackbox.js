/* =========================================================================
   DÍA 04: LA CAJA NEGRA (CINTA METÁLICA + LABORATORIO FORENSE 6s)
   ========================================================================= */

(function (App) {
  let bbTapeW = 400;
  let bbTapeH = 96;
  let bbSpike = 0;
  let bbTapePhase = 0;

  let bbW = 400;
  let bbH = 176;
  let bbTime = 1;

  const BB_LOGS = {
    1: 'Ascenso estable a 9.200 m · Presión normal',
    2: 'Crucero a 10.100 m · Motores nominales',
    3: 'Micro-vibración en cabina delantera',
    4: '⚠ PICO CRÍTICO: Fractura por fatiga en ventana cuadrada y descompresión',
    5: 'Caída brusca de altitud y pérdida de señal',
    6: 'Fin de grabación en la cinta metálica'
  };

  function resizeBbTapeCanvas() {
    const c = document.getElementById('bbTapeCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    bbTapeW = Math.max(200, Math.floor(r.width));
    bbTapeH = Math.max(70, Math.floor(r.height));
    c.width = Math.floor(bbTapeW * dpr);
    c.height = Math.floor(bbTapeH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function markTelemetrySpike() {
    bbSpike = 1;
    document.getElementById('bbTapeStatus').textContent = '⚠ PICO GRABADO EN CINTA METÁLICA';
    App.audio.playSound('alert');
  }

  function resizeBlackBoxCanvas() {
    const c = document.getElementById('blackboxCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    bbW = Math.max(200, Math.floor(r.width));
    bbH = Math.max(130, Math.floor(r.height));
    c.width = Math.floor(bbW * dpr);
    c.height = Math.floor(bbH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setBlackBoxTime(t) {
    bbTime = t;
    document.getElementById('bbTimeVal').textContent = `t = 0${t}s`;
    document.getElementById('bbLogVal').textContent = BB_LOGS[t] || '';
    App.audio.playSound(t === 4 ? 'alert' : 'click');
    renderBlackBox();
  }

  function renderBlackBox() {
    const c = document.getElementById('blackboxCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, bbW, bbH);

    const altPts = [0.35, 0.25, 0.24, 0.30, 0.72, 0.90];
    const stressPts = [0.75, 0.72, 0.65, 0.14, 0.82, 0.88];

    // Curva Altitud (cian)
    ctx.strokeStyle = '#00F0B5';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    altPts.forEach((v, i) => {
      const x = 30 + (i / 5) * (bbW - 60);
      const y = 20 + v * (bbH - 40);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Curva Estrés / Presión (ámbar)
    ctx.strokeStyle = '#FF9F1C';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    stressPts.forEach((v, i) => {
      const x = 30 + (i / 5) * (bbW - 60);
      const y = 20 + v * (bbH - 40);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Marcador vertical actual
    const mx = 30 + ((bbTime - 1) / 5) * (bbW - 60);
    ctx.strokeStyle = bbTime === 4 ? '#FF4D6D' : '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx, 10);
    ctx.lineTo(mx, bbH - 10);
    ctx.stroke();

    // Leyenda compacta
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#00F0B5';
    ctx.fillText('— ALTITUD', 14, 16);
    ctx.fillStyle = '#FF9F1C';
    ctx.fillText('— ESTRÉS FUSELAJE', 92, 16);
  }

  function checkBlackBoxCause(choice) {
    if (choice === 'fatigue') {
      document.getElementById('bbFeedback').textContent = '¡Diagnóstico correcto! La fractura ocurrió exactamente en t = 04s.';
      document.getElementById('bbVictoryBox').classList.remove('hidden');
      App.audio.playSound('victory');
      App.blog.markDayCompleted(4);
    } else {
      document.getElementById('bbFeedback').textContent = 'No coincide con la telemetría. Revisa el pico de tensión en t = 04s.';
      App.audio.playSound('alert');
    }
  }

  App.blog.registerLab(4, {
    onEnter() {
      resizeBbTapeCanvas();
      resizeBlackBoxCanvas();
      renderBlackBox();
    },
    resize() {
      resizeBbTapeCanvas();
      resizeBlackBoxCanvas();
      renderBlackBox();
    },
    tick() {
      const c = document.getElementById('bbTapeCanvas');
      if (!c) return;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, bbTapeW, bbTapeH);
      bbTapePhase += 0.08;
      bbSpike = Math.max(0, bbSpike - 0.025);
      ctx.strokeStyle = bbSpike > 0.2 ? '#FF4D6D' : '#00F0B5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= bbTapeW; x += 6) {
        const amp = 8 + bbSpike * 26;
        const y = bbTapeH / 2 + Math.sin(x * 0.06 + bbTapePhase) * amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    },
    onKeyDown(e) {
      if (e.key.toLowerCase() === 'm' && !e.repeat) markTelemetrySpike();
    }
  });

  window.markTelemetrySpike = markTelemetrySpike;
  window.setBlackBoxTime = setBlackBoxTime;
  window.checkBlackBoxCause = checkBlackBoxCause;
})(window.Cronicas = window.Cronicas || {});
