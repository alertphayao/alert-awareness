/* ALERT AWARENESS – หน้าเว็บคุณแม่ */
var TK = 'alert_mother_token';
var CFG = window.APP_CONFIG;
var $ = function (id) { return document.getElementById(id); };
var S = { me: null, selected: {}, ctxStart: Number(localStorage.getItem('ctx_start') || 0) || null, ctxItems: [], tick: null, poll: null };

function api(action, data) {
  return callApi(action, data, TK).catch(function (e) {
    if (e.auth) { localStorage.removeItem(TK); go('login'); }
    throw e;
  });
}
function toast(msg) {
  var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
  document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3500);
}
var lrTel = CFG.LR_PHONE ? 'tel:' + CFG.LR_PHONE : 'tel:1669';
$('lCall').href = lrTel; $('callLr').href = lrTel;
$('lrLabel').textContent = (CFG.LR_PHONE_LABEL || '') + ' · ตลอด 24 ชั่วโมง';
$('mapLink').href = CFG.MAP_URL;
if (CFG.LINE_OA_URL) { $('lineBtn').href = CFG.LINE_OA_URL; $('lineBtn').classList.remove('hidden'); }

/* ---------- เปลี่ยนหน้า ---------- */
var VIEWS = ['login', 'home', 'assess', 'alert', 'contraction', 'kicks', 'care'];
function go(v) { if (location.hash !== '#' + v) location.hash = v; else render(); }
window.addEventListener('hashchange', render);

function render() {
  var v = (location.hash || '#home').slice(1);
  if (VIEWS.indexOf(v) < 0) v = 'home';
  if (!localStorage.getItem(TK)) v = 'login';
  VIEWS.forEach(function (x) { $('v-' + x).classList.toggle('hidden', x !== v); });
  $('tabbar').classList.toggle('hidden', v === 'login' || v === 'alert');
  document.querySelectorAll('.tabbar a').forEach(function (a) { a.classList.toggle('on', a.dataset.v === v); });
  window.scrollTo(0, 0);
  clearInterval(S.poll);
  if (v === 'login') return;
  ensureMe().then(function () {
    if (v === 'home') renderHome();
    if (v === 'assess') renderAssess();
    if (v === 'alert') renderAlert();
    if (v === 'contraction') renderContraction();
    if (v === 'kicks') renderKicks();
    if (v === 'care') renderCare();
  });
}

function ensureMe(force) {
  if (S.me && !force) return Promise.resolve(S.me);
  return api('me').then(function (r) { S.me = r; initPush(r.profile.code); return r; })
    .catch(function (e) { if (!e.auth) toast(e.message); throw e; });
}

/* ---------- เข้าสู่ระบบ ---------- */
$('loginForm').addEventListener('submit', function (e) {
  e.preventDefault();
  $('lErr').textContent = ''; $('lBtn').disabled = true;
  callApi('patientLogin', { code: $('lCode').value, pin: $('lPin').value }, TK).then(function (r) {
    localStorage.setItem(TK, r.token); S.me = null; $('lPin').value = ''; go('home');
  }).catch(function (e) { $('lErr').textContent = e.message; }).finally(function () { $('lBtn').disabled = false; });
});
$('logoutBtn').addEventListener('click', function () {
  callApi('logout', {}, TK).catch(function () { });
  localStorage.removeItem(TK); S.me = null;
  try { OneSignalDeferred.push(function (OS) { OS.logout(); }); } catch (e) { }
  go('login');
});

