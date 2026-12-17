/* ALERT Center – หน้าเว็บทีมพยาบาล */
var TK = 'alert_staff_token';
var me = JSON.parse(localStorage.getItem('alert_staff_me') || 'null');
var state = { alerts: [], patients: [], canEdit: false, seenRed: {}, timer: null };
var $ = function (id) { return document.getElementById(id); };

function api(action, data) {
  return callApi(action, data, TK).catch(function (e) {
    if (e.auth) { showLogin(e.message); }
    throw e;
  });
}

function toast(msg) {
  var t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 3500);
}

/* ---------- เข้าสู่ระบบด้วย Google ---------- */
function initGoogle() {
  if (!APP_CONFIG.GOOGLE_CLIENT_ID) { $('loginErr').textContent = 'ยังไม่ได้ตั้งค่า GOOGLE_CLIENT_ID ในไฟล์ config.js'; return; }
  google.accounts.id.initialize({ client_id: APP_CONFIG.GOOGLE_CLIENT_ID, callback: onGoogle });
  google.accounts.id.renderButton($('gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'th' });
}

function onGoogle(resp) {
  $('loginErr').textContent = 'กำลังตรวจสอบสิทธิ์…';
  callApi('staffLogin', { idToken: resp.credential }, TK).then(function (r) {
    localStorage.setItem(TK, r.token);
    me = { email: r.email, name: r.name, role: r.role };
    localStorage.setItem('alert_staff_me', JSON.stringify(me));
    $('loginErr').textContent = '';
    showApp();
  }).catch(function (e) { $('loginErr').textContent = e.message; });
}

function showLogin(msg) {
  clearInterval(state.timer);
  localStorage.removeItem(TK);
  $('app').classList.add('hidden');
  $('login').classList.remove('hidden');
  if (msg) $('loginErr').textContent = msg;
}

function logout() {
  callApi('logout', {}, TK).catch(function () { });
  localStorage.removeItem('alert_staff_me');
  showLogin('ออกจากระบบแล้ว');
}

function roleLabel(r) { return { ANC: 'พยาบาล ANC', LR: 'พยาบาลห้องคลอด', ADMIN: 'ผู้ดูแลระบบ' }[r] || r; }

function showApp() {
  $('login').classList.add('hidden');
  $('app').classList.remove('hidden');
  $('who').textContent = (me.name || me.email) + ' (' + roleLabel(me.role) + ')';
  document.querySelectorAll('[data-need]').forEach(function (b) {
    b.classList.toggle('hidden', b.dataset.need.split(',').indexOf(me.role) < 0);
  });
  refresh();
  clearInterval(state.timer);
  state.timer = setInterval(refresh, 30000);
}

/* ---------- แท็บ ---------- */
document.querySelectorAll('nav.tabs button').forEach(function (b) {
  b.addEventListener('click', function () {
    document.querySelectorAll('nav.tabs button').forEach(function (x) { x.setAttribute('aria-selected', x === b); });
    document.querySelectorAll('section[id^="tab-"]').forEach(function (s) { s.classList.add('hidden'); });
    $('tab-' + b.dataset.tab).classList.remove('hidden');
    if (b.dataset.tab === 'patients') loadPatients();
    if (b.dataset.tab === 'admin') loadStaff();
  });
});

/* ---------- คิวแจ้งเตือน ---------- */
function levelChip(l) {
  return l === 'red' ? '<span class="chip chip-red">แดง</span>' : l === 'yellow' ? '<span class="chip chip-yellow">เหลือง</span>' : '<span class="chip chip-green">เขียว</span>';
}
var STATUS = { new: 'รอรับเรื่อง', follow: 'รอโทรติดตาม', accepted: 'รับเรื่องแล้ว', called: 'โทรกลับแล้ว', arrived: 'มาถึง รพ. แล้ว', closed: 'ปิดเคส' };
var SOURCE = { assess: 'ประเมินตนเอง', contraction: 'จับเวลาท้องแข็ง', kicks: 'นับลูกดิ้น', sos: 'ปุ่มฉุกเฉิน' };

function refresh() {
  return api('dashboard').then(function (r) {
    state.alerts = r.alerts;
    $('updated').textContent = thTime(new Date());
    renderSummary(r.summary, r.kpis);
    renderQueue();
    renderKpis(r.kpis);
    var newRed = r.alerts.filter(function (a) { return a.level === 'red' && a.status === 'new' && !state.seenRed[a.id]; });
    if (newRed.length) {
      newRed.forEach(function (a) { state.seenRed[a.id] = 1; });
      if (state.loadedOnce && $('soundOn').checked) beep();
      if (state.loadedOnce) document.title = '🔴 เคสแดงใหม่ · ALERT Center';
    }
    state.loadedOnce = true;
  }).catch(function (e) { if (!e.auth) toast(e.message); });
}

function renderSummary(s) {
  var silentHtml = s.silent.length ? s.silent.map(function (p) {
    return esc(p.code) + ' ' + esc(p.nickname) + (p.phone ? ' (' + esc(p.phone) + ')' : '');
  }).join(' · ') : 'ทุกคนประเมินอาการภายใน 2 วันที่ผ่านมา';
  $('silent').innerHTML = silentHtml;
  $('summary').innerHTML =
    kpi(s.redOpen, 'เคสสีแดง รอรับเรื่อง', 'var(--red)') +
    kpi(s.yellowOpen, 'สีเหลือง ต้องโทรติดตาม', 'var(--amber)') +
    kpi(s.assessedToday + ' / ' + s.activePatients, 'ประเมินตนเองวันนี้', 'var(--green)') +
    kpi(s.silent.length, 'ยังไม่ประเมินเกิน 2 วัน', 'var(--teal)');
}
function kpi(v, l, color) {
  return '<div class="kpi" style="border-top-color:' + color + '"><div class="l">' + esc(l) + '</div><div class="v">' + esc(v === null || v === undefined ? '-' : v) + '</div></div>';
}

function renderQueue() {
  var rows = state.alerts;
  if (!rows.length) { $('queueBody').innerHTML = '<tr><td colspan="7" class="muted">ยังไม่มีการแจ้งเตือน</td></tr>'; return; }
  $('queueBody').innerHTML = rows.map(function (a) {
    var btns = [];
    if (a.status === 'new') btns.push('<button class="danger" data-act="accept" data-id="' + esc(a.id) + '">รับเรื่อง</button>');
    if (['new', 'follow', 'accepted'].indexOf(a.status) >= 0) btns.push('<button class="primary" data-act="called" data-id="' + esc(a.id) + '">โทรกลับแล้ว</button>');
    if (a.level === 'red' && ['accepted', 'called'].indexOf(a.status) >= 0) btns.push('<button data-act="arrived" data-id="' + esc(a.id) + '">มาถึง รพ.</button>');
    if (a.status !== 'closed') btns.push('<button data-act="close" data-id="' + esc(a.id) + '">ปิดเคส</button>');
    var phone = a.phone ? '<br><a href="tel:' + esc(a.phone.replace(/\D/g, '')) + '" style="color:var(--teal);font-weight:600">☎ ' + esc(a.phone) + '</a>' : '';
    return '<tr class="' + (a.level === 'red' && a.status !== 'closed' ? 'red' : '') + '">' +
      '<td>' + levelChip(a.level) + '</td>' +
      '<th scope="row" style="font-weight:600">' + esc(a.code) + ' ' + esc(a.nickname) + phone + '</th>' +
      '<td>' + esc(a.gaText) + (a.inRange ? '' : '<br><span class="small muted">นอกช่วงเฝ้าระวัง</span>') + '</td>' +
      '<td>' + esc(a.detail) + '<br><span class="small muted">' + esc(SOURCE[a.source] || a.source) + '</span>' + (a.note ? '<br><span class="small">📝 ' + esc(a.note) + '</span>' : '') + '</td>' +
      '<td>' + thDate(a.createdAt) + '<br>' + thTime(a.createdAt) + '</td>' +
      '<td><strong>' + esc(STATUS[a.status] || a.status) + '</strong>' +
        (a.acceptedBy ? '<br><span class="small muted">โดย ' + esc(a.acceptedBy) + ' ' + thTime(a.acceptedAt) + '</span>' : '') +
        (a.cervixOpen ? '<br><span class="small">ปากมดลูกเปิดเมื่อมาถึง: ' + (a.cervixOpen === 'Y' ? 'เปิด' : 'ยังไม่เปิด') + '</span>' : '') + '</td>' +
      '<td><div class="actions">' + btns.join('') + '</div></td></tr>';
  }).join('');
}

$('queueBody').addEventListener('click', function (e) {
  var b = e.target.closest('button[data-act]');
  if (!b) return;
  var id = b.dataset.id, act = b.dataset.act;
  if (act === 'arrived') return askArrived(id);
  if (act === 'close') return askClose(id);
  b.disabled = true;
  api('alertUpdate', { id: id, step: act }).then(function () { toast('บันทึกแล้ว'); refresh(); }).catch(function (e) { toast(e.message); b.disabled = false; });
});

function openDlg(html) { $('dlgBody').innerHTML = html; $('dlg').showModal(); }
function closeDlg() { $('dlg').close(); }

function askArrived(id) {
  openDlg('<h2 style="font-size:18px;margin-bottom:12px">คุณแม่มาถึงโรงพยาบาลแล้ว</h2>' +
    '<p style="margin-bottom:8px">ผลตรวจปากมดลูกเมื่อมาถึง</p>' +
    '<label><input type="radio" name="cx" value="N" checked> ยังไม่เปิด</label>&nbsp;&nbsp;<label><input type="radio" name="cx" value="Y"> เปิดแล้ว</label>' +
    '<div class="field" style="margin-top:12px"><label for="dNote">บันทึกเพิ่มเติม</label><input id="dNote"></div>' +
    '<div style="display:flex;gap:8px;margin-top:16px;justify-content:flex-end"><button class="btn btn-white" onclick="closeDlg()">ยกเลิก</button><button class="btn btn-primary" id="dOk">บันทึก</button></div>');
  $('dOk').onclick = function () {
    var cx = document.querySelector('input[name=cx]:checked').value;
    api('alertUpdate', { id: id, step: 'arrived', cervixOpen: cx, note: $('dNote').value }).then(function () { closeDlg(); toast('บันทึกแล้ว'); refresh(); }).catch(function (e) { toast(e.message); });
  };
}

function askClose(id) {
  openDlg('<h2 style="font-size:18px;margin-bottom:12px">ปิดเคส</h2>' +
    '<div class="field"><label for="dNote">ผลการดูแล (เช่น ยับยั้งการคลอดได้, กลับบ้าน, คลอด)</label><input id="dNote"></div>' +
    '<div style="display:flex;gap:8px;margin-top:16px;justify-content:flex-end"><button class="btn btn-white" onclick="closeDlg()">ยกเลิก</button><button class="btn btn-primary" id="dOk">ปิดเคส</button></div>');
  $('dOk').onclick = function () {
    api('alertUpdate', { id: id, step: 'close', note: $('dNote').value }).then(function () { closeDlg(); toast('ปิดเคสแล้ว'); refresh(); }).catch(function (e) { toast(e.message); });
  };
}

var audioCtx = null;
function beep() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(function (t) {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.25, audioCtx.currentTime + t);
      o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.22);
    });
  } catch (e) { }
}
document.addEventListener('click', function () { document.title = 'ALERT Center · ทีม ANC และห้องคลอด รพ.พะเยา'; if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); });

