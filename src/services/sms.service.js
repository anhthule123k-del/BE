// Gửi SMS OTP. Chọn nhà cung cấp bằng biến môi trường SMS_PROVIDER:
//   console  -> không gửi SMS thật, chỉ in mã ra terminal (dùng khi phát triển)
//   esms     -> eSMS.vn
//   twilio   -> Twilio
// Muốn dùng nhà cung cấp khác (SpeedSMS, Stringee...) chỉ cần thêm 1 hàm gửi giống bên dưới.

function getProvider() {
  return (process.env.SMS_PROVIDER || 'console').toLowerCase();
}

// 0912345678 -> 84912345678
function toInternational(phone) {
  return `84${phone.slice(1)}`;
}

// Nội dung không dấu để không bị lỗi mã hoá / tính phí tin Unicode
function buildMessage(otp, ttlMinutes) {
  return `HappyCare: Ma xac thuc cua ban la ${otp}. Ma co hieu luc ${ttlMinutes} phut. Tuyet doi khong chia se ma nay cho bat ky ai.`;
}

function requireEnv(...names) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) {
    throw new Error(`Thiếu cấu hình SMS trong .env: ${missing.join(', ')}`);
  }
}

async function sendViaEsms(phone, message) {
  requireEnv('ESMS_API_KEY', 'ESMS_SECRET_KEY');

  const response = await fetch(
    'http://rest.esms.vn/MainService.svc/json/SendMultipleMessage_V4_post_json/',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ApiKey: process.env.ESMS_API_KEY,
        SecretKey: process.env.ESMS_SECRET_KEY,
        Phone: phone,
        Content: message,
        SmsType: process.env.ESMS_SMS_TYPE || '8',
        Brandname: process.env.ESMS_BRANDNAME || '',
        IsUnicode: '0',
        Sandbox: process.env.ESMS_SANDBOX || '0',
      }),
    },
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok || String(data.CodeResult) !== '100') {
    throw new Error(`eSMS lỗi: ${data.ErrorMessage || data.CodeResult || response.status}`);
  }
}

async function sendViaTwilio(phone, message) {
  requireEnv('TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN');
  if (!process.env.TWILIO_FROM && !process.env.TWILIO_MESSAGING_SERVICE_SID) {
    throw new Error('Thiếu TWILIO_FROM hoặc TWILIO_MESSAGING_SERVICE_SID trong .env');
  }

  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;

  const body = new URLSearchParams({ To: `+${toInternational(phone)}`, Body: message });
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) {
    body.set('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID);
  } else {
    body.set('From', process.env.TWILIO_FROM);
  }

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    },
  );

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(`Twilio lỗi: ${data.message || response.status}`);
  }
}

// Chỉ ở chế độ console (và không phải production) mới trả mã về app để test nhanh.
function canExposeOtp() {
  return getProvider() === 'console' && process.env.NODE_ENV !== 'production';
}

async function sendOtpSms(phone, otp, ttlMinutes) {
  const message = buildMessage(otp, ttlMinutes);

  switch (getProvider()) {
    case 'console':
      console.log(`[SMS giả lập] -> ${phone}: ${message}`);
      return;
    case 'esms':
      return sendViaEsms(phone, message);
    case 'twilio':
      return sendViaTwilio(phone, message);
    default:
      throw new Error(`SMS_PROVIDER không hợp lệ: ${getProvider()}`);
  }
}

module.exports = { sendOtpSms, canExposeOtp };