/* ---------- หน้าหลัก ---------- */
var LEVEL_TXT = {
  green: { t: 'สีเขียว · ยังไม่พบสัญญาณเตือน', c: '#1B7F4F', bg: '#E3F5EC', i: '✓' },
  yellow: { t: 'สีเหลือง · เฝ้าระวังใกล้ชิด', c: '#6B4300', bg: '#FFF4DB', i: '!' },
  red: { t: 'สีแดง · ติดต่อห้องคลอด', c: '#A61F1F', bg: '#FDECEC', i: '!' }
};
function renderHome() {
  ensureMe(true).then(function (m) {
    var p = m.profile;
    $('hName').textContent = p.nickname || '';
    $('hGa').textContent = p.gaDays === null ? 'อายุครรภ์ -' : 'อายุครรภ์ ' + Math.floor(p.gaDays / 7) + ' สัปดาห์ ' + (p.gaDays % 7) + ' วัน';
    var max = m.criteria.GA_MAX_WEEKS * 7;
    $('hBar').style.width = Math.max(0, Math.min(100, (p.gaDays || 0) / max * 100)) + '%';
    $('hTo37').textContent = p.daysTo37 > 0 ? 'อีก ' + Math.floor(p.daysTo37 / 7) + ' สัปดาห์ ' + (p.daysTo37 % 7) + ' วัน ถึงครบ ' + m.criteria.GA_MAX_WEEKS + ' สัปดาห์ (พ้นช่วงคลอดก่อนกำหนด)' : 'พ้นช่วงคลอดก่อนกำหนดแล้ว';
    var la = m.lastAssessment, L = la ? LEVEL_TXT[la.level] : null;
    $('hStatus').innerHTML = L ?
      '<span class="dot" style="background:' + L.bg + ';color:' + L.c + '">' + L.i + '</span><div><small>ผลประเมินล่าสุด · ' + thDate(la.at) + ' ' + thTime(la.at) + '</small><strong style="color:' + L.c + '">' + L.t + '</strong></div>' :
      '<span class="dot" style="background:#EEE;color:#555">?</span><div><small>ยังไม่เคยประเมิน</small><strong>เริ่มประเมินอาการครั้งแรกได้เลย</strong></div>';
    $('hOpenAlert').innerHTML = m.openAlert ? '<a href="#alert" class="result red" style="text-decoration:none"><h3>มีการแจ้งเตือนถึงห้องคลอด</h3><p>สถานะ: ' + esc(alertStatusText(m.openAlert.status)) + ' · แตะเพื่อดูรายละเอียด</p></a>' : '';
    $('hKicks').textContent = kicksSummary(m.kicksToday || []);
    $('hAnc').textContent = p.nextAnc ? thDate(p.nextAnc, true) + (hasTime(p.nextAnc) ? ' · ' + thTime(p.nextAnc) : '') : 'ยังไม่มีนัด';
  }).catch(function () { });
}
function alertStatusText(s) { return { new: 'ส่งถึงห้องคลอดแล้ว รอพยาบาลรับเรื่อง', accepted: 'พยาบาลรับเรื่องแล้ว', called: 'พยาบาลโทรติดต่อแล้ว', arrived: 'มาถึงโรงพยาบาลแล้ว' }[s] || s; }

/* ---------- ประเมินอาการ ---------- */
function renderAssess() {
  S.selected = {};
  $('aResult').innerHTML = '';
  $('aSubmit').classList.remove('hidden');
  drawSymptoms();
}
function drawSymptoms() {
  var list = S.me.symptoms;
  function html(level) {
    return list.filter(function (s) { return s.level === level; }).map(function (s) {
      var on = !!S.selected[s.id];
      return '<button type="button" class="sym ' + level + '" aria-pressed="' + on + '" data-id="' + esc(s.id) + '"><span class="box">' + (on ? '✓' : '') + '</span><span><strong>' + esc(s.label) + '</strong><small>' + esc(s.sub) + '</small></span></button>';
    }).join('');
  }
  $('aRed').innerHTML = html('red'); $('aYellow').innerHTML = html('yellow');
  $('aPreview').innerHTML = resultHtml(previewLevel(), false);
}
function previewLevel() {
  var lv = 'green';
  S.me.symptoms.forEach(function (s) { if (!S.selected[s.id]) return; if (s.level === 'red') lv = 'red'; else if (lv === 'green') lv = 'yellow'; });
  return lv;
}
['aRed', 'aYellow'].forEach(function (id) {
  $(id).addEventListener('click', function (e) {
    var b = e.target.closest('.sym'); if (!b) return;
    S.selected[b.dataset.id] = !S.selected[b.dataset.id]; drawSymptoms();
  });
});
function resultHtml(level, saved) {
  if (level === 'red') return '<div class="result red"><h3>ผล: สีแดง · มาโรงพยาบาลทันที</h3><p>' + (saved ? 'ระบบส่งแจ้งเตือนถึงทีมห้องคลอด โรงพยาบาลพะเยาแล้ว' : 'มีอาการอันตราย กดส่งผลประเมินเพื่อแจ้งทีมห้องคลอด') + '</p>' + (saved ? '<a class="btn btn-on-red btn-block" href="#alert">โทรห้องคลอด / ดูสถานะ</a>' : '') + '</div>';
  if (level === 'yellow') return '<div class="result yellow"><h3>ผล: สีเหลือง · เฝ้าระวังใกล้ชิด</h3><p>นอนพักตะแคงซ้าย ดื่มน้ำ แล้วจับเวลาท้องแข็ง 1 ชั่วโมง ถ้าอาการไม่ดีขึ้นหรือมากขึ้น โทรปรึกษาห้องคลอด' + (saved ? ' พยาบาล ANC จะโทรติดตามคุณแม่' : '') + '</p>' + (saved ? '<a class="btn btn-amber btn-block" href="#contraction">เริ่มจับเวลาท้องแข็ง</a>' : '') + '</div>';
  return '<div class="result green"><h3>ผล: สีเขียว</h3><p>ยังไม่พบสัญญาณเตือน ดูแลตนเองตามปกติ นับลูกดิ้นทุกวัน และมาตามนัด</p></div>';
}
$('aSubmit').addEventListener('click', function () {
  var ids = Object.keys(S.selected).filter(function (k) { return S.selected[k]; });
  $('aSubmit').disabled = true;
  api('assess', { symptoms: ids }).then(function (r) {
    $('aPreview').innerHTML = ''; $('aSubmit').classList.add('hidden');
    $('aResult').innerHTML = resultHtml(r.level, true);
    S.me = null;
    if (r.level === 'red') setTimeout(function () { go('alert'); }, 1500);
  }).catch(function (e) { toast(e.message); }).finally(function () { $('aSubmit').disabled = false; });
});

