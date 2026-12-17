/* ===== ตั้งค่าระบบ (แก้ไฟล์นี้ไฟล์เดียวหลังติดตั้ง) ===== */
window.APP_CONFIG = {
  // URL ของ Apps Script Web App (ลงท้ายด้วย /exec)
  API_URL: 'https://script.google.com/macros/s/ใส่_ID_ของคุณ/exec',

  // ชื่อโฟลเดอร์ของเว็บบน GitHub Pages เช่น https://ชื่อผู้ใช้.github.io/alert-awareness/  → '/alert-awareness/'
  BASE_PATH: '/alert-awareness/',

  // OneSignal App ID (Web Push สำหรับคุณแม่) เว้นว่างได้ถ้ายังไม่ตั้งค่า
  ONESIGNAL_APP_ID: '',

  // Google OAuth Client ID (ให้พยาบาลล็อกอินหน้า ALERT Center)
  GOOGLE_CLIENT_ID: '',

  // เบอร์โทรห้องคลอด (ตัวเลขล้วน) และข้อความที่แสดง
  LR_PHONE: '',
  LR_PHONE_LABEL: '[เบอร์ห้องคลอด]',

  // ลิงก์นำทางมาโรงพยาบาล และลิงก์ LINE OA ของคลินิก ANC (ถ้ามี)
  MAP_URL: 'https://www.google.com/maps/search/?api=1&query=%E0%B9%82%E0%B8%A3%E0%B8%87%E0%B8%9E%E0%B8%A2%E0%B8%B2%E0%B8%9A%E0%B8%B2%E0%B8%A5%E0%B8%9E%E0%B8%B0%E0%B9%80%E0%B8%A2%E0%B8%B2',
  LINE_OA_URL: ''
};
