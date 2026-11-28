
const express = require('express');
const crypto = require('crypto');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

const phoneRegex = /^0[35789]\d{8}$/;

// =====================================================
// HÀM TẠO MÃ LIÊN KẾT
// =====================================================
function taoMaLienKet() {
  return crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);
}

// =====================================================
// 1. POST /api/nguoi-than/tao-ma
// Người bệnh tạo mã liên kết với người thân
// =====================================================
router.post('/tao-ma', asyncHandler(async (req, res) => {
  const thongTinId = Number(req.body?.thongTinId);
  const ten = String(req.body?.ten || '').trim();
  const soDienThoai = String(req.body?.soDienThoai || '').trim();
  const quanHe = String(req.body?.quanHe || '').trim();

  if (!Number.isSafeInteger(thongTinId) || thongTinId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'ID người bệnh không hợp lệ.',
    });
  }

  if (!ten || ten.length > 100) {
    return res.status(400).json({
      success: false,
      message: 'Vui lòng nhập tên người thân.',
    });
  }

  if (!phoneRegex.test(soDienThoai)) {
    return res.status(400).json({
      success: false,
      message: 'Số điện thoại người thân không hợp lệ.',
    });
  }

  if (quanHe.length > 50) {
    return res.status(400).json({
      success: false,
      message: 'Quan hệ không được vượt quá 50 ký tự.',
    });
  }

  // Kiểm tra tài khoản người bệnh
  const [users] = await pool.execute(
    'SELECT ID FROM THONGTIN WHERE ID = ? LIMIT 1',
    [thongTinId],
  );

  if (!users.length) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy tài khoản người bệnh.',
    });
  }

  // Tạo mã liên kết không trùng
  let maLienKet;
  let exists;

  do {
    maLienKet = taoMaLienKet();

    const [rows] = await pool.execute(
      'SELECT ID FROM nguoithan WHERE MA_LIEN_KET = ? LIMIT 1',
      [maLienKet],
    );

    exists = rows.length > 0;
  } while (exists);

  // Lưu mã, hết hạn sau 15 phút
  await pool.execute(
    `INSERT INTO nguoithan
      (THONGTIN_ID, TEN, SODIENTHOAI, QUANHE,
       MA_LIEN_KET, MA_LIEN_KET_HET_HAN)
     VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE))`,
    [thongTinId, ten, soDienThoai, quanHe || null, maLienKet],
  );

  return res.json({
    success: true,
    message: 'Tạo mã liên kết thành công.',
    data: {
      maLienKet,
      hetHanSau: 15,
    },
  });
}));

// =====================================================
// 2. POST /api/nguoi-than/lien-ket
// Người thân nhập mã liên kết
// =====================================================
router.post('/lien-ket', asyncHandler(async (req, res) => {
  const thongTinId = Number(req.body?.thongTinId);
  const maLienKet = String(req.body?.maLienKet || '').trim().toUpperCase();

  if (!Number.isSafeInteger(thongTinId) || thongTinId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'ID tài khoản người thân không hợp lệ.',
    });
  }

  if (!/^[A-F0-9]{6}$/.test(maLienKet)) {
    return res.status(400).json({
      success: false,
      message: 'Mã liên kết phải gồm 6 ký tự.',
    });
  }

  // Kiểm tra tài khoản người thân
  const [users] = await pool.execute(
    'SELECT ID FROM THONGTIN WHERE ID = ? LIMIT 1',
    [thongTinId],
  );

  if (!users.length) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy tài khoản.',
    });
  }

  // Kiểm tra mã còn hạn và chưa được sử dụng
  const [rows] = await pool.execute(
    `SELECT ID, THONGTIN_ID
     FROM nguoithan
     WHERE MA_LIEN_KET = ?
       AND MA_LIEN_KET_HET_HAN > NOW()
       AND NGUOITHAN_THONGTIN_ID IS NULL
     LIMIT 1`,
    [maLienKet],
  );

  if (!rows.length) {
    return res.status(400).json({
      success: false,
      message: 'Mã liên kết không tồn tại, đã hết hạn hoặc đã sử dụng.',
    });
  }

  const relation = rows[0];

  // Không cho phép tự liên kết với chính mình
  if (Number(relation.THONGTIN_ID) === thongTinId) {
    return res.status(400).json({
      success: false,
      message: 'Bạn không thể liên kết với chính tài khoản của mình.',
    });
  }

  // Liên kết tài khoản
  const [updated] = await pool.execute(
    `UPDATE nguoithan
     SET NGUOITHAN_THONGTIN_ID = ?,
         MA_LIEN_KET = NULL,
         MA_LIEN_KET_HET_HAN = NULL
     WHERE ID = ?
       AND NGUOITHAN_THONGTIN_ID IS NULL`,
    [thongTinId, relation.ID],
  );

  if (!updated.affectedRows) {
    return res.status(409).json({
      success: false,
      message: 'Mã liên kết đã được sử dụng.',
    });
  }

  return res.json({
    success: true,
    message: 'Liên kết người thân thành công.',
  });
}));