/* ---------- ตัวชี้วัด ---------- */
function renderKpis(k) {
  if (!k) return;
  var pct = function (v) { return v === null ? '-' : v + '%'; };
  $('kpiBox').innerHTML =
    kpi(pct(k.pretermRatePct), 'อัตราการคลอดก่อนกำหนด (คลอดแล้ว ' + k.deliveredCount + ' ราย)', 'var(--red)') +
    kpi(pct(k.arrivedBeforeCervixOpenPct), 'เคสแดงมาถึงก่อนปากมดลูกเปิด (' + k.arrivedCount + ' ราย)', 'var(--green)') +
    kpi(k.avgAcceptMinutes === null ? '-' : k.avgAcceptMinutes + ' นาที', 'เวลาเฉลี่ยตั้งแต่แจ้งเตือนถึงรับเรื่อง', 'var(--teal)') +
    kpi(pct(k.regularSelfAssessPct), 'คุณแม่ประเมินตนเอง ≥ 5 วัน/สัปดาห์', 'var(--blue)') +
    kpi(k.redAlerts, 'จำนวนเคสสีแดงเดือนนี้', 'var(--red)');
}

/* ---------- คุณแม่ ---------- */
function loadPatients() {
  $('pBody').innerHTML = '<tr><td colspan="8"><div class="spinner"></div></td></tr>';
  api('patients').then(function (r) {
    state.patients = r.patients; state.canEdit = r.canEdit;
    document.querySelectorAll('.hn-col').forEach(function (x) { x.classList.toggle('hidden', !r.canEdit); });
    renderPatients();
  }).catch(function (e) { toast(e.message); });
}
$('pSearch').addEventListener('input', renderPatients);
$('pStatus').addEventListener('change', renderPatients);

