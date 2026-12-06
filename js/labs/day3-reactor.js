/* =========================================================================
   DÍA 03: REACTOR NUCLEAR CHICAGO PILE-1 (FISIÓN + CONSOLA 7 SEGUNDOS)
   ========================================================================= */

(function (App) {
  let fisW = 400;
  let fisH = 144;
  let miniCadmium = false;
  let miniNeutrons = [];

  let rctW = 400;
  let rctH = 176;
  let rctRunning = false;
  let rctPower = 52;
  let rctRods = 50;
  let rctStableSec = 0;
  let rctWon = false;

  function resizeFissionMiniCanvas() {
    const c = document.getElementById('fissionMiniCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fisW = Math.max(200, Math.floor(r.width));
    fisH = Math.max(100, Math.floor(r.height));
    c.width = Math.floor(fisW * dpr);
    c.height = Math.floor(fisH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function fireMiniNeutron() {
    miniNeutrons.push({ x: 20, y: fisH / 2, vx: 3.6, vy: (Math.random() - 0.5) * 1.4 });
    App.audio.playSound('geiger');
  }

  function toggleMiniCadmium() {
    miniCadmium = !miniCadmium;
    const b = document.getElementById('btnCadmiumToggle');
    if (b) b.textContent = miniCadmium ? 'FRENO DE CADMIO: ON' : 'FRENO DE CADMIO: OFF';
    App.audio.playSound('click');
  }

  function resizeReactorCanvas() {
    const c = document.getElementById('reactorCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    rctW = Math.max(200, Math.floor(r.width));
    rctH = Math.max(130, Math.floor(r.height));
    c.width = Math.floor(rctW * dpr);
    c.height = Math.floor(rctH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setReactorRods(v) {
    rctRods = Math.max(0, Math.min(100, v));
    document.getElementById('reactorRodVal').textContent = rctRods + '%';
    document.getElementById('reactorRodSlider').value = String(rctRods);
  }

  function startReactorGame() {
    rctRunning = true;
    rctWon = false;
    rctPower = 52;
    rctStableSec = 0;
    setReactorRods(50);
    document.getElementById('reactorVictoryBox').classList.add('hidden');
    document.getElementById('reactorFeed').textContent = 'Reactor activo: mantén la potencia entre 40% y 72% durante 7 segundos.';
    App.audio.playSound('pulse');
  }

  function triggerScram() {
    rctRunning = false;
    rctPower = 8;
    rctStableSec = 0;
    setReactorRods(0);
    App.audio.playSound('alert');
    document.getElementById('reactorFeed').textContent = '¡SCRAM ejecutado! La barra ZIP apagó la reacción en cadena.';
    drawReactor();
  }

  function drawReactor() {
    const c = document.getElementById('reactorCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, rctW, rctH);

    // Zona verde (40%..72%)
    const zX = rctW * 0.40;
    const zW = rctW * 0.32;
    ctx.fillStyle = 'rgba(16,185,129,0.16)';
    ctx.fillRect(zX, 18, zW, rctH - 36);
    ctx.strokeStyle = 'rgba(16,185,129,0.5)';
    ctx.strokeRect(zX, 18, zW, rctH - 36);

    // Barra de potencia
    const pW = (rctPower / 100) * (rctW - 40);
    ctx.fillStyle = rctPower > 78 ? '#FF4D6D' : (rctPower >= 40 && rctPower <= 72 ? '#10B981' : '#FF9F1C');
    ctx.fillRect(20, rctH / 2 - 18, Math.max(4, pW), 36);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText('ZONA ESTABLE (40% - 72%)', zX + 8, 34);
  }

  App.blog.registerLab(3, {
    onEnter() {
      resizeFissionMiniCanvas();
      resizeReactorCanvas();
      drawReactor();
    },
    resize() {
      resizeFissionMiniCanvas();
      resizeReactorCanvas();
    },
    tick() {
      const fc = document.getElementById('fissionMiniCanvas');
      if (fc) {
        const ctx = fc.getContext('2d');
        ctx.clearRect(0, 0, fisW, fisH);
        if (miniCadmium) {
          ctx.fillStyle = 'rgba(255,159,28,0.28)';
          ctx.fillRect(fisW * 0.48, 0, 14, fisH);
        }
        const next = [];
        miniNeutrons.forEach(n => {
          n.x += n.vx;
          n.y += n.vy;
          if (miniCadmium && Math.abs(n.x - fisW * 0.48) < 10) return;
          if (n.x > 0 && n.x < fisW && n.y > 0 && n.y < fisH) {
            next.push(n);
            if (Math.random() < 0.025 && next.length < 28) {
              next.push({ x: n.x, y: n.y, vx: 2.8 + Math.random() * 1.5, vy: (Math.random() - 0.5) * 3 });
            }
          }
        });
        miniNeutrons = next;
        document.getElementById('miniNeutronCount').textContent = String(miniNeutrons.length);
        ctx.fillStyle = '#00F0B5';
        miniNeutrons.forEach(n => {
          ctx.beginPath();
          ctx.arc(n.x, n.y, 3.5, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      if (rctRunning && !rctWon) {
        const drift = ((rctRods - 50) * 0.045) + (Math.sin(performance.now() * 0.0025) * 0.16);
        rctPower = Math.max(2, Math.min(100, rctPower + drift));
        document.getElementById('reactorPowerVal').textContent = Math.round(rctPower) + '%';

        if (rctPower >= 40 && rctPower <= 72) {
          rctStableSec += 0.016;
          if (Math.random() < 0.08) App.audio.playSound('geiger');
          if (rctStableSec >= 7.0) {
            rctWon = true;
            rctRunning = false;
            rctStableSec = 7.0;
            document.getElementById('reactorFeed').textContent = '¡Reacción crítica sostenida con éxito!';
            document.getElementById('reactorVictoryBox').classList.remove('hidden');
            App.audio.playSound('victory');
            App.blog.markDayCompleted(3);
          }
        } else if (rctPower >= 96) {
          triggerScram();
          document.getElementById('reactorFeed').textContent = '¡Sobrecarga! El corte automático ZIP detuvo el reactor. Intenta de nuevo.';
        }
        document.getElementById('reactorTimerVal').textContent = `${rctStableSec.toFixed(1)} / 7.0s`;
      }

      drawReactor();
    },
    onKeyDown(e) {
      const k = e.key.toLowerCase();
      if (k === 'n' && !e.repeat) fireMiniNeutron();
      else if (e.key === 'ArrowUp') { e.preventDefault(); setReactorRods(rctRods + 5); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setReactorRods(rctRods - 5); }
    }
  });

  window.fireMiniNeutron = fireMiniNeutron;
  window.toggleMiniCadmium = toggleMiniCadmium;
  window.setReactorRods = setReactorRods;
  window.startReactorGame = startReactorGame;
  window.triggerScram = triggerScram;
})(window.Cronicas = window.Cronicas || {});
