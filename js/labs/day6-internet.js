/* =========================================================================
   DÍA 06: INTERNET / ARPANET (PAQUETES + ENRUTAMIENTO UCLA -> MIT)
   ========================================================================= */

(function (App) {
  const ARP_NODES = [
    { id: 0, name: 'UCLA', x: 0.10, y: 0.50, next: [1, 2] },
    { id: 1, name: 'SRI',  x: 0.34, y: 0.25, next: [3, 4] },
    { id: 2, name: 'UCSB', x: 0.34, y: 0.75, next: [4, 5] },
    { id: 3, name: 'UTAH', x: 0.62, y: 0.22, next: [6] },
    { id: 4, name: 'RAND', x: 0.62, y: 0.50, next: [6] },
    { id: 5, name: 'BBN',  x: 0.62, y: 0.78, next: [6] },
    { id: 6, name: 'MIT',  x: 0.90, y: 0.50, next: [] }
  ];

  let arpW = 400;
  let arpH = 224;
  let arpCur = 0;
  let arpDelivered = 0;
  let arpHealth = 100;
  let arpDown = 4;

  function triggerPacketLab() {
    const words = ['[1/4] RED', '[2/4] GLOBAL', '[3/4] SIEMPRE', '[4/4] VIVA'];
    const stream = document.getElementById('packetStreamView');
    const reas = document.getElementById('packetReassembled');
    if (stream) {
      stream.innerHTML = words
        .map(w => `<span class="px-2.5 py-1 rounded bg-lab-cyan/15 border border-lab-cyan/40 text-lab-cyan">${w}</span>`)
        .join('');
    }
    if (reas) reas.textContent = '✓ RED GLOBAL SIEMPRE VIVA';
    App.audio.playSound('pulse');
  }

  function resizeArpanetCanvas() {
    const c = document.getElementById('arpanetCanvas');
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    arpW = Math.max(220, Math.floor(r.width));
    arpH = Math.max(160, Math.floor(r.height));
    c.width = Math.floor(arpW * dpr);
    c.height = Math.floor(arpH * dpr);
    c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function updateNetUI() {
    document.getElementById('netNodeVal').textContent = ARP_NODES[arpCur].name;
    document.getElementById('netDeliveredVal').textContent = `${arpDelivered} / 3`;
    document.getElementById('netHealthVal').textContent = arpHealth + '%';
  }

  function resetArpanetGame() {
    arpCur = 0;
    arpDelivered = 0;
    arpHealth = 100;
    arpDown = 4;
    document.getElementById('netVictoryBox').classList.add('hidden');
    document.getElementById('netFeed').textContent = 'Haz clic en un nodo vecino activo (cian) para avanzar hacia MIT.';
    updateNetUI();
    drawArpanet();
    App.audio.playSound('click');
  }

  function handleArpanetClick(e) {
    if (arpDelivered >= 3) return;
    const c = document.getElementById('arpanetCanvas');
    const rect = c.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const allowed = ARP_NODES[arpCur].next;

    for (const id of allowed) {
      const n = ARP_NODES[id];
      if (Math.hypot(mx - n.x * arpW, my - n.y * arpH) <= 26) {
        if (id === arpDown) {
          arpHealth = Math.max(20, arpHealth - 20);
          App.audio.playSound('alert');
          document.getElementById('netFeed').textContent = `Nodo ${n.name} caído. Elige una ruta alternativa en cian.`;
        } else {
          arpCur = id;
          App.audio.playSound('pulse');
          if (arpCur === 6) {
            arpDelivered++;
            arpCur = 0;
            arpDown = [1, 3, 5][arpDelivered % 3];
            if (arpDelivered >= 3) {
              document.getElementById('netFeed').textContent = '¡3 paquetes entregados en MIT pese a los cortes!';
              document.getElementById('netVictoryBox').classList.remove('hidden');
              App.audio.playSound('victory');
              App.blog.markDayCompleted(6);
            } else {
              document.getElementById('netFeed').textContent =
                `¡Paquete ${arpDelivered}/3 entregado! Nuevo nodo caído: ${ARP_NODES[arpDown].name}.`;
            }
          }
        }
        updateNetUI();
        drawArpanet();
        return;
      }
    }
  }

  function drawArpanet() {
    const c = document.getElementById('arpanetCanvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, arpW, arpH);

    // Enlaces
    ctx.strokeStyle = 'rgba(148,163,184,0.25)';
    ctx.lineWidth = 2;
    ARP_NODES.forEach(n => {
      n.next.forEach(tId => {
        const t = ARP_NODES[tId];
        ctx.beginPath();
        ctx.moveTo(n.x * arpW, n.y * arpH);
        ctx.lineTo(t.x * arpW, t.y * arpH);
        ctx.stroke();
      });
    });

    const allowed = ARP_NODES[arpCur].next;
    ARP_NODES.forEach(n => {
      const x = n.x * arpW;
      const y = n.y * arpH;
      const isCur = n.id === arpCur;
      const isDown = n.id === arpDown;
      const isValidNext = allowed.includes(n.id) && !isDown;

      ctx.fillStyle = isDown ? '#FF4D6D' : isCur ? '#FF9F1C' : isValidNext ? '#00F0B5' : (n.id === 6 ? '#10B981' : '#334155');
      ctx.beginPath();
      ctx.arc(x, y, isCur || isValidNext ? 15 : 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#080B10';
      ctx.font = '700 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.name, x, y);
    });
  }

  App.blog.registerLab(6, {
    init() {
      const ac = document.getElementById('arpanetCanvas');
      if (ac) ac.addEventListener('click', handleArpanetClick);
      updateNetUI();
    },
    onEnter() {
      resizeArpanetCanvas();
      drawArpanet();
    },
    resize() {
      resizeArpanetCanvas();
      drawArpanet();
    },
    onKeyDown(e) {
      if (e.key.toLowerCase() === 'p' && !e.repeat) triggerPacketLab();
    }
  });

  window.triggerPacketLab = triggerPacketLab;
  window.resetArpanetGame = resetArpanetGame;
})(window.Cronicas = window.Cronicas || {});
