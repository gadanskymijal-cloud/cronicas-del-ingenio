/* =========================================================================
   CANVAS DE FONDO ANIMADO (ONDAS + RED DE NODOS)
   ========================================================================= */

(function (App) {
  const state = { w: 0, h: 0, t: 0, nodes: [] };

  function resize() {
    const c = document.getElementById('bgCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    state.w = window.innerWidth;
    state.h = window.innerHeight;
    c.width = Math.floor(state.w * dpr);
    c.height = Math.floor(state.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    state.nodes = [];
    const count = Math.min(24, Math.floor((state.w * state.h) / 52000) + 10);
    for (let i = 0; i < count; i++) {
      state.nodes.push({
        x: Math.random() * state.w,
        y: Math.random() * state.h,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        r: 1.4 + Math.random() * 1.4
      });
    }
  }

  function tick() {
    const c = document.getElementById('bgCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, state.w, state.h);
    state.t += 0.014;

    const waves = [
      { y: state.h * 0.24, amp: 24, freq: 0.0045, spd: 1.0, color: 'rgba(0, 240, 181, 0.09)' },
      { y: state.h * 0.55, amp: 18, freq: 0.006, spd: -0.75, color: 'rgba(255, 159, 28, 0.06)' },
      { y: state.h * 0.82, amp: 16, freq: 0.005, spd: 1.15, color: 'rgba(0, 240, 181, 0.05)' }
    ];

    waves.forEach(wv => {
      ctx.beginPath();
      ctx.strokeStyle = wv.color;
      ctx.lineWidth = 1.2;
      for (let x = 0; x <= state.w; x += 14) {
        const y = wv.y + Math.sin(x * wv.freq + state.t * wv.spd) * wv.amp;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    const pts = state.nodes;
    for (let i = 0; i < pts.length; i++) {
      const n = pts[i];
      n.x += n.vx;
      n.y += n.vy;
      if (n.x < 0 || n.x > state.w) n.vx *= -1;
      if (n.y < 0 || n.y > state.h) n.vy *= -1;

      ctx.fillStyle = 'rgba(0, 240, 181, 0.24)';
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fill();

      for (let j = i + 1; j < pts.length; j++) {
        const m = pts[j];
        const dist = Math.hypot(n.x - m.x, n.y - m.y);
        if (dist < 130) {
          ctx.strokeStyle = `rgba(0, 240, 181, ${(1 - dist / 130) * 0.08})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(n.x, n.y);
          ctx.lineTo(m.x, m.y);
          ctx.stroke();
        }
      }
    }
  }

  App.background = { resize, tick };
})(window.Cronicas = window.Cronicas || {});
