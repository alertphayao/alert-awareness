/* ตัวช่วยเรียก API ของ Apps Script (ใช้ร่วมกันทั้งหน้าคุณแม่และหน้า ALERT Center) */
(function () {
  var cfg = window.APP_CONFIG;

  window.callApi = async function (action, data, tokenKey) {
    var body = Object.assign({ action: action, token: localStorage.getItem(tokenKey) || '' }, data || {});
    var res;
    try {
      // ไม่ใส่ Content-Type เพื่อให้เป็น text/plain (เลี่ยง CORS preflight ของ Apps Script)
      res = await fetch(cfg.API_URL, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' });
    } catch (e) {
      throw new Error('เชื่อมต่ออินเทอร์เน็ตไม่ได้ กรุณาลองใหม่');
    }
    var j = await res.json();
    if (!j.ok) {
      var err = new Error(j.error || 'เกิดข้อผิดพลาด');
      err.auth = j.auth;
      throw err;
    }
    return j;
  };

  window.esc = function (s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };

  var TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var TH_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

  function parse(v) {
    if (!v) return null;
    if (v instanceof Date) return v;
    var s = String(v);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return new Date(s);
    var d = new Date(s);
    return isNaN(d) ? null : d;
  }
  window.thDate = function (v, withDay) {
    var d = parse(v); if (!d) return '-';
    return (withDay ? TH_DAYS[d.getDay()] + ' ' : '') + d.getDate() + ' ' + TH_MONTHS[d.getMonth()] + ' ' + String(d.getFullYear() + 543).slice(-2);
  };
  window.thTime = function (v) {
    var d = parse(v); if (!d) return '-';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' น.';
  };
  window.hasTime = function (v) { return /T\d{2}:\d{2}/.test(String(v || '')) || v instanceof Date; };
})();
