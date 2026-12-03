/* Torgram web GUI (ES5, no dependencies).
 *
 * Java contract (everything else lives here):
 *   JS -> Java : TorgramNative.call(id, method, jsonString)   [wrapped by Torgram.call]
 *   Java -> JS : Torgram.reply(id, resultObject)               (answer to a call; {error:"..."} = failure)
 *                Torgram.emit(event, data)                     (push)
 *
 * Native methods used (see README.txt for the full table):
 *   account.hasIdentity account.create account.import account.info account.export account.delete
 *   chats.list chat.history chat.send chat.edit chat.delete chat.react chat.pin chat.read chat.update chat.remove
 *   peer.resolve group.members group.op group.leave
 * Events Java may push: message, messageRemoved, chats, status, loading, members
 *
 * Java may also call directly: App.go('chats'), App.loading(t,m), App.loadingHide(), App.toast(m)
 */
var Torgram = (function () {
  'use strict';
  var pending = {}, handlers = {}, n = 0;
  return {
    call: function (method, data, cb) {
      var id = String(++n);
      pending[id] = cb || function () {};
      if (!window.TorgramNative || typeof window.TorgramNative.call !== 'function') {
        window.setTimeout(function () { Torgram.reply(id, { error: 'Torgram native bridge is not available.' }); }, 0);
        return;
      }
      try { window.TorgramNative.call(id, method, JSON.stringify(data || {})); }
      catch (e) { window.setTimeout(function () { Torgram.reply(id, { error: String(e.message || e) }); }, 0); }
    },
    reply: function (id, result) {
      var cb = pending[id];
      if (!cb) return;
      delete pending[id];
      if (typeof result === 'string') { try { result = JSON.parse(result); } catch (e) { result = { error: 'Invalid response from Torgram core.' }; } }
      result = result || {};
      cb(result.error ? new Error(String(result.error)) : null, result);
    },
    on: function (evt, fn) { handlers[evt] = fn; },
    emit: function (evt, data) { if (handlers[evt]) { try { handlers[evt](data); } catch (e) { if (window.console) console.log('event ' + evt + ': ' + e); } } }
  };
}());