/* ---------- ฉุกเฉิน ---------- */
function renderAlert() {
  function draw() {
    ensureMe(true).then(function (m) {
      var a = m.openAlert;
      if (!a) {
        $('alStatus').innerHTML = '<h2 class="h2" style="margin:0 0 8px">แจ้งทีมห้องคลอด</h2><p class="small muted" style="margin-bottom:12px">ถ้ามีอาการอันตราย โทรหาห้องคลอดได้ทันที หรือกดปุ่มนี้เพื่อให้พยาบาลโทรกลับ</p><button class="btn btn-red btn-block" id="sosBtn">ส่งแจ้งเตือนถึงห้องคลอด</button>';
        $('sosBtn').onclick = function () {
          if (!confirm('ยืนยันส่งแจ้งเตือนฉุกเฉินถึงทีมห้องคลอด?')) return;
          this.disabled = true;
          api('sos').then(function () { toast('ส่งแจ้งเตือนแล้ว'); draw(); }).catch(function (e) { toast(e.message); });
        };
        return;
      }
      var step = function (done, title, sub) { return '<div class="step"><span class="c ' + (done ? 'done' : 'wait') + '">' + (done ? '✓' : '') + '</span><div><strong' + (done ? '' : ' style="color:var(--muted)"') + '>' + title + '</strong><small>' + sub + '</small></div></div>'; };
      $('alStatus').innerHTML = '<h2 class="h2" style="margin:0 0 10px">สถานะการแจ้งเตือนถึงทีม</h2><div class="steps">' +
        step(true, 'ส่งแจ้งเตือนถึงห้องคลอดแล้ว', thTime(a.createdAt) + ' · ' + esc(a.detail)) +
        step(!!a.acceptedAt, 'พยาบาลห้องคลอดรับเรื่อง', a.acceptedAt ? thTime(a.acceptedAt) + ' · เตรียมรับคุณแม่' : 'กำลังรอ…') +
        step(!!a.calledAt, 'พยาบาลโทรกลับสอบถามอาการ', a.calledAt ? thTime(a.calledAt) : 'กรุณาเปิดเสียงโทรศัพท์ไว้') + '</div>';
    }).catch(function () { });
  }
  draw();
  S.poll = setInterval(draw, 20000);
}

