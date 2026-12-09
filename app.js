(function () {
  'use strict';
  var L = window.Lunar, G = window.GoogleSync, H = window.HOLIDAYS;
  var $ = function (id) { return document.getElementById(id); };
  var WD = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  var WD_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  var THAN = ['Thanh Long', 'Minh Đường', 'Thiên Hình', 'Chu Tước', 'Kim Quỹ', 'Kim Đường', 'Bạch Hổ', 'Ngọc Đường', 'Thiên Lao', 'Huyền Vũ', 'Tư Mệnh', 'Câu Trần'];
  var THAN_TOT = [1, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0];
  var THANH_LONG_START = [0, 0, 2, 4, 6, 8, 10, 0, 2, 4, 6, 8, 10]; // theo tháng âm 1..12 → chi bắt đầu Thanh Long

  // ---------- tiện ích ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(y, m, d) { return y + '-' + pad(m) + '-' + pad(d); }
  function dateKey(dt) { return ymd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function lunarMonthName(m, leap) { return (m === 1 ? 'Giêng' : m === 12 ? 'Chạp' : String(m)) + (leap ? ' nhuận' : ''); }
  function today() { var t = new Date(); return { d: t.getDate(), m: t.getMonth() + 1, y: t.getFullYear() }; }
  function daysBetween(a, b) { return Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000); }
  var toastTimer;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2800);
  }

  // ---------- trạng thái ----------
  var settings = lsGet('lich.settings', { weekStart: 1, theme: 'auto' });
  var myEvents = lsGet('lich.events', []);
  var t0 = today();
  var view = { y: t0.y, m: t0.m };
  var sel = { d: t0.d, m: t0.m, y: t0.y };
  var gs = { calendars: [], byDay: {}, rangeKey: '', taskLists: [], listId: lsGet('lich.taskList', ''), tasks: [], tasksByDay: {}, loading: false };

  function applyTheme() {
    if (settings.theme === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', settings.theme);
  }

  // ---------- âm lịch & lễ ----------
  function lunarOf(d, m, y) { return L.solar2lunar(d, m, y); }
  function holidaysOf(d, m, y, l) {
    var out = [], s = H.solar[d + '-' + m];
    if (s) out.push(s);
    if (!l.leap) {
      var lu = H.lunar[l.day + '-' + l.month];
      if (lu) out.push(lu);
      if (l.month === 12 && l.day === L.lunarMonthLength(l)) out.push({ name: 'Tất niên – Giao thừa', off: true });
    }
    return out;
  }
  function myEventsOn(d, m, y, l) {
    var len = null;
    return myEvents.filter(function (e) {
      if (e.type === 'solar') return e.d === d && e.m === m;
      if (l.leap || e.m !== l.month) return false;
      if (e.d === l.day) return true;
      if (e.d === 30 && l.day === 29) { len = len || L.lunarMonthLength(l); return len === 29; } // tháng thiếu: giỗ ngày 30 làm ngày 29
      return false;
    });
  }
  function ngayHoangDao(l, jd) {
    var idx = ((jd + 1) % 12 - THANH_LONG_START[l.month] + 12) % 12;
    return { than: THAN[idx], tot: !!THAN_TOT[idx] };
  }
  function nextOccurrence(e, from) {
    if (e.type === 'solar') {
      for (var y = from.y; y <= from.y + 8; y++) {
        var dt = new Date(y, e.m - 1, e.d);
        if (dt.getMonth() !== e.m - 1) continue; // 29/2
        var c = { d: e.d, m: e.m, y: y };
        if (daysBetween(from, c) >= 0) return c;
      }
      return null;
    }
    var lf = lunarOf(from.d, from.m, from.y);
    for (var ly = lf.year - 1; ly <= lf.year + 2; ly++) {
      var s = L.lunar2solar(e.d, e.m, ly, false) || (e.d === 30 ? L.lunar2solar(29, e.m, ly, false) : null);
      if (!s) continue;
      var o = { d: s[0], m: s[1], y: s[2] };
      if (daysBetween(from, o) >= 0) return o;
    }
    return null;
  }

  // ---------- lịch tháng ----------
  function gridRange() {
    var first = new Date(view.y, view.m - 1, 1);
    var offset = (first.getDay() - settings.weekStart + 7) % 7;
    var dim = new Date(view.y, view.m, 0).getDate();
    var rows = Math.ceil((offset + dim) / 7);
    var start = new Date(view.y, view.m - 1, 1 - offset);
    var end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + rows * 7);
    return { start: start, end: end, cells: rows * 7 };
  }

  function renderWeekdays() {
    var h = '';
    for (var i = 0; i < 7; i++) { var w = (settings.weekStart + i) % 7; h += '<div class="' + (w === 0 ? 'sun' : '') + '">' + WD_SHORT[w] + '</div>'; }
    $('weekdays').innerHTML = h;
  }

  function renderMonth() {
    var r = gridRange(), h = '', t = today();
    $('mTitle').textContent = 'Tháng ' + view.m + ', ' + view.y;
    var l1 = lunarOf(1, view.m, view.y), dim = new Date(view.y, view.m, 0).getDate(), l2 = lunarOf(dim, view.m, view.y);
    $('mLunar').textContent = l1.year === l2.year
      ? 'Âm lịch: tháng ' + lunarMonthName(l1.month, l1.leap) + ' – ' + lunarMonthName(l2.month, l2.leap) + ' năm ' + L.canChiYear(l1.year)
      : 'Âm lịch: tháng ' + lunarMonthName(l1.month, l1.leap) + ' ' + L.canChiYear(l1.year) + ' – ' + lunarMonthName(l2.month, l2.leap) + ' ' + L.canChiYear(l2.year);
    for (var i = 0; i < r.cells; i++) {
      var dt = new Date(r.start.getFullYear(), r.start.getMonth(), r.start.getDate() + i);
      var d = dt.getDate(), m = dt.getMonth() + 1, y = dt.getFullYear(), l = lunarOf(d, m, y);
      var hol = holidaysOf(d, m, y, l), mine = myEventsOn(d, m, y, l), key = ymd(y, m, d);
      var cls = ['cell'];
      if (m !== view.m) cls.push('other');
      if (dt.getDay() === 0) cls.push('sun');
      if (hol.some(function (x) { return x.off; })) cls.push('hol');
      if (d === t.d && m === t.m && y === t.y) cls.push('today');
      if (d === sel.d && m === sel.m && y === sel.y) cls.push('sel');
      var ld = l.day === 1 ? l.day + '/' + l.month + (l.leap ? 'N' : '') : String(l.day);
      var ldc = l.day === 1 ? 'ld m1' : l.day === 15 ? 'ld full' : 'ld';
      var dots = '';
      if (hol.length) dots += '<i class="h"></i>';
      if (mine.length) dots += '<i class="p"></i>';
      if ((gs.byDay[key] && gs.byDay[key].length) || (gs.tasksByDay[key] && gs.tasksByDay[key].length)) dots += '<i></i>';
      var label = WD[dt.getDay()] + ' ' + d + '/' + m + '/' + y + ', âm lịch ' + l.day + '/' + l.month + (hol.length ? ', ' + hol.map(function (x) { return x.name; }).join(', ') : '');
      h += '<button class="' + cls.join(' ') + '" data-d="' + key + '" aria-label="' + esc(label) + '">' +
        (L.tietKhiStart(l.jd) ? '<span class="tk" title="' + esc(L.tietKhi(l.jd)) + '"></span>' : '') +
        '<span class="sd">' + d + '</span><span class="' + ldc + '">' + ld + '</span>' +
        (dots ? '<span class="dots">' + dots + '</span>' : '') + '</button>';
    }
    $('grid').innerHTML = h;
    renderDetail();
    loadGoogleMonth();
  }

  function renderDetail() {
    var d = sel.d, m = sel.m, y = sel.y, dt = new Date(y, m - 1, d), l = lunarOf(d, m, y), key = ymd(y, m, d);
    var len = L.lunarMonthLength(l), hd = ngayHoangDao(l, l.jd);
    var hol = holidaysOf(d, m, y, l), mine = myEventsOn(d, m, y, l);
    var gio = L.gioHoangDao(l.jd).map(function (g) { return '<span class="chip"><b>' + g.chi + '</b> ' + g.from + '–' + g.to + 'h</span>'; }).join('');
    var h = '<div class="hero">' +
      '<div><small>Dương lịch</small><div class="big">' + d + '</div><div class="sub">' + WD[dt.getDay()] + '</div><div class="sub2">Tháng ' + m + ', ' + y + '</div></div>' +
      '<div class="sep"></div>' +
      '<div class="lunar"><small>Âm lịch</small><div class="big">' + l.day + '</div><div class="sub">Tháng ' + lunarMonthName(l.month, l.leap) + ' (' + (len === 30 ? 'đủ' : 'thiếu') + ')</div><div class="sub2">Năm ' + L.canChiYear(l.year) + ' · ' + L.conGiap(l.year) + '</div></div>' +
      '</div>';
    // thông tin âm lịch: hiển thị sau phần "Trong ngày"
    var lunarInfo = '<div class="lunar-info"><div class="hd"><h4>Thông tin âm lịch</h4></div><div class="kv">' +
      row('Ngày', L.canChiDay(l.jd) + ' · ' + (hd.tot ? 'Hoàng đạo' : 'Hắc đạo') + ' (' + hd.than + ')') +
      row('Tháng', L.canChiMonth(l.month, l.year)) +
      row('Năm', L.canChiYear(l.year)) +
      row('Giờ đầu ngày', L.canHourTy(l.jd)) +
      row('Tiết khí', L.tietKhi(l.jd)) + '</div>' +
      '<div class="hd"><h4>Giờ hoàng đạo</h4><div class="chips">' + gio + '</div></div></div>';

    // sự kiện trong ngày
    var items = '';
    hol.forEach(function (x) { items += item('h', x.name, x.off ? 'Ngày nghỉ lễ' : 'Ngày lễ'); });
    mine.forEach(function (e) { items += item('p', e.title, (e.type === 'lunar' ? 'Âm lịch ' + e.d + '/' + e.m : 'Dương lịch ' + e.d + '/' + e.m) + (e.note ? ' · ' + e.note : '')); });
    (gs.byDay[key] || []).forEach(function (e) {
      items += '<div class="item"><span class="bar" style="background:' + esc(e.color || '') + '"></span><div class="body"><div class="t">' + esc(e.title) + '</div><div class="m">' + esc(e.time) + ' · ' + esc(e.cal) + '</div></div>' +
        (e.canDelete ? '<button class="x" data-del-ev="' + esc(e.calId) + '|' + esc(e.id) + '" aria-label="Xoá lịch">×</button>' : '') + '</div>';
    });
    (gs.tasksByDay[key] || []).forEach(function (tk) {
      items += '<div class="item"><span class="bar" style="background:#3c9a5f"></span><div class="body"><div class="t">' + esc(tk.title) + '</div><div class="m">Việc cần làm (Google Tasks)</div></div></div>';
    });
    h += '<div class="sect"><h4>Trong ngày</h4>' + (items || '<div class="empty">Không có sự kiện.</div>');
    if (G.getToken()) {
      h += '<div class="btnrow"><button class="pill primary" id="addGEvent">+ Lịch làm việc</button><button class="pill" id="addGTask">+ Việc cần làm</button></div>';
    } else if (G.hadSession()) {
      h += '<div class="btnrow"><button class="google-btn" data-act="reconnect">' + GLOGO + 'Kết nối lại Google</button></div>';
    } else {
      h += '<div class="btnrow"><button class="google-btn" data-act="signin">' + GLOGO + 'Liên kết Google Calendar & Tasks</button></div>';
    }
    h += '</div>' + lunarInfo;
    $('detail').innerHTML = h;

    function row(k, v) { return '<div class="row"><span>' + k + '</span><span>' + esc(v) + '</span></div>'; }
    function item(c, t, mm) { return '<div class="item"><span class="bar ' + c + '"></span><div class="body"><div class="t">' + esc(t) + '</div><div class="m">' + esc(mm) + '</div></div></div>'; }
  }

  var GLOGO = '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

  function selectDate(key) {
    var p = key.split('-').map(Number);
    sel = { y: p[0], m: p[1], d: p[2] };
    if (p[0] !== view.y || p[1] !== view.m) { view = { y: p[0], m: p[1] }; renderMonth(); }
    else {
      var cells = $('grid').querySelectorAll('.cell');
      for (var i = 0; i < cells.length; i++) cells[i].classList.toggle('sel', cells[i].getAttribute('data-d') === key);
      renderDetail();
    }
  }
  function shiftMonth(n) {
    var m = view.m + n, y = view.y;
    while (m < 1) { m += 12; y--; } while (m > 12) { m -= 12; y++; }
    view = { y: y, m: m };
    var dim = new Date(y, m, 0).getDate();
    sel = { y: y, m: m, d: Math.min(sel.d, dim) };
    renderMonth();
  }

  // ---------- Google: lịch ----------
  function loadGoogleMonth(force) {
    if (!G.getToken()) { updateAccount(); return; }
    var r = gridRange(), key = dateKey(r.start) + '_' + dateKey(r.end);
    if (!force && gs.rangeKey === key) return;
    gs.rangeKey = key;
    var calsP = gs.calendars.length && !force ? Promise.resolve(gs.calendars) : G.listCalendars();
    calsP.then(function (cals) {
      gs.calendars = cals; updateAccount();
      return Promise.all(cals.slice(0, 15).map(function (c) {
        return G.listEvents(c.id, r.start.toISOString(), r.end.toISOString()).then(function (evs) { return { cal: c, evs: evs }; }, function () { return { cal: c, evs: [] }; });
      }));
    }).then(function (res) {
      if (gs.rangeKey !== key) return;
      var by = {};
      res.forEach(function (x) {
        x.evs.forEach(function (e) {
          if (e.status === 'cancelled') return;
          var base = { title: e.summary || '(Không tiêu đề)', color: x.cal.color, cal: x.cal.name, calId: x.cal.id, id: e.id, canDelete: x.cal.primary };
          if (e.start && e.start.date) {
            var s = new Date(e.start.date + 'T00:00:00'), en = new Date((e.end && e.end.date ? e.end.date : e.start.date) + 'T00:00:00');
            if (en <= s) en = new Date(s.getTime() + 86400000);
            for (var dd = new Date(s); dd < en; dd.setDate(dd.getDate() + 1)) push(by, dateKey(dd), Object.assign({ time: 'Cả ngày', sort: '' }, base));
          } else if (e.start && e.start.dateTime) {
            var st = new Date(e.start.dateTime), et = e.end && e.end.dateTime ? new Date(e.end.dateTime) : null;
            push(by, dateKey(st), Object.assign({ time: hm(st) + (et ? '–' + hm(et) : ''), sort: hm(st) }, base));
          }
        });
      });
      Object.keys(by).forEach(function (k) { by[k].sort(function (a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0; }); });
      gs.byDay = by;
      renderMonthOnlyCells();
    }).catch(googleError);
    if (!gs.taskLists.length || force) loadTasks();
  }
  function hm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function push(o, k, v) { (o[k] = o[k] || []).push(v); }
  // vẽ lại lịch với dữ liệu Google mới; loadGoogleMonth() tự bỏ qua vì rangeKey không đổi
  function renderMonthOnlyCells() { renderMonth(); }

  function googleError(err) {
    if (err && err.message === 'AUTH') { gs.rangeKey = ''; toast('Phiên Google đã hết hạn. Bấm "Kết nối lại".'); updateAccount(); renderDetail(); renderTasks(); }
    else toast('Lỗi Google: ' + (err && err.message ? err.message : err));
  }

  // ---------- Google: công việc ----------
  function loadTasks() {
    if (!G.getToken()) { renderTasks(); return Promise.resolve(); }
    return G.listTaskLists().then(function (lists) {
      gs.taskLists = lists;
      if (!lists.some(function (x) { return x.id === gs.listId; })) gs.listId = lists[0] ? lists[0].id : '';
      return gs.listId ? G.listTasks(gs.listId) : [];
    }).then(function (tasks) {
      gs.tasks = tasks;
      var by = {};
      tasks.forEach(function (t) { if (t.due && t.status !== 'completed') push(by, t.due.slice(0, 10), t); });
      gs.tasksByDay = by;
      renderTasks(); renderMonthOnlyCells();
    }).catch(googleError);
  }

  function renderTasks() {
    var box = $('tasksBox'), h = '';
    if (!G.clientId()) {
      box.innerHTML = '<div class="card panel"><h3>Google Tasks</h3><div class="notice">Chưa cấu hình kết nối Google. Vào <b>Cài đặt → Kết nối Google</b> để dán OAuth Client ID (làm một lần, xem HUONG-DAN.md).</div></div>';
      return;
    }
    if (!G.getToken()) {
      box.innerHTML = '<div class="card panel"><h3>Google Tasks</h3><p>Đăng nhập Google để xem và quản lý danh sách việc cần làm, đồng bộ với Gmail, Google Calendar và app Google Tasks.</p><div class="btnrow"><button class="google-btn" data-act="' + (G.hadSession() ? 'reconnect' : 'signin') + '">' + GLOGO + (G.hadSession() ? 'Kết nối lại Google' : 'Đăng nhập Google') + '</button></div></div>';
      return;
    }
    var opts = gs.taskLists.map(function (l) { return '<option value="' + esc(l.id) + '"' + (l.id === gs.listId ? ' selected' : '') + '>' + esc(l.title) + '</option>'; }).join('');
    var open = gs.tasks.filter(function (t) { return t.status !== 'completed'; }).sort(function (a, b) { return (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : (a.position < b.position ? -1 : 1); });
    var done = gs.tasks.filter(function (t) { return t.status === 'completed'; }).slice(0, 30);
    h += '<div class="two-col"><div class="card panel"><h3>Thêm việc cần làm</h3>' +
      '<label class="f" for="tkList">Danh sách</label><select id="tkList">' + opts + '</select>' +
      '<form id="tkForm"><label class="f" for="tkTitle">Việc cần làm</label><input type="text" id="tkTitle" required maxlength="300" placeholder="VD: Gửi báo cáo tháng">' +
      '<div class="grid2"><div><label class="f" for="tkDue">Hạn (không bắt buộc)</label><input type="date" id="tkDue"></div><div><label class="f" for="tkNote">Ghi chú</label><input type="text" id="tkNote" maxlength="500"></div></div>' +
      '<div class="btnrow"><button class="pill primary" type="submit">Thêm</button></div></form></div>';
    h += '<div class="card panel"><h3>Cần làm (' + open.length + ')</h3>' + (open.length ? open.map(taskRow).join('') : '<div class="empty">Không còn việc nào. 🎉</div>') +
      (done.length ? '<h4 style="margin:16px 0 4px;font-size:13px;color:var(--muted)">ĐÃ XONG</h4>' + done.map(taskRow).join('') : '') + '</div></div>';
    box.innerHTML = h;
    function taskRow(t) {
      var due = '';
      if (t.due) {
        var p = t.due.slice(0, 10).split('-').map(Number), l = lunarOf(p[2], p[1], p[0]);
        due = 'Hạn ' + p[2] + '/' + p[1] + '/' + p[0] + ' (âm ' + l.day + '/' + l.month + ')';
      }
      return '<div class="task' + (t.status === 'completed' ? ' done' : '') + '"><input type="checkbox" data-tk="' + esc(t.id) + '"' + (t.status === 'completed' ? ' checked' : '') + ' aria-label="Hoàn thành">' +
        '<div class="body" style="flex:1;min-width:0"><div class="t">' + esc(t.title || '(Không tiêu đề)') + '</div>' + ((due || t.notes) ? '<div class="m">' + esc([due, t.notes].filter(Boolean).join(' · ')) + '</div>' : '') + '</div>' +
        '<button class="x" data-del-tk="' + esc(t.id) + '" aria-label="Xoá việc">×</button></div>';
    }
  }

  // ---------- tài khoản ----------
  function updateAccount() {
    var tok = G.getToken(), em = G.email();
    $('acct').textContent = tok ? em : (G.hadSession() ? 'Hết phiên Google' : '');
    var st = $('gStatus');
    if (!G.clientId()) st.innerHTML = '<p>Chưa cấu hình. Dán Client ID ở mục <b>Kết nối Google</b> bên dưới / bên cạnh.</p>';
    else if (tok) st.innerHTML = '<p>Đã liên kết: <b>' + esc(em || 'tài khoản Google') + '</b></p><p>Hiển thị ' + gs.calendars.length + ' lịch và Google Tasks.</p><div class="btnrow"><button class="pill" data-act="refresh">Đồng bộ lại</button><button class="pill" data-act="signout">Đăng xuất</button></div>';
    else if (G.hadSession()) st.innerHTML = '<p>Phiên đăng nhập đã hết hạn (Google giới hạn mỗi phiên khoảng 1 giờ).</p><div class="btnrow"><button class="google-btn" data-act="reconnect">' + GLOGO + 'Kết nối lại</button><button class="pill" data-act="signout">Đăng xuất</button></div>';
    else st.innerHTML = '<p>Liên kết Gmail để xem lịch làm việc (Google Calendar) và việc cần làm (Google Tasks) ngay trên lịch âm dương.</p><div class="btnrow"><button class="google-btn" data-act="signin">' + GLOGO + 'Đăng nhập Google</button></div>';
  }

  function doSignIn(reconnect) {
    try { G.signIn({ reconnect: reconnect }); }
    catch (e) { toast('Cần nhập Google Client ID trong Cài đặt trước.'); showView('settings'); }
  }

  // ---------- ngày giỗ / sự kiện ----------
  function fillSelect(el, from, to, labelFn) { var h = ''; for (var i = from; i <= to; i++) h += '<option value="' + i + '">' + (labelFn ? labelFn(i) : i) + '</option>'; el.innerHTML = h; }
  function saveEvents() { lsSet('lich.events', myEvents); }
  function renderEvents() {
    var t = today();
    var list = myEvents.map(function (e) { return { e: e, n: nextOccurrence(e, t) }; })
      .sort(function (a, b) { return (a.n ? daysBetween(t, a.n) : 99999) - (b.n ? daysBetween(t, b.n) : 99999); });
    var h = list.length ? '' : '<div class="empty">Chưa có sự kiện nào. Thêm ngày giỗ, sinh nhật âm lịch, ngày cúng… ở khung bên cạnh.</div>';
    list.forEach(function (x) {
      var e = x.e, n = x.n, left = n ? daysBetween(t, n) : null;
      var when = n ? (WD[new Date(n.y, n.m - 1, n.d).getDay()] + ' ' + n.d + '/' + n.m + '/' + n.y + ' · ' + (left === 0 ? 'Hôm nay' : 'còn ' + left + ' ngày')) : '';
      h += '<div class="item"><span class="bar p"></span><div class="body"><div class="t">' + esc(e.title) + '</div><div class="m">' +
        (e.type === 'lunar' ? 'Âm lịch ' + e.d + ' tháng ' + lunarMonthName(e.m) : 'Dương lịch ' + e.d + '/' + e.m) + (e.note ? ' · ' + esc(e.note) : '') + '</div>' +
        '<div class="m"><b>' + esc(when) + '</b></div>' +
        (G.getToken() ? '<div class="btnrow" style="margin-top:4px"><button class="pill" style="padding:4px 10px;font-size:12px" data-push="' + esc(e.id) + '">Đưa lên Google Calendar</button></div>' : '') +
        '</div><button class="x" data-del-my="' + esc(e.id) + '" aria-label="Xoá">×</button></div>';
    });
    $('evList').innerHTML = h;
  }

  function pushToGoogle(id) {
    var e = myEvents.filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    toast('Đang đưa lên Google Calendar…');
    G.findByPrivateProp('primary', 'lichAmId', e.id).then(function (existing) {
      var have = {}; existing.forEach(function (x) { var p = x.extendedProperties && x.extendedProperties.private; if (p) have[p.lichAmYear || 'solar'] = 1; });
      var desc = (e.type === 'lunar' ? 'Âm lịch: ngày ' + e.d + ' tháng ' + lunarMonthName(e.m) : 'Hằng năm ngày ' + e.d + '/' + e.m) + (e.note ? '\n' + e.note : '') + '\n(Tạo từ app Lịch Âm Dương)';
      var jobs = [];
      if (e.type === 'solar') {
        if (!have.solar) {
          var n = nextOccurrence(e, today());
          jobs.push({ summary: e.title, description: desc, start: { date: ymd(n.y, n.m, n.d) }, end: { date: nextDay(n) }, recurrence: ['RRULE:FREQ=YEARLY'], extendedProperties: { private: { lichAmId: e.id, lichAmYear: 'solar' } } });
        }
      } else {
        var ly0 = lunarOf(t0.d, t0.m, t0.y).year;
        for (var ly = ly0; ly < ly0 + 10; ly++) {
          if (have[String(ly)]) continue;
          var s = L.lunar2solar(e.d, e.m, ly, false) || (e.d === 30 ? L.lunar2solar(29, e.m, ly, false) : null);
          if (!s) continue;
          var o = { d: s[0], m: s[1], y: s[2] };
          if (daysBetween(today(), o) < 0) continue;
          jobs.push({ summary: e.title, description: desc, start: { date: ymd(o.y, o.m, o.d) }, end: { date: nextDay(o) },
            reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 24 * 60 * 3 - 9 * 60 }, { method: 'popup', minutes: 15 * 60 }] },
            extendedProperties: { private: { lichAmId: e.id, lichAmYear: String(ly) } } });
        }
      }
      if (!jobs.length) { toast('Sự kiện này đã có trên Google Calendar.'); return; }
      return jobs.reduce(function (p, j) { return p.then(function () { return G.insertEvent('primary', j); }); }, Promise.resolve()).then(function () {
        toast('Đã thêm ' + jobs.length + ' ngày vào Google Calendar' + (e.type === 'lunar' ? ' (10 năm tới).' : ' (lặp hằng năm).'));
        loadGoogleMonth(true);
      });
    }).catch(googleError);
  }
  function nextDay(o) { var d = new Date(o.y, o.m - 1, o.d + 1); return dateKey(d); }

  // ---------- đổi ngày ----------
  function renderConvSolar() {
    var v = $('cvSolar').value;
    if (!v) { $('cvSolarOut').innerHTML = ''; return; }
    var p = v.split('-').map(Number);
    if (p[0] < 1800 || p[0] > 2199) { $('cvSolarOut').innerHTML = 'Hỗ trợ từ năm 1800 đến 2199.'; return; }
    var l = lunarOf(p[2], p[1], p[0]), dt = new Date(p[0], p[1] - 1, p[2]);
    $('cvSolarOut').innerHTML = WD[dt.getDay()] + ', ' + p[2] + '/' + p[1] + '/' + p[0] + '<br><b>Ngày ' + l.day + ' tháng ' + lunarMonthName(l.month, l.leap) + ' năm ' + L.canChiYear(l.year) + '</b><br>' +
      '<span class="muted">Ngày ' + L.canChiDay(l.jd) + ' · Tháng ' + L.canChiMonth(l.month, l.year) + ' · Tiết ' + L.tietKhi(l.jd) + '</span>' +
      '<div class="btnrow"><button class="pill" data-goto="' + v + '">Xem trên lịch</button></div>';
  }
  function renderConvLunar() {
    var d = +$('cvLD').value, m = +$('cvLM').value, y = +$('cvLY').value, leapM = (y >= 1800 && y <= 2199) ? L.leapMonthOfYear(y) : 0;
    $('cvLeap').disabled = leapM !== m;
    if (leapM !== m) $('cvLeap').checked = false;
    if (!(y >= 1800 && y <= 2199)) { $('cvLunarOut').innerHTML = 'Hỗ trợ từ năm 1800 đến 2199.'; return; }
    var s = L.lunar2solar(d, m, y, $('cvLeap').checked);
    var hint = '<span class="muted">Năm ' + L.canChiYear(y) + (leapM ? ' có tháng ' + leapM + ' nhuận.' : ' không có tháng nhuận.') + '</span>';
    if (!s) { $('cvLunarOut').innerHTML = 'Tháng ' + lunarMonthName(m) + ' năm ' + y + ' không có ngày ' + d + ' (tháng thiếu).<br>' + hint; return; }
    var dt = new Date(s[2], s[1] - 1, s[0]), key = ymd(s[2], s[1], s[0]);
    $('cvLunarOut').innerHTML = '<b>' + WD[dt.getDay()] + ', ' + s[0] + '/' + s[1] + '/' + s[2] + '</b><br>' + hint +
      '<div class="btnrow"><button class="pill" data-goto="' + key + '">Xem trên lịch</button></div>';
  }

  // ---------- cài app ----------
  var deferredPrompt = null;
  function renderInstall() {
    var standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    var ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    var h = '';
    if (standalone) h += '<p>✅ App đang chạy ở chế độ đã cài đặt.</p>';
    else if (deferredPrompt) h += '<div class="btnrow"><button class="pill primary" id="btnInstall">Cài đặt app</button></div>';
    h += '<p><b>iPhone / iPad:</b> mở bằng Safari → nút Chia sẻ → <i>Thêm vào MH chính</i>.</p>' +
      '<p><b>Android:</b> mở bằng Chrome → menu ⋮ → <i>Cài đặt ứng dụng</i> (hoặc <i>Thêm vào màn hình chính</i>).</p>' +
      '<p><b>Windows:</b> mở bằng Edge hoặc Chrome → biểu tượng cài đặt trên thanh địa chỉ, hoặc menu → <i>Ứng dụng → Cài đặt trang web này dưới dạng ứng dụng</i>.</p>';
    if (ios && !standalone) h = '<div class="notice">Bạn đang dùng iPhone/iPad: bấm nút <b>Chia sẻ</b> rồi chọn <b>Thêm vào MH chính</b>.</div>' + h;
    $('installBox').innerHTML = h;
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferredPrompt = e; renderInstall(); });

  // ---------- điều hướng tab ----------
  function showView(v) {
    var btns = $('tabs').querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].getAttribute('data-view') === v);
    var views = document.querySelectorAll('.view');
    for (var j = 0; j < views.length; j++) views[j].classList.toggle('active', views[j].id === 'view-' + v);
    if (v === 'events') renderEvents();
    if (v === 'tasks') renderTasks();
    if (v === 'settings') { updateAccount(); renderInstall(); }
    window.scrollTo(0, 0);
  }

  // ---------- sự kiện giao diện ----------
  function bind() {
    $('tabs').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) showView(b.getAttribute('data-view')); });
    $('prevM').onclick = function () { shiftMonth(-1); };
    $('nextM').onclick = function () { shiftMonth(1); };
    $('btnToday').onclick = function () { var t = today(); view = { y: t.y, m: t.m }; sel = t; renderMonth(); };
    $('grid').addEventListener('click', function (e) { var c = e.target.closest('.cell'); if (c) selectDate(c.getAttribute('data-d')); });

    var tx = null, ty = null;
    $('grid').addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
    $('grid').addEventListener('touchend', function (e) {
      if (tx == null) return;
      var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) shiftMonth(dx < 0 ? 1 : -1);
    }, { passive: true });
    document.addEventListener('keydown', function (e) {
      if (!$('view-cal').classList.contains('active') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || $('dlgEvent').open) return;
      if (e.key === 'ArrowLeft') shiftMonth(-1); else if (e.key === 'ArrowRight') shiftMonth(1);
    });

    // nút dùng chung (đăng nhập, xoá…)
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act],[data-del-ev],[data-del-tk],[data-del-my],[data-push],[data-goto],#addGEvent,#addGTask,#btnInstall');
      if (!b) return;
      var act = b.getAttribute('data-act');
      if (act === 'signin') doSignIn(false);
      else if (act === 'reconnect') doSignIn(true);
      else if (act === 'signout') { G.signOut(); gs = { calendars: [], byDay: {}, rangeKey: '', taskLists: [], listId: '', tasks: [], tasksByDay: {} }; updateAccount(); renderMonth(); renderTasks(); toast('Đã đăng xuất Google.'); }
      else if (act === 'refresh') { loadGoogleMonth(true); toast('Đang đồng bộ…'); }
      else if (b.hasAttribute('data-del-ev')) {
        var p = b.getAttribute('data-del-ev').split('|');
        if (confirm('Xoá lịch này khỏi Google Calendar?')) G.deleteEvent(p[0], p.slice(1).join('|')).then(function () { toast('Đã xoá.'); loadGoogleMonth(true); }).catch(googleError);
      } else if (b.hasAttribute('data-del-tk')) {
        if (confirm('Xoá việc này khỏi Google Tasks?')) G.deleteTask(gs.listId, b.getAttribute('data-del-tk')).then(function () { toast('Đã xoá.'); loadTasks(); }).catch(googleError);
      } else if (b.hasAttribute('data-del-my')) {
        var id = b.getAttribute('data-del-my');
        if (confirm('Xoá sự kiện này khỏi thiết bị?')) { myEvents = myEvents.filter(function (x) { return x.id !== id; }); saveEvents(); renderEvents(); renderMonth(); }
      } else if (b.hasAttribute('data-push')) pushToGoogle(b.getAttribute('data-push'));
      else if (b.hasAttribute('data-goto')) { showView('cal'); selectDate(b.getAttribute('data-goto')); }
      else if (b.id === 'addGEvent') openEventDialog();
      else if (b.id === 'addGTask') { showView('tasks'); setTimeout(function () { var d = $('tkDue'); if (d) { d.value = ymd(sel.y, sel.m, sel.d); $('tkTitle').focus(); } }, 0); }
      else if (b.id === 'btnInstall' && deferredPrompt) { deferredPrompt.prompt(); deferredPrompt.userChoice.then(function () { deferredPrompt = null; renderInstall(); }); }
    });

    $('btnSync').onclick = function () {
      if (G.getToken()) { loadGoogleMonth(true); toast('Đang đồng bộ Google…'); }
      else if (G.clientId()) doSignIn(G.hadSession());
      else { showView('settings'); toast('Cần cấu hình Google Client ID trước.'); }
    };

    // Tasks: form + checkbox + đổi danh sách (gắn uỷ quyền vì nội dung vẽ lại)
    $('tasksBox').addEventListener('submit', function (e) {
      if (e.target.id !== 'tkForm') return;
      e.preventDefault();
      var title = $('tkTitle').value.trim(); if (!title) return;
      var t = { title: title }, due = $('tkDue').value, note = $('tkNote').value.trim();
      if (due) t.due = due + 'T00:00:00.000Z';
      if (note) t.notes = note;
      G.insertTask(gs.listId, t).then(function () { toast('Đã thêm việc.'); loadTasks(); }).catch(googleError);
    });
    $('tasksBox').addEventListener('change', function (e) {
      if (e.target.id === 'tkList') { gs.listId = e.target.value; lsSet('lich.taskList', gs.listId); loadTasks(); return; }
      var id = e.target.getAttribute('data-tk'); if (!id) return;
      var body = e.target.checked ? { status: 'completed' } : { status: 'needsAction', completed: null };
      G.patchTask(gs.listId, id, body).then(loadTasks).catch(googleError);
    });

    // Dialog thêm lịch Google
    $('geAllDay').onchange = function () { $('geTimes').classList.toggle('hidden', this.checked); };
    $('dlgEvent').addEventListener('close', function () {
      if (this.returnValue !== 'ok') return;
      var title = $('geTitle').value.trim(), date = $('geDate').value; if (!title || !date) return;
      var ev = { summary: title, description: $('geNote').value.trim() || undefined };
      if ($('geAllDay').checked) {
        var p = date.split('-').map(Number);
        ev.start = { date: date }; ev.end = { date: nextDay({ y: p[0], m: p[1], d: p[2] }) };
      } else {
        var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
        var s = $('geStart').value || '08:00', en = $('geEnd').value || s;
        var sd = new Date(date + 'T' + s), ed = new Date(date + 'T' + en);
        if (ed <= sd) ed = new Date(sd.getTime() + 3600000);
        ev.start = { dateTime: date + 'T' + s + ':00', timeZone: tz };
        ev.end = { dateTime: dateKey(ed) + 'T' + hm(ed) + ':00', timeZone: tz };
      }
      G.insertEvent('primary', ev).then(function () { toast('Đã lưu vào Google Calendar.'); loadGoogleMonth(true); }).catch(googleError);
    });

    // Đổi ngày
    $('cvSolar').oninput = renderConvSolar;
    ['cvLD', 'cvLM', 'cvLY', 'cvLeap'].forEach(function (id) { $(id).addEventListener('input', renderConvLunar); $(id).addEventListener('change', renderConvLunar); });

    // Ngày giỗ
    $('evType').onchange = function () { fillSelect($('evD'), 1, this.value === 'lunar' ? 30 : 31); fillSelect($('evM'), 1, 12, this.value === 'lunar' ? function (i) { return 'Tháng ' + lunarMonthName(i); } : function (i) { return 'Tháng ' + i; }); };
    $('evForm').onsubmit = function (e) {
      e.preventDefault();
      var title = $('evTitle').value.trim(); if (!title) return;
      myEvents.push({ id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), title: title, type: $('evType').value, d: +$('evD').value, m: +$('evM').value, note: $('evNote').value.trim() });
      saveEvents(); this.reset(); $('evType').onchange.call($('evType')); renderEvents(); renderMonth(); toast('Đã thêm sự kiện.');
    };
    $('evExport').onclick = function () {
      var blob = new Blob([JSON.stringify({ app: 'lich-am-duong', version: 1, events: myEvents }, null, 2)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'lich-am-duong-sao-luu.json'; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    };
    $('evImportBtn').onclick = function () { $('evImport').click(); };
    $('evImport').onchange = function () {
      var f = this.files[0]; if (!f) return;
      f.text().then(function (txt) {
        var data = JSON.parse(txt), list = Array.isArray(data) ? data : data.events;
        if (!Array.isArray(list)) throw new Error('bad');
        var ids = {}; myEvents.forEach(function (x) { ids[x.id] = 1; });
        var added = 0;
        list.forEach(function (x) {
          if (!x || typeof x.title !== 'string' || (x.type !== 'lunar' && x.type !== 'solar') || !(x.d >= 1 && x.d <= 31) || !(x.m >= 1 && x.m <= 12) || ids[x.id]) return;
          myEvents.push({ id: String(x.id || ('e' + Math.random().toString(36).slice(2))), title: x.title.slice(0, 120), type: x.type, d: +x.d, m: +x.m, note: String(x.note || '').slice(0, 200) }); added++;
        });
        saveEvents(); renderEvents(); renderMonth(); toast('Đã khôi phục ' + added + ' sự kiện.');
      }).catch(function () { toast('Tệp sao lưu không hợp lệ.'); });
      this.value = '';
    };

    // Cài đặt
    $('setWeek').value = String(settings.weekStart);
    $('setTheme').value = settings.theme;
    $('setWeek').onchange = function () { settings.weekStart = +this.value; lsSet('lich.settings', settings); renderWeekdays(); renderMonth(); };
    $('setTheme').onchange = function () { settings.theme = this.value; lsSet('lich.settings', settings); applyTheme(); };
    $('setClient').value = G.clientId();
    $('redirUri').textContent = G.redirectUri();
    $('saveClient').onclick = function () {
      var v = $('setClient').value.trim();
      if (v && !/\.apps\.googleusercontent\.com$/.test(v)) { toast('Client ID phải kết thúc bằng .apps.googleusercontent.com'); return; }
      G.setClientId(v); updateAccount(); renderTasks(); renderDetail(); toast(v ? 'Đã lưu Client ID.' : 'Đã xoá Client ID.');
    };
  }

  function openEventDialog() {
    $('geTitle').value = ''; $('geNote').value = ''; $('geAllDay').checked = false; $('geTimes').classList.remove('hidden');
    $('geDate').value = ymd(sel.y, sel.m, sel.d);
    $('dlgEvent').showModal();
    $('geTitle').focus();
  }

  // ---------- khởi động ----------
  function init() {
    applyTheme();
    var r = G.handleRedirect();
    bind();
    fillSelect($('cvLD'), 1, 30); fillSelect($('cvLM'), 1, 12, function (i) { return 'Tháng ' + lunarMonthName(i); });
    var lt = lunarOf(t0.d, t0.m, t0.y);
    $('cvLD').value = lt.day; $('cvLM').value = lt.month; $('cvLY').value = lt.year;
    $('cvSolar').value = ymd(t0.y, t0.m, t0.d);
    $('evType').onchange.call($('evType'));
    renderWeekdays(); renderMonth(); renderConvSolar(); renderConvLunar(); updateAccount();
    if (r && r.error) toast(r.error === 'access_denied' ? 'Bạn đã huỷ đăng nhập Google.' : 'Đăng nhập Google không thành công (' + r.error + ').');
    else if (r && r.ok) toast(r.partial ? 'Đã đăng nhập, nhưng chưa cấp đủ quyền Lịch/Tasks.' : 'Đã liên kết Google.');
    // tự chuyển sang ngày mới nếu app mở qua đêm
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      var t = today();
      if (t.d !== t0.d || t.m !== t0.m || t.y !== t0.y) { t0 = t; renderMonth(); }
    });
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  init();
})();