var App = (function () {
  'use strict';

  /* ================= helpers ================= */
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var TYPES = { group: 1, channel: 1, bot: 1, user: 1 };
  var ROLES = { owner: 4, admin: 3, mod: 2, member: 1 };
  var EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🔥'];
  var S = { me: null, chats: [], msgs: {}, more: {}, members: {}, filter: 'all', current: null, replyTo: null, editing: null, tmp: 0, status: 'Connecting…', settings: { theme: 'system', notifications: true } };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function trim(s) { return String(s == null ? '' : s).replace(/^\s+|\s+$/g, ''); }
  function str(v, max) { return String(v == null ? '' : v).substring(0, max || 200); }
  function normKey(k) { return trim(str(k, 300)).replace(/^0x/i, '').toLowerCase(); }
  function shortKey(k) { k = normKey(k); return '0x' + (k.length > 16 ? k.substring(0, 6) + '…' + k.substring(k.length - 6) : k); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function clock(ms) { var d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function listTime(ms) { var d, t; if (!ms) return ''; d = new Date(ms); t = new Date(); return d.toDateString() === t.toDateString() ? clock(ms) : d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function dayLabel(ms) {
    var d = new Date(ms), t = new Date(), y = new Date(t.getTime() - 86400000);
    if (d.toDateString() === t.toDateString()) return 'Today';
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }
  function hue(s) { var h = 0, i; s = String(s); for (i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function paintAvatar(node, name, key) {
    node.textContent = (trim(name).charAt(0) || '?').toUpperCase();
    node.style.backgroundColor = 'hsl(' + hue(key || name) + ',52%,48%)';
  }
  function avatar(name, key, cls) { var a = el('span', 'avatar' + (cls ? ' ' + cls : '')); paintAvatar(a, name, key); return a; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.substring(1); }

  /* ---- sanitizers: every object from native/remote goes through these ---- */
  function cleanCommands(list) {
    var out = [], i, c;
    if (!list || !list.length) return out;
    for (i = 0; i < list.length && i < 30; i++) { c = list[i] || {}; out.push({ command: str(c.command, 32), description: str(c.description, 100) }); }
    return out;
  }
  function cleanPeer(p) {
    var t, r;
    p = p || {}; t = str(p.type, 10).toLowerCase(); r = str(p.role, 10).toLowerCase();
    return {
      type: TYPES[t] ? t : 'user', name: str(p.name || 'Unknown', 64), publicKey: normKey(p.publicKey),
      description: str(p.description, 500), preview: str(p.preview, 120), time: Number(p.time) || 0,
      unread: Number(p.unread) || 0, muted: !!p.muted, pinned: !!p.pinned, restricted: !!p.restricted,
      role: ROLES[r] ? r : 'member', memberCount: Number(p.memberCount) || 0, joinPolicy: str(p.joinPolicy, 20),
      commands: cleanCommands(p.commands)
    };
  }
  function cleanMsg(m) {
    var out = {}, k, rx, i;
    m = m || {};
    out.id = str(m.id, 64); out.from = normKey(m.from); out.name = str(m.name || '', 64);
    out.text = str(m.text, 8000); out.time = Number(m.time) || Date.now();
    out.replyTo = m.replyTo ? str(m.replyTo, 64) : ''; out.edited = !!m.edited; out.pinned = !!m.pinned;
    out.status = (m.status === 'sending' || m.status === 'failed') ? m.status : 'sent';
    out.reactions = {};
    if (m.reactions) for (k in m.reactions) if (m.reactions.hasOwnProperty(k)) {
      rx = m.reactions[k] || {};
      out.reactions[str(k, 8)] = { count: Number(rx.count) || 0, mine: !!rx.mine };
    }
    return out;
  }
  function cleanMember(m) {
    var r; m = m || {}; r = str(m.role, 10).toLowerCase();
    return { publicKey: normKey(m.publicKey), name: str(m.name || '', 64), role: ROLES[r] ? r : 'member', restricted: !!m.restricted };
  }

  /* ---- state lookups ---- */
  function chatBy(key) { var i; key = normKey(key); for (i = 0; i < S.chats.length; i++) if (S.chats[i].publicKey === key) return S.chats[i]; return null; }
  function msgsOf(key) { return S.msgs[key] || (S.msgs[key] = []); }
  function msgBy(key, id) { var l = msgsOf(key), i; for (i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function isMine(m) { return !!S.me && m.from === S.me.publicKey; }
  function level(chat) { return ROLES[chat.role] || 1; }
  function senderName(m) {
    var c = chatBy(m.from), list, i;
    if (m.name) return m.name;
    list = S.members[S.current] || [];
    for (i = 0; i < list.length; i++) if (list[i].publicKey === m.from) return list[i].name || shortKey(m.from);
    return c ? c.name : shortKey(m.from);
  }

  /* ---- permissions (UI hints only; the node enforces them for real) ---- */
  function can(chat, what) {
    var lv = level(chat), pub = chat.type === 'group' || chat.type === 'channel';
    switch (what) {
      case 'post': return chat.type === 'channel' ? lv >= 3 : !chat.restricted;
      case 'deleteOthers': return pub && lv >= 2;
      case 'pin': return pub && lv >= 3;
      case 'editInfo': return pub && lv >= 3;
      case 'seeMembers': return chat.type === 'group' || (chat.type === 'channel' && lv >= 3);
      case 'deleteChat': return pub && lv >= 4;
      default: return false;
    }
  }
  function memberActions(chat, target) {
    var lv = level(chat), tl = ROLES[target.role] || 1, list = [];
    if (lv < 2 || target.publicKey === (S.me && S.me.publicKey) || tl >= lv) return list;
    list.push({ label: target.restricted ? 'Unmute member' : 'Mute member', icon: '🔇', op: target.restricted ? 'unmute' : 'mute' });
    list.push({ label: 'Remove from ' + chat.type, icon: '🚪', op: 'kick', danger: true, confirm: true });
    if (lv >= 3) {
      list.push({ label: 'Ban', icon: '⛔', op: 'ban', danger: true, confirm: true });
      if (tl < 2) list.push({ label: 'Make moderator', icon: '🛡️', op: 'setRole', role: 'mod' });
      if (tl === 2) list.push({ label: 'Remove moderator', icon: '🛡️', op: 'setRole', role: 'member' });
    }
    if (lv >= 4) {
      if (tl < 3) list.push({ label: 'Make admin', icon: '⭐', op: 'setRole', role: 'admin' });
      if (tl === 3) list.push({ label: 'Remove admin', icon: '⭐', op: 'setRole', role: 'member' });
      list.push({ label: 'Propose as owner (needs approvals)', icon: '👑', op: 'addOwner', confirm: true });
    }
    return list;
  }

  /* ================= overlays ================= */
  var toastTimer = null;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { t.hidden = true; }, 2800);
  }
  function loading(title, msg) {
    $('loading-title').textContent = title || 'Please wait';
    $('loading-message').textContent = msg || 'Working on your request…';
    $('loading-overlay').hidden = false;
  }
  function loadingText(msg) { if (!$('loading-overlay').hidden) $('loading-message').textContent = msg; }
  function loadingHide() { $('loading-overlay').hidden = true; }

  /* Dialog: opts {title, text, mono, input:'', multiline, placeholder, ok, danger, cancel(false hides), onOk(value, api)} */
  function dialog(o) {
    var box = $('dialog-box'), bd = $('dialog-backdrop'), input = null, err, ok, cancel, busy = false, buttons, api;
    clear(box);
    box.appendChild(el('h2', '', o.title || ''));
    if (o.text) box.appendChild(el('p', 'body' + (o.mono ? ' mono' : ''), o.text));
    if (o.input !== undefined) {
      input = o.multiline ? el('textarea') : el('input', 'input');
      if (o.multiline) input.rows = 3;
      input.value = o.input; input.placeholder = o.placeholder || '';
      input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocomplete', 'off'); input.setAttribute('spellcheck', 'false');
      box.appendChild(input);
    }
    err = el('p', 'dialog-error'); err.hidden = true; box.appendChild(err);
    buttons = el('div', 'buttons');
    if (o.cancel !== false) { cancel = el('button', '', 'Cancel'); cancel.type = 'button'; buttons.appendChild(cancel); }
    ok = el('button', 'ok' + (o.danger ? ' danger' : ''), o.ok || 'OK'); ok.type = 'button'; buttons.appendChild(ok);
    box.appendChild(buttons);
    api = {
      close: function () { bd.hidden = true; busy = false; },
      error: function (m) { err.textContent = m; err.hidden = false; },
      busy: function (b, label) { busy = b; ok.disabled = b; if (cancel) cancel.disabled = false; ok.textContent = b ? (label || 'Working…') : (o.ok || 'OK'); }
    };
    if (cancel) cancel.onclick = api.close;
    bd.onclick = function (e) { if (e.target === bd && !busy) api.close(); };
    ok.onclick = function () {
      err.hidden = true;
      if (o.onOk) o.onOk(input ? trim(input.value) : '', api); else api.close();
    };
    bd.hidden = false;
    if (input) window.setTimeout(function () { input.focus(); }, 100);
    return api;
  }
  function confirmBox(title, text, okLabel, danger, fn) {
    dialog({ title: title, text: text, ok: okLabel, danger: danger, onOk: function (v, api) { api.close(); fn(); } });
  }

  /* Sheet: items [{label, icon, danger, on, onClick}], reactions: fn(emoji) */
  function sheet(title, items, reactions, activeReactions) {
    var box = $('sheet-box'), bd = $('sheet-backdrop'), row, i;
    clear(box);
    box.appendChild(el('div', 'sheet-handle'));
    if (title) box.appendChild(el('div', 'sheet-title', title));
    if (reactions) {
      row = el('div', 'emoji-row');
      EMOJI.forEach(function (e) { var b = el('button', '', e); b.type = 'button'; b.onclick = function () { bd.hidden = true; reactions(e); }; row.appendChild(b); });
      box.appendChild(row);
    }
    items.forEach(function (it) {
      var b = el('button', 'item' + (it.danger ? ' danger' : '') + (it.on ? ' on' : '')); b.type = 'button';
      b.appendChild(el('span', 'icon', it.icon || '')); b.appendChild(el('span', 'grow', it.label));
      b.onclick = function () { bd.hidden = true; it.onClick(); };
      box.appendChild(b);
    });
    bd.onclick = function (e) { if (e.target === bd) bd.hidden = true; };
    bd.hidden = false;
  }

  function copyText(text, msg) {
    var done = function () { toast(msg || 'Copied'); }, ta;
    try {
      ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      if (document.execCommand('copy')) { document.body.removeChild(ta); done(); return; }
      document.body.removeChild(ta);
    } catch (e) {}
    try { if (navigator.clipboard) { navigator.clipboard.writeText(text).then(done); return; } } catch (e2) {}
    toast('Copy is not available');
  }

  /* ================= routing (location.hash) ================= */
  var VIEWS = { auth: 1, chats: 1, contacts: 1, settings: 1, chat: 1, info: 1 };
  var NAV = { chats: 1, contacts: 1, settings: 1 };

  function go(hash) { location.hash = hash; }
  function replace(hash) { location.replace('#' + hash); }
  function back() { if (window.history.length > 1) window.history.back(); else replace('chats'); }

  function route() {
    var h = location.hash.replace(/^#/, ''), parts = h.split('/'), name = parts[0], arg = parts[1] ? decodeURIComponent(parts[1]) : '', all, i, nav, tabs;
    if (!S.ready) return;
    if (!S.me) name = 'auth';
    if (!VIEWS[name]) name = 'chats';
    if ((name === 'chat' || name === 'info') && !chatBy(arg)) name = 'chats';
    all = document.querySelectorAll('.view');
    for (i = 0; i < all.length; i++) all[i].hidden = (all[i].id !== 'view-' + name);
    $('bottom-nav').hidden = !NAV[name];
    tabs = document.querySelectorAll('[data-tab]');
    for (i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === name);
    if (name !== 'chat') S.current = null;
    if (name === 'chats') renderChats();
    else if (name === 'contacts') renderContacts();
    else if (name === 'settings') renderSettings();
    else if (name === 'chat') openChat(arg);
    else if (name === 'info') openInfo(arg);
  }
  window.addEventListener('hashchange', route);

  /* ================= auth ================= */
  var AUTH_CREATE_HTML = '';
  function initAuth() {
    var welcome = $('auth-welcome'), imp = $('auth-import'), input = $('identity-input'), create = $('create-button');
    AUTH_CREATE_HTML = create.innerHTML;
    create.onclick = function () {
      create.disabled = true; create.textContent = 'Creating identity…';
      loading('Creating identity', 'Generating your Torgram identity…');
      Torgram.call('account.create', {}, function (err) {
        loadingHide(); create.disabled = false; create.innerHTML = AUTH_CREATE_HTML;
        if (err) { toast(err.message); return; }
        boot();
      });
    };
    $('login-button').onclick = function () { welcome.hidden = true; imp.hidden = false; input.focus(); };
    $('auth-back').onclick = function () { imp.hidden = true; welcome.hidden = false; input.value = ''; };
    $('import-button').onclick = function () {
      var key = trim(input.value).replace(/^0x/i, ''), btn = this;
      if (!/^[0-9a-fA-F]{64}$/.test(key)) { toast('Invalid private key. Expected 64 hexadecimal characters.'); return; }
      btn.disabled = true; btn.textContent = 'Importing…';
      loading('Importing identity', 'Verifying your private identity key…');
      Torgram.call('account.import', { privateKey: key }, function (err) {
        loadingHide(); btn.disabled = false; btn.textContent = 'Import identity'; input.value = '';
        if (err) { toast(err.message); return; }
        imp.hidden = true; welcome.hidden = false;
        boot();
      });
    };
  }

  /* ================= chat list ================= */
  function sortedChats() {
    return S.chats.slice().sort(function (a, b) {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.time - a.time;
    });
  }
  function chatRow(c, onTap) {
    var row = el('button', 'row'), copy = el('div', 'row-copy'), l1 = el('div', 'line'), l2 = el('div', 'line'), pv, timer = null, pressed = false;
    row.type = 'button';
    row.appendChild(avatar(c.name, c.publicKey));
    l1.appendChild(el('div', 'title', c.name));
    l1.appendChild(el('div', 'time', listTime(c.time)));
    pv = el('div', 'preview', (c.muted ? '🔇 ' : '') + c.preview);
    l2.appendChild(pv);
    if (c.unread) l2.appendChild(el('span', 'badge' + (c.muted ? ' quiet' : ''), c.unread > 99 ? '99+' : String(c.unread)));
    else if (c.pinned) l2.appendChild(el('span', 'time', '📌'));
    copy.appendChild(l1); copy.appendChild(l2); copy.appendChild(el('span', 'kind', c.type));
    row.appendChild(copy);
    function start() { pressed = false; timer = window.setTimeout(function () { pressed = true; chatMenu(c); }, 550); }
    function stop() { if (timer) window.clearTimeout(timer); timer = null; }
    row.addEventListener('touchstart', start); row.addEventListener('touchend', stop); row.addEventListener('touchmove', stop); row.addEventListener('touchcancel', stop);
    row.addEventListener('contextmenu', function (e) { e.preventDefault(); chatMenu(c); });
    row.onclick = function () { if (pressed) { pressed = false; return; } onTap(c); };
    return row;
  }
  function renderChats() {
    var list = $('chat-items'), shown = [], all = sortedChats(), i;
    clear(list);
    for (i = 0; i < all.length; i++) if (S.filter === 'all' || all[i].type === S.filter) shown.push(all[i]);
    for (i = 0; i < shown.length; i++) list.appendChild(chatRow(shown[i], function (c) { go('chat/' + encodeURIComponent(c.publicKey)); }));
    $('chats-empty').hidden = shown.length > 0;
    $('connection-state').textContent = S.status;
  }
  function chatMenu(c) {
    sheet(c.name, [
      { icon: '📌', label: c.pinned ? 'Unpin chat' : 'Pin chat', onClick: function () { updateChat(c, { pinned: !c.pinned }); } },
      { icon: '🔇', label: c.muted ? 'Unmute notifications' : 'Mute notifications', onClick: function () { updateChat(c, { muted: !c.muted }); } },
      { icon: 'ⓘ', label: 'Info', onClick: function () { go('info/' + encodeURIComponent(c.publicKey)); } },
      { icon: '🗑️', danger: true, label: (c.type === 'group' || c.type === 'channel') ? 'Leave ' + c.type : 'Remove chat', onClick: function () { leaveChat(c); } }
    ]);
  }
  function updateChat(c, patch) {
    var k;
    for (k in patch) if (patch.hasOwnProperty(k)) c[k] = patch[k];
    Torgram.call('chat.update', { publicKey: c.publicKey, muted: c.muted, pinned: c.pinned }, function () {});
    refreshCurrent();
  }
  function leaveChat(c) {
    var pub = c.type === 'group' || c.type === 'channel';
    confirmBox(pub ? 'Leave ' + c.type + '?' : 'Remove chat?', pub ? 'You will stop receiving messages from "' + c.name + '".' : 'This removes "' + c.name + '" from this device.', pub ? 'Leave' : 'Remove', true, function () {
      Torgram.call(pub ? 'group.leave' : 'chat.remove', { publicKey: c.publicKey }, function (err) {
        if (err) { toast(err.message); return; }
        S.chats = S.chats.filter(function (x) { return x !== c; }); delete S.msgs[c.publicKey]; delete S.members[c.publicKey];
        replace('chats'); route();
      });
    });
  }
  function refreshCurrent() {
    var h = location.hash.split('/')[0].replace('#', '');
    if (h === 'chats') renderChats(); else if (h === 'contacts') renderContacts(); else if (h === 'info') openInfo(S.current || decodeURIComponent(location.hash.split('/')[1] || ''));
  }

  /* add by public key */
  function openAddDialog() {
    dialog({
      title: 'Open by public key', text: 'Enter a Torgram public key to connect. Torgram will identify the peer automatically.',
      input: '', multiline: true, placeholder: 'Paste public key', ok: 'Connect',
      onOk: function (value, api) {
        var key = normKey(value), timer;
        if (!/^[0-9a-f]{8,}$/.test(key)) { api.error('That does not look like a public key (hexadecimal).'); return; }
        api.busy(true, 'Resolving…');
        timer = window.setTimeout(function () { timer = null; api.busy(false); api.error('Timed out. The peer may be offline.'); }, 90000);
        Torgram.call('peer.resolve', { publicKey: key }, function (err, r) {
          var peer;
          if (!timer) return;
          window.clearTimeout(timer); api.busy(false);
          if (err) { api.error(err.message || 'Could not resolve or connect to this public key.'); return; }
          api.close();
          peer = cleanPeer(r.peer || r);
          upsertChat(peer);
          S.filter = 'all'; syncFilters();
          toast('Connected to ' + peer.name);
          go('chat/' + encodeURIComponent(peer.publicKey));
        });
      }
    });
  }
  function upsertChat(peer) {
    var i;
    for (i = 0; i < S.chats.length; i++) if (S.chats[i].publicKey === peer.publicKey) { S.chats[i] = peer; return; }
    S.chats.unshift(peer);
  }
  function syncFilters() {
    var f = document.querySelectorAll('[data-filter]'), i;
    for (i = 0; i < f.length; i++) f[i].classList.toggle('active', f[i].getAttribute('data-filter') === S.filter);
  }

  /* ================= contacts ================= */
  function renderContacts() {
    var list = $('contact-items'), users = sortedChats().filter(function (c) { return c.type === 'user'; }), i;
    clear(list);
    for (i = 0; i < users.length; i++) list.appendChild(chatRow(users[i], function (c) { go('chat/' + encodeURIComponent(c.publicKey)); }));
    $('contacts-empty').hidden = users.length > 0;
  }

  /* ================= conversation ================= */
  function peerSub(c) {
    if (c.type === 'group') return c.memberCount ? c.memberCount + ' members' : 'Group';
    if (c.type === 'channel') return c.memberCount ? c.memberCount + ' subscribers' : 'Channel';
    if (c.type === 'bot') return 'Bot';
    return shortKey(c.publicKey);
  }
  function openChat(key) {
    var c = chatBy(key);
    S.current = c.publicKey; S.replyTo = null; S.editing = null;
    paintAvatar($('chat-avatar'), c.name, c.publicKey);
    $('chat-title').textContent = c.name; $('chat-sub').textContent = peerSub(c);
    $('message-input').value = ''; autoGrow();
    updateContextBar(); renderComposerState(c); renderCommands(c);
    if (c.unread) { c.unread = 0; Torgram.call('chat.read', { publicKey: c.publicKey }, function () {}); }
    if (S.msgs[c.publicKey]) { renderMessages(true); return; }
    S.msgs[c.publicKey] = [];
    $('messages').innerHTML = ''; $('messages').appendChild(el('div', 'system-note', 'Loading messages…'));
    Torgram.call('chat.history', { publicKey: c.publicKey, limit: 50 }, function (err, r) {
      var list = [], i;
      if (S.current !== c.publicKey) return;
      if (err) { toast(err.message); delete S.msgs[c.publicKey]; renderMessages(true); return; }
      for (i = 0; i < (r.messages || []).length; i++) list.push(cleanMsg(r.messages[i]));
      S.msgs[c.publicKey] = list; S.more[c.publicKey] = !!r.more;
      renderMessages(true);
    });
  }
  function renderComposerState(c) {
    var ro = $('readonly-bar'), composer = $('composer');
    clear(ro);
    if (!can(c, 'post')) {
      composer.hidden = true; ro.hidden = false;
      if (c.type === 'channel') {
        var b = el('button', '', c.muted ? 'Unmute' : 'Mute'); b.type = 'button';
        b.onclick = function () { updateChat(c, { muted: !c.muted }); renderComposerState(c); };
        ro.appendChild(b);
      } else ro.appendChild(el('span', '', 'You have been muted by a moderator'));
    } else { composer.hidden = false; ro.hidden = true; }
  }
  function renderCommands(c) {
    var row = $('command-row'), i;
    clear(row);
    row.hidden = !(c.type === 'bot' && c.commands.length);
    c.commands.forEach(function (cmd) {
      var b = el('button', 'command', cmd.command); b.type = 'button';
      b.onclick = function () { var inp = $('message-input'); inp.value = cmd.command + ' '; autoGrow(); inp.focus(); };
      row.appendChild(b);
    });
  }
  function nearBottom(box) { return box.scrollHeight - box.scrollTop - box.clientHeight < 140; }
  function renderMessages(toBottom) {
    var box = $('messages'), c = chatBy(S.current), list, lastDay = '', prevFrom = '', i, m, d, pinned = null, prevH = box.scrollHeight, prevT = box.scrollTop, stick;
    if (!c) return;
    stick = toBottom || nearBottom(box);
    list = msgsOf(c.publicKey).slice().sort(function (a, b) { return a.time - b.time; });
    clear(box);
    if (S.more[c.publicKey]) {
      var more = el('button', 'load-more', 'Load earlier messages'); more.type = 'button';
      more.onclick = loadEarlier; box.appendChild(more);
    }
    if (!list.length) box.appendChild(el('div', 'system-note', c.type === 'channel' ? 'No posts yet' : 'No messages yet. Say hello!'));
    for (i = 0; i < list.length; i++) {
      m = list[i]; d = dayLabel(m.time);
      if (d !== lastDay) { box.appendChild(el('div', 'day', d)); lastDay = d; prevFrom = ''; }
      box.appendChild(messageNode(m, c, prevFrom !== m.from));
      prevFrom = m.from;
      if (m.pinned) pinned = m;
    }
    var bar = $('pinned-bar');
    bar.hidden = !pinned;
    if (pinned) { $('pinned-text').textContent = pinned.text; bar.onclick = function () { scrollToMsg(pinned.id); }; }
    if (stick) box.scrollTop = box.scrollHeight; else box.scrollTop = prevT + (box.scrollHeight - prevH);
  }
  function messageNode(m, c, first) {
    var mine = isMine(m), row = el('div', 'msg' + (mine ? ' mine' : '')), b = el('div', 'bubble'), q, meta, rx, k, quoted, grp = c.type === 'group';
    row.setAttribute('data-id', m.id);
    if (grp && !mine) row.appendChild(first ? avatar(senderName(m), m.from) : (function () { var s = el('span'); s.style.width = '36px'; s.style.flex = 'none'; return s; }()));
    if (grp && !mine && first) { var sn = el('div', 'sender', senderName(m)); sn.style.color = 'hsl(' + hue(m.from) + ',55%,45%)'; b.appendChild(sn); }
    if (m.replyTo) {
      quoted = msgBy(c.publicKey, m.replyTo);
      q = el('div', 'quote'); q.appendChild(el('b', '', quoted ? (isMine(quoted) ? 'You' : senderName(quoted)) : 'Message'));
      q.appendChild(el('span', '', quoted ? quoted.text : 'Original message unavailable'));
      q.onclick = function (e) { e.stopPropagation(); scrollToMsg(m.replyTo); };
      b.appendChild(q);
    }
    b.appendChild(el('div', 'text', m.text));
    meta = el('div', 'meta');
    if (m.pinned) meta.appendChild(el('span', '', '📌'));
    if (m.edited) meta.appendChild(el('span', '', 'edited'));
    meta.appendChild(el('span', '', clock(m.time)));
    if (mine) meta.appendChild(m.status === 'failed' ? el('span', 'failed', 'failed') : el('span', '', m.status === 'sending' ? '…' : '✓'));
    b.appendChild(meta);
    rx = el('div', 'reactions');
    for (k in m.reactions) if (m.reactions.hasOwnProperty(k) && m.reactions[k].count > 0) (function (emoji) {
      var r = el('button', 'reaction' + (m.reactions[emoji].mine ? ' mine' : ''), emoji + ' ' + m.reactions[emoji].count); r.type = 'button';
      r.onclick = function (e) { e.stopPropagation(); react(c, m, emoji); };
      rx.appendChild(r);
    }(k));
    if (rx.firstChild) b.appendChild(rx);
    b.onclick = function () { messageMenu(c, m); };
    row.appendChild(b);
    return row;
  }
  function scrollToMsg(id) {
    var node = $('messages').querySelector('[data-id="' + String(id).replace(/"/g, '') + '"]');
    if (!node) { toast('Message not loaded'); return; }
    node.scrollIntoView(); node.classList.add('flash');
    window.setTimeout(function () { node.classList.remove('flash'); }, 1200);
  }
  function loadEarlier() {
    var c = chatBy(S.current), list = msgsOf(c.publicKey), oldest = 0, i;
    for (i = 0; i < list.length; i++) if (!oldest || list[i].time < oldest) oldest = list[i].time;
    Torgram.call('chat.history', { publicKey: c.publicKey, before: oldest, limit: 50 }, function (err, r) {
      var j, m;
      if (err) { toast(err.message); return; }
      for (j = 0; j < (r.messages || []).length; j++) { m = cleanMsg(r.messages[j]); if (!msgBy(c.publicKey, m.id)) list.push(m); }
      S.more[c.publicKey] = !!r.more;
      renderMessages(false);
    });
  }

  function messageMenu(c, m) {
    var mine = isMine(m), items = [], pub = c.type === 'group' || c.type === 'channel';
    if (m.status === 'failed') {
      items.push({ icon: '↻', label: 'Retry', onClick: function () { removeLocal(c, m); sendText(m.text, m.replyTo); } });
      items.push({ icon: '🗑️', danger: true, label: 'Discard', onClick: function () { removeLocal(c, m); renderMessages(false); } });
      sheet('Message not sent', items); return;
    }
    if (can(c, 'post')) items.push({ icon: '↩', label: 'Reply', onClick: function () { S.replyTo = m; S.editing = null; updateContextBar(); $('message-input').focus(); } });
    items.push({ icon: '📋', label: 'Copy text', onClick: function () { copyText(m.text, 'Message copied'); } });
    if (mine && can(c, 'post')) items.push({ icon: '✏️', label: 'Edit', onClick: function () { S.editing = m; S.replyTo = null; $('message-input').value = m.text; autoGrow(); updateContextBar(); $('message-input').focus(); } });
    if (can(c, 'pin')) items.push({ icon: '📌', label: m.pinned ? 'Unpin' : 'Pin', onClick: function () { pinMessage(c, m); } });
    if (mine || can(c, 'deleteOthers')) items.push({ icon: '🗑️', danger: true, label: 'Delete', onClick: function () { deleteMessage(c, m); } });
    sheet(null, items, pub || c.type !== 'bot' ? function (e) { react(c, m, e); } : null);
  }
  function removeLocal(c, m) { var l = msgsOf(c.publicKey), i = l.indexOf(m); if (i >= 0) l.splice(i, 1); }
  function react(c, m, emoji) {
    var r = m.reactions[emoji] || (m.reactions[emoji] = { count: 0, mine: false }), on = !r.mine;
    r.mine = on; r.count += on ? 1 : -1; if (r.count <= 0) delete m.reactions[emoji];
    renderMessages(false);
    Torgram.call('chat.react', { publicKey: c.publicKey, id: m.id, emoji: emoji, on: on }, function (err) { if (err) toast(err.message); });
  }
  function pinMessage(c, m) {
    var want = !m.pinned;
    Torgram.call('chat.pin', { publicKey: c.publicKey, id: m.id, pinned: want }, function (err) {
      if (err) { toast(err.message); return; }
      msgsOf(c.publicKey).forEach(function (x) { if (want) x.pinned = (x === m); else if (x === m) x.pinned = false; });
      renderMessages(false);
    });
  }
  function deleteMessage(c, m) {
    confirmBox('Delete message?', 'This cannot be undone.', 'Delete', true, function () {
      Torgram.call('chat.delete', { publicKey: c.publicKey, id: m.id }, function (err) {
        if (err) { toast(err.message); return; }
        removeLocal(c, m); renderMessages(false);
      });
    });
  }

  function updateContextBar() {
    var bar = $('context-bar');
    if (S.editing) { bar.hidden = false; $('context-title').textContent = 'Edit message'; $('context-text').textContent = S.editing.text; }
    else if (S.replyTo) { bar.hidden = false; $('context-title').textContent = 'Reply to ' + (isMine(S.replyTo) ? 'yourself' : senderName(S.replyTo)); $('context-text').textContent = S.replyTo.text; }
    else bar.hidden = true;
  }
  function autoGrow() { var i = $('message-input'); i.style.height = 'auto'; i.style.height = Math.min(i.scrollHeight, 130) + 'px'; }

  function sendText(text, replyTo) {
    var c = chatBy(S.current), tmp, list;
    if (!c) return;
    tmp = { id: 'tmp' + (++S.tmp), from: S.me.publicKey, name: S.me.name || 'Me', text: text, time: Date.now(), replyTo: replyTo || '', edited: false, pinned: false, status: 'sending', reactions: {} };
    list = msgsOf(c.publicKey); list.push(tmp);
    c.preview = text.substring(0, 120); c.time = tmp.time;
    renderMessages(true);
    Torgram.call('chat.send', { publicKey: c.publicKey, text: text, replyTo: replyTo || '' }, function (err, r) {
      var i;
      if (err) { tmp.status = 'failed'; toast(err.message); }
      else { i = list.indexOf(tmp); if (i >= 0) list[i] = cleanMsg(r.message || { id: tmp.id, from: tmp.from, text: text, time: tmp.time, replyTo: replyTo }); }
      if (S.current === c.publicKey) renderMessages(false);
    });
  }
  function submitMessage() {
    var input = $('message-input'), text = trim(input.value), c = chatBy(S.current), target;
    if (!c || !text) return;
    if (S.editing) {
      target = S.editing; S.editing = null; updateContextBar();
      input.value = ''; autoGrow();
      if (text === target.text) return;
      Torgram.call('chat.edit', { publicKey: c.publicKey, id: target.id, text: text }, function (err) {
        if (err) { toast(err.message); return; }
        target.text = text; target.edited = true; renderMessages(false);
      });
      return;
    }
    sendText(text, S.replyTo ? S.replyTo.id : '');
    S.replyTo = null; updateContextBar(); input.value = ''; autoGrow();
  }

  /* ================= info (group / channel / bot / user) ================= */
  function card(title) { var c = el('div', 'card'); if (title) c.appendChild(el('div', 'card-title', title)); return c; }
  function item(icon, label, sub, fn, danger) {
    var b = el('button', 'item' + (danger ? ' danger' : '')), g = el('span', 'grow', label);
    b.type = 'button'; b.appendChild(el('span', 'icon', icon));
    if (sub) g.appendChild(el('small', '', sub));
    b.appendChild(g); if (fn) b.onclick = fn;
    return b;
  }
  function toggle(on, fn) { var s = el('button', 'switch' + (on ? ' on' : '')); s.type = 'button'; s.onclick = function () { fn(!on); }; return s; }

  function openInfo(key) {
    var c = chatBy(key), body = $('info-body'), hero, a, box, pub, t;
    if (!c) return;
    S.current = c.publicKey;
    pub = c.type === 'group' || c.type === 'channel';
    $('info-heading').textContent = cap(c.type) + ' info';
    $('info-back').onclick = back;
    clear(body);
    hero = el('div', 'hero-block'); a = avatar(c.name, c.publicKey, 'lg'); hero.appendChild(a);
    hero.appendChild(el('h2', '', c.name)); hero.appendChild(el('p', '', peerSub(c) + (pub ? ' · you are ' + c.role : '')));
    body.appendChild(hero);

    box = card('About');
    box.appendChild(el('div', 'card-text', c.description || 'No description.'));
    body.appendChild(box);

    box = card('Public key');
    box.appendChild(el('div', 'card-text mono', '0x' + c.publicKey));
    box.appendChild(item('📋', 'Copy public key', '', function () { copyText('0x' + c.publicKey, 'Public key copied'); }));
    body.appendChild(box);

    box = card('Settings');
    t = el('div', 'item'); t.appendChild(el('span', 'icon', '🔇')); t.appendChild(el('span', 'grow', 'Mute notifications'));
    t.appendChild(toggle(c.muted, function (v) { updateChat(c, { muted: v }); }));
    box.appendChild(t);
    t = el('div', 'item'); t.appendChild(el('span', 'icon', '📌')); t.appendChild(el('span', 'grow', 'Pin chat'));
    t.appendChild(toggle(c.pinned, function (v) { updateChat(c, { pinned: v }); }));
    box.appendChild(t);
    if (can(c, 'editInfo')) {
      box.appendChild(item('✏️', 'Edit name', c.name, function () { editField(c, 'name', 'Edit name', c.name, false); }));
      box.appendChild(item('📝', 'Edit description', '', function () { editField(c, 'description', 'Edit description', c.description, true); }));
    }
    body.appendChild(box);

    if (c.type === 'bot' && c.commands.length) {
      box = card('Commands');
      c.commands.forEach(function (cmd) {
        box.appendChild(item('/', cmd.command, cmd.description, function () { go('chat/' + encodeURIComponent(c.publicKey)); }));
      });
      body.appendChild(box);
    }

    if (can(c, 'seeMembers')) {
      box = card(c.type === 'channel' ? 'Subscribers' : 'Members'); box.id = 'members-card';
      body.appendChild(box);
      loadMembers(c);
    }

    box = card('');
    box.appendChild(item('🚪', pub ? 'Leave ' + c.type : 'Remove chat', '', function () { leaveChat(c); }, true));
    if (can(c, 'deleteChat')) box.appendChild(item('🗑️', 'Delete ' + c.type + ' (needs owner approvals)', '', function () { protectedOp(c, { op: 'deleteGroup' }, 'Delete ' + c.type + '?', 'This is permanent. Other owners may need to approve it.'); }, true));
    body.appendChild(box);
  }
  function editField(c, field, title, value, multi) {
    dialog({
      title: title, input: value, multiline: multi, ok: 'Save',
      onOk: function (v, api) {
        if (field === 'name' && !v) { api.error('Name cannot be empty.'); return; }
        api.busy(true, 'Saving…');
        Torgram.call('group.op', { publicKey: c.publicKey, op: 'setInfo', field: field, value: v }, function (err, r) {
          api.busy(false);
          if (err) { api.error(err.message); return; }
          api.close();
          if (r.pending) toast(r.pending); else c[field] = v;
          openInfo(c.publicKey);
        });
      }
    });
  }
  /* Protected operations: native performs challenge -> sign -> verify; JS only shows progress. */
  function protectedOp(c, payload, title, text, after) {
    confirmBox(title, text, 'Continue', true, function () { runOp(c, payload, after); });
  }
  function runOp(c, payload, after) {
    var p = {}, k;
    for (k in payload) if (payload.hasOwnProperty(k)) p[k] = payload[k];
    p.publicKey = c.publicKey;
    loading('Authorizing', 'Signing the request…');
    Torgram.call('group.op', p, function (err, r) {
      loadingHide();
      if (err) { toast(err.message); return; }
      if (r.pending) toast(r.pending); else toast('Done');
      if (p.op === 'deleteGroup' && !r.pending) { S.chats = S.chats.filter(function (x) { return x !== c; }); replace('chats'); route(); return; }
      if (after) after();
    });
  }
  function loadMembers(c) {
    var box = $('members-card');
    box.appendChild(el('div', 'card-text', 'Loading…'));
    Torgram.call('group.members', { publicKey: c.publicKey }, function (err, r) {
      var list = [], i;
      if (S.current !== c.publicKey || !$('members-card')) return;
      if (err) { clear(box); box.appendChild(el('div', 'card-title', 'Members')); box.appendChild(el('div', 'card-text', err.message)); return; }
      for (i = 0; i < (r.members || []).length; i++) list.push(cleanMember(r.members[i]));
      S.members[c.publicKey] = list; c.memberCount = list.length;
      renderMembers(c, '');
    });
  }
  function renderMembers(c, q) {
    var box = $('members-card'), list = S.members[c.publicKey] || [], search, shown = 0;
    if (!box) return;
    clear(box);
    box.appendChild(el('div', 'card-title', (c.type === 'channel' ? 'Subscribers' : 'Members') + ' · ' + list.length));
    if (list.length > 8 || q) {
      search = el('input', 'input search'); search.placeholder = 'Search'; search.value = q;
      search.oninput = function () { renderMembers(c, this.value); var s = $('members-card').querySelector('input'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); };
      box.appendChild(search);
    }
    list.forEach(function (m) {
      var row, name = m.name || shortKey(m.publicKey), acts;
      if (q && (name + m.publicKey).toLowerCase().indexOf(q.toLowerCase()) < 0) return;
      shown++;
      row = el('button', 'item member'); row.type = 'button';
      row.appendChild(avatar(name, m.publicKey));
      var g = el('span', 'grow', name + (S.me && m.publicKey === S.me.publicKey ? ' (you)' : ''));
      g.appendChild(el('small', '', m.restricted ? 'muted' : shortKey(m.publicKey)));
      row.appendChild(g);
      if (m.role !== 'member') row.appendChild(el('span', 'tag', m.role));
      row.onclick = function () { memberMenu(c, m); };
      box.appendChild(row);
    });
    if (!shown) box.appendChild(el('div', 'card-text', 'No members found.'));
  }
  function memberMenu(c, m) {
    var acts = memberActions(c, m), name = m.name || shortKey(m.publicKey), items = [];
    items.push({ icon: '📋', label: 'Copy public key', onClick: function () { copyText('0x' + m.publicKey, 'Public key copied'); } });
    if (!chatBy(m.publicKey) && S.me && m.publicKey !== S.me.publicKey) items.push({ icon: '💬', label: 'Send message', onClick: function () { connectPeer(m.publicKey); } });
    acts.forEach(function (a) {
      items.push({
        icon: a.icon, label: a.label, danger: a.danger,
        onClick: function () {
          var go2 = function () { runOp(c, { op: a.op, target: m.publicKey, role: a.role }, function () { loadMembers2(c); }); };
          if (a.confirm) confirmBox(a.label + '?', name + ' (' + shortKey(m.publicKey) + ')', 'Confirm', !!a.danger, go2); else go2();
        }
      });
    });
    sheet(name, items);
  }
  function loadMembers2(c) { var box = $('members-card'); if (box) { clear(box); box.appendChild(el('div', 'card-title', 'Members')); } loadMembers(c); }
  function connectPeer(key) {
    loading('Connecting', 'Resolving public key…');
    Torgram.call('peer.resolve', { publicKey: key }, function (err, r) {
      var peer;
      loadingHide();
      if (err) { toast(err.message); return; }
      peer = cleanPeer(r.peer || r); upsertChat(peer);
      go('chat/' + encodeURIComponent(peer.publicKey));
    });
  }

  /* ================= settings ================= */
  function saveSettings() { try { window.localStorage.setItem('torgram.settings', JSON.stringify(S.settings)); } catch (e) {} }
  function loadSettings() {
    try { var s = JSON.parse(window.localStorage.getItem('torgram.settings') || 'null'); if (s) { S.settings.theme = s.theme || 'system'; S.settings.notifications = s.notifications !== false; } } catch (e) {}
    applyTheme();
  }
  function applyTheme() {
    var r = document.documentElement;
    if (S.settings.theme === 'system') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', S.settings.theme);
  }
  function renderSettings() {
    var body = $('settings-body'), box, hero, seg, t, themes = ['system', 'light', 'dark'];
    clear(body);
    if (!S.me) return;
    hero = el('div', 'hero-block'); hero.appendChild(avatar(S.me.name || 'Me', S.me.publicKey, 'lg'));
    hero.appendChild(el('h2', '', S.me.name || 'halloweeks')); hero.appendChild(el('p', '', shortKey(S.me.publicKey)));
    body.appendChild(hero);

    box = card('Identity');
    box.appendChild(el('div', 'card-text mono', '0x' + S.me.publicKey));
    box.appendChild(item('📋', 'Copy my public key', 'Share it so others can find you', function () { copyText('0x' + S.me.publicKey, 'Public key copied'); }));
    box.appendChild(item('🔑', 'Back up identity', 'Reveal your private key', backupIdentity));
    body.appendChild(box);

    box = card('Appearance');
    t = el('div', 'item'); t.appendChild(el('span', 'icon', '🎨')); t.appendChild(el('span', 'grow', 'Theme'));
    seg = el('div', 'segment');
    themes.forEach(function (th) {
      var b = el('button', S.settings.theme === th ? 'on' : '', cap(th)); b.type = 'button';
      b.onclick = function () { S.settings.theme = th; saveSettings(); applyTheme(); renderSettings(); };
      seg.appendChild(b);
    });
    t.appendChild(seg); box.appendChild(t);
    body.appendChild(box);

    box = card('Notifications');
    t = el('div', 'item'); t.appendChild(el('span', 'icon', '🔔')); t.appendChild(el('span', 'grow', 'Message notifications'));
    t.appendChild(toggle(S.settings.notifications, function (v) { S.settings.notifications = v; saveSettings(); Torgram.call('settings.save', { notifications: v }, function () {}); renderSettings(); }));
    box.appendChild(t);
    body.appendChild(box);

    box = card('Network');
    box.appendChild(item('🧅', 'Connection', S.status, null));
    body.appendChild(box);

    box = card('About');
    box.appendChild(item('ⓘ', 'Torgram', 'Decentralized messaging. Groups, channels and bots run on nodes their owners operate.', null));
    body.appendChild(box);

    box = card('');
    box.appendChild(item('⚠️', 'Remove identity from this device', 'You will need your backup to restore it', removeIdentity, true));
    body.appendChild(box);
  }
  function backupIdentity() {
    confirmBox('Reveal private key?', 'Anyone who sees this key can take over your identity. Make sure nobody is looking at your screen.', 'Reveal', true, function () {
      Torgram.call('account.export', {}, function (err, r) {
        if (err) { toast(err.message); return; }
        dialog({ title: 'Your private key', text: str(r.privateKey, 200), mono: true, ok: 'Copy', cancel: true, onOk: function (v, api) { copyText(str(r.privateKey, 200), 'Private key copied'); api.close(); } });
      });
    });
  }
  function removeIdentity() {
    confirmBox('Remove identity?', 'This deletes your identity and chats from this device. Without your backup you cannot get it back.', 'Remove', true, function () {
      Torgram.call('account.delete', {}, function (err) {
        if (err) { toast(err.message); return; }
        S.me = null; S.chats = []; S.msgs = {}; S.members = {}; replace('auth'); route();
      });
    });
  }

  /* ================= events from Java ================= */
  function bindEvents() {
    Torgram.on('chats', function (d) { App.setChats(d && d.chats ? d.chats : d); });
    Torgram.on('status', function (d) { S.status = str(d && d.text, 40) || 'Online'; $('connection-state').textContent = S.status; });
    Torgram.on('loading', function (d) { loadingText(str(d && d.text, 120)); });
    Torgram.on('members', function (d) { if (d && S.current === normKey(d.publicKey) && $('members-card')) loadMembers2(chatBy(S.current)); });
    Torgram.on('message', function (d) {
      var key = normKey(d && d.chat), c = chatBy(key), m, old;
      if (!c) return;
      m = cleanMsg(d.message); old = msgBy(key, m.id);
      if (old) { msgsOf(key)[msgsOf(key).indexOf(old)] = m; } else msgsOf(key).push(m);
      c.preview = m.text.substring(0, 120); c.time = m.time;
      if (S.current === key && location.hash.indexOf('#chat/') === 0) { renderMessages(false); Torgram.call('chat.read', { publicKey: key }, function () {}); }
      else if (!isMine(m) && !old) c.unread++;
      refreshCurrent();
    });
    Torgram.on('messageRemoved', function (d) {
      var key = normKey(d && d.chat), m = msgBy(key, str(d && d.id, 64));
      if (m) { removeLocal(chatBy(key) || { publicKey: key }, m); if (S.current === key) renderMessages(false); }
    });
  }

  /* ================= boot ================= */
  function boot() {
    loading('Starting', 'Loading your identity…');
    Torgram.call('account.info', {}, function (err, r) {
      if (err) { loadingHide(); S.me = null; S.ready = true; replace('auth'); route(); toast(err.message); return; }
      S.me = { publicKey: normKey(r.publicKey), name: str(r.name, 64) };
      Torgram.call('chats.list', {}, function (err2, r2) {
        loadingHide();
        App.setChats(!err2 && r2 ? r2.chats : []);
        S.ready = true; replace('chats'); route();
      });
    });
  }

  function init() {
    var i, f, tabs;
    loadSettings(); bindEvents(); initAuth();
    $('add-button').onclick = openAddDialog;
    f = document.querySelectorAll('[data-filter]');
    for (i = 0; i < f.length; i++) f[i].onclick = function () { S.filter = this.getAttribute('data-filter'); syncFilters(); renderChats(); };
    tabs = document.querySelectorAll('[data-tab]');
    for (i = 0; i < tabs.length; i++) tabs[i].onclick = function () { var t = this.getAttribute('data-tab'); if (location.hash !== '#' + t) go(t); };
    $('chat-back').onclick = back;
    $('chat-head').onclick = $('chat-more').onclick = function () { if (S.current) go('info/' + encodeURIComponent(S.current)); };
    $('send-button').onclick = submitMessage;
    $('message-input').oninput = autoGrow;
    $('context-cancel').onclick = function () { if (S.editing) $('message-input').value = ''; S.editing = null; S.replyTo = null; autoGrow(); updateContextBar(); };
    Torgram.call('account.hasIdentity', {}, function (err, r) {
      if (!err && r && r.exists) { boot(); return; }
      S.ready = true; replace('auth'); route();
    });
  }

  /* ---- public API (Java may call these through evaluateJavascript) ---- */
  var api = {
    go: go, toast: toast, loading: loading, loadingHide: loadingHide, back: back,
    setChats: function (list) { var out = [], i; for (i = 0; i < (list || []).length; i++) out.push(cleanPeer(list[i])); S.chats = out; if (S.ready) refreshCurrent(); },
    addChat: function (p) { upsertChat(cleanPeer(p)); refreshCurrent(); },
    state: S
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  return api;
}());
