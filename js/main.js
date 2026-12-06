/* =========================================================================
   PUNTO DE ENTRADA — CRÓNICAS DEL INGENIO
   Orquesta eventos globales, bucle de animación único e inicialización.
   ========================================================================= */

(function (App) {
  function mainLoop() {
    App.background.tick();
    const currentLab = App.labs[App.blog.getActiveDay()];
    if (currentLab && typeof currentLab.tick === 'function') {
      currentLab.tick();
    }
    requestAnimationFrame(mainLoop);
  }

  function updateReadingProgress() {
    const top = window.scrollY || document.documentElement.scrollTop;
    const max = document.documentElement.scrollHeight - document.documentElement.clientHeight;
    const pct = max > 0 ? Math.min(100, Math.max(0, (top / max) * 100)) : 0;
    const bar = document.getElementById('readingProgress');
    if (bar) bar.style.width = pct + '%';
  }

  function handleResize() {
    App.background.resize();
    const currentLab = App.labs[App.blog.getActiveDay()];
    if (currentLab && typeof currentLab.resize === 'function') {
      currentLab.resize();
    }
  }

  function handleKeyDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const currentLab = App.labs[App.blog.getActiveDay()];
    if (currentLab && typeof currentLab.onKeyDown === 'function') {
      currentLab.onKeyDown(e);
    }
  }

  function handleKeyUp(e) {
    const currentLab = App.labs[App.blog.getActiveDay()];
    if (currentLab && typeof currentLab.onKeyUp === 'function') {
      currentLab.onKeyUp(e);
    }
  }

  function bootstrap() {
    App.blog.loadProgress();
    App.blog.buildNavButtons();
    App.blog.buildCategoryPills();
    App.background.resize();
    App.blog.renderHomeCatalog();
    if (App.auth && typeof App.auth.init === 'function') {
      App.auth.init();
    }
    if (App.comments && typeof App.comments.init === 'function') {
      App.comments.init();
    }

    // Inicializar cada laboratorio registrado
    Object.values(App.labs).forEach(lab => {
      if (lab && typeof lab.init === 'function') {
        lab.init();
      }
    });

    window.addEventListener('hashchange', () => {
      const target = App.blog.resolveDayFromHash();
      if (target !== App.blog.getActiveDay()) {
        App.blog.switchDay(target, false);
      }
    });

    window.addEventListener('scroll', updateReadingProgress, { passive: true });
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    const initialDay = App.blog.resolveDayFromHash();
    App.blog.switchDay(initialDay, false);

    requestAnimationFrame(mainLoop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window.Cronicas = window.Cronicas || {});
