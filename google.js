/* Kết nối Google Calendar + Google Tasks bằng OAuth 2.0 (luồng chuyển hướng, chạy hoàn toàn trên trình duyệt).
   Không có máy chủ trung gian: token chỉ lưu trên thiết bị và gửi thẳng tới googleapis.com. */
(function (global) {
  'use strict';
  var SCOPES = [
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
    'https://www.googleapis.com/auth/tasks'
  ].join(' ');
  var K_TOKEN = 'lich.gtoken', K_STATE = 'lich.gstate', K_CLIENT = 'lich.clientId', K_EMAIL = 'lich.gemail';

  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function clientId() { return load(K_CLIENT) || (global.LICH_CONFIG && global.LICH_CONFIG.googleClientId) || ''; }
  function setClientId(id) { store(K_CLIENT, id ? id.trim() : null); }
  function redirectUri() { return location.origin + location.pathname.replace(/index\.html$/, ''); }

  function getToken() {
    try {
      var t = JSON.parse(load(K_TOKEN) || 'null');
      if (t && t.exp > Date.now() + 30000) return t.access_token;
    } catch (e) {}
    return null;
  }
  function hadSession() { return !!load(K_TOKEN); }
  function email() { return load(K_EMAIL) || ''; }

  function signIn(opts) {
    var id = clientId();
    if (!id) throw new Error('NO_CLIENT');
    var state = Math.random().toString(36).slice(2) + Date.now().toString(36);
    store(K_STATE, state);
    var p = {
      client_id: id, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPES,
      include_granted_scopes: 'true', state: state
    };
    var hint = email();
    if (opts && opts.reconnect && hint) p.login_hint = hint; else p.prompt = 'select_account consent';
    location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams(p).toString();
  }

  /** Gọi khi tải trang: đọc token từ #fragment sau khi Google chuyển hướng về. */
  function handleRedirect() {
    if (!location.hash || location.hash.length < 2) return null;
    var h = new URLSearchParams(location.hash.slice(1));
    if (!h.get('access_token') && !h.get('error')) return null;
    history.replaceState(null, '', location.pathname + location.search);
    var expected = load(K_STATE);
    store(K_STATE, null);
    if (h.get('error')) return { error: h.get('error') };
    if (!expected || h.get('state') !== expected) return { error: 'state_mismatch' };
    var granted = h.get('scope') || '';
    store(K_TOKEN, JSON.stringify({ access_token: h.get('access_token'), exp: Date.now() + (+h.get('expires_in') || 3600) * 1000 }));
    return { ok: true, partial: granted.indexOf('calendar.events') < 0 || granted.indexOf('/auth/tasks') < 0 };
  }

  function signOut() {
    var t = getToken();
    if (t) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(t), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }).catch(function () {});
    store(K_TOKEN, null); store(K_EMAIL, null);
  }

  function api(method, url, body) {
    var t = getToken();
    if (!t) return Promise.reject(new Error('AUTH'));
    var init = { method: method, headers: { Authorization: 'Bearer ' + t } };
    if (body !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    return fetch(url, init).then(function (r) {
      if (r.status === 401) { store(K_TOKEN, JSON.stringify({ access_token: '', exp: 0 })); throw new Error('AUTH'); } // giữ dấu "đã từng đăng nhập" để hiện nút Kết nối lại
      if (r.status === 204) return null;
      return r.json().then(function (j) {
        if (!r.ok) throw new Error((j && j.error && j.error.message) || ('HTTP ' + r.status));
        return j;
      });
    });
  }

  var CAL = 'https://www.googleapis.com/calendar/v3', TASKS = 'https://tasks.googleapis.com/tasks/v1';
  function q(o) { return '?' + new URLSearchParams(o).toString(); }

  function listCalendars() {
    return api('GET', CAL + '/users/me/calendarList' + q({ maxResults: 100 })).then(function (j) {
      var items = (j.items || []).filter(function (c) { return c.selected || c.primary; });
      var prim = items.filter(function (c) { return c.primary; })[0];
      if (prim) store(K_EMAIL, prim.id);
      return items.map(function (c) { return { id: c.id, name: c.summaryOverride || c.summary, color: c.backgroundColor, primary: !!c.primary }; });
    });
  }

  function listEvents(calId, timeMin, timeMax) {
    var out = [];
    function page(token) {
      var p = { timeMin: timeMin, timeMax: timeMax, singleEvents: 'true', orderBy: 'startTime', maxResults: 250 };
      if (token) p.pageToken = token;
      return api('GET', CAL + '/calendars/' + encodeURIComponent(calId) + '/events' + q(p)).then(function (j) {
        out = out.concat(j.items || []);
        return j.nextPageToken && out.length < 1000 ? page(j.nextPageToken) : out;
      });
    }
    return page();
  }

  function insertEvent(calId, ev) { return api('POST', CAL + '/calendars/' + encodeURIComponent(calId) + '/events', ev); }
  function deleteEvent(calId, id) { return api('DELETE', CAL + '/calendars/' + encodeURIComponent(calId) + '/events/' + encodeURIComponent(id)); }
  function findByPrivateProp(calId, key, val) {
    return api('GET', CAL + '/calendars/' + encodeURIComponent(calId) + '/events' +
      q({ privateExtendedProperty: key + '=' + val, maxResults: 250, singleEvents: 'true' })).then(function (j) { return j.items || []; });
  }

  function listTaskLists() { return api('GET', TASKS + '/users/@me/lists' + q({ maxResults: 100 })).then(function (j) { return j.items || []; }); }
  function listTasks(listId) {
    return api('GET', TASKS + '/lists/' + encodeURIComponent(listId) + '/tasks' +
      q({ showCompleted: 'true', showHidden: 'true', maxResults: 100 })).then(function (j) { return j.items || []; });
  }
  function insertTask(listId, t) { return api('POST', TASKS + '/lists/' + encodeURIComponent(listId) + '/tasks', t); }
  function patchTask(listId, id, t) { return api('PATCH', TASKS + '/lists/' + encodeURIComponent(listId) + '/tasks/' + encodeURIComponent(id), t); }
  function deleteTask(listId, id) { return api('DELETE', TASKS + '/lists/' + encodeURIComponent(listId) + '/tasks/' + encodeURIComponent(id)); }

  global.GoogleSync = {
    clientId: clientId, setClientId: setClientId, redirectUri: redirectUri, getToken: getToken, hadSession: hadSession,
    email: email, signIn: signIn, signOut: signOut, handleRedirect: handleRedirect,
    listCalendars: listCalendars, listEvents: listEvents, insertEvent: insertEvent, deleteEvent: deleteEvent,
    findByPrivateProp: findByPrivateProp,
    listTaskLists: listTaskLists, listTasks: listTasks, insertTask: insertTask, patchTask: patchTask, deleteTask: deleteTask
  };
})(window);