function renderPatients() {
  var q = $('pSearch').value.trim().toLowerCase(), st = $('pStatus').value;
  var rows = state.patients.filter(function (p) {
    return (!st || p.status === st) && (!q || (p.code + ' ' + p.nickname + ' ' + p.phone).toLowerCase().indexOf(q) >= 0);
  });
  if (!rows.length) { $('pBody').innerHTML = '<tr><td colspan="8" class="muted">ไม่พบข้อมูล</td></tr>'; return; }
  $('pBody').innerHTML = rows.map(function (p) {
    var last = p.last ? levelChip(p.last.level) + ' <span class="small muted">' + thDate(p.last.at) + '</span>' : '<span class="muted small">ยังไม่เคยประเมิน</span>';
    var ga = p.status === 'delivered' ? 'คลอด ' + esc(p.deliveryGa) : esc(p.gaText) + (p.status === 'active' && !p.inRange ? '<br><span class="small muted">นอกช่วง</span>' : '');
    return '<tr><th scope="row">' + esc(p.code) + '</th><td>' + esc(p.nickname) + '</td><td>' + esc(p.phone) + '</td>' +
      (state.canEdit ? '<td>' + esc(p.hn) + '</td>' : '<td class="hidden"></td>') +
      '<td>' + ga + '</td><td>' + (p.nextAnc ? thDate(p.nextAnc) + (hasTime(p.nextAnc) ? ' ' + thTime(p.nextAnc) : '') : '-') + '</td><td>' + last + '</td>' +
      '<td><div class="actions"><button data-hist="' + esc(p.code) + '">ประวัติ</button>' + (state.canEdit ? '<button class="primary" data-edit="' + esc(p.code) + '">แก้ไข</button>' : '') + '</div></td></tr>';
  }).join('');
}

