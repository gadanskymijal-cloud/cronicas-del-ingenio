/* =========================================================================
   DÍA 02: EL RADAR (PULSO DE ECO + PPI 360° CON 2 ESCUADRONES)
   ========================================================================= */

(function (App) {
  let pulseMiniW = 400;
  let pulseMiniH = 96;
  const pulseAnim = { active: false, x: 0, dir: 1, targetKm: 74 };

  let rSize = 320;
  let radarSweep = 0;
  let radarPlaying = false;
  let radarLocked = 0;
  let radarEnemies = [];
  const radarStorms = [
    { a: 60, d: 0.58 },
    { a: 235, d: 0.52 }
  ];

  function resizePulseMiniCanvas() {
    const c = document.getElementById('pulseMiniCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    pulseMiniW = Math.max(200, Math.floor(r.width));
    pulseMiniH = Math.max(80, Math.floor(r.height));
    c.width = Math.floor(pulseMiniW * dpr);
    c.height = Math.floor(pulseMiniH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function triggerPulseLab() {
    if (pulseAnim.active) return;
    pulseAnim.targetKm = Math.floor(28 + Math.random() * 82);
    pulseAnim.x = 34;
    pulseAnim.dir = 1;
    pulseAnim.active = true;
    App.audio.playSound('pulse');
  }

  function drawPulseMini() {
    const c = document.getElementById('pulseMiniCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, pulseMiniW, pulseMiniH);

    const midY = pulseMiniH / 2;
    const targetX = 34 + (pulseAnim.targetKm / 120) * (pulseMiniW - 70);

    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.beginPath();
    ctx.moveTo(28, midY);
    ctx.lineTo(pulseMiniW - 20, midY);
    ctx.stroke();

    // Antena
    ctx.fillStyle = '#00F0B5';
    ctx.fillRect(14, midY - 14, 16, 28);

    // Avión
    ctx.fillStyle = '#FF9F1C';
    ctx.beginPath();
    ctx.arc(targetX, midY, 8, 0, Math.PI * 2);
    ctx.fill();

    if (pulseAnim.active) {
      pulseAnim.x += pulseAnim.dir * 6.5;
      if (pulseAnim.dir === 1 && pulseAnim.x >= targetX) {
        pulseAnim.dir = -1;
        App.audio.playSound('ping');
      } else if (pulseAnim.dir === -1 && pulseAnim.x <= 34) {
        pulseAnim.active = false;
        document.getElementById('pulseTimeVal').textContent = Math.round(pulseAnim.targetKm * 6.67) + ' µs';
        document.getElementById('pulseDistVal').textContent = pulseAnim.targetKm + ' km';
      }
      ctx.strokeStyle = pulseAnim.dir === 1 ? '#00F0B5' : '#FF9F1C';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pulseAnim.x, midY, 12, -0.8, 0.8);
      ctx.stroke();
    }
  }

  function resizeRadarCanvas() {
    const c = document.getElementById('radarCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    rSize = Math.max(200, Math.floor(r.width));
    c.width = Math.floor(rSize * dpr);
    c.height = Math.floor(rSize * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function startRadarGame() {
    radarPlaying = true;
    radarLocked = 0;
    radarEnemies = [
      { a: 125, d: 0.86, spd: 0.022, locked: false },
      { a: 310, d: 0.82, spd: 0.020, locked: false }
    ];
    document.getElementById('radarVictoryBox').classList.add('hidden');
    document.getElementById('radarLockedVal').textContent = '0 / 2';
    document.getElementById('radarStateVal').textContent = 'ACTIVO';
    document.getElementById('radarFeed').textContent = 'Haz clic sobre los 2 puntos rojos hostiles antes de que lleguen a Londres.';
    App.audio.playSound('pulse');
  }

  function handleRadarClick(e) {
    if (!radarPlaying) {
      startRadarGame();
      return;
    }
    const c = document.getElementById('radarCanvas');
    const rect = c.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const cx = rSize / 2;
    const cy = rSize / 2;
    const maxR = (rSize / 2) - 14;

    for (const en of radarEnemies) {
      if (en.locked) continue;
      const rad = (en.a - 90) * Math.PI / 180;
      const ex = cx + Math.cos(rad) * (en.d * maxR);
      const ey = cy + Math.sin(rad) * (en.d * maxR);
      if (Math.hypot(mx - ex, my - ey) <= 28) {
        en.locked = true;
        radarLocked++;
        App.audio.playSound('lock');
        document.getElementById('radarLockedVal').textContent = `${radarLocked} / 2`;
        if (radarLocked >= 2) {
          radarPlaying = false;
          document.getElementById('radarStateVal').textContent = 'SEGURO';
          document.getElementById('radarFeed').textContent = '¡Cielo despejado! Los 2 escuadrones fueron interceptados.';
          document.getElementById('radarVictoryBox').classList.remove('hidden');
          App.audio.playSound('victory');
          App.blog.markDayCompleted(2);
        } else {
          document.getElementById('radarFeed').textContent = '¡Objetivo fijado! Falta 1 escuadrón rojo.';
        }
        return;
      }
    }

    App.audio.playSound('alert');
    document.getElementById('radarFeed').textContent = 'Fallo: apunta directamente sobre un punto rojo hostil.';
  }

  function drawRadar() {
    const c = document.getElementById('radarCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const cx = rSize / 2;
    const cy = rSize / 2;
    const maxR = (rSize / 2) - 14;
    ctx.clearRect(0, 0, rSize, rSize);

    ctx.fillStyle = '#040A0D';
    ctx.beginPath();
    ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0,240,181,0.18)';
    ctx.lineWidth = 1;
    [0.33, 0.66, 1].forEach(k => {
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * k, 0, Math.PI * 2);
      ctx.stroke();
    });

    // Barrido
    const sRad = (radarSweep - 90) * Math.PI / 180;
    ctx.strokeStyle = '#00F0B5';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sRad) * maxR, cy + Math.sin(sRad) * maxR);
    ctx.stroke();

    // Tormentas ámbar
    radarStorms.forEach(s => {
      const rad = (s.a - 90) * Math.PI / 180;
      ctx.fillStyle = 'rgba(255,159,28,0.22)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(rad) * (s.d * maxR), cy + Math.sin(rad) * (s.d * maxR), 18, 0, Math.PI * 2);
      ctx.fill();
    });

    // Enemigos rojos
    radarEnemies.forEach(en => {
      if (en.locked) return;
      const rad = (en.a - 90) * Math.PI / 180;
      const ex = cx + Math.cos(rad) * (en.d * maxR);
      const ey = cy + Math.sin(rad) * (en.d * maxR);
      ctx.fillStyle = 'rgba(255,77,109,0.28)';
      ctx.beginPath();
      ctx.arc(ex, ey, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FF4D6D';
      ctx.beginPath();
      ctx.arc(ex, ey, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = '#00F0B5';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  App.blog.registerLab(2, {
    init() {
      const rc = document.getElementById('radarCanvas');
      if (rc) rc.addEventListener('click', handleRadarClick);
    },
    onEnter() {
      resizePulseMiniCanvas();
      drawPulseMini();
      resizeRadarCanvas();
      drawRadar();
    },
    resize() {
      resizePulseMiniCanvas();
      resizeRadarCanvas();
    },
    tick() {
      drawPulseMini();
      radarSweep = (radarSweep + 1.8) % 360;
      if (radarPlaying) {
        radarEnemies.forEach(en => {
          if (!en.locked) {
            en.d -= en.spd * 0.016;
            if (en.d <= 0.1) en.d = 0.88;
          }
        });
      }
      drawRadar();
    },
    onKeyDown(e) {
      if (e.key.toLowerCase() === 'p' && !e.repeat) triggerPulseLab();
    }
  });

  window.triggerPulseLab = triggerPulseLab;
  window.startRadarGame = startRadarGame;
})(window.Cronicas = window.Cronicas || {});
