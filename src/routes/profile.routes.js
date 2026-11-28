const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

const phoneRegex = /^0[35789]\d{8}$/;
const gmailRegex = /^[A-Z0-9._%+-]+@gmail\.com$/i;

// GET /api/thong-tin/:phone
// Lấy thông tin cá nhân theo số điện thoại
router.get('/:phone', asyncHandler(async (req, res) => {
  const phone = String(req.params.phone || '').trim();

  if (!phoneRegex.test(phone)) {
    return res.status(400).json({
      success: false,
      message: 'Số điện thoại không hợp lệ.',
    });
  }

  const [rows] = await pool.execute(
    `SELECT ID, HOTEN, EMAIL, SODIENTHOAI,
            ANHDAIDIEN_URL, CREATED_AT, UPDATED_AT
     FROM THONGTIN
     WHERE SODIENTHOAI = ?
     LIMIT 1`,
    [phone],
  );

  if (!rows.length) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy thông tin cá nhân.',
    });
  }

  return res.json({
    success: true,
    data: { user: rows[0] },
  });
}));

// PUT /api/thong-tin/:phone
// Cập nhật thông tin cá nhân
router.put('/:phone', asyncHandler(async (req, res) => {
  const phone = String(req.params.phone || '').trim();

  if (!phoneRegex.test(phone)) {
    return res.status(400).json({
      success: false,
      message: 'Số điện thoại không hợp lệ.',
    });
  }

  const hoTen = String(req.body?.hoTen || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();

  const anhDaiDienUrl = req.body?.anhDaiDienUrl
    ? String(req.body.anhDaiDienUrl).trim()
    : null;

  if (hoTen.length > 100) {
    return res.status(400).json({
      success: false,
      message: 'Họ tên không được vượt quá 100 ký tự.',
    });
  }

  if (email && !gmailRegex.test(email)) {
    return res.status(400).json({
      success: false,
      message: 'Email phải là địa chỉ Gmail hợp lệ.',
    });
  }

  if (anhDaiDienUrl) {
    try {
      const url = new URL(anhDaiDienUrl);

      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('URL không hợp lệ');
      }
    } catch {
      return res.status(400).json({
        success: false,
        message: 'URL ảnh đại diện không hợp lệ.',
      });
    }

    if (anhDaiDienUrl.length > 500) {
      return res.status(400).json({
        success: false,
        message: 'URL ảnh đại diện quá dài.',
      });
    }
  }

  try {
    await pool.execute(
      `UPDATE THONGTIN
       SET HOTEN = ?, EMAIL = ?, ANHDAIDIEN_URL = ?
       WHERE SODIENTHOAI = ?`,
      [
        hoTen || null,
        email || null,
        anhDaiDienUrl,
        phone,
      ],
    );

    const [rows] = await pool.execute(
      `SELECT ID, HOTEN, EMAIL, SODIENTHOAI,
              ANHDAIDIEN_URL, CREATED_AT, UPDATED_AT
       FROM THONGTIN
       WHERE SODIENTHOAI = ?
       LIMIT 1`,
      [phone],
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy tài khoản.',
      });
    }

    return res.json({
      success: true,
      message: 'Cập nhật thông tin thành công.',
      data: { user: rows[0] },
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Email này đã được sử dụng.',
      });
    }

    throw error;
  }
}));

module.exports = router;