$('pBody').addEventListener('click', function (e) {
  var h = e.target.closest('[data-hist]'), ed = e.target.closest('[data-edit]');
  if (h) showHistory(h.dataset.hist);
  if (ed) editPatient(ed.dataset.edit);
});

function showHistory(code) {
  openDlg('<div class="spinner"></div>');
  api('patientHistory', { code: code }).then(function (r) {
    var a = r.assessments.map(function (x) { return '<li>' + thDate(x.at) + ' ' + thTime(x.at) + ' · GA ' + esc(x.ga) + ' · ' + levelChip(x.level) + ' <span class="small muted">' + esc(x.symptoms) + '</span></li>'; }).join('') || '<li class="muted">ไม่มีข้อมูล</li>';
    var k = r.kicks.map(function (x) { return '<li>' + thDate(x.at) + ' · ' + esc(x.count) + ' ครั้ง ใน ' + esc(x.minutes) + ' นาที (' + esc(x.result) + ')</li>'; }).join('') || '<li class="muted">ไม่มีข้อมูล</li>';
    $('dlgBody').innerHTML = '<h2 style="font-size:18px">ประวัติ ' + esc(code) + '</h2><h3 style="font-size:15px;margin-top:12px">ประเมินอาการ (20 ครั้งล่าสุด)</h3><ul class="small">' + a + '</ul><h3 style="font-size:15px">นับลูกดิ้น</h3><ul class="small">' + k + '</ul><div style="text-align:right"><button class="btn btn-white" onclick="closeDlg()">ปิด</button></div>';
  }).catch(function (e) { closeDlg(); toast(e.message); });
}