/* ---------- จับเวลาท้องแข็ง ---------- */
function ctxRule(c) { return c.CTX_20_COUNT + ' ครั้งใน 20 นาที' + (c.CTX_60_COUNT > 0 ? ' หรือ ' + c.CTX_60_COUNT + ' ครั้งใน 60 นาที' : ''); }
function renderContraction() {
  api('contractionsToday').then(function (r) { S.ctxItems = r.items; drawCtx(); }).catch(function () { });
  drawCtx();
  clearInterval(S.tick);
  S.tick = setInterval(function () { if (S.ctxStart) drawClock(); }, 1000);
}
function pad(n) { return String(n).padStart(2, '0'); }
function drawClock() {
  var sec = S.ctxStart ? Math.floor((Date.now() - S.ctxStart) / 1000) : 0;
  $('cClock').textContent = pad(Math.floor(sec / 60)) + ':' + pad(sec % 60);
}
function drawCtx(serverDanger) {
  var c = S.me.criteria, now = Date.now(), items = S.ctxItems;
  var in20 = items.filter(function (x) { return now - x.start <= 20 * 60000; }).length;
  var in60 = items.filter(function (x) { return now - x.start <= 60 * 60000; }).length;
  $('c20').textContent = in20; $('c60').textContent = in60;
  $('cGap').textContent = items.length > 1 ? Math.round((items[items.length - 1].start - items[items.length - 2].start) / 60000) : '-';
  $('cBig').classList.toggle('run', !!S.ctxStart);
  $('cLabel').textContent = S.ctxStart ? 'แตะเมื่อท้องคลายตัว' : 'แตะเมื่อเริ่มท้องแข็ง';
  drawClock();
  var danger = serverDanger || in20 >= c.CTX_20_COUNT || (c.CTX_60_COUNT > 0 && in60 >= c.CTX_60_COUNT);
  $('cVerdict').innerHTML = danger ?
    '<a href="#alert" class="result red" style="text-decoration:none"><h3>ท้องแข็งถี่เกินเกณฑ์</h3><p>ระบบแจ้งทีมห้องคลอดแล้ว แตะเพื่อโทรห้องคลอด (เกณฑ์ ' + ctxRule(c) + ')</p></a>' :
    (items.length ? '<div class="result green"><p>ยังไม่ถึงเกณฑ์อันตราย นอนพักตะแคงซ้าย ดื่มน้ำ และจับเวลาต่ออีก 1 ชั่วโมง</p></div>' : '');
  var rows = items.slice().reverse().map(function (x, i, arr) {
    var gap = arr[i + 1] ? Math.round((x.start - arr[i + 1].start) / 60000) + ' นาที' : '-';
    return '<div class="log-row"><b>' + thTime(new Date(x.start)) + '</b><span>' + Math.round((x.end - x.start) / 1000) + ' วินาที</span><span>' + gap + '</span></div>';
  }).join('');
  $('cList').innerHTML = rows ? '<div class="log-row muted small"><span>เริ่ม</span><span>นานกี่วินาที</span><span>ห่างจากครั้งก่อน</span></div>' + rows : '<span class="muted">ยังไม่มีบันทึกวันนี้</span>';
}
$('cBig').addEventListener('click', function () {
  if (!S.ctxStart) {
    S.ctxStart = Date.now(); localStorage.setItem('ctx_start', S.ctxStart); drawCtx(); return;
  }
  var item = { start: S.ctxStart, end: Date.now() };
  S.ctxStart = null; localStorage.removeItem('ctx_start');
  if (item.end - item.start < 5000) { toast('สั้นเกินไป ไม่บันทึก'); drawCtx(); return; }
  S.ctxItems.push(item); drawCtx();
  api('contraction', item).then(function (r) { if (r.danger) drawCtx(true); }).catch(function (e) { toast('บันทึกไม่สำเร็จ: ' + e.message); });
});

