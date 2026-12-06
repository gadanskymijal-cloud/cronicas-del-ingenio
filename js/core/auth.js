/* =========================================================================
   AUTENTICACIÓN DE LECTORES + VERIFICACIÓN POR CORREO (OTP 6 DÍGITOS)
   Gestiona sesión activa, modal de acceso/registro/verificación y cabecera.
   ========================================================================= */

(function (App) {
  let currentUser = null;
  let authMode = 'login'; // 'login' | 'register' | 'verify'
  let pendingVerifyEmail = '';
  let onAuthSuccessCallback = null;

  function getUser() {
    return currentUser;
  }

  function notifyAuthChange() {
    renderHeaderAuth();
    if (App.comments && typeof App.comments.syncAuthState === 'function') {
      App.comments.syncAuthState();
    }
    if (App.blog && typeof App.blog.syncReactionsForAuth === 'function') {
      App.blog.syncReactionsForAuth();
    }
    if (App.blog && typeof App.blog.syncProgressForAuth === 'function') {
      App.blog.syncProgressForAuth();
    }
  }

  function renderHeaderAuth() {
    const guestBtn = document.getElementById('headerAuthLoginBtn');
    const userBox = document.getElementById('headerAuthUserBox');
    const userAvatar = document.getElementById('headerUserAvatar');
    const userName = document.getElementById('headerUserName');

    if (currentUser) {
      if (guestBtn) guestBtn.classList.add('hidden');
      if (userBox) userBox.classList.remove('hidden');
      if (userAvatar) userAvatar.textContent = (currentUser.name || '?').charAt(0).toUpperCase();
      if (userName) userName.textContent = currentUser.name;
    } else {
      if (guestBtn) guestBtn.classList.remove('hidden');
      if (userBox) userBox.classList.add('hidden');
    }
  }

  function showVerifyStep(email, delivery, demoCode = null) {
    authMode = 'verify';
    pendingVerifyEmail = email;

    const tabs = document.getElementById('authTabsBar');
    const authForm = document.getElementById('authForm');
    const verifyForm = document.getElementById('verifyEmailForm');
    const targetEmail = document.getElementById('verifyTargetEmail');
    const deliveryHint = document.getElementById('verifyDeliveryHint');
    const codeInput = document.getElementById('verifyCodeInput');
    const verifyFeedback = document.getElementById('verifyFeedback');
    const subtitle = document.getElementById('authModalSubtitle');

    if (tabs) tabs.classList.add('hidden');
    if (authForm) authForm.classList.add('hidden');
    if (verifyForm) verifyForm.classList.remove('hidden');
    if (targetEmail) targetEmail.textContent = email;
    if (subtitle) subtitle.textContent = 'Paso final: confirma que este correo te pertenece.';
    if (codeInput) codeInput.value = '';
    if (verifyFeedback) {
      verifyFeedback.textContent = '';
      verifyFeedback.classList.add('hidden');
    }

    if (deliveryHint) {
      if (demoCode) {
        deliveryHint.innerHTML = '';
        const text = document.createTextNode('Modo demostración (sin correo real) — tu código es: ');
        const codeBadge = document.createElement('strong');
        codeBadge.className = 'inline-block ml-1 px-2 py-0.5 rounded bg-lab-amber/15 border border-lab-amber/50 text-lab-amber tracking-[0.2em] font-bold';
        codeBadge.textContent = demoCode;
        deliveryHint.appendChild(text);
        deliveryHint.appendChild(codeBadge);
      } else {
        deliveryHint.textContent = 'Revisa tu bandeja de entrada (o carpeta de spam). El código expira en 10 minutos.';
      }
    }

    if (codeInput) setTimeout(() => codeInput.focus(), 40);
  }

  function setAuthMode(mode) {
    authMode = mode === 'register' ? 'register' : 'login';
    const isReg = authMode === 'register';

    const tabs = document.getElementById('authTabsBar');
    const authForm = document.getElementById('authForm');
    const verifyForm = document.getElementById('verifyEmailForm');
    const tabLogin = document.getElementById('authTabLogin');
    const tabReg = document.getElementById('authTabRegister');
    const nameGroup = document.getElementById('authNameGroup');
    const nameInput = document.getElementById('authName');
    const submitBtn = document.getElementById('authSubmitBtn');
    const subtitle = document.getElementById('authModalSubtitle');
    const feedback = document.getElementById('authFeedback');

    if (tabs) tabs.classList.remove('hidden');
    if (authForm) authForm.classList.remove('hidden');
    if (verifyForm) verifyForm.classList.add('hidden');

    const actCls = 'flex-1 py-2 rounded-lg font-mono text-xs font-bold bg-lab-cyan/15 text-lab-cyan border border-lab-cyan/50 cursor-pointer';
    const idlCls = 'flex-1 py-2 rounded-lg font-mono text-xs text-slate-400 bg-slate-900 border border-slate-800 hover:text-white cursor-pointer';

    if (tabLogin) tabLogin.className = !isReg ? actCls : idlCls;
    if (tabReg) tabReg.className = isReg ? actCls : idlCls;
    if (nameGroup) nameGroup.classList.toggle('hidden', !isReg);
    if (nameInput) nameInput.required = isReg;
    if (submitBtn) submitBtn.textContent = isReg ? 'CREAR CUENTA Y ENTRAR' : 'INICIAR SESIÓN';
    if (subtitle) {
      subtitle.textContent = isReg
        ? 'Crea una cuenta gratuita para comentar y reaccionar en cada crónica.'
        : 'Inicia sesión con tu cuenta para comentar y reaccionar.';
    }
    if (feedback) {
      feedback.textContent = '';
      feedback.classList.add('hidden');
    }
  }

  function openAuthModal(mode = 'login', callback = null) {
    onAuthSuccessCallback = typeof callback === 'function' ? callback : null;
    setAuthMode(mode);

    const modal = document.getElementById('authModal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    const focusTarget = document.getElementById(mode === 'register' ? 'authName' : 'authEmail');
    if (focusTarget) setTimeout(() => focusTarget.focus(), 40);
    App.audio.playSound('click');
  }

  function closeAuthModal() {
    const modal = document.getElementById('authModal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
    onAuthSuccessCallback = null;
  }

  function finishAuthenticated(user) {
    currentUser = user;
    const passEl = document.getElementById('authPassword');
    if (passEl) passEl.value = '';
    notifyAuthChange();
    App.audio.playSound('success');

    const cb = onAuthSuccessCallback;
    closeAuthModal();
    if (cb) cb(currentUser);
  }

  async function handleAuthSubmit(e) {
    e.preventDefault();
    const nameEl = document.getElementById('authName');
    const emailEl = document.getElementById('authEmail');
    const passEl = document.getElementById('authPassword');
    const feedback = document.getElementById('authFeedback');
    const submitBtn = document.getElementById('authSubmitBtn');
    if (!emailEl || !passEl || !feedback) return;

    const name = nameEl ? nameEl.value.trim() : '';
    const email = emailEl.value.trim();
    const password = passEl.value;

    feedback.classList.remove('hidden', 'text-lab-danger', 'text-lab-emerald');
    feedback.classList.add('text-slate-400');
    feedback.textContent = authMode === 'register' ? 'Creando cuenta...' : 'Verificando credenciales...';
    if (submitBtn) submitBtn.disabled = true;

    try {
      if (authMode === 'register') {
        const res = await App.api.registerUser(name, email, password);
        if (res.requiresVerification) {
          App.audio.playSound('pulse');
          showVerifyStep(res.email || email, res.delivery, res.demoCode || null);
        } else if (res.user) {
          finishAuthenticated(res.user);
        }
      } else {
        const res = await App.api.loginUser(email, password);
        finishAuthenticated(res.user);
      }
    } catch (err) {
      if (err.data && err.data.requiresVerification) {
        App.audio.playSound('pulse');
        showVerifyStep(err.data.email || email, err.data.delivery, err.data.demoCode || null);
        return;
      }
      feedback.classList.remove('text-slate-400', 'text-lab-emerald');
      feedback.classList.add('text-lab-danger');
      feedback.textContent = `⚠ ${err.message || 'No se pudo iniciar sesión.'}`;
      App.audio.playSound('alert');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleVerifySubmit(e) {
    e.preventDefault();
    const codeInput = document.getElementById('verifyCodeInput');
    const feedback = document.getElementById('verifyFeedback');
    const submitBtn = document.getElementById('verifySubmitBtn');
    if (!codeInput || !feedback) return;

    const code = codeInput.value.replace(/\D/g, '');
    if (code.length !== 6) {
      feedback.classList.remove('hidden', 'text-lab-emerald');
      feedback.classList.add('text-lab-danger');
      feedback.textContent = '⚠ Ingresa los 6 dígitos del código.';
      return;
    }

    feedback.classList.remove('hidden', 'text-lab-danger', 'text-lab-emerald');
    feedback.classList.add('text-slate-400');
    feedback.textContent = 'Validando código...';
    if (submitBtn) submitBtn.disabled = true;

    try {
      const res = await App.api.verifyEmail(pendingVerifyEmail, code);
      finishAuthenticated(res.user);
    } catch (err) {
      feedback.classList.remove('text-slate-400', 'text-lab-emerald');
      feedback.classList.add('text-lab-danger');
      feedback.textContent = `⚠ ${err.message || 'Código incorrecto.'}`;
      App.audio.playSound('alert');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleResendCode() {
    if (!pendingVerifyEmail) return;
    const feedback = document.getElementById('verifyFeedback');
    const deliveryHint = document.getElementById('verifyDeliveryHint');
    const btn = document.getElementById('verifyResendBtn');

    if (btn) btn.disabled = true;
    if (feedback) {
      feedback.classList.remove('hidden', 'text-lab-danger', 'text-lab-emerald');
      feedback.classList.add('text-slate-400');
      feedback.textContent = 'Reenviando código...';
    }

    try {
      const res = await App.api.resendVerificationCode(pendingVerifyEmail);
      if (feedback) {
        feedback.classList.remove('text-slate-400', 'text-lab-danger');
        feedback.classList.add('text-lab-emerald');
        feedback.textContent = '✓ Nuevo código de 6 dígitos enviado.';
      }
      if (deliveryHint && res.demoCode) {
        deliveryHint.innerHTML = '';
        const text = document.createTextNode('Modo demostración (sin correo real) — tu nuevo código es: ');
        const codeBadge = document.createElement('strong');
        codeBadge.className = 'inline-block ml-1 px-2 py-0.5 rounded bg-lab-amber/15 border border-lab-amber/50 text-lab-amber tracking-[0.2em] font-bold';
        codeBadge.textContent = res.demoCode;
        deliveryHint.appendChild(text);
        deliveryHint.appendChild(codeBadge);
      }
      App.audio.playSound('pulse');
    } catch (err) {
      if (feedback) {
        feedback.classList.remove('text-slate-400', 'text-lab-emerald');
        feedback.classList.add('text-lab-danger');
        feedback.textContent = `⚠ ${err.message || 'No se pudo reenviar el código.'}`;
      }
      App.audio.playSound('alert');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function logout() {
    await App.api.logoutUser();
    currentUser = null;
    notifyAuthChange();
    App.audio.playSound('click');
  }

  async function init() {
    try {
      const { user } = await App.api.getMe();
      currentUser = user || null;
    } catch (e) {
      currentUser = null;
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const modal = document.getElementById('authModal');
        if (modal && !modal.classList.contains('hidden')) {
          closeAuthModal();
        }
      }
    });

    notifyAuthChange();
  }

  App.auth = {
    init,
    getUser,
    openAuthModal,
    closeAuthModal,
    logout
  };

  window.openAuthModal = openAuthModal;
  window.closeAuthModal = closeAuthModal;
  window.setAuthMode = setAuthMode;
  window.handleAuthSubmit = handleAuthSubmit;
  window.handleVerifySubmit = handleVerifySubmit;
  window.handleResendCode = handleResendCode;
  window.logoutUser = logout;
})(window.Cronicas = window.Cronicas || {});
