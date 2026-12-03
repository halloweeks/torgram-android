/* Torgram chat-list interface. ES5-compatible. A public key is the only lookup input. */
(function () {
  'use strict';
  var toastTimer = null;
  var toastBox = document.getElementById('main-toast');
  var items = [];
  var currentFilter = 'all';
  var resolving = false;

  var TYPES = { group: 1, channel: 1, bot: 1, user: 1 };
  var resolveTimer = null;

  function clean(item) {
    item = item || {};
    var type = String(item.type || 'user').toLowerCase();
    return {
      type: TYPES[type] ? type : 'user',
      name: String(item.name || 'Unknown').substring(0, 64),
      publicKey: String(item.publicKey || '').replace(/^0x/i, '').toLowerCase(),
      preview: String(item.preview || '').substring(0, 120),
      time: String(item.time || '').substring(0, 16)
    };
  }

  function showToast(message) {
    toastBox.textContent = message;
    toastBox.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastBox.hidden = true; }, 2800);
  }

  function emitAction(action, data) {
    var event;
    try {
      event = new CustomEvent('torgram:action', { detail: { action: action, data: data || {} } });
      document.dispatchEvent(event);
    } catch (ignore) {}
  }

  function openKeyDialog() {
    document.getElementById('public-key-input').value = '';
    document.getElementById('dialog-error').hidden = true;
    document.getElementById('confirm-key').disabled = false;
    document.getElementById('confirm-key').textContent = 'Connect';
    document.getElementById('key-dialog-backdrop').hidden = false;
    window.setTimeout(function () { document.getElementById('public-key-input').focus(); }, 100);
  }

  function closeKeyDialog() {
    resolving = false;
    if (resolveTimer) window.clearTimeout(resolveTimer);
    document.getElementById('key-dialog-backdrop').hidden = true;
  }

  function renderChats() {
    var list = document.getElementById('chat-items');
    var empty = document.getElementById('empty-state');
    var visible = [];
    var i;
    while (list.firstChild) list.removeChild(list.firstChild);
    for (i = 0; i < items.length; i++) {
      var item = items[i];
      var kind = item.type;
      var matchesFilter = currentFilter === 'all' ||
        (currentFilter === 'groups' && kind === 'group') ||
        (currentFilter === 'channels' && kind === 'channel') ||
        (currentFilter === 'bots' && kind === 'bot');
      if (matchesFilter) visible.push(item);
    }
    empty.style.display = visible.length ? 'none' : 'flex';
    list.style.display = visible.length ? 'block' : 'none';
    for (i = 0; i < visible.length; i++) {
      (function (item) {
        var row = document.createElement('div');
        var avatar = document.createElement('div');
        var copy = document.createElement('div');
        var titleLine = document.createElement('div');
        var title = document.createElement('div');
        var time = document.createElement('div');
        var preview = document.createElement('div');
        var name = item.name;
        var type = document.createElement('span');
        row.className = 'chat-row';
        avatar.className = 'chat-avatar';
        avatar.textContent = name.charAt(0).toUpperCase();
        copy.className = 'chat-copy';
        titleLine.className = 'chat-title-line';
        title.className = 'chat-title';
        title.textContent = name;
        time.className = 'chat-time';
        time.textContent = item.time || '';
        preview.className = 'chat-preview';
        preview.textContent = item.preview || ''; 
        type.className = 'chat-type';
        type.textContent = item.type;
        titleLine.appendChild(title);
        titleLine.appendChild(time);
        copy.appendChild(titleLine);
        copy.appendChild(preview);
        copy.appendChild(type);
        row.appendChild(avatar);
        row.appendChild(copy);
        row.onclick = function () { emitAction('open-chat', item); };
        list.appendChild(row);
      }(visible[i]));
    }
  }

  document.getElementById('add-button').onclick = openKeyDialog;
  document.getElementById('close-key-dialog').onclick = closeKeyDialog;
  document.getElementById('key-dialog-backdrop').addEventListener('click', function (event) {
    if (event.target === this) closeKeyDialog();
  });

  document.addEventListener('click', function (event) {
    var node = event.target;
    while (node && node !== document) {
      if (node.getAttribute) {
        var filter = node.getAttribute('data-filter');
        var tab = node.getAttribute('data-tab');
        if (filter) {
          currentFilter = filter;
          var filters = document.querySelectorAll('[data-filter]');
          var j;
          for (j = 0; j < filters.length; j++) {
            filters[j].classList.toggle('active', filters[j].getAttribute('data-filter') === filter);
          }
          renderChats();
          return;
        }
        if (tab) {
          emitAction('open-' + tab, {});
          if (tab !== 'chats') showToast(tab.charAt(0).toUpperCase() + tab.slice(1) + ' is coming soon.');
          return;
        }
      }
      node = node.parentNode;
    }
  });

  document.getElementById('confirm-key').onclick = function () {
    var input = document.getElementById('public-key-input');
    var publicKey = input.value.replace(/^\s+|\s+$/g, '');
    var error = document.getElementById('dialog-error');
    if (!publicKey) {
      error.textContent = 'Enter a public key to continue.';
      error.hidden = false;
      return;
    }
    resolving = true;
    this.disabled = true;
    this.textContent = 'Resolving…';
    error.hidden = true;
    var button = this;
    resolveTimer = window.setTimeout(function () {
      window.TorgramMain.onPeerResolveError('Timed out. The peer may be offline.');
    }, 90000);
    Torgram.call('peer.resolve', { publicKey: publicKey }, function (err, metadata) {
      if (!resolving) return; /* cancelled */
      if (err) window.TorgramMain.onPeerResolveError(err.message);
      else window.TorgramMain.onPeerResolved(metadata);
    });
  };

  window.TorgramMain = {
    showToast: showToast,
    setChats: function (data) { items = []; for (var k = 0; k < (data || []).length; k++) items.push(clean(data[k])); renderChats(); },
    addChat: function (item) { items.unshift(clean(item)); renderChats(); },
    clearChats: function () { items = []; renderChats(); },
    navigate: function (tab) { emitAction('open-' + tab, {}); },
    setIdentity: function (identity) {
      identity = identity || {};
      /* Identity details can be displayed in a future profile view. */
    },
    onPeerResolved: function (metadata) {
      metadata = clean(metadata);
      resolving = false;
      if (resolveTimer) window.clearTimeout(resolveTimer);
      document.getElementById('key-dialog-backdrop').hidden = true;
      document.getElementById('confirm-key').disabled = false;
      document.getElementById('confirm-key').textContent = 'Connect';
      /* Metadata is supplied by the remote Torgram peer: type, name, publicKey, onionAddress. */
      var i;
      for (i = 0; i < items.length; i++) {
        if (items[i].publicKey && items[i].publicKey === metadata.publicKey) {
          items[i] = metadata;
          renderChats();
          showToast('Connected to ' + (metadata.name || 'Torgram peer'));
          return;
        }
      }
      items.unshift(metadata);
      currentFilter = 'all';
      var filters = document.querySelectorAll('[data-filter]');
      for (i = 0; i < filters.length; i++) filters[i].classList.toggle('active', filters[i].getAttribute('data-filter') === 'all');
      renderChats();
      showToast('Connected to ' + (metadata.name || metadata.type || 'Torgram peer'));
    },
    onPeerResolveError: function (message) {
      resolving = false;
      if (resolveTimer) window.clearTimeout(resolveTimer);
      document.getElementById('confirm-key').disabled = false;
      document.getElementById('confirm-key').textContent = 'Connect';
      var error = document.getElementById('dialog-error');
      error.textContent = message || 'Could not resolve or connect to this public key.';
      error.hidden = false;
    }
  };

  /* Load saved chats from native (optional: ignored if not implemented). */
  Torgram.call('chats.list', {}, function (err, r) {
    if (!err && r && r.chats) window.TorgramMain.setChats(r.chats);
  });
  renderChats();
}());
