/* =========================================================================
   MOTOR DEL BLOG (ROUTING, CATÁLOGO, PROGRESO, REACCIONES Y COMPARTIR)
   ========================================================================= */

(function (App) {
  const STORAGE_KEY = 'cronicas_ingenio_progress_v2';

  let activeDay = 0;
  let activeCategory = 'Todas';
  let completedDays = new Set();
  let articleReactions = {};
  let userReactionsByDay = {};

  App.labs = App.labs || {};

  function registerLab(day, labApi) {
    App.labs[day] = labApi;
  }

  function getActiveDay() {
    return activeDay;
  }

  function loadProgress() {
    completedDays = new Set();
    // Limpiar progreso antiguo de invitado en localStorage para que sin sesión no persista
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  }

  async function syncProgressForAuth() {
    const user = App.auth ? App.auth.getUser() : null;
    if (!user) {
      completedDays = new Set();
      updateNavStyles();
      renderHomeCatalog();
      return;
    }

    try {
      const res = await App.api.fetchProgress();
      if (App.auth && App.auth.getUser() && App.auth.getUser().id === user.id) {
        completedDays = new Set(
          (res.completedDays || []).filter(n => n >= 1 && n <= App.TOTAL_DAYS)
        );
        updateNavStyles();
        renderHomeCatalog();
      }
    } catch (e) {}
  }

  function markDayCompleted(day) {
    if (day < 1 || day > App.TOTAL_DAYS) return;
    const isNew = !completedDays.has(day);
    completedDays.add(day);

    // Solo persiste de forma permanente si hay sesión iniciada
    const user = App.auth ? App.auth.getUser() : null;
    if (user && App.api && typeof App.api.saveCompletedDay === 'function') {
      App.api.saveCompletedDay(day).catch(() => {});
    }

    if (isNew) {
      updateNavStyles();
      renderHomeCatalog();
    }
  }

  function buildNavButtons() {
    const desktopNav = document.getElementById('desktopNav');
    const mobileNav = document.getElementById('mobileNav');
    if (desktopNav) {
      desktopNav.innerHTML = '';
      for (let d = 0; d <= App.TOTAL_DAYS; d++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'nav-d' + d;
        btn.addEventListener('click', () => switchDay(d));
        desktopNav.appendChild(btn);
      }
    }
    if (mobileNav) {
      mobileNav.innerHTML = '';
      for (let d = 0; d <= App.TOTAL_DAYS; d++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'mnav-d' + d;
        btn.addEventListener('click', () => switchDay(d));
        mobileNav.appendChild(btn);
      }
    }
  }

  function buildCategoryPills() {
    const bar = document.getElementById('categoryFilterBar');
    if (!bar) return;
    bar.innerHTML = App.CATEGORIES.map(cat => {
      const label = cat === 'Todas' ? `Todas (${App.TOTAL_DAYS})` : cat;
      return `<button type="button" data-cat="${cat}" onclick="setCategoryFilter('${cat}')" class="cat-pill px-3 py-1.5 rounded-lg font-mono text-xs cursor-pointer">${label}</button>`;
    }).join('');
    updateCategoryPillStyles();
  }

  function updateCategoryPillStyles() {
    document.querySelectorAll('.cat-pill').forEach(btn => {
      const isAct = btn.getAttribute('data-cat') === activeCategory;
      btn.className = isAct
        ? 'cat-pill px-3 py-1.5 rounded-lg font-mono text-xs font-semibold bg-lab-cyan/15 text-lab-cyan border border-lab-cyan/40 cursor-pointer'
        : 'cat-pill px-3 py-1.5 rounded-lg font-mono text-xs text-slate-400 bg-slate-900/80 border border-slate-800 hover:border-slate-600 cursor-pointer';
    });
  }

  function setCategoryFilter(cat) {
    activeCategory = cat;
    updateCategoryPillStyles();
    renderHomeCatalog();
    App.audio.playSound('click');
  }

  function renderHomeCatalog() {
    const grid = document.getElementById('homeArticlesGrid');
    if (!grid) return;

    const q = (document.getElementById('blogSearchInput')?.value || '').trim().toLowerCase();
    const cards = [];

    for (let d = 1; d <= App.TOTAL_DAYS; d++) {
      const m = App.DAY_META[d];
      if (activeCategory !== 'Todas' && m.category !== activeCategory) continue;
      const hay = `${m.label} ${m.headline} ${m.summary} ${m.category} ${m.decade}`.toLowerCase();
      if (q && !hay.includes(q)) continue;

      const done = completedDays.has(d);
      const commentCount = App.comments ? App.comments.getCountForDay(d) : 0;
      cards.push(`
        <article onclick="switchDay(${d})" class="glass-panel hover:border-lab-cyan/50 rounded-2xl p-6 flex flex-col justify-between gap-4 transition cursor-pointer group">
          <div class="space-y-3">
            <div class="flex items-center justify-between gap-2 font-mono text-[11px]">
              <span class="px-2 py-0.5 rounded bg-lab-cyan/10 text-lab-cyan border border-lab-cyan/30 font-semibold">DÍA 0${d} · ${m.decade}</span>
              <span class="${done ? 'text-lab-emerald font-bold' : 'text-slate-500'}">${done ? '✓ COMPLETADO' : m.category}</span>
            </div>
            <h2 class="font-display font-bold text-xl text-white group-hover:text-lab-cyan transition-colors leading-snug">${m.headline}</h2>
            <p class="text-sm text-slate-400 leading-relaxed">${m.summary}</p>
          </div>
          <div class="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 font-mono text-[11px]">
            <div class="flex items-center gap-2.5 text-slate-500">
              <span>${m.readTime}</span>
              <span class="text-slate-400" title="Comentarios en esta crónica">💬 ${commentCount}</span>
            </div>
            <span class="text-lab-cyan font-bold group-hover:translate-x-1 transition-transform shrink-0">Leer artículo →</span>
          </div>
        </article>
      `);
    }

    grid.innerHTML = cards.length
      ? cards.join('')
      : '<div class="md:col-span-2 glass-panel rounded-2xl p-8 text-center font-mono text-sm text-slate-400">No encontramos artículos con esa búsqueda.</div>';
  }

  async function handleNewsletterSubmit(e) {
    e.preventDefault();
    const input = document.getElementById('newsletterEmail');
    const msg = document.getElementById('newsletterMsg');
    if (!input || !msg) return;
    const email = input.value.trim();
    if (!email) return;

    msg.classList.remove('hidden', 'text-lab-danger');
    msg.classList.add('text-slate-400');
    msg.textContent = 'Guardando correo...';

    try {
      const res = await App.api.subscribeEmail(email);
      input.value = '';
      msg.classList.remove('text-slate-400', 'text-lab-danger');
      msg.classList.add('text-lab-emerald');
      const suffix = res.storage === 'sqlite' ? ' (guardado en data/blog.db)' : ' (guardado localmente)';
      msg.textContent = res.alreadySubscribed
        ? `✓ ${res.email} ya estaba suscrito al blog${suffix}.`
        : `✓ ¡Listo! Guardamos ${res.email} para la Temporada 02${suffix}.`;
      App.audio.playSound('success');
    } catch (err) {
      msg.classList.remove('text-slate-400', 'text-lab-emerald');
      msg.classList.add('text-lab-danger');
      msg.textContent = `⚠ ${err.message || 'No se pudo guardar el correo.'}`;
      App.audio.playSound('alert');
    }
  }

  const REACTION_STYLES = {
    fire: {
      active: 'px-3 py-1.5 rounded-xl bg-lab-amber/20 border border-lab-amber text-white font-mono text-xs font-semibold transition cursor-pointer',
      idle: 'px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-lab-amber font-mono text-xs text-slate-200 transition cursor-pointer'
    },
    mind: {
      active: 'px-3 py-1.5 rounded-xl bg-lab-cyan/20 border border-lab-cyan text-white font-mono text-xs font-semibold glow-cyan transition cursor-pointer',
      idle: 'px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-lab-cyan font-mono text-xs text-slate-200 transition cursor-pointer'
    },
    idea: {
      active: 'px-3 py-1.5 rounded-xl bg-lab-emerald/20 border border-lab-emerald text-white font-mono text-xs font-semibold transition cursor-pointer',
      idle: 'px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-lab-emerald font-mono text-xs text-slate-200 transition cursor-pointer'
    }
  };

  function renderReactionCounts(r, userReaction = null) {
    ['fire', 'mind', 'idea'].forEach(k => {
      const el = document.getElementById('react-' + k);
      if (el) el.textContent = String((r && r[k]) || 0);
      const btn = document.getElementById('reactBtn-' + k);
      if (btn) {
        const isSelected = userReaction === k;
        btn.className = isSelected ? REACTION_STYLES[k].active : REACTION_STYLES[k].idle;
        btn.setAttribute('aria-pressed', String(isSelected));
      }
    });

    const hint = document.getElementById('reactionHint');
    if (hint) {
      const loggedIn = Boolean(App.auth && App.auth.getUser());
      if (!loggedIn) {
        hint.textContent = 'Inicia sesión para reaccionar (1 reacción por persona).';
        hint.className = 'block font-mono text-[11px] text-slate-500';
      } else if (userReaction) {
        hint.textContent = '✓ Tu reacción quedó guardada (puedes cambiarla o volver a pulsar para quitarla).';
        hint.className = 'block font-mono text-[11px] text-lab-emerald';
      } else {
        hint.textContent = 'Elige tu reacción para esta crónica (1 por persona).';
        hint.className = 'block font-mono text-[11px] text-slate-400';
      }
    }
  }

  async function syncReactionsForAuth() {
    if (activeDay < 1 || activeDay > App.TOTAL_DAYS) return;
    const day = activeDay;
    const reactRes = await App.api.fetchReactions(day);
    if (day === activeDay && reactRes && reactRes.reactions) {
      articleReactions[day] = reactRes.reactions;
      userReactionsByDay[day] = reactRes.userReaction || null;
      renderReactionCounts(reactRes.reactions, userReactionsByDay[day]);
    }
  }

  async function updateArticleExtras(day) {
    const metaBar = document.getElementById('articleMetaBar');
    const extras = document.getElementById('articleBlogExtras');
    const isArticle = day >= 1 && day <= App.TOTAL_DAYS;

    if (metaBar) metaBar.classList.toggle('hidden', !isArticle);
    if (extras) extras.classList.toggle('hidden', !isArticle);
    if (!isArticle) return;

    const m = App.DAY_META[day];
    document.getElementById('metaCategory').textContent = m.category;
    document.getElementById('metaDate').textContent = `Publicado · ${m.date}`;
    document.getElementById('metaReadTime').textContent = m.readTime;
    document.getElementById('articleSourcesList').innerHTML = m.sources.map(s => `<li>${s}</li>`).join('');

    // Bloque "En tu vida diaria hoy" (legado moderno de la tecnología)
    const todayIntroEl = document.getElementById('articleTodayIntro');
    const todayGridEl = document.getElementById('articleTodayGrid');
    if (todayIntroEl) todayIntroEl.textContent = m.todayIntro || '';
    if (todayGridEl) {
      todayGridEl.innerHTML = (m.todayImpact || []).map(item => `
        <div class="bg-[#06090E] border border-slate-800 rounded-xl p-4 space-y-2">
          <div class="flex items-center gap-2">
            <span class="text-lg" aria-hidden="true">${item.icon}</span>
            <h3 class="font-display font-bold text-sm text-lab-cyan">${item.title}</h3>
          </div>
          <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${item.desc}</p>
        </div>
      `).join('');
    }

    // Navegación entre capítulos (debajo de "¿Para qué sirve esto hoy en día?")
    const chapterNavEl = document.getElementById('articleChapterNav');
    if (chapterNavEl) {
      const prevBtn = day > 1
        ? `<button type="button" onclick="switchDay(${day - 1})" class="px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-mono text-xs font-semibold transition cursor-pointer">← ${App.DAY_META[day - 1].label}</button>`
        : '<span></span>';
      const nextBtn = day < App.TOTAL_DAYS
        ? `<button type="button" onclick="switchDay(${day + 1})" class="px-4 py-3 rounded-xl bg-lab-cyan/15 hover:bg-lab-cyan/25 border border-lab-cyan/50 text-lab-cyan font-mono text-xs font-bold transition cursor-pointer">Siguiente Capítulo: ${App.DAY_META[day + 1].label} →</button>`
        : `<button type="button" onclick="switchDay(0)" class="px-4 py-3 rounded-xl bg-lab-cyan/15 hover:bg-lab-cyan/25 border border-lab-cyan/50 text-lab-cyan font-mono text-xs font-bold transition cursor-pointer">Volver a la Portada ↑</button>`;
      chapterNavEl.innerHTML = prevBtn + nextBtn;
    }

    const fb = document.getElementById('copyLinkFeedback');
    if (fb) fb.classList.add('hidden');

    renderReactionCounts(articleReactions[day] || { fire: 0, mind: 0, idea: 0 }, userReactionsByDay[day] || null);
    const [reactRes] = await Promise.all([
      App.api.fetchReactions(day),
      App.comments ? App.comments.loadForDay(day) : Promise.resolve()
    ]);
    if (day === activeDay && reactRes && reactRes.reactions) {
      articleReactions[day] = reactRes.reactions;
      userReactionsByDay[day] = reactRes.userReaction || null;
      renderReactionCounts(reactRes.reactions, userReactionsByDay[day]);
    }
  }

  async function reactToArticle(type) {
    if (activeDay < 1 || activeDay > App.TOTAL_DAYS) return;
    if (!App.auth || !App.auth.getUser()) {
      if (App.auth) {
        App.auth.openAuthModal('login', () => reactToArticle(type));
      }
      return;
    }

    const day = activeDay;
    try {
      const { reactions, userReaction } = await App.api.sendReaction(day, type);
      articleReactions[day] = reactions;
      userReactionsByDay[day] = userReaction || null;
      if (day === activeDay) {
        renderReactionCounts(reactions, userReactionsByDay[day]);
      }
      App.audio.playSound('pulse');
    } catch (err) {
      if (err.status === 401 && App.auth) {
        App.auth.openAuthModal('login', () => reactToArticle(type));
      }
    }
  }

  function getCurrentArticleUrl() {
    const slug = App.DAY_META[activeDay]?.slug || 'inicio';
    return `${window.location.origin}${window.location.pathname}#${slug}`;
  }

  function copyArticleLink() {
    const url = getCurrentArticleUrl();
    const showFeedback = () => {
      const fb = document.getElementById('copyLinkFeedback');
      if (fb) {
        fb.classList.remove('hidden');
        setTimeout(() => fb.classList.add('hidden'), 2500);
      }
      App.audio.playSound('pulse');
    };

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(showFeedback).catch(() => {
        fallbackCopy(url);
        showFeedback();
      });
    } else {
      fallbackCopy(url);
      showFeedback();
    }
  }

  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {}
  }

  function shareToWhatsApp() {
    const m = App.DAY_META[activeDay] || App.DAY_META[0];
    const text = encodeURIComponent(`${m.headline || m.title} — Léelo en Crónicas del Ingenio: ${getCurrentArticleUrl()}`);
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  }

  function shareToX() {
    const m = App.DAY_META[activeDay] || App.DAY_META[0];
    const text = encodeURIComponent(`${m.headline || m.title} — Crónicas del Ingenio`);
    window.open(`https://twitter.com/intent/tweet?text=${text}&url=${encodeURIComponent(getCurrentArticleUrl())}`, '_blank', 'noopener,noreferrer');
  }

  function resolveDayFromHash() {
    const hash = (window.location.hash || '').replace('#', '').trim().toLowerCase();
    if (!hash || hash === 'inicio') return 0;
    for (let d = 1; d <= App.TOTAL_DAYS; d++) {
      if (App.DAY_META[d].slug === hash || hash === `dia-${d}` || hash === `dia-0${d}`) return d;
    }
    return 0;
  }

  function updateNavStyles() {
    const actD = 'px-2 py-1.5 rounded-lg font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 bg-lab-cyan/15 text-lab-cyan border border-lab-cyan/40 transition cursor-pointer';
    const idlD = 'px-2 py-1.5 rounded-lg font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent hover:border-slate-700 transition cursor-pointer';
    const actM = 'px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold whitespace-nowrap bg-lab-cyan/15 text-lab-cyan border border-lab-cyan/40 shrink-0 cursor-pointer';
    const idlM = 'px-2.5 py-1 rounded-md font-mono text-[11px] font-semibold whitespace-nowrap text-slate-300 bg-slate-900/70 border border-slate-800 shrink-0 cursor-pointer';

    for (let d = 0; d <= App.TOTAL_DAYS; d++) {
      const done = d > 0 && completedDays.has(d);
      const txt = App.DAY_META[d].label + (done ? ' ✓' : '');
      const bD = document.getElementById('nav-d' + d);
      const bM = document.getElementById('mnav-d' + d);
      if (bD) { bD.className = activeDay === d ? actD : idlD; bD.textContent = txt; }
      if (bM) { bM.className = activeDay === d ? actM : idlM; bM.textContent = txt; }
    }

    const pt = document.getElementById('seasonProgressText');
    if (pt) pt.textContent = `${completedDays.size}/${App.TOTAL_DAYS} MISIONES`;
  }

  function switchDay(day, updateHash = true) {
    if (day < 0 || day > App.TOTAL_DAYS) return;

    const prevLab = App.labs[activeDay];
    if (prevLab && typeof prevLab.onLeave === 'function') {
      prevLab.onLeave();
    }

    activeDay = day;

    const homeSec = document.getElementById('view-home');
    if (homeSec) homeSec.classList.toggle('hidden', day !== 0);
    for (let d = 1; d <= App.TOTAL_DAYS; d++) {
      const sec = document.getElementById('view-day-' + d);
      if (sec) sec.classList.toggle('hidden', d !== day);
    }

    if (updateHash) {
      const targetHash = '#' + App.DAY_META[day].slug;
      if (window.location.hash !== targetHash) {
        try {
          history.pushState(null, '', targetHash);
        } catch (e) {
          window.location.hash = targetHash;
        }
      }
    }

    updateNavStyles();
    updateArticleExtras(day);
    if (day === 0) renderHomeCatalog();
    App.audio.playSound('click');

    document.title = App.DAY_META[day].title;
    const fl = document.getElementById('footerDayLabel');
    if (fl) fl.textContent = App.DAY_META[day].footer;

    window.scrollTo({ top: 0, behavior: 'smooth' });
    const prog = document.getElementById('readingProgress');
    if (prog) prog.style.width = '0%';

    requestAnimationFrame(() => {
      const nextLab = App.labs[day];
      if (nextLab && typeof nextLab.onEnter === 'function') {
        nextLab.onEnter();
      }
    });
  }

  App.blog = {
    registerLab,
    getActiveDay,
    loadProgress,
    markDayCompleted,
    buildNavButtons,
    buildCategoryPills,
    renderHomeCatalog,
    resolveDayFromHash,
    switchDay,
    syncReactionsForAuth,
    syncProgressForAuth
  };

  // Exponer funciones usadas desde atributos del DOM
  window.switchDay = switchDay;
  window.setCategoryFilter = setCategoryFilter;
  window.renderHomeCatalog = renderHomeCatalog;
  window.handleNewsletterSubmit = handleNewsletterSubmit;
  window.reactToArticle = reactToArticle;
  window.copyArticleLink = copyArticleLink;
  window.shareToWhatsApp = shareToWhatsApp;
  window.shareToX = shareToX;
})(window.Cronicas = window.Cronicas || {});
