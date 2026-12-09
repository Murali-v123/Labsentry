(function (global) {
  'use strict';

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  document.addEventListener('DOMContentLoaded', function () {
    var api = global.LabSentryAPI;
    var form = document.getElementById('loginForm');
    var emailEl = document.getElementById('emailInput');
    var passEl = document.getElementById('passwordInput');
    var modeSelect = document.getElementById('dataModeSelect');
    var infoEl = document.getElementById('loginModeInfo');
    var errEl = document.getElementById('loginError');
    var submitBtn = document.getElementById('loginSubmitBtn');
    var fillDemoBtn = document.getElementById('fillDemoBtn');
    var demoWrap = document.getElementById('demoFillWrap');
    var togglePassBtn = document.getElementById('togglePasswordBtn');
    var togglePassIcon = document.getElementById('togglePasswordIcon');

    if (togglePassBtn && passEl) {
      togglePassBtn.addEventListener('click', function () {
        var showing = passEl.type === 'text';
        passEl.type = showing ? 'password' : 'text';
        togglePassBtn.setAttribute('aria-pressed', String(!showing));
        togglePassBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
        if (togglePassIcon) {
          togglePassIcon.className = showing ? 'bi bi-eye' : 'bi bi-eye-slash';
        }
      });
    }

    try {
      if (global.sessionStorage.getItem('labsentry_session_expired') === '1') {
        global.sessionStorage.removeItem('labsentry_session_expired');
        errEl.textContent = 'Your session has expired. Please sign in again.';
        errEl.classList.remove('d-none');
      }
    } catch (e) {
      // ignore
    }

    function syncModeUI() {
      var mode = api.getDataMode();
      modeSelect.value = mode;
      if (mode === 'sample') {
        infoEl.className = 'alert alert-warning small py-2 mb-3';
        infoEl.innerHTML =
          '<strong>Sample Data Mode:</strong> Uses temporary local data (<code>sampleData.js</code>), not MongoDB.';
        demoWrap.classList.remove('d-none');
      } else {
        infoEl.className = 'alert alert-info small py-2 mb-3';
        infoEl.innerHTML =
          '<strong>Live Backend Mode:</strong> Authenticates against <code>' +
          escapeHtml(global.LabSentryConfig.API_BASE_URL) +
          '/auth/login</code>.';
        demoWrap.classList.add('d-none');
      }
    }

    modeSelect.addEventListener('change', function () {
      api.setDataMode(modeSelect.value);
      errEl.classList.add('d-none');
      syncModeUI();
    });

    fillDemoBtn.addEventListener('click', function () {
      emailEl.value = 'arjun.nair@labsentry.local';
      passEl.value = 'demo-admin-pass';
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      errEl.classList.add('d-none');

      var email = emailEl.value.trim();
      var password = passEl.value;
      if (!email || !password) {
        errEl.textContent = 'Please provide both email and password.';
        errEl.classList.remove('d-none');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...';

      api
        .login({ email: email, password: password })
        .then(function () {
          global.location.href = 'dashboard.html';
        })
        .catch(function (err) {
          errEl.textContent = err.message || 'Authentication failed.';
          errEl.classList.remove('d-none');
        })
        .finally(function () {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<i class="bi bi-shield-lock me-1"></i> Sign In to Dashboard';
        });
    });

    syncModeUI();
  });
})(window);