// =====================================================
// 3. GET /api/nguoi-than/:thongTinId
// Người bệnh xem danh sách người thân đã liên kết
// =====================================================
router.get('/:thongTinId', asyncHandler(async (req, res) => {
  const thongTinId = Number(req.params.thongTinId);

  if (!Number.isSafeInteger(thongTinId) || thongTinId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'ID tài khoản không hợp lệ.',
    });
  }

  const [rows] = await pool.execute(
    `SELECT
        ID,
        TEN,
        SODIENTHOAI,
        QUANHE,
        NGUOITHAN_THONGTIN_ID,
        CREATED_AT
     FROM nguoithan
     WHERE THONGTIN_ID = ?
       AND NGUOITHAN_THONGTIN_ID IS NOT NULL
     ORDER BY ID DESC`,
    [thongTinId],
  );

  return res.json({
    success: true,
    message: 'Lấy danh sách người thân thành công.',
    data: rows,
  });
}));

// =====================================================
// 4. GET /api/nguoi-than/benh-nhan-cua/:thongTinId
// Người thân xem danh sách người bệnh đã liên kết
// =====================================================
router.get('/benh-nhan-cua/:thongTinId', asyncHandler(async (req, res) => {
  const thongTinId = Number(req.params.thongTinId);

  if (!Number.isSafeInteger(thongTinId) || thongTinId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'ID tài khoản người thân không hợp lệ.',
    });
  }

  // Kiểm tra tài khoản người thân
  const [users] = await pool.execute(
    'SELECT ID FROM THONGTIN WHERE ID = ? LIMIT 1',
    [thongTinId],
  );

  if (!users.length) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy tài khoản người thân.',
    });
  }

  // Lấy danh sách người bệnh đã liên kết
  const [rows] = await pool.execute(
    `SELECT
        n.ID AS LIEN_KET_ID,
        n.THONGTIN_ID AS NGUOI_BENH_ID,
        t.HOTEN AS HOTEN_NGUOI_BENH,
        t.SODIENTHOAI AS SODIENTHOAI_NGUOI_BENH,
        n.TEN AS TEN_NGUOI_THAN,
        n.QUANHE,
        n.CREATED_AT
     FROM nguoithan n
     INNER JOIN THONGTIN t
        ON t.ID = n.THONGTIN_ID
     WHERE n.NGUOITHAN_THONGTIN_ID = ?
     ORDER BY n.ID DESC`,
    [thongTinId],
  );

  return res.json({
    success: true,
    message: 'Lấy danh sách người bệnh thành công.',
    data: rows,
  });
}));

// =====================================================
// 5. POST /api/nguoi-than/push-token
// Lưu Expo Push Token của tài khoản
// =====================================================
router.post('/push-token', asyncHandler(async (req, res) => {
  const thongTinId = Number(req.body?.thongTinId);
  const token = String(req.body?.expoPushToken || '').trim();
  const deviceType = String(req.body?.deviceType || '').trim();

  if (!Number.isSafeInteger(thongTinId) || thongTinId <= 0) {
    return res.status(400).json({
      success: false,
      message: 'ID tài khoản không hợp lệ.',
    });
  }

  if (!token || token.length > 255) {
    return res.status(400).json({
      success: false,
      message: 'Push Token không hợp lệ.',
    });
  }

  // Kiểm tra tài khoản
  const [users] = await pool.execute(
    'SELECT ID FROM THONGTIN WHERE ID = ? LIMIT 1',
    [thongTinId],
  );

  if (!users.length) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy tài khoản.',
    });
  }

  // Lưu hoặc cập nhật Token
  await pool.execute(
    `INSERT INTO push_tokens
      (THONGTIN_ID, EXPO_PUSH_TOKEN, DEVICE_TYPE)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE
       THONGTIN_ID = VALUES(THONGTIN_ID),
       DEVICE_TYPE = VALUES(DEVICE_TYPE)`,
    [thongTinId, token, deviceType || null],
  );

  return res.json({
    success: true,
    message: 'Lưu Push Token thành công.',
  });
}));

module.exports = router;
