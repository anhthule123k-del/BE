
const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { sendOtpSms, canExposeOtp } = require('../services/sms.service');

const router = express.Router();

const OTP_TTL_SECONDS = Math.floor(Number(process.env.OTP_TTL_SECONDS || 300));
const RESEND_COOLDOWN_SECONDS = Math.floor(Number(process.env.OTP_RESEND_SECONDS || 60));
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 5;

const phoneRegex = /^0[35789]\d{8}$/;

function getSecret() {
  if (process.env.OTP_SECRET) return process.env.OTP_SECRET;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Thiếu OTP_SECRET trong .env');
  }

  return 'dev-only-secret-change-me';
}

function hashOtp(phone, otp) {
  return crypto
    .createHmac('sha256', getSecret())
    .update(`${phone}:${otp}`)
    .digest('hex');
}

function safeEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);

  return bufA.length === bufB.length &&
    crypto.timingSafeEqual(bufA, bufB);
}

function cleanPhone(value) {
  return String(value || '').replace(/\s+/g, '');
}

function limiter(limit, message) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      success: false,
      message,
    },
  });
}

const sendLimiter = limiter(
  20,
  'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau 15 phút.'
);

const verifyLimiter = limiter(
  60,
  'Bạn thử quá nhiều lần. Vui lòng thử lại sau 15 phút.'
);

// ---------------------------------------------------------------------------
// POST /api/auth/send-otp
// ---------------------------------------------------------------------------
router.post('/send-otp', sendLimiter, asyncHandler(async (req, res) => {
  const phone = cleanPhone(req.body?.soDienThoai);

  if (!phoneRegex.test(phone)) {
    return res.status(400).json({
      success: false,
      message: 'Số điện thoại phải gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.',
    });
  }

  // Kiểm tra thời gian gửi lại
  const [latest] = await pool.execute(
    `SELECT TIMESTAMPDIFF(SECOND, CREATED_AT, NOW()) AS GIAY
     FROM OTP_XACTHUC
     WHERE SODIENTHOAI = ?
     ORDER BY ID DESC
     LIMIT 1`,
    [phone],
  );

  if (latest.length && latest[0].GIAY < RESEND_COOLDOWN_SECONDS) {
    const wait = RESEND_COOLDOWN_SECONDS - latest[0].GIAY;

    return res.status(429).json({
      success: false,
      message: `Vui lòng đợi ${wait} giây để nhận mã mới.`,
      retryAfter: wait,
    });
  }

  // Giới hạn tối đa số OTP trong 1 giờ
  const [[{ TONG }]] = await pool.execute(
    `SELECT COUNT(*) AS TONG
     FROM OTP_XACTHUC
     WHERE SODIENTHOAI = ?
     AND CREATED_AT > DATE_SUB(NOW(), INTERVAL 1 HOUR)`,
    [phone],
  );

  if (TONG >= MAX_SENDS_PER_HOUR) {
    return res.status(429).json({
      success: false,
      message: 'Số điện thoại này đã yêu cầu quá nhiều mã. Vui lòng thử lại sau 1 giờ.',
    });
  }

  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0');

  const [inserted] = await pool.execute(
    `INSERT INTO OTP_XACTHUC (SODIENTHOAI, MA_HASH, EXPIRES_AT)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ${OTP_TTL_SECONDS} SECOND))`,
    [phone, hashOtp(phone, otp)],
  );

  try {
    await sendOtpSms(
      phone,
      otp,
      Math.ceil(OTP_TTL_SECONDS / 60)
    );
  } catch (error) {
    console.error('Gửi SMS thất bại:', error.message);

    await pool.execute(
      'DELETE FROM OTP_XACTHUC WHERE ID = ?',
      [inserted.insertId],
    );

    return res.status(502).json({
      success: false,
      message: 'Không gửi được tin nhắn OTP. Vui lòng thử lại sau.',
    });
  }

  // Vô hiệu hóa các mã cũ
  await pool.execute(
    `UPDATE OTP_XACTHUC
     SET DA_SU_DUNG = 1
     WHERE SODIENTHOAI = ? AND ID <> ?`,
    [phone, inserted.insertId],
  );

  const data = {
    expiresIn: OTP_TTL_SECONDS,
    resendAfter: RESEND_COOLDOWN_SECONDS,
  };

  if (canExposeOtp()) {
    data.devOtp = otp;
  }

  return res.json({
    success: true,
    message: 'Đã gửi mã OTP.',
    data,
  });
}));

