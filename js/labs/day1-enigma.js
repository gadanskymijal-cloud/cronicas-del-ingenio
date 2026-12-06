/* =========================================================================
   DÍA 01: LA MÁQUINA ENIGMA (TECLA A, CRIB, CONSOLA RÁPIDA 0..6)
   ========================================================================= */

(function (App) {
  const MINI_SEQ = ['X', 'Q', 'M', 'K', 'R', 'V', 'Z', 'D'];
  let miniStep = 0;
  const miniHist = [];

  const CRIB_TAPE = 'KLAQREVXRATMLATZJ';
  const CRIB_WORD = 'ALERTA';
  let cribPos = 0;

  const TARGET_ROTORS = [5, 2, 4];
  const rotors = [0, 0, 0];
  let enigmaSolved = false;

  function triggerKeyA() {
    App.audio.playSound('click');
    const out = MINI_SEQ[miniStep % MINI_SEQ.length];
    miniStep++;

    const btn = document.getElementById('btnPressA');
    if (btn) {
      btn.classList.add('is-pressed');
      setTimeout(() => btn.classList.remove('is-pressed'), 110);
    }

    const rEl = document.getElementById('miniRotorVal');
    const oEl = document.getElementById('miniOutputLetter');
    if (rEl) rEl.textContent = String((miniStep % 26) + 1).padStart(2, '0');
    if (oEl) oEl.textContent = out;

    miniHist.push(`A→${out}`);
    if (miniHist.length > 6) miniHist.shift();

    const hEl = document.getElementById('keyAHistory');
    if (hEl) {
      hEl.innerHTML = miniHist
        .map(i => `<span class="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-lab-cyan">${i}</span>`)
        .join('');
    }
  }

  function renderCrib() {
    const topRow = document.getElementById('cribCipherRow');
    const botRow = document.getElementById('cribWordRow');
    if (!topRow || !botRow) return;

    topRow.innerHTML = '';
    botRow.innerHTML = '';

    const collisions = new Set();
    for (let i = 0; i < CRIB_WORD.length; i++) {
      if (CRIB_TAPE[cribPos + i] === CRIB_WORD[i]) collisions.add(cribPos + i);
    }
    const valid = collisions.size === 0;

    for (let i = 0; i < CRIB_TAPE.length; i++) {
      const inWin = i >= cribPos && i < cribPos + CRIB_WORD.length;
      const isCol = collisions.has(i);

      const cDiv = document.createElement('div');
      cDiv.textContent = CRIB_TAPE[i];
      cDiv.className = 'h-9 rounded flex items-center justify-center font-mono text-xs font-bold border ' +
        (isCol ? 'bg-lab-danger/20 border-lab-danger text-lab-danger' :
         inWin && valid ? 'bg-lab-cyan/20 border-lab-cyan text-lab-cyan' :
         inWin ? 'bg-slate-800 border-slate-600 text-white' : 'bg-slate-900/70 border-slate-800 text-slate-500');
      topRow.appendChild(cDiv);

      const wDiv = document.createElement('div');
      if (inWin) {
        wDiv.textContent = CRIB_WORD[i - cribPos];
        wDiv.className = 'h-9 rounded flex items-center justify-center font-mono text-xs font-bold border ' +
          (isCol ? 'bg-lab-danger/25 border-lab-danger text-lab-danger' :
           valid ? 'bg-lab-cyan/25 border-lab-cyan text-lab-cyan' : 'bg-lab-amber/15 border-lab-amber/50 text-lab-amber');
      } else {
        wDiv.className = 'h-9';
      }
      botRow.appendChild(wDiv);
    }

    document.getElementById('cribPositionText').textContent =
      `POSICIÓN ${String(cribPos + 1).padStart(2, '0')} / ${CRIB_TAPE.length - CRIB_WORD.length + 1}`;
    document.getElementById('cribSlider').value = String(cribPos);

    const badge = document.getElementById('cribStatusBadge');
    badge.textContent = valid ? 'POSICIÓN VÁLIDA (SIN COLISIONES)' : 'COLISIÓN IMPOSIBLE';
    badge.className = valid
      ? 'px-3 py-1 rounded-full font-mono text-xs font-semibold bg-lab-cyan/15 text-lab-cyan border border-lab-cyan/50 glow-cyan'
      : 'px-3 py-1 rounded-full font-mono text-xs font-semibold bg-lab-danger/15 text-lab-danger border border-lab-danger/40';
  }

  function setCribPosition(pos) {
    const max = CRIB_TAPE.length - CRIB_WORD.length;
    const next = Math.max(0, Math.min(max, pos));
    if (next !== cribPos) {
      cribPos = next;
      renderCrib();
      const hasCol = CRIB_WORD.split('').some((ch, i) => CRIB_TAPE[cribPos + i] === ch);
      App.audio.playSound(hasCol ? 'alert' : 'pulse');
    }
  }

  function shiftCrib(delta) {
    setCribPosition(cribPos + delta);
  }

  function changeRotor(idx, delta) {
    rotors[idx] = (rotors[idx] + delta + 7) % 7;
    const el = document.getElementById('rotorVal' + idx);
    if (el) {
      el.textContent = rotors[idx];
      el.classList.remove('rotor-pop');
      void el.offsetWidth;
      el.classList.add('rotor-pop');
    }
    App.audio.playSound('click');
    updateEnigmaConsole();
  }

  function updateEnigmaConsole() {
    let diff = 0;
    for (let i = 0; i < 3; i++) {
      const d = Math.abs(rotors[i] - TARGET_ROTORS[i]);
      diff += d;
      const led = document.getElementById('rotorLed' + i);
      if (led) {
        led.className = d === 0 ? 'w-2.5 h-2.5 rounded-full bg-lab-emerald glow-cyan' :
                        d === 1 ? 'w-2.5 h-2.5 rounded-full bg-lab-amber' : 'w-2.5 h-2.5 rounded-full bg-slate-600';
      }
    }

    const solvedNow = diff === 0;
    const pct = solvedNow ? 100 : Math.max(15, Math.min(92, Math.round((1 - diff / 14) * 100)));
    document.getElementById('syncPercent').textContent = pct + '%';
    document.getElementById('syncBar').style.width = pct + '%';

    const outEl = document.getElementById('decodedOutput');
    const badge = document.getElementById('consoleStatusBadge');
    const dot = document.getElementById('consoleStatusDot');

    if (solvedNow) {
      outEl.textContent = 'ALERTA NORTE';
      outEl.className = 'font-mono text-xl sm:text-2xl font-bold tracking-[0.24em] text-lab-cyan text-glow-cyan bg-lab-cyan/10 border border-lab-cyan/60 rounded-xl py-3.5 px-3';
      badge.textContent = '¡DESCIFRADO!';
      badge.className = 'px-3 py-1 rounded-full font-mono text-xs font-semibold bg-lab-cyan/20 text-lab-cyan border border-lab-cyan/50';
      dot.className = 'w-2.5 h-2.5 rounded-full bg-lab-cyan glow-cyan';
      if (!enigmaSolved) {
        enigmaSolved = true;
        App.audio.playSound('victory');
        document.getElementById('declassifiedBox').classList.remove('hidden');
        App.blog.markDayCompleted(1);
      }
    } else {
      const cipher = 'FQYGVF SZXAJ';
      let out = '';
      for (let i = 0; i < cipher.length; i++) {
        if (cipher[i] === ' ') out += ' ';
        else out += String.fromCharCode(65 + ((cipher.charCodeAt(i) - 65 + rotors[0] * 3 + rotors[1] * 5 + rotors[2] * 7 + i) % 26));
      }
      outEl.textContent = out;
      outEl.className = 'font-mono text-xl sm:text-2xl font-bold tracking-[0.24em] text-slate-200 bg-slate-950 border border-slate-800 rounded-xl py-3.5 px-3';
      badge.textContent = diff <= 2 ? 'SEÑAL CERCA' : 'ENCRIPTADO';
      badge.className = 'px-3 py-1 rounded-full font-mono text-xs font-semibold bg-lab-amber/15 text-lab-amber border border-lab-amber/30';
      dot.className = 'w-2.5 h-2.5 rounded-full bg-lab-amber';
    }
  }

  function toggleEnigmaHint() {
    document.getElementById('enigmaHintBox').classList.toggle('hidden');
    App.audio.playSound('pulse');
  }

  function resetEnigmaConsole() {
    enigmaSolved = false;
    for (let i = 0; i < 3; i++) {
      rotors[i] = 0;
      document.getElementById('rotorVal' + i).textContent = '0';
    }
    document.getElementById('declassifiedBox').classList.add('hidden');
    updateEnigmaConsole();
  }

  App.blog.registerLab(1, {
    init() {
      renderCrib();
      updateEnigmaConsole();
    },
    onKeyDown(e) {
      if (e.key.toLowerCase() === 'a' && !e.repeat) triggerKeyA();
    }
  });

  window.triggerKeyA = triggerKeyA;
  window.setCribPosition = setCribPosition;
  window.shiftCrib = shiftCrib;
  window.changeRotor = changeRotor;
  window.toggleEnigmaHint = toggleEnigmaHint;
  window.resetEnigmaConsole = resetEnigmaConsole;
})(window.Cronicas = window.Cronicas || {});