function editPatient(code) {
  var p = state.patients.filter(function (x) { return x.code === code; })[0];
  openDlg('<form id="eForm" style="display:flex;flex-direction:column;gap:10px"><h2 style="font-size:18px">แก้ไข ' + esc(code) + '</h2>' +
    '<div class="field"><label for="eNick">ชื่อเรียก</label><input id="eNick" value="' + esc(p.nickname) + '"></div>' +
    '<div class="field"><label for="ePhone">เบอร์โทร</label><input id="ePhone" value="' + esc(p.phone) + '"></div>' +
    '<div class="field"><label for="eHn">HN</label><input id="eHn" value="' + esc(p.hn) + '"></div>' +
    '<div class="field"><label for="eAnc">นัด ANC ครั้งถัดไป</label><input id="eAnc" type="datetime-local" value="' + esc(/T\d\d:\d\d$/.test(p.nextAnc) ? p.nextAnc : '') + '"></div>' +
    '<p class="small muted">อายุครรภ์ปัจจุบัน ' + esc(p.gaText) + ' · แก้ได้โดยใส่ EDC ใหม่ หรือใส่อายุครรภ์วันนี้ (เว้นว่างถ้าไม่เปลี่ยน)</p>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><div class="field" style="flex:1"><label for="eEdc">EDC ใหม่</label><input id="eEdc" type="date"></div>' +
    '<div class="field" style="flex:1"><label>หรืออายุครรภ์วันนี้</label><div style="display:flex;gap:6px"><input id="eGaW" type="number" min="4" max="44" placeholder="สัปดาห์" style="width:50%"><input id="eGaD" type="number" min="0" max="6" placeholder="วัน" style="width:50%"></div></div></div>' +
    '<div class="field"><label for="ePin">ตั้ง PIN ใหม่ (เว้นว่างถ้าไม่เปลี่ยน)</label><input id="ePin" inputmode="numeric" maxlength="6"></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><div class="field" style="flex:1"><label for="eDeliv">บันทึกวันคลอด</label><input id="eDeliv" type="date"></div>' +
    '<div class="field" style="flex:1"><label for="eStatus">สถานะ</label><select id="eStatus"><option value="">ไม่เปลี่ยน</option><option value="active">กำลังติดตาม</option><option value="inactive">ปิดการใช้งาน</option></select></div></div>' +
    '<p id="eErr" class="err"></p><div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn btn-white" onclick="closeDlg()">ยกเลิก</button><button class="btn btn-primary">บันทึก</button></div></form>');
  $('eForm').onsubmit = function (ev) {
    ev.preventDefault();
    var d = { code: code, nickname: $('eNick').value, phone: $('ePhone').value, hn: $('eHn').value, nextAnc: $('eAnc').value };
    if ($('eEdc').value) d.edc = $('eEdc').value; else if ($('eGaW').value) { d.gaWeeks = $('eGaW').value; d.gaDays = $('eGaD').value || 0; }
    if ($('ePin').value) d.newPin = $('ePin').value;
    if ($('eDeliv').value) d.deliveryDate = $('eDeliv').value;
    if ($('eStatus').value) d.status = $('eStatus').value;
    api('updatePatient', d).then(function () { closeDlg(); toast('บันทึกแล้ว'); loadPatients(); }).catch(function (e) { $('eErr').textContent = e.message; });
  };
}