// ---------------------------------------------------------------------------
// POST /api/auth/verify-otp
// Xác thực OTP và tự tạo hoặc lấy tài khoản THONGTIN
// ---------------------------------------------------------------------------
router.post('/verify-otp', verifyLimiter, asyncHandler(async (req, res) => {
  const phone = cleanPhone(req.body?.soDienThoai);
  const code = String(req.body?.otp || '').trim();

  if (!phoneRegex.test(phone)) {
    return res.status(400).json({
      success: false,
      message: 'Số điện thoại không hợp lệ.',
    });
  }

  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({
      success: false,
      message: 'Mã OTP gồm 6 chữ số.',
    });
  }

  // Tìm OTP còn hiệu lực
  const [rows] = await pool.execute(
    `SELECT ID, MA_HASH, SO_LAN_THU
     FROM OTP_XACTHUC
     WHERE SODIENTHOAI = ?
       AND DA_SU_DUNG = 0
       AND EXPIRES_AT > NOW()
     ORDER BY ID DESC
     LIMIT 1`,
    [phone],
  );

  if (!rows.length) {
    return res.status(400).json({
      success: false,
      message: 'Mã OTP đã hết hạn hoặc không tồn tại. Vui lòng gửi lại mã.',
    });
  }

  const otpRow = rows[0];

  // Giới hạn số lần nhập
  if (otpRow.SO_LAN_THU >= MAX_VERIFY_ATTEMPTS) {
    await pool.execute(
      'UPDATE OTP_XACTHUC SET DA_SU_DUNG = 1 WHERE ID = ?',
      [otpRow.ID],
    );

    return res.status(429).json({
      success: false,
      message: 'Bạn đã nhập sai quá nhiều lần. Vui lòng gửi lại mã mới.',
    });
  }

  // Kiểm tra OTP
  if (!safeEqual(hashOtp(phone, code), otpRow.MA_HASH)) {
    await pool.execute(
      `UPDATE OTP_XACTHUC
       SET SO_LAN_THU = SO_LAN_THU + 1
       WHERE ID = ?`,
      [otpRow.ID],
    );

    const remaining = MAX_VERIFY_ATTEMPTS - (otpRow.SO_LAN_THU + 1);

    if (remaining <= 0) {
      await pool.execute(
        'UPDATE OTP_XACTHUC SET DA_SU_DUNG = 1 WHERE ID = ?',
        [otpRow.ID],
      );

      return res.status(400).json({
        success: false,
        message: 'Bạn đã nhập sai quá nhiều lần. Vui lòng gửi lại mã mới.',
      });
    }

    return res.status(400).json({
      success: false,
      message: `Mã OTP không đúng. Bạn còn ${remaining} lần thử.`,
    });
  }

  // Đánh dấu OTP đã sử dụng
  const [claimed] = await pool.execute(
    `UPDATE OTP_XACTHUC
     SET DA_SU_DUNG = 1
     WHERE ID = ? AND DA_SU_DUNG = 0`,
    [otpRow.ID],
  );

  if (!claimed.affectedRows) {
    return res.status(400).json({
      success: false,
      message: 'Mã OTP đã được sử dụng.',
    });
  }

  // Tạo tài khoản mới nếu chưa có.
  // Nếu số điện thoại đã tồn tại thì giữ nguyên tài khoản cũ.
  await pool.execute(
    `INSERT INTO THONGTIN (SODIENTHOAI)
     VALUES (?)
     ON DUPLICATE KEY UPDATE ID = LAST_INSERT_ID(ID)`,
    [phone],
  );

  // Lấy thông tin tài khoản thực tế từ MySQL
  const [users] = await pool.execute(
    `SELECT ID, HOTEN, EMAIL, SODIENTHOAI, ANHDAIDIEN_URL, CREATED_AT
     FROM THONGTIN
     WHERE SODIENTHOAI = ?
     LIMIT 1`,
    [phone],
  );

  if (!users.length) {
    return res.status(500).json({
      success: false,
      message: 'Không thể lấy thông tin tài khoản.',
    });
  }

  const user = users[0];

  return res.json({
    success: true,
    message: 'Đăng nhập thành công.',
    data: {
      user: {
        ID: user.ID,
        HOTEN: user.HOTEN,
        EMAIL: user.EMAIL,
        SODIENTHOAI: user.SODIENTHOAI,
        ANHDAIDIEN_URL: user.ANHDAIDIEN_URL,
        CREATED_AT: user.CREATED_AT,
      },
    },
  });
}));

module.exports = router;