/* ---------- นับลูกดิ้น (2 วิธีตามเกณฑ์แพทย์) ---------- */
var MEALS = [['breakfast', 'เช้า'], ['lunch', 'กลางวัน'], ['dinner', 'เย็น']];
var K = { method: localStorage.getItem('kick_method') === 'B' ? 'B' : 'A', meal: 'breakfast' };
function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function kKey(method, meal, day) { return 'kick_s_' + (day || todayStr()) + '_' + (method === 'A' ? 'A' : 'B-' + meal); }
function kState() { return JSON.parse(localStorage.getItem(kKey(K.method, K.meal)) || 'null'); }
function kSave(s) { if (s) localStorage.setItem(kKey(K.method, K.meal), JSON.stringify(s)); else localStorage.removeItem(kKey(K.method, K.meal)); }
function kTarget() { var c = S.me.criteria; return K.method === 'A' ? c.KICK_A_TARGET : c.KICK_B_TARGET; }
function kRows() { return (S.me && S.me.kicksToday) || []; }
function kResultFor(method, meal) {
  var best = null;
  kRows().forEach(function (r) { if (r.method === method && (method === 'A' || r.meal === meal)) { if (!best || r.result === 'ok') best = r.result; } });
  return best;
}
function kicksSummary(rows) {
  var a = rows.filter(function (r) { return r.method === 'A'; });
  var b = rows.filter(function (r) { return r.method === 'B' && r.result === 'ok'; });
  if (!rows.length) return 'วันนี้ยังไม่ได้นับ';
  var out = [];
  if (a.length) out.push('ช่วงเช้า' + (a.some(function (r) { return r.result === 'ok'; }) ? ' ครบ' : ' ยังไม่ครบ'));
  if (rows.some(function (r) { return r.method === 'B'; })) out.push('หลังอาหาร ครบ ' + b.length + '/3 มื้อ');
  return 'วันนี้ ' + out.join(' · ');
}
function inWindowA() { var c = S.me.criteria, h = new Date().getHours(); return h >= c.KICK_A_FROM && h < c.KICK_A_TO; }
function postKick(method, meal, s, end) {
  var body = { method: method, meal: meal, start: s.start, end: end, count: s.count };
  return api('kicks', body).then(function (r) {
    S.me.kicksToday = (S.me.kicksToday || []).concat([{ method: method, meal: meal, count: s.count, result: r.result }]);
    return r;
  }).catch(function (e) { toast('บันทึกไม่สำเร็จ: ' + e.message); });
}
/* ส่งผลของรอบที่หมดเวลาแล้ว (รวมวันก่อนที่ยังค้างอยู่) */
function finalizeDue() {
  var c = S.me.criteria, now = Date.now();
  for (var i = 0; i < localStorage.length; i++) {
    var key = localStorage.key(i), m = /^kick_s_(\d{4}-\d{2}-\d{2})_(A|B-(\w+))$/.exec(key || '');
    if (!m) continue;
    var s = JSON.parse(localStorage.getItem(key) || 'null');
    if (!s || s.done || !s.start) continue;
    var method = m[2] === 'A' ? 'A' : 'B', meal = m[3] || '', due, end;
    if (method === 'A') {
      var d = new Date(s.start); d.setHours(c.KICK_A_TO, 0, 0, 0); due = end = d.getTime();
    } else {
      due = end = s.start + c.KICK_B_MINUTES * 60000;
    }
    if (now < due) continue;
    s.done = 'low'; localStorage.setItem(key, JSON.stringify(s));
    postKick(method, meal, s, end).then(function () { drawKicks(); });
  }
}
function renderKicks() {
  K.meal = K.meal || 'breakfast';
  drawKicks();
  clearInterval(S.tick);
  S.tick = setInterval(function () { finalizeDue(); drawKicks(); }, 30000);
  finalizeDue();
  api('kicksRecent').then(function (r) {
    $('kHist').innerHTML = r.items.length ? r.items.reverse().map(function (k) {
      var what = k.method === 'B' ? 'หลังอาหาร' + (MEALS.filter(function (x) { return x[0] === k.meal; })[0] || ['', ''])[1] : 'ช่วงเช้า';
      return '<div class="log-row"><b>' + thDate(k.day) + '</b><span>' + what + ' ' + k.count + ' ครั้ง</span><span>' + (k.result === 'ok' ? 'ครบ ✓' : 'น้อยกว่าเกณฑ์') + '</span></div>';
    }).join('') : '<span class="muted">ยังไม่มีบันทึก</span>';
  }).catch(function () { });
}
function drawKicks(msg) {
  var c = S.me.criteria, s = kState() || { count: 0 }, target = kTarget();
  $('kmA').classList.toggle('on', K.method === 'A'); $('kmB').classList.toggle('on', K.method === 'B');
  $('kmA').setAttribute('aria-selected', K.method === 'A'); $('kmB').setAttribute('aria-selected', K.method === 'B');
  $('kMeals').classList.toggle('hidden', K.method !== 'B');
  if (K.method === 'B') {
    $('kMeals').innerHTML = MEALS.map(function (x) {
      var st = kResultFor('B', x[0]), loc = JSON.parse(localStorage.getItem(kKey('B', x[0])) || 'null');
      var txt = st === 'ok' ? 'ครบ ✓' : st === 'low' ? 'ไม่ถึงเกณฑ์' : (loc && loc.start ? 'กำลังนับ' : 'ยังไม่นับ');
      return '<button class="kmeal ' + (K.meal === x[0] ? 'on ' : '') + (st || '') + '" data-meal="' + x[0] + '">หลังอาหาร' + x[1] + '<small>' + txt + '</small></button>';
    }).join('');
  }
  $('kIntro').textContent = K.method === 'A' ?
    'นอนตะแคงซ้าย แตะปุ่มทุกครั้งที่ลูกดิ้น ช่วง ' + c.KICK_A_FROM + ':00–' + c.KICK_A_TO + ':00 น. ให้ได้ไม่น้อยกว่า ' + c.KICK_A_TARGET + ' ครั้ง' :
    'เริ่มนับหลังอาหาร นอนตะแคงซ้าย นับ ' + c.KICK_B_MINUTES + ' นาที ให้ได้ไม่น้อยกว่า ' + c.KICK_B_TARGET + ' ครั้ง ทำทั้ง 3 มื้อ';
  $('kNum').textContent = s.count;
  $('kTarget').textContent = ' / ' + target;
  var d = ''; for (var i = 0; i < target; i++) d += '<i class="' + (i < s.count ? 'on' : '') + '"></i>';
  $('kDots').innerHTML = d;
  var since = 'แตะปุ่มด้านล่างเพื่อเริ่มนับ';
  if (s.start) {
    since = 'เริ่มนับ ' + thTime(new Date(s.start));
    if (K.method === 'B' && !s.done) since += ' · เหลืออีก ' + Math.max(0, Math.ceil((s.start + c.KICK_B_MINUTES * 60000 - Date.now()) / 60000)) + ' นาที';
  }
  var outside = K.method === 'A' && !s.done && !inWindowA();
  if (outside) since = 'ช่วงนับวิธีที่ 1 คือ ' + c.KICK_A_FROM + ':00–' + c.KICK_A_TO + ':00 น. ตอนนี้อยู่นอกช่วงเวลา';
  $('kSince').textContent = since;
  var saved = kResultFor(K.method, K.meal);
  $('kTap').disabled = !!(s.done) || outside || saved === 'ok';
  var okBox = '<div class="result green"><h3>ครบ ' + target + ' ครั้งแล้ว</h3><p>ลูกดิ้นดี บันทึกและส่งให้ทีม ANC เรียบร้อย</p></div>';
  var lowBox = '<a href="#alert" class="result red" style="text-decoration:none"><h3>ลูกดิ้นน้อยกว่าเกณฑ์</h3><p>ระบบแจ้งทีมห้องคลอดแล้ว แตะเพื่อโทรห้องคลอด</p></a>';
  var warn = '<div class="warn-box small">ถ้าหมดเวลาแล้วนับได้ไม่ถึง ' + target + ' ครั้ง หรือรู้สึกว่าลูกดิ้นน้อยลงชัดเจน <a href="#alert" style="color:#8E1F1F;font-weight:700;text-decoration:underline">ติดต่อห้องคลอดทันที</a></div>';
  $('kMsg').innerHTML = msg || (s.done === 'ok' || saved === 'ok' ? okBox : (s.done === 'low' || saved === 'low' ? lowBox : warn));
}
$('kmA').addEventListener('click', function () { K.method = 'A'; localStorage.setItem('kick_method', 'A'); drawKicks(); });
$('kmB').addEventListener('click', function () { K.method = 'B'; localStorage.setItem('kick_method', 'B'); drawKicks(); });
$('kMeals').addEventListener('click', function (e) {
  var b = e.target.closest('[data-meal]'); if (!b) return;
  K.meal = b.getAttribute('data-meal'); drawKicks();
});
$('kTap').addEventListener('click', function () {
  var s = kState() || { count: 0 };
  if (s.done) return;
  if (K.method === 'A' && !inWindowA()) return;
  if (!s.start) s.start = Date.now();
  s.count++;
  if (s.count >= kTarget()) {
    s.done = 'ok'; kSave(s); drawKicks();
    postKick(K.method, K.method === 'B' ? K.meal : '', s, Date.now()).then(function () { drawKicks(); });
    return;
  }
  kSave(s); drawKicks();
});
$('kReset').addEventListener('click', function () {
  var s = kState();
  if (s && s.done) { kSave(null); drawKicks(); return; }
  if (s && s.count > 0 && !confirm('ล้างตัวนับรอบนี้และเริ่มนับใหม่ใช่ไหมคะ')) return;
  kSave(null); drawKicks();
});

