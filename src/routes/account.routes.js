
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { xacThucTaiKhoan } = require('../middleware/auth.middleware');

const router = express.Router();

// Tất cả API đều yêu cầu đăng nhập
router.use(xacThucTaiKhoan);

// GET /api/tai-khoan/me
// Lấy thông tin tài khoản đang đăng nhập
router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.execute(
      `SELECT ID, SODIENTHOAI, HOTEN, EMAIL, ANHDAIDIEN_URL
       FROM TAIKHOAN
       WHERE ID = ?
       LIMIT 1`,
      [req.account.ID]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy tài khoản.',
      });
    }

    res.json({
      success: true,
      data: rows[0],
    });
  })
);

// PUT /api/tai-khoan/me
// Cập nhật thông tin cá nhân của tài khoản đang đăng nhập
router.put(
  '/me',
  asyncHandler(async (req, res) => {
    const hoTen = String(req.body.hoTen || '').trim();
    const email = String(req.body.email || '').trim();
    const anhDaiDienUrl = String(req.body.anhDaiDienUrl || '').trim();

    if (!hoTen) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập họ tên.',
      });
    }

    if (hoTen.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên không được vượt quá 100 ký tự.',
      });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Email không hợp lệ.',
      });
    }

    if (email.length > 254 || anhDaiDienUrl.length > 500) {
      return res.status(400).json({
        success: false,
        message: 'Email hoặc đường dẫn ảnh quá dài.',
      });
    }

    await pool.execute(
      `UPDATE TAIKHOAN
       SET HOTEN = ?,
           EMAIL = ?,
           ANHDAIDIEN_URL = ?,
           UPDATED_AT = CURRENT_TIMESTAMP
       WHERE ID = ?`,
      [
        hoTen,
        email || null,
        anhDaiDienUrl || null,
        req.account.ID,
      ]
    );

    const [rows] = await pool.execute(
      `SELECT ID, SODIENTHOAI, HOTEN, EMAIL, ANHDAIDIEN_URL
       FROM TAIKHOAN
       WHERE ID = ?
       LIMIT 1`,
      [req.account.ID]
    );

    res.json({
      success: true,
      message: 'Cập nhật thông tin tài khoản thành công.',
      data: rows[0],
    });
  })
);

module.exports = router;
