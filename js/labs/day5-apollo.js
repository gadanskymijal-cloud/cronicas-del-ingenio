/* =========================================================================
   DÍA 05: MISIÓN APOLO 11 (DSKY + DESCENSO DEL MÓDULO ÁGUILA 45m)
   ========================================================================= */

(function (App) {
  let apW = 400;
  let apH = 208;
  let apRunning = false;
  let apAlt = 45;
  let apVel = 6;
  let apFuel = 100;
  let apThrustHeld = false;
  let apAlarmActive = false;
  let apAlarmShown = false;

  function runDskyCmd(cmd) {
    App.audio.playSound('pulse');
    const el = document.getElementById('dskyOutput');
    if (!el) return;
    if (cmd === 'V16 N68') {
      el.textContent = 'V16 N68 → ALT: 00045 M · VEL: -06.0 M/S · OK';
    } else {
      el.textContent = 'V37 N64 → PROGRAMA DE APROXIMACIÓN ACTIVO';
    }
  }

  function resizeApolloCanvas() {
    const c = document.getElementById('apolloCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    apW = Math.max(200, Math.floor(r.width));
    apH = Math.max(150, Math.floor(r.height));
    c.width = Math.floor(apW * dpr);
    c.height = Math.floor(apH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function startApolloGame() {
    apRunning = true;
    apAlt = 45;
    apVel = 6;
    apFuel = 100;
    apThrustHeld = false;
    apAlarmActive = false;
    apAlarmShown = false;
    document.getElementById('apAlarmBanner').classList.add('hidden');
    document.getElementById('apVictoryBox').classList.add('hidden');
    document.getElementById('apFeed').textContent = 'Descenso iniciado. Frena con suavidad para tocar la Luna a menos de 16 m/s.';
    App.audio.playSound('pulse');
    drawApollo();
  }

  function resolveAlarm1202() {
    apAlarmActive = false;
    document.getElementById('apAlarmBanner').classList.add('hidden');
    document.getElementById('apFeed').textContent = '✓ Alarma 1202 despejada por el software de prioridades. ¡Completa el alunizaje!';
    App.audio.playSound('lock');
  }

  function drawApollo() {
    const c = document.getElementById('apolloCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, apW, apH);

    // Superficie lunar
    const groundY = apH - 26;
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, groundY, apW, 26);
    ctx.strokeStyle = '#00F0B5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(apW / 2 - 42, groundY);
    ctx.lineTo(apW / 2 + 42, groundY);
    ctx.stroke();

    // Módulo lunar Águila
    const y = 22 + (1 - apAlt / 45) * (groundY - 46);
    const x = apW / 2;
    ctx.fillStyle = '#FF9F1C';
    ctx.fillRect(x - 14, y - 10, 28, 16);
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(x, y - 12, 9, 0, Math.PI * 2);
    ctx.fill();

    // Fuego del motor
    if (apThrustHeld && apFuel > 0 && !apAlarmActive) {
      ctx.fillStyle = '#00F0B5';
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 6);
      ctx.lineTo(x + 8, y + 6);
      ctx.lineTo(x, y + 24 + Math.random() * 8);
      ctx.closePath();
      ctx.fill();
    }
  }

  App.blog.registerLab(5, {
    init() {
      const thrustBtn = document.getElementById('btnApolloThrust');
      if (thrustBtn) {
        const on = (e) => { e.preventDefault(); apThrustHeld = true; };
        const off = () => { apThrustHeld = false; };
        thrustBtn.addEventListener('pointerdown', on);
        thrustBtn.addEventListener('pointerup', off);
        thrustBtn.addEventListener('pointerleave', off);
        thrustBtn.addEventListener('pointercancel', off);
      }
    },
    onEnter() {
      resizeApolloCanvas();
      drawApollo();
    },
    onLeave() {
      apThrustHeld = false;
    },
    resize() {
      resizeApolloCanvas();
      drawApollo();
    },
    tick() {
      if (!apRunning) return;
      const dt = 0.016;

      if (!apAlarmShown && apAlt <= 26) {
        apAlarmShown = true;
        apAlarmActive = true;
        document.getElementById('apAlarmBanner').classList.remove('hidden');
        App.audio.playSound('alert');
      }

      const thrust = (apThrustHeld && apFuel > 0 && !apAlarmActive) ? 11.5 : 0;
      if (thrust > 0) apFuel = Math.max(0, apFuel - 14 * dt);
      apVel = Math.max(1, apVel + (4.2 - thrust) * dt);
      apAlt = Math.max(0, apAlt - apVel * dt * 0.65);

      document.getElementById('apAltVal').textContent = Math.round(apAlt) + ' m';
      document.getElementById('apVelVal').textContent = apVel.toFixed(1) + ' m/s';
      document.getElementById('apFuelVal').textContent = Math.round(apFuel) + '%';

      const pct = Math.min(100, (apVel / 22) * 100);
      const bar = document.getElementById('apSpeedBar');
      bar.style.width = pct + '%';
      bar.className = apVel < 16
        ? 'h-full bg-lab-emerald transition-all duration-75'
        : 'h-full bg-lab-danger transition-all duration-75';

      if (apAlt <= 0) {
        apRunning = false;
        if (apVel < 16 && !apAlarmActive) {
          document.getElementById('apFeed').textContent = `¡Alunizaje perfecto a ${apVel.toFixed(1)} m/s!`;
          document.getElementById('apVictoryBox').classList.remove('hidden');
          App.audio.playSound('victory');
          App.blog.markDayCompleted(5);
        } else {
          document.getElementById('apFeed').textContent = apAlarmActive
            ? 'Impacto: faltó despejar la Alarma 1202 antes de tocar suelo. Intenta de nuevo.'
            : `Descenso demasiado rápido (${apVel.toFixed(1)} m/s). Frena un poco más y reintenta.`;
          App.audio.playSound('alert');
        }
      }
      drawApollo();
    },
    onKeyDown(e) {
      if (e.key.toLowerCase() === 'w' || e.key === ' ') {
        e.preventDefault();
        apThrustHeld = true;
      }
    },
    onKeyUp(e) {
      if (e.key.toLowerCase() === 'w' || e.key === ' ') {
        apThrustHeld = false;
      }
    }
  });

  window.runDskyCmd = runDskyCmd;
  window.startApolloGame = startApolloGame;
  window.resolveAlarm1202 = resolveAlarm1202;
})(window.Cronicas = window.Cronicas || {});