/* ---------- นัดหมาย / แจ้งเตือน ---------- */
var TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function renderCare() {
  var p = S.me.profile, c = S.me.criteria;
  $('myCode').textContent = p.code;
  if (p.nextAnc) {
    var d = new Date(p.nextAnc);
    $('ancMon').textContent = TH_M[d.getMonth()]; $('ancDay').textContent = d.getDate();
    $('ancText').textContent = thDate(p.nextAnc, true) + (hasTime(p.nextAnc) ? ' · ' + thTime(p.nextAnc) : '');
  }
  $('defText').textContent = 'การเจ็บครรภ์ระหว่างอายุครรภ์ ' + c.GA_MIN_WEEKS + '–' + c.GA_MAX_WEEKS + ' สัปดาห์ มดลูกหดรัดตัวสม่ำเสมอ ' + ctxRule(c) + ' ถ้ามาโรงพยาบาลเร็ว ก่อนปากมดลูกเปิด แพทย์มีโอกาสยื้อการคลอดได้';
  $('pAnc').checked = p.prefs.anc; $('pDaily').checked = p.prefs.daily; $('pKick').checked = p.prefs.kick;
  drawPushBox();
}
['pAnc', 'pDaily', 'pKick'].forEach(function (id) {
  $(id).addEventListener('change', function () {
    var prefs = { anc: $('pAnc').checked, daily: $('pDaily').checked, kick: $('pKick').checked };
    S.me.profile.prefs = prefs;
    api('prefs', prefs).then(function () { toast('บันทึกแล้ว'); }).catch(function (e) { toast(e.message); });
  });
});

