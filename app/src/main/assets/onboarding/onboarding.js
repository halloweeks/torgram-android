/* ES5 onboarding UI. Account creation/import is performed by the native core (see shared/torgram.js). */
(function () {
  'use strict';

  var statusTimer = null;
  var welcome = document.getElementById('welcome-screen');
  var importScreen = document.getElementById('import-screen');
  var statusBox = document.getElementById('status');
  var identityInput = document.getElementById('identity-input');
  var loadingOverlay = document.getElementById('loading-overlay');
  var loadingTitle = document.getElementById('loading-title');
  var loadingMessage = document.getElementById('loading-message');

  function openMain() { Torgram.go('../torgram-main-gui/main/index.html'); }

  function showStatus(message, isError) {
    statusBox.className = isError ? 'status error' : 'status';
    statusBox.textContent = message;
    statusBox.hidden = false;
    if (statusTimer) window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(function () { statusBox.hidden = true; }, 5000);
  }

  /* Reusable loading popup: call showLoading() before work and hideLoading() when done. */
  function showLoading(title, message) {
    loadingTitle.textContent = title || 'Please wait';
    loadingMessage.textContent = message || 'Working on your request…';
    loadingOverlay.hidden = false;
    document.body.setAttribute('aria-busy', 'true');
  }

  function hideLoading() {
    loadingOverlay.hidden = true;
    document.body.removeAttribute('aria-busy');
  }

  /* Expose helpers for other onboarding modules/screens. */
  window.TorgramLoading = {
    show: showLoading,
    hide: hideLoading,
    update: function (title, message) {
      if (typeof title === 'string') loadingTitle.textContent = title;
      if (typeof message === 'string') loadingMessage.textContent = message;
    }
  };

  document.getElementById('create-button').onclick = function () {
    var button = this;
    button.disabled = true;
    button.textContent = 'Creating identity…';
    showLoading('Creating identity', 'Generating your Torgram identity…');
    Torgram.call('account.create', {}, function (error) {
      hideLoading();
      button.disabled = false;
      button.innerHTML = '<span class="choice-icon" aria-hidden="true">\uFF0B</span><span class="choice-copy"><strong>Create account</strong><small>Create a new Torgram identity on this device.</small></span><span class="chevron" aria-hidden="true">\u203A</span>';
      if (error) { showStatus(error.message, true); return; }
      openMain();
    });
  };

  document.getElementById('login-button').onclick = function () {
    welcome.hidden = true;
    importScreen.hidden = false;
    identityInput.focus();
  };

  document.getElementById('back-button').onclick = function () {
    importScreen.hidden = true;
    welcome.hidden = false;
    identityInput.value = '';
  };

  document.getElementById('import-button').onclick = function () {
    var key = identityInput.value.replace(/^\s+|\s+$/g, '').replace(/^0x/i, '');
    var button = this;
    if (!/^[0-9a-fA-F]{64}$/.test(key)) {
      showStatus('Invalid private key. Expected 32 bytes (64 hexadecimal characters).', true);
      return;
    }
    button.disabled = true;
    button.textContent = 'Importing\u2026';
    showLoading('Importing identity', 'Verifying your private identity key\u2026');
    Torgram.call('account.import', { privateKey: key }, function (error) {
      hideLoading();
      button.disabled = false;
      button.textContent = 'Import identity';
      identityInput.value = '';
      if (error) { showStatus(error.message, true); return; }
      openMain();
    });
  };

  /* Already have an identity? Skip onboarding. */
  Torgram.call('account.hasIdentity', {}, function (error, result) {
    if (!error && result && result.exists) openMain();
  });
}())
