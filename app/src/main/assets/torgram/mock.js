/* Browser-only fake of TorgramNative so the GUI can be tested without Android.
   Remove the <script src="mock.js"> line from app.html for the real build. */
(function () {
  'use strict';
  if (window.TorgramNative) return;
  var hasId = false, now = Date.now(), seq = 100;
  var ME = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
  function key(c) { var s = ''; while (s.length < 64) s += c; return s; }
  var G = key('1a'), CH = key('5b'), BOT = key('9c'), U = key('d4');
  var peers = {};
  peers[G] = { type: 'group', name: 'Torgram Community', publicKey: G, description: 'Official hangout for Torgram users.\nBe kind. No spam.', role: 'admin', memberCount: 5, unread: 2, preview: 'Welcome everyone!', time: now - 600000 };
  peers[CH] = { type: 'channel', name: 'Torgram News', publicKey: CH, description: 'Release notes and announcements.', role: 'member', memberCount: 1240, unread: 0, preview: 'Node v0.4 released', time: now - 3600000 };
  peers[BOT] = { type: 'bot', name: 'Weather Bot', publicKey: BOT, description: 'Ask me about the weather.', commands: [{ command: '/weather', description: 'Weather for a city' }, { command: '/help', description: 'Show help' }], preview: 'Hi!', time: now - 86400000 };
  peers[U] = { type: 'user', name: 'Alice', publicKey: U, preview: 'See you', time: now - 172800000 };
  var members = [
    { publicKey: key('c1'), name: 'Dana (owner)', role: 'owner' }, { publicKey: ME, name: 'You', role: 'admin' },
    { publicKey: key('e2'), name: 'Mod Mike', role: 'mod' }, { publicKey: key('f3'), name: 'Sam', role: 'member' }, { publicKey: key('0a'), name: 'Noor', role: 'member', restricted: true }
  ];
  var msgs = {};
  msgs[G] = [
    { id: 'm1', from: key('c1'), name: 'Dana (owner)', text: 'Welcome everyone!', time: now - 90000000 },
    { id: 'm2', from: key('f3'), name: 'Sam', text: 'Hello! Is this running on Tor?', time: now - 700000, replyTo: 'm1' },
    { id: 'm3', from: ME, text: 'Yes, every node is an onion service.', time: now - 650000, reactions: { '👍': { count: 2, mine: false } } },
    { id: 'm4', from: key('e2'), name: 'Mod Mike', text: 'Rules are pinned. Please read them.', time: now - 600000, pinned: true }
  ];
  msgs[CH] = [{ id: 'c1', from: CH, name: 'Torgram News', text: 'Node v0.4 released', time: now - 3600000 }];
  msgs[BOT] = [{ id: 'b1', from: BOT, name: 'Weather Bot', text: 'Hi! Try /weather London', time: now - 86400000 }];
  msgs[U] = [{ id: 'u1', from: U, name: 'Alice', text: 'See you', time: now - 172800000 }];

  function reply(id, obj, delay) { setTimeout(function () { Torgram.reply(id, obj); }, delay || 150); }
  window.TorgramNative = {
    call: function (id, method, data) {
      var d = JSON.parse(data || '{}'), k = d.publicKey, i, m;
      if (method === 'account.hasIdentity') return reply(id, { exists: hasId });
      if (method === 'account.create') { hasId = true; setTimeout(function () { Torgram.emit('loading', { text: 'Starting Tor…' }); }, 600); return reply(id, { success: true }, 1200); }
      if (method === 'account.import') { hasId = true; return reply(id, { success: true }, 600); }
      if (method === 'account.info') return reply(id, { publicKey: ME, name: 'You' });
      if (method === 'account.export') return reply(id, { privateKey: key('7f') });
      if (method === 'account.delete') { hasId = false; return reply(id, { success: true }); }
      if (method === 'chats.list') { var a = []; for (i in peers) a.push(peers[i]); return reply(id, { chats: a }); }
      if (method === 'peer.resolve') {
        var c = (k || '0').charAt(0), t = c < '4' ? 'group' : c < '8' ? 'channel' : c < 'c' ? 'bot' : 'user';
        if (k.indexOf('dead') === 0) return reply(id, { error: 'Peer is offline.' }, 800);
        peers[k] = peers[k] || { type: t, name: 'New ' + t, publicKey: k, description: 'Resolved by mock.', role: 'member', memberCount: 3, preview: '', time: Date.now() };
        msgs[k] = msgs[k] || [];
        return reply(id, { peer: peers[k] }, 900);
      }
      if (method === 'chat.history') return reply(id, { messages: msgs[k] || [], more: false });
      if (method === 'chat.send') {
        m = { id: 's' + (++seq), from: ME, name: 'You', text: d.text, time: Date.now(), replyTo: d.replyTo || '' };
        (msgs[k] = msgs[k] || []).push(m);
        if (peers[k] && peers[k].type === 'bot') setTimeout(function () {
          var r = { id: 's' + (++seq), from: k, name: peers[k].name, text: 'You said: ' + d.text, time: Date.now() };
          msgs[k].push(r); Torgram.emit('message', { chat: k, message: r });
        }, 800);
        return reply(id, { message: m }, 300);
      }
      if (method === 'chat.edit') { (msgs[k] || []).forEach(function (x) { if (x.id === d.id) { x.text = d.text; x.edited = true; } }); return reply(id, { success: true }); }
      if (method === 'chat.delete') { msgs[k] = (msgs[k] || []).filter(function (x) { return x.id !== d.id; }); return reply(id, { success: true }); }
      if (method === 'group.members') return reply(id, { members: members }, 300);
      if (method === 'group.op') return reply(id, d.op === 'addOwner' ? { pending: 'Approval 1 of 2 collected' } : { success: true }, 900);
      if (method === 'chat.react' || method === 'chat.pin' || method === 'chat.read' || method === 'chat.update' || method === 'chat.remove' || method === 'group.leave' || method === 'settings.save') return reply(id, { success: true });
      return reply(id, { error: 'Unknown native method: ' + method });
    }
  };
  /* simulate an incoming message and connection status */
  setTimeout(function () { Torgram.emit('status', { text: 'Online' }); }, 1500);
  setTimeout(function () {
    var r = { id: 'in1', from: key('f3'), name: 'Sam', text: 'Anyone here? 👋', time: Date.now() };
    msgs[G].push(r); Torgram.emit('message', { chat: G, message: r });
  }, 9000);
}());