/* ---------- Web Push (OneSignal) ---------- */
var pushReady = false;
window.OneSignalDeferred = window.OneSignalDeferred || [];
function initPush(code) {
  if (!CFG.ONESIGNAL_APP_ID || pushReady) return;
  pushReady = true;
  var base = CFG.BASE_PATH.replace(/^\//, '');
  OneSignalDeferred.push(async function (OneSignal) {
    try {
      await OneSignal.init({
        appId: CFG.ONESIGNAL_APP_ID,
        serviceWorkerPath: base + 'push/onesignal/OneSignalSDKWorker.js',
        serviceWorkerParam: { scope: CFG.BASE_PATH + 'push/onesignal/' }
      });
      await OneSignal.login(code);
    } catch (e) { console.warn('OneSignal', e); }
  });
}
function isIos() { return /iphone|ipad|ipod/i.test(navigator.userAgent); }
function isStandalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone; }
function drawPushBox() {
  var box = $('pushBox');
  if (!CFG.ONESIGNAL_APP_ID) { box.innerHTML = '<p class="muted">ระบบแจ้งเตือนยังไม่เปิดใช้</p>'; return; }
  if (isIos() && !isStandalone()) {
    box.innerHTML = '<div class="warn-box">บน iPhone ต้องเพิ่มแอปไว้ที่หน้าจอโฮมก่อน จึงจะรับแจ้งเตือนได้: กดปุ่ม <b>แชร์</b> ใน Safari → <b>เพิ่มไปยังหน้าจอโฮม</b> แล้วเปิดแอปจากไอคอน</div>';
    return;
  }
  var perm = ('Notification' in window) ? Notification.permission : 'unsupported';
  if (perm === 'granted') { box.innerHTML = '<p style="color:var(--green-text);font-weight:600">✓ เปิดรับการแจ้งเตือนแล้ว</p>'; return; }
  if (perm === 'denied') { box.innerHTML = '<p class="muted">คุณแม่ปิดการแจ้งเตือนไว้ เปิดได้ที่การตั้งค่าของเบราว์เซอร์</p>'; return; }
  box.innerHTML = '<button class="btn btn-primary btn-block" id="pushBtn" style="margin:8px 0">เปิดการแจ้งเตือน</button>';
  $('pushBtn').onclick = function () {
    OneSignalDeferred.push(async function (OneSignal) {
      try { await OneSignal.Notifications.requestPermission(); } catch (e) { }
      drawPushBox();
    });
  };
}

/* ---------- เริ่มต้น ---------- */
render();