/* ---------- ลงทะเบียน ---------- */
document.querySelectorAll('input[name=gaMode]').forEach(function (r) {
  r.addEventListener('change', function () {
    var edc = document.querySelector('input[name=gaMode]:checked').value === 'edc';
    $('edcBox').classList.toggle('hidden', !edc); $('gaBox').classList.toggle('hidden', edc);
  });
});

$('regForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  $('regErr').textContent = '';
  var edcMode = document.querySelector('input[name=gaMode]:checked').value === 'edc';
  var d = { nickname: $('rNick').value, phone: $('rPhone').value, hn: $('rHn').value, nextAnc: $('rAnc').value, pin: $('rPin').value, consent: $('rConsent').checked };
  if (edcMode) d.edc = $('rEdc').value; else { d.gaWeeks = $('rGaW').value; d.gaDays = $('rGaD').value || 0; }
  $('regBtn').disabled = true;
  api('registerPatient', d).then(function (r) {
    $('regForm').reset(); $('edcBox').classList.remove('hidden'); $('gaBox').classList.add('hidden');
    openDlg('<h2 style="font-size:20px;color:var(--teal)">ลงทะเบียนสำเร็จ</h2><p style="margin:12px 0">รหัสคุณแม่</p><p style="font-family:Prompt;font-size:40px;font-weight:700">' + esc(r.code) + '</p>' +
      '<p class="small muted" style="margin:8px 0 16px">แจ้งรหัสนี้และ PIN ให้คุณแม่ แล้วช่วยเปิดลิงก์แอป กด "เพิ่มไปยังหน้าจอโฮม" และกดอนุญาตการแจ้งเตือน</p><div style="text-align:right"><button class="btn btn-primary" onclick="closeDlg()">เรียบร้อย</button></div>');
  }).catch(function (e) { $('regErr').textContent = e.message; }).finally(function () { $('regBtn').disabled = false; });
});

/* ---------- ผู้ดูแลระบบ ---------- */
function loadStaff() {
  api('staffList').then(function (r) {
    $('staffBody').innerHTML = r.staff.map(function (s) {
      return '<tr><th scope="row" style="font-weight:500"><button style="border:none;background:none;color:var(--teal);font-weight:600;padding:0" data-st="' + esc(JSON.stringify(s)) + '">' + esc(s.email) + '</button></th><td>' + esc(s.name) + '</td><td>' + esc(roleLabel(s.role)) + '</td><td>' + (s.active ? 'ใช้งาน' : '<span class="muted">ปิด</span>') + '</td></tr>';
    }).join('');
  }).catch(function (e) { toast(e.message); });
}
$('staffBody').addEventListener('click', function (e) {
  var b = e.target.closest('[data-st]'); if (!b) return;
  var s = JSON.parse(b.dataset.st);
  $('sEmail').value = s.email; $('sName').value = s.name; $('sRole').value = s.role; $('sActive').checked = s.active;
});
$('staffForm').addEventListener('submit', function (ev) {
  ev.preventDefault();
  api('staffSave', { email: $('sEmail').value, name: $('sName').value, role: $('sRole').value, active: $('sActive').checked })
    .then(function () { toast('บันทึกแล้ว'); $('staffForm').reset(); $('sActive').checked = true; loadStaff(); })
    .catch(function (e) { toast(e.message); });
});

function exportData() {
  api('export').then(function (r) {
    var stamp = new Date().toISOString().slice(0, 10);
    ['assessments', 'alerts', 'kicks', 'outcomes'].forEach(function (k) {
      var blob = new Blob(['\ufeff' + r[k]], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = 'alert_' + k + '_' + stamp + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
    });
  }).catch(function (e) { toast(e.message); });
}

/* ---------- เริ่มต้น ---------- */
if (localStorage.getItem(TK) && me) showApp(); else showLogin();
