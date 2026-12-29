// מים טהורים — סנכרון שיתופי מוצפן בין שני מכשירים (אופציונלי, כבוי כברירת מחדל).
// הצפנה מקצה לקצה: המפתח נגזר מקוד הצימוד ונשאר במכשירים בלבד.
// המתווך הציבורי רואה רק טקסט מוצפן וערוץ אקראי. שינוי מהצד השני נכנס
// לתוקף רק אחרי אישור מפורש במכשיר הזה (אלא אם הופעל אישור אוטומטי).
(function () {
  'use strict';
  var LS_CFG = 'atim_sync_cfg_v1', LS_META = 'atim_sync_meta_v1', LS_PEND = 'atim_sync_pending_v1';
  // ערוצי MQTT משתמשים בפורטים לא־סטנדרטיים (8081/8084/8884) שסינון רשת
  // (למשל רימון) עלול לחסום. לכן נוסף ערוץ HTTPS רגיל על פורט 443
  // (ntfy, הודעות מוצפנות בלבד, בחלקים) שעובר כמו גלישה רגילה.
  var BROKERS = [
    { name: 'Mosquitto', url: 'wss://test.mosquitto.org:8081' },
    { name: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt' },
    { name: 'EMQX-CN', url: 'wss://broker-cn.emqx.io:8084/mqtt' },
    { name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' }
  ];
  var HTTPS_HOSTS = ['https://ntfy.sh', 'https://ntfy.envs.net'];
  var cfg = load(LS_CFG, null);           // {secret, deviceId, autoApprove, lastApplied, rejected:[], enabled}
  var meta = load(LS_META, null) || { cycles: {}, tomb: {}, settingsHash: '', settingsAt: 0, prepHash: '', prepAt: 0 };
  var pending = load(LS_PEND, null);      // {hash, snapshot, at}
  var clients = [], publishTimer = null, lastPubHash = '', channel = '', encKey = null;
  var diag = { transports: {}, lastSendOk: 0, lastRecv: 0, lastError: '', dirty: false, sending: false };
  function tState(name, state, err) {
    var t = diag.transports[name] || (diag.transports[name] = {});
    t.state = state; t.at = Date.now();
    if (state === 'ok') { t.lastOk = Date.now(); t.err = ''; }
    if (err) { t.err = err; diag.lastError = name + ': ' + err; }
    updateStatus();
  }
  function connectedCount() {
    return clients.filter(function (c) { return c.isAlive(); }).length +
      HTTPS_HOSTS.filter(function (h) { var t = diag.transports[h.replace('https://', '')]; return t && t.state === 'ok'; }).length;
  }
  var conflicts = load('atim_sync_conflicts_v1', []);

  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function toast(m) { if (typeof showToast === 'function') showToast(m); }
  function b64e(buf) { var u = new Uint8Array(buf), s = ''; for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
  function b64d(str) { return Uint8Array.from(atob(str), function (c) { return c.charCodeAt(0); }); }
  function hex(buf) { return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''); }
  function sha(str) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(str)).then(hex); }
  function stable(o) {
    if (o === null || typeof o !== 'object') return JSON.stringify(o);
    if (Array.isArray(o)) return '[' + o.map(stable).join(',') + ']';
    return '{' + Object.keys(o).sort().map(function (k) { return JSON.stringify(k) + ':' + stable(o[k]); }).join(',') + '}';
  }

  // ---------- pairing code (base32) ----------
  // 32 תווים בדיוק. בגרסה הקודמת היו 31 בלבד, ולכן כל מקטע שערכו 31
  // הודפס כ״undefined״ והקוד נדחה במכשיר השני. ה־L נוסף בסוף (ערך 31)
  // כדי שקודים תקינים מהגרסה הקודמת ימשיכו להתפענח לאותו מפתח.
  var B32 = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789L';
  var CODE_LEN = 32; // 20 בתים = 160 ביט = 32 תווי base32
  function toCode(bytes) {
    var bits = 0, val = 0, out = '';
    bytes.forEach(function (b) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } });
    if (bits > 0) out += B32[(val << (5 - bits)) & 31];
    return out.replace(/(.{4})/g, '$1-').replace(/-$/, '');
  }
  function cleanCode(code) {
    // סובלני להקלדה: רווחים/מקפים לא חשובים, ו־I/1 נקראים כ־L (אין I/1 בקוד).
    return String(code || '').toUpperCase().replace(/[I1]/g, 'L').replace(/[^A-Z2-9]/g, '');
  }
  function fromCode(code) {
    var clean = cleanCode(code), bits = 0, val = 0, out = [];
    if (clean.length !== CODE_LEN) return null;
    for (var i = 0; i < clean.length; i++) {
      var idx = B32.indexOf(clean[i]); if (idx < 0) return null;
      val = (val << 5) | idx; bits += 5;
      if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
    }
    return out.length === 20 ? new Uint8Array(out) : null;
  }

  // ---------- crypto ----------
  function derive(secretBytes) {
    return crypto.subtle.importKey('raw', secretBytes, 'HKDF', false, ['deriveKey', 'deriveBits']).then(function (base) {
      var salt = new TextEncoder().encode('atim-sync-v1');
      return Promise.all([
        crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: salt, info: new TextEncoder().encode('enc') },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
        crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt, info: new TextEncoder().encode('topic') }, base, 160)
      ]);
    }).then(function (r) { encKey = r[0]; channel = 'atim/' + hex(r[1]); });
  }
  function encryptObj(obj) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, encKey, new TextEncoder().encode(JSON.stringify(obj)))
      .then(function (ct) { return JSON.stringify({ v: 1, iv: b64e(iv), data: b64e(ct) }); });
  }
  function decryptObj(text) {
    var o = JSON.parse(text);
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(o.iv) }, encKey, b64d(o.data))
      .then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
  }

  // ---------- change stamping (diff polling, no monkey-patching) ----------
  function cycHash(c) { var x = Object.assign({}, c); delete x._u; return stable(x); }
  function stampChanges() {
    var now = Date.now(), changed = false, seen = {};
    (appState.cycles || []).forEach(function (c) {
      seen[c.id] = 1;
      var h = cycHash(c), m = meta.cycles[c.id];
      if (!m) { meta.cycles[c.id] = { hash: h, at: c._u || now }; if (!c._u) c._u = now; changed = true; }
      else if (m.hash !== h) { c._u = Math.max(now, (c._u || 0) + 1); meta.cycles[c.id] = { hash: cycHash(c), at: c._u }; changed = true; }
      else if (c._u && m.at !== c._u) { meta.cycles[c.id] = { hash: h, at: c._u }; }
      if (meta.tomb[c.id] && (c._u || 0) > meta.tomb[c.id]) delete meta.tomb[c.id];
    });
    Object.keys(meta.cycles).forEach(function (id) {
      if (!seen[id] && !meta.tomb[id]) { meta.tomb[id] = now; changed = true; }
    });
    var sh = stable(appState.settings || {});
    if (sh !== meta.settingsHash) { if (meta.settingsHash) meta.settingsAt = now; meta.settingsHash = sh; changed = true; }
    var ph = stable({ prep: appState.prep || {}, prepCustom: appState.prepCustom || [] });
    if (ph !== meta.prepHash) { if (meta.prepHash) meta.prepAt = now; meta.prepHash = ph; changed = true; }
    if (changed) save(LS_META, meta);
    return changed;
  }
  function snapshot() {
    return {
      v: 1, device: cfg.deviceId, ts: Date.now(),
      state: JSON.parse(JSON.stringify({
        settings: appState.settings, cycles: appState.cycles,
        prep: appState.prep || {}, prepCustom: appState.prepCustom || [], reminders: !!appState.reminders
      })),
      tomb: meta.tomb, settingsAt: meta.settingsAt, prepAt: meta.prepAt
    };
  }

  // ---------- merge: per-record last-writer-wins, loser kept locally ----------
  function mergeSnapshot(local, snap, localMeta) {
    var out = JSON.parse(JSON.stringify(local)), notes = { added: 0, changed: 0, deleted: 0, conflicts: [] };
    var byId = {}; out.cycles.forEach(function (c) { byId[c.id] = c; });
    (snap.state.cycles || []).forEach(function (rc) {
      var lc = byId[rc.id];
      if (!lc) {
        if (localMeta.tomb[rc.id] && localMeta.tomb[rc.id] >= (rc._u || 0)) return;
        out.cycles.push(JSON.parse(JSON.stringify(rc))); notes.added++;
      } else if (cycHash(lc) !== cycHash(rc)) {
        if ((rc._u || 0) > (lc._u || 0)) {
          notes.conflicts.push({ id: rc.id, kept: 'remote', local: lc, remote: rc, at: Date.now() });
          out.cycles[out.cycles.indexOf(lc)] = JSON.parse(JSON.stringify(rc)); notes.changed++;
        } else if ((lc._u || 0) > (rc._u || 0)) {
          notes.conflicts.push({ id: rc.id, kept: 'local', local: lc, remote: rc, at: Date.now() });
        }
      }
    });
    Object.keys(snap.tomb || {}).forEach(function (id) {
      var lc = out.cycles.find(function (c) { return c.id === id; });
      if (lc && snap.tomb[id] >= (lc._u || 0)) {
        notes.conflicts.push({ id: id, kept: 'deleted-remote', local: lc, at: Date.now() });
        out.cycles = out.cycles.filter(function (c) { return c.id !== id; }); notes.deleted++;
      }
    });
    out.cycles.sort(function (a, b) { return (b.startDate || '').localeCompare(a.startDate || ''); });
    var localIsDefault = typeof defaultState !== 'undefined' && stable(out.settings) === stable(defaultState.settings);
    if (((snap.settingsAt || 0) > (localMeta.settingsAt || 0) || (localIsDefault && (snap.settingsAt || 0) >= (localMeta.settingsAt || 0))) && stable(snap.state.settings) !== stable(out.settings)) {
      out.settings = JSON.parse(JSON.stringify(snap.state.settings)); notes.settings = true;
    }
    if ((snap.prepAt || 0) > (localMeta.prepAt || 0) || ((snap.prepAt || 0) === 0 && (localMeta.prepAt || 0) === 0)) {
      out.prep = JSON.parse(JSON.stringify(snap.state.prep || {}));
      var union = (out.prepCustom || []).slice();
      (snap.state.prepCustom || []).forEach(function (x) { if (union.indexOf(x) < 0) union.push(x); });
      out.prepCustom = union;
    }
    return { state: out, notes: notes };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { mergeSnapshot: mergeSnapshot, stable: stable, toCode: toCode, fromCode: fromCode, cleanCode: cleanCode };

  // ---------- minimal MQTT 3.1.1 over WebSocket ----------
  function encLen(n) { var o = []; do { var d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; o.push(d); } while (n); return o; }
  function utf(s) { var b = new TextEncoder().encode(s); return [b.length >> 8, b.length & 255].concat(Array.from(b)); }
  function pkt(t, p) { return new Uint8Array([t].concat(encLen(p.length), p)); }
  var pidSeq = 1;
  function mqttClient(broker) {
    var ws = null, buf = new Uint8Array(0), alive = false, pingT = null, retryT = null, retry = 2000, lastPacket = 0;
    var acks = {};
    function send(bytes) { if (ws && ws.readyState === 1) { ws.send(bytes); return true; } return false; }
    function connect() {
      if (!cfg || !cfg.enabled || (ws && ws.readyState <= 1)) return;
      tState(broker.name, 'connecting');
      try { ws = new WebSocket(broker.url, 'mqtt'); } catch (e) { tState(broker.name, 'error', 'WebSocket נכשל'); return schedule(); }
      ws.binaryType = 'arraybuffer';
      var openT = setTimeout(function () { if (!alive) { tState(broker.name, 'error', 'אין תשובה מהמתווך (ייתכן חסימה)'); try { ws.close(); } catch (e) {} } }, 12000);
      ws.onopen = function () {
        send(pkt(0x10, utf('MQTT').concat([4, 2, 0, 60], utf('atim-' + cfg.deviceId + '-' + Math.random().toString(16).slice(2, 8)))));
      };
      ws.onmessage = function (ev) {
        lastPacket = Date.now();
        var d = new Uint8Array(ev.data), nb = new Uint8Array(buf.length + d.length);
        nb.set(buf); nb.set(d, buf.length); buf = nb;
        while (buf.length >= 2) {
          var mult = 1, len = 0, i = 1, ok = true;
          while (i < buf.length) { var b = buf[i++]; len += (b & 127) * mult; mult *= 128; if (!(b & 128)) break; if (i > 5) { ok = false; break; } }
          if (!ok || buf.length < i + len) break;
          var head = buf[0], body = buf.slice(i, i + len); buf = buf.slice(i + len);
          handle(head, body);
        }
      };
      ws.onclose = function (ev) {
        clearTimeout(openT);
        var was = alive; alive = false;
        Object.keys(acks).forEach(function (k) { acks[k](false); delete acks[k]; });
        if (cfg && cfg.enabled) tState(broker.name, 'error', was ? 'החיבור נסגר' : 'לא ניתן להתחבר (ייתכן חסימה)');
        schedule();
      };
      ws.onerror = function () { tState(broker.name, 'error', 'שגיאת רשת'); try { ws.close(); } catch (e) {} };
      function handle(head, body) {
        var type = head >> 4;
        if (type === 2) { // CONNACK
          clearTimeout(openT);
          if (body[1] !== 0) { tState(broker.name, 'error', 'המתווך דחה את החיבור (' + body[1] + ')'); try { ws.close(); } catch (e) {} return; }
          alive = true; retry = 2000; tState(broker.name, 'ok');
          var spid = pidSeq++ & 0xffff;
          send(pkt(0x82, [spid >> 8, spid & 255].concat(utf(channel + '/+'), [1])));
          clearInterval(pingT);
          pingT = setInterval(function () {
            if (Date.now() - lastPacket > 100000) { try { ws.close(); } catch (e) {} return; }
            send(pkt(0xC0, []));
          }, 40000);
          publish(false);
        } else if (type === 3) { // PUBLISH
          var qos = (head >> 1) & 3, tl = (body[0] << 8) | body[1];
          var topic = new TextDecoder().decode(body.slice(2, 2 + tl)), off = 2 + tl;
          if (qos > 0) { var pid = (body[off] << 8) | body[off + 1]; off += 2; send(pkt(0x40, [pid >> 8, pid & 255])); }
          var payload = new TextDecoder().decode(body.slice(off));
          if (topic !== channel + '/' + cfg.deviceId && payload) { tState(broker.name, 'ok'); onRemote(payload); }
        } else if (type === 4) { // PUBACK — אישור שליחה אמיתי מהמתווך
          var apid = (body[0] << 8) | body[1];
          if (acks[apid]) { acks[apid](true); delete acks[apid]; }
        }
      }
    }
    function schedule() {
      if (!cfg || !cfg.enabled || retryT) return;
      retryT = setTimeout(function () { retryT = null; connect(); }, retry = Math.min(retry * 1.6, 60000));
    }
    return {
      name: broker.name,
      start: connect,
      isAlive: function () { return alive; },
      publish: function (topic, payload) {
        if (!alive) return Promise.resolve(false);
        var pid = pidSeq++ & 0xffff; if (!pid) pid = pidSeq++ & 0xffff;
        return new Promise(function (resolve) {
          var to = setTimeout(function () { delete acks[pid]; resolve(false); }, 8000);
          acks[pid] = function (ok) { clearTimeout(to); resolve(ok); };
          if (!send(pkt(0x33, utf(topic).concat([pid >> 8, pid & 255], Array.from(new TextEncoder().encode(payload)))))) {
            clearTimeout(to); delete acks[pid]; resolve(false);
          }
        });
      },
      stop: function () {
        clearInterval(pingT); clearTimeout(retryT); retryT = null;
        if (ws) { ws.onclose = null; ws.onerror = null; try { ws.close(); } catch (e) {} }
        alive = false;
      }
    };
  }

  // ---------- HTTPS transport (port 443, chunked encrypted blob) ----------
  function httpsTopic() { return 'atim-' + channel.slice(5); }
  function chunkBlob(blob, id) {
    var size = 2400, n = Math.ceil(blob.length / size), out = [];
    for (var i = 0; i < n; i++)
      out.push(JSON.stringify({ d: cfg.deviceId, id: id, i: i, n: n, data: blob.slice(i * size, (i + 1) * size) }));
    return out;
  }
  var assembled = {}, completedBlobs = {};
  function feedChunk(text) {
    var c; try { c = JSON.parse(text); } catch (e) { return; }
    if (!c || c.d === cfg.deviceId || !c.id || typeof c.i !== 'number' || !c.n) return;
    var key = c.d + ':' + c.id;
    if (completedBlobs[key]) return;
    var a = assembled[key] || (assembled[key] = { n: c.n, parts: {}, got: 0, at: Date.now() });
    if (a.parts[c.i] === undefined) { a.parts[c.i] = c.data; a.got++; }
    if (a.got >= a.n) {
      var blob = '';
      for (var i = 0; i < a.n; i++) blob += a.parts[i] || '';
      delete assembled[key]; completedBlobs[key] = Date.now();
      onRemote(blob);
    }
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports.chunkBlob = chunkBlob; module.exports.feedChunk = feedChunk;
  }
  function fetchT(url, opts) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var to = ctl ? setTimeout(function () { ctl.abort(); }, 12000) : null;
    opts = opts || {}; if (ctl) opts.signal = ctl.signal;
    return fetch(url, opts).then(function (r) { if (to) clearTimeout(to); return r; },
      function (e) { if (to) clearTimeout(to); throw e; });
  }
  function httpsPublish(blob, id) {
    var chunks = chunkBlob(blob, id);
    function toHost(host) {
      var name = host.replace('https://', '');
      var chain = Promise.resolve(true);
      chunks.forEach(function (ch) {
        chain = chain.then(function (ok) {
          if (!ok) return false;
          return fetchT(host + '/' + httpsTopic(), { method: 'POST', body: ch })
            .then(function (r) { return r.ok; }, function () { return false; });
        });
      });
      return chain.then(function (ok) {
        tState(name, ok ? 'ok' : 'error', ok ? '' : 'שליחת HTTPS נכשלה');
        return ok;
      });
    }
    return toHost(HTTPS_HOSTS[0]).then(function (ok) {
      return ok ? true : toHost(HTTPS_HOSTS[1]);
    });
  }
  var polling = false;
  function httpsPoll() {
    if (!cfg || !cfg.enabled || !channel || polling) return Promise.resolve(false);
    polling = true;
    var jobs = HTTPS_HOSTS.map(function (host) {
      var name = host.replace('https://', '');
      return fetchT(host + '/' + httpsTopic() + '/json?poll=1&since=12h')
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
        .then(function (text) {
          tState(name, 'ok');
          text.split('\n').forEach(function (line) {
            if (!line.trim()) return;
            try { var m = JSON.parse(line); if (m.event === 'message' && m.message) feedChunk(m.message); } catch (e) {}
          });
          return true;
        })
        .catch(function (e) { tState(name, 'error', 'בדיקת HTTPS נכשלה'); return false; });
    });
    return Promise.all(jobs).then(function (r) { polling = false; return r.indexOf(true) >= 0; });
  }

  function publish(force) {
    if (!cfg || !cfg.enabled || !encKey || diag.sending) return Promise.resolve(false);
    stampChanges();
    var snap = snapshot();
    return sha(stable(snap.state) + stable(snap.tomb)).then(function (h) {
      if (!force && h === lastPubHash && !diag.dirty) return true;
      diag.sending = true; updateStatus();
      return encryptObj(snap).then(function (blob) {
        var jobs = clients.map(function (c) { return c.publish(channel + '/' + cfg.deviceId, blob); });
        jobs.push(httpsPublish(blob, h.slice(0, 16)));
        return Promise.all(jobs).then(function (results) {
          diag.sending = false;
          var ok = results.indexOf(true) >= 0;
          if (ok) {
            // רק אישור אמיתי (PUBACK או HTTP 200) נחשב ״נשלח״.
            lastPubHash = h; diag.dirty = false; diag.lastSendOk = Date.now();
            cfg.lastPubAt = diag.lastSendOk; save(LS_CFG, cfg);
          } else {
            diag.dirty = true;
            diag.lastError = 'השליחה לא אושרה באף ערוץ — ינוסה שוב';
            setTimeout(function () { publish(true); }, 30000);
          }
          updateStatus();
          return ok;
        });
      });
    }).catch(function (e) {
      diag.sending = false; diag.dirty = true;
      diag.lastError = 'שגיאת שליחה: ' + (e && e.message ? e.message : e);
      updateStatus(); return false;
    });
  }
  function schedulePublish() { clearTimeout(publishTimer); publishTimer = setTimeout(function () { publish(false); }, 1500); }

  function onRemote(blob) {
    sha(blob).then(function (h) {
      if (h === cfg.lastApplied || (cfg.rejected || []).indexOf(h) >= 0) return;
      if (pending && pending.hash === h) return;
      decryptObj(blob).then(function (snap) {
        if (!snap || snap.device === cfg.deviceId || !snap.state) return;
        diag.lastRecv = Date.now(); updateStatus();
        // האם באמת יש שינוי מול המקומי?
        var probe = mergeSnapshot(appState, snap, meta);
        if (stable(probe.state) === stable(appState) && !probe.notes.conflicts.length) {
          cfg.lastApplied = h; save(LS_CFG, cfg); notifyNative(h); return;
        }
        pending = { hash: h, snapshot: snap, at: Date.now() };
        save(LS_PEND, pending); notifyNative(h);
        if (cfg.autoApprove) applyPending();
        else { renderBanner(); updateStatus(); toast('יש עדכון ממתין לאישור'); }
      }).catch(function () {
        diag.lastError = 'התקבלה הודעה שלא ניתן לפענח — ודאו שאותו קוד צימוד בשני המכשירים';
        updateStatus();
      });
    });
  }
  function applyPending() {
    if (!pending) return;
    var res = mergeSnapshot(appState, pending.snapshot, meta);
    if (res.notes.conflicts.length) {
      conflicts = conflicts.concat(res.notes.conflicts).slice(-20);
      save('atim_sync_conflicts_v1', conflicts);
    }
    appState = res.state;
    Object.keys(pending.snapshot.tomb || {}).forEach(function (id) {
      meta.tomb[id] = Math.max(meta.tomb[id] || 0, pending.snapshot.tomb[id]);
    });
    meta.settingsAt = Math.max(meta.settingsAt, pending.snapshot.settingsAt || 0);
    meta.prepAt = Math.max(meta.prepAt, pending.snapshot.prepAt || 0);
    cfg.lastApplied = pending.hash; pending = null;
    localStorage.removeItem(LS_PEND); save(LS_CFG, cfg); save(LS_META, meta);
    persistState(); stampChanges(); renderAll(); renderBanner(); updateStatus();
    notifyNative(cfg.lastApplied);
    toast('העדכון אושר וסונכרן ✓');
    publish(true);
  }
  function rejectPending() {
    if (!pending) return;
    cfg.rejected = (cfg.rejected || []).concat([pending.hash]).slice(-10);
    pending = null; localStorage.removeItem(LS_PEND); save(LS_CFG, cfg);
    renderBanner(); updateStatus(); toast('העדכון נדחה');
  }
  function notifyNative(hash) {
    try {
      if (window.AndroidBridge && AndroidBridge.setSyncChannel)
        AndroidBridge.setSyncChannel(channel, cfg.deviceId, hash || cfg.lastApplied || '');
    } catch (e) {}
  }

  // ---------- UI ----------
  var ui = {};
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function pendingSummary() {
    if (!pending) return '';
    var n = mergeSnapshot(appState, pending.snapshot, meta).notes, parts = [];
    if (n.added) parts.push(n.added + ' רשומות חדשות');
    if (n.changed) parts.push(n.changed + ' רשומות עודכנו');
    if (n.deleted) parts.push(n.deleted + ' רשומות נמחקו');
    if (n.settings) parts.push('הגדרות עודכנו');
    if (n.conflicts.length) parts.push('שינוי מקביל — הגרסה שלא נבחרה נשמרת במכשיר');
    return parts.join(' · ') || 'עדכון מהמכשיר השני';
  }
  function renderBanner() {
    var host = document.getElementById('view-dashboard');
    if (!host) return;
    var old = document.getElementById('syncBanner'); if (old) old.remove();
    if (!pending) return;
    var card = el('div', 'card'); card.id = 'syncBanner';
    card.style.cssText = 'border:1.5px solid var(--accent);margin-bottom:12px';
    card.appendChild(el('h3', 'card-title', 'עדכון ממתין לאישור'));
    var p = el('p', '', pendingSummary()); p.style.cssText = 'line-height:1.7;font-size:.94rem';
    card.appendChild(p);
    var row = el('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';
    var ok = el('button', 'btn btn-primary btn-sm', '✓ אישור וסנכרון'); ok.onclick = applyPending;
    var no = el('button', 'btn btn-outline btn-sm', 'דחייה'); no.onclick = rejectPending;
    row.appendChild(ok); row.appendChild(no); card.appendChild(row);
    host.insertBefore(card, host.firstChild);
  }
  function fmtTime(t) {
    return t ? new Date(t).toLocaleString('he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—';
  }
  function diagText() {
    var lines = [];
    Object.keys(diag.transports).forEach(function (name) {
      var t = diag.transports[name];
      lines.push(name + ': ' + (t.state === 'ok' ? 'מחובר' : t.state === 'connecting' ? 'מתחבר…' : 'לא מחובר') +
        (t.err ? ' (' + t.err + ')' : ''));
    });
    lines.push('שליחה מאושרת אחרונה: ' + fmtTime(diag.lastSendOk || (cfg && cfg.lastPubAt)));
    lines.push('קבלה אחרונה מהמכשיר השני: ' + fmtTime(diag.lastRecv));
    lines.push('ממתין לאישור: ' + (pending ? 'כן' : 'לא'));
    if (diag.dirty) lines.push('יש שינוי שטרם נשלח — ינוסה שוב אוטומטית');
    if (diag.lastError) lines.push('שגיאה אחרונה: ' + diag.lastError);
    return lines.join('\n');
  }
  function updateStatus() {
    if (!ui.status) return;
    if (!cfg || !cfg.enabled) { ui.status.textContent = 'כבוי — הנתונים על המכשיר הזה בלבד.'; if (ui.diag) ui.diag.textContent = ''; return; }
    var n = connectedCount();
    ui.status.textContent = diag.sending ? 'שולח…' :
      (n > 0 ? 'מחובר (' + n + ' ערוצים) · ' : 'אין חיבור כרגע · ') +
      'נשלח ואושר ' + fmtTime(diag.lastSendOk || cfg.lastPubAt) +
      (pending ? ' · יש עדכון ממתין לאישור' : '');
    if (ui.diag) ui.diag.textContent = diagText();
  }
  function renderCard() {
    var host = document.getElementById('view-settings'); if (!host || ui.card) return;
    var card = el('div', 'card'); ui.card = card;
    card.appendChild(el('h3', 'card-title', '🔐 סנכרון שיתופי מוצפן'));
    var intro = el('p', '', 'שינוי במכשיר אחד מתעדכן בשני, אחרי אישור. מוצפן מקצה לקצה — רק המכשירים עם קוד הצימוד יכולים לקרוא.');
    intro.style.cssText = 'line-height:1.7;font-size:.94rem'; card.appendChild(intro);
    ui.status = el('p', ''); ui.status.style.cssText = 'font-weight:700;margin:8px 0'; card.appendChild(ui.status);
    ui.diag = el('pre', '');
    ui.diag.style.cssText = 'white-space:pre-wrap;font-size:.82rem;line-height:1.6;color:var(--text-muted);background:rgba(127,127,127,.08);border-radius:10px;padding:8px 10px;margin:6px 0;font-family:inherit';
    card.appendChild(ui.diag);

    ui.offBox = el('div');
    var b1 = el('button', 'btn btn-primary btn-sm', 'הפעלה ויצירת קוד צימוד');
    b1.onclick = function () {
      askConfirm('להפעיל סנכרון מוצפן? הנתונים יישלחו מוצפנים בלבד, ורק למכשיר עם קוד הצימוד.').then(function (yes) {
        if (!yes) return;
        var secret = crypto.getRandomValues(new Uint8Array(20));
        startSync(secret, true);
      });
    };
    var joinRow = el('div'); joinRow.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';
    ui.codeInput = el('input'); ui.codeInput.placeholder = 'קוד צימוד מהמכשיר השני';
    ui.codeInput.style.cssText = 'flex:1;min-width:180px;direction:ltr;text-align:center';
    ui.codeInput.setAttribute('autocomplete', 'off');
    ui.codeInput.setAttribute('autocapitalize', 'characters');
    ui.codeInput.setAttribute('spellcheck', 'false');
    var b2 = el('button', 'btn btn-outline btn-sm', 'הצטרפות עם קוד');
    b2.onclick = function () {
      var secret = fromCode(ui.codeInput.value);
      if (!secret) {
        var n = cleanCode(ui.codeInput.value).length;
        return toast(n !== CODE_LEN
          ? 'קוד לא תקין — צריך 32 תווים, הוזנו ' + n + '. ודאו ששני המכשירים מעודכנים וקראו את הקוד מחדש.'
          : 'קוד לא תקין — בדקו כל תו מול המכשיר השני.');
      }
      askConfirm('להצטרף לסנכרון? עדכונים מהמכשיר השני יגיעו לאישורך לפני שייכנסו לתוקף.').then(function (yes) {
        if (yes) startSync(secret, false);
      });
    };
    joinRow.appendChild(ui.codeInput); joinRow.appendChild(b2);
    ui.offBox.appendChild(b1); ui.offBox.appendChild(joinRow); card.appendChild(ui.offBox);

    ui.onBox = el('div');
    ui.codeShow = el('p', ''); ui.codeShow.style.cssText = 'direction:ltr;text-align:center;font-size:1.15rem;font-weight:800;letter-spacing:1px;margin:8px 0;word-break:break-all';
    var warn = el('p', '', 'הקוד הוא המפתח — לשתף רק עם בן/בת הזוג, פנים אל פנים. מי שיש לו את הקוד יכול לקרוא ולעדכן.');
    warn.style.cssText = 'font-size:.88rem;color:var(--text-muted);line-height:1.6';
    var row = el('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px';
    var bCopy = el('button', 'btn btn-outline btn-sm', 'העתקת הקוד');
    bCopy.onclick = function () {
      var code = ui.codeShow.textContent;
      function done() { toast('הקוד הועתק — להדביק רק במכשיר של בן/בת הזוג'); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, function () { toast(code); });
      else toast(code);
    };
    var bSync = el('button', 'btn btn-outline btn-sm', 'סנכרון עכשיו');
    bSync.onclick = function () {
      toast('מסנכרן…');
      Promise.all([publish(true), httpsPoll()]).then(function (r) {
        toast(r[0] ? 'נשלח ואושר ✓' : 'לא נשלח — ראו אבחון למטה');
        updateStatus();
      });
    };
    var bDiag = el('button', 'btn btn-outline btn-sm', 'העתקת אבחון');
    bDiag.onclick = function () {
      var text = 'אבחון סנכרון\n' + diagText();
      if (navigator.clipboard && navigator.clipboard.writeText)
        navigator.clipboard.writeText(text).then(function () { toast('האבחון הועתק'); }, function () { toast(text); });
      else toast(text);
    };
    var bAuto = el('button', 'btn btn-outline btn-sm', '');
    ui.bAuto = bAuto;
    bAuto.onclick = function () {
      cfg.autoApprove = !cfg.autoApprove; save(LS_CFG, cfg); refreshCard();
      toast(cfg.autoApprove ? 'אישור אוטומטי הופעל' : 'אישור ידני — כל עדכון ימתין לאישורך');
      if (cfg.autoApprove && pending) applyPending();
    };
    var bOff = el('button', 'btn btn-sm', 'כיבוי סנכרון');
    bOff.style.cssText = 'background:var(--danger-soft);color:var(--danger)';
    bOff.onclick = function () {
      askConfirm('לכבות סנכרון במכשיר הזה? הנתונים המקומיים נשארים.').then(function (yes) { if (yes) stopSync(); });
    };
    row.appendChild(bCopy); row.appendChild(bSync); row.appendChild(bDiag); row.appendChild(bAuto); row.appendChild(bOff);
    ui.onBox.appendChild(ui.codeShow); ui.onBox.appendChild(warn); ui.onBox.appendChild(row);
    card.appendChild(ui.onBox);

    var privacy = host.querySelector('.card');
    if (privacy && privacy.nextSibling) host.insertBefore(card, privacy.nextSibling);
    else host.appendChild(card);
    refreshCard();
  }
  function refreshCard() {
    if (!ui.card) return;
    var on = !!(cfg && cfg.enabled);
    ui.offBox.style.display = on ? 'none' : '';
    ui.onBox.style.display = on ? '' : 'none';
    if (on) {
      ui.codeShow.textContent = toCode(b64d(cfg.secret));
      ui.bAuto.textContent = cfg.autoApprove ? 'אישור אוטומטי: פעיל' : 'אישור אוטומטי: כבוי';
    }
    updateStatus();
  }

  // ---------- in-app modal (confirm/prompt are dead in WebView without a chrome client) ----------
  var modalResolve = null;
  function modal(html, buttons) {
    return new Promise(function (resolve) {
      var old = document.getElementById('atimModal'); if (old) old.remove();
      var back = el('div'); back.id = 'atimModal';
      back.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px';
      var box = el('div', 'card'); box.style.cssText = 'max-width:420px;width:100%';
      box.innerHTML = html;
      var row = el('div'); row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:14px';
      buttons.forEach(function (b) {
        var btn = el('button', 'btn btn-sm ' + (b.primary ? 'btn-primary' : 'btn-outline'), b.label);
        btn.onclick = function () { back.remove(); resolve(b.value(box)); };
        row.appendChild(btn);
      });
      box.appendChild(row); back.appendChild(box); document.body.appendChild(back);
      var inp = box.querySelector('input'); if (inp) setTimeout(function () { inp.focus(); }, 50);
    });
  }
  if (typeof window !== 'undefined') window.askConfirmModal = function (msg) {
    return modal('<p style="line-height:1.7">' + msg + '</p>', [
      { label: 'אישור', primary: true, value: function () { return true; } },
      { label: 'ביטול', value: function () { return false; } }
    ]);
  };
  if (typeof window !== 'undefined') window.askPasswordModal = function () {
    return modal('<p style="line-height:1.7;margin-bottom:8px">סיסמת הגיבוי:</p><input type="password" id="modalPass" style="width:100%" autocomplete="off">', [
      { label: 'שחזור', primary: true, value: function (box) { return box.querySelector('#modalPass').value; } },
      { label: 'ביטול', value: function () { return null; } }
    ]);
  };
  function askConfirm(msg) { return window.askConfirmModal(msg); }

  // ---------- lifecycle ----------
  function startSync(secretBytes, isCreator) {
    cfg = {
      enabled: true, secret: b64e(secretBytes),
      deviceId: (cfg && cfg.deviceId) || Array.from(crypto.getRandomValues(new Uint8Array(6))).map(function (b) { return b.toString(16).padStart(2, '0'); }).join(''),
      autoApprove: false, lastApplied: '', rejected: [], lastPubAt: 0
    };
    save(LS_CFG, cfg);
    if (isCreator) { meta.settingsAt = Date.now(); meta.prepAt = Date.now(); save(LS_META, meta); }
    derive(secretBytes).then(function () {
      notifyNative('');
      clients.forEach(function (c) { c.stop(); });
      clients = BROKERS.map(mqttClient);
      clients.forEach(function (c) { c.start(); });
      httpsPoll(); publish(true);
      refreshCard();
      toast(isCreator ? 'הסנכרון הופעל — הזיני את הקוד במכשיר השני' : 'הצטרפת לסנכרון ✓');
    });
  }
  function stopSync() {
    clients.forEach(function (c) { c.stop(); }); clients = []; diag.transports = {}; diag.dirty = false;
    if (cfg) { cfg.enabled = false; save(LS_CFG, cfg); }
    try { if (window.AndroidBridge && AndroidBridge.clearSyncChannel) AndroidBridge.clearSyncChannel(); } catch (e) {}
    refreshCard(); toast('הסנכרון כובה');
  }
  function boot() {
    renderCard(); renderBanner();
    if (cfg && cfg.enabled && cfg.secret) {
      derive(b64d(cfg.secret)).then(function () {
        notifyNative(cfg.lastApplied || '');
        clients = BROKERS.map(mqttClient);
        clients.forEach(function (c) { c.start(); });
        httpsPoll(); publish(false);
        refreshCard();
      });
    }
    // שינוי מקומי -> פרסום מוצפן (בדיקת שינוי קלה, בלי להקפיא ממשק)
    var lastHash = '';
    setInterval(function () {
      if (!cfg || !cfg.enabled) return;
      var h = stable(appState);
      if (h !== lastHash) { lastHash = h; schedulePublish(); }
    }, 3000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && cfg && cfg.enabled) { httpsPoll(); publish(false); }
    });
    // בדיקת HTTPS תקופתית כשהאפליקציה פתוחה (ערוץ 443)
    setInterval(function () {
      if (cfg && cfg.enabled && !document.hidden) httpsPoll();
    }, 25000);
  }
  if (typeof document !== 'undefined' && typeof appState !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
