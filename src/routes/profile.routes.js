
const express = require('express');
const crypto = require('crypto');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { xacThucTaiKhoan } = require('../middleware/auth.middleware');

const router = express.Router();

const gmailRegex = /^[A-Z0-9._%+-]+@gmail\.com$/i;
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^0[35789]\d{8}$/;

router.use(xacThucTaiKhoan);

// =====================================================
// 1. HÀM HỖ TRỢ
// =====================================================

function idHopLe(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function taoMaBenhNhan() {
  return 'HC-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

function kiemTraAnhDaiDien(value) {
  if (!value) return { hopLe: true, url: null };

  const urlString = String(value).trim();

  if (urlString.length > 500) {
    return {
      hopLe: false,
      message: 'URL ảnh đại diện quá dài.'
    };
  }

  try {
    const url = new URL(urlString);

    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new Error('URL không hợp lệ');
    }

    return {
      hopLe: true,
      url: urlString
    };
  } catch {
    return {
      hopLe: false,
      message: 'URL ảnh đại diện không hợp lệ.'
    };
  }
}

function laySoDienThoaiTaiKhoan(account) {
  const phone = String(account?.SODIENTHOAI || '').trim();

  if (!phone || !phoneRegex.test(phone)) {
    return null;
  }

  return phone;
}

// Kiểm tra chủ sở hữu hồ sơ bệnh nhân
async function kiemTraChuSoHuu(accountId, patientId) {
  const [rows] = await pool.execute(
    `SELECT ID
     FROM THONGTIN
     WHERE ID = ?
       AND CHU_SO_HUU_ID = ?
     LIMIT 1`,
    [patientId, accountId]
  );

  return rows.length > 0;
}

// Kiểm tra quyền xem hồ sơ:
// Chủ sở hữu hoặc người thân có liên kết đang hoạt động
async function kiemTraQuyenXem(accountId, patientId) {
  const [rows] = await pool.execute(
    `SELECT tt.ID
     FROM THONGTIN tt
     WHERE tt.ID = ?
       AND (
         tt.CHU_SO_HUU_ID = ?
         OR EXISTS (
           SELECT 1
           FROM LIENKET_BENHNHAN lk
           WHERE lk.THONGTIN_ID = tt.ID
             AND lk.TAIKHOAN_ID = ?
             AND lk.TRANGTHAI = 'DANG_LIEN_KET'
         )
       )
     LIMIT 1`,
    [patientId, accountId, accountId]
  );

  return rows.length > 0;
}

// =====================================================
// 2. GET /api/thong-tin/me
// Lấy thông tin cá nhân của tài khoản đang đăng nhập
// Không lấy thông tin từ hồ sơ bệnh nhân được liên kết
// =====================================================

router.get('/me', asyncHandler(async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT
       ID,
       SODIENTHOAI,
       HOTEN,
       EMAIL,
       ANHDAIDIEN_URL,
       VAI_TRO,
       TRANGTHAI,
       CREATED_AT
     FROM TAIKHOAN
     WHERE ID = ?
     LIMIT 1`,
    [req.account.ID]
  );

  if (!rows.length) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy tài khoản.'
    });
  }

  return res.json({
    success: true,
    message: 'Lấy thông tin tài khoản thành công.',
    data: {
      user: rows[0]
    }
  });
}));

// =====================================================
// 3. PUT /api/thong-tin/me
// Cập nhật thông tin cá nhân của tài khoản
// Không cho phép đổi số điện thoại tại đây
// =====================================================

router.put('/me', asyncHandler(async (req, res) => {
  const hoTen = String(req.body?.hoTen || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();

  const anh = kiemTraAnhDaiDien(req.body?.anhDaiDienUrl);

  if (!hoTen) {
    return res.status(400).json({
      success: false,
      message: 'Vui lòng nhập họ tên.'
    });
  }

  if (hoTen.length > 100) {
    return res.status(400).json({
      success: false,
      message: 'Họ tên không được vượt quá 100 ký tự.'
    });
  }

  if (email && (!emailRegex.test(email) || email.length > 254)) {
    return res.status(400).json({
      success: false,
      message: 'Email không hợp lệ.'
    });
  }

  if (!anh.hopLe) {
    return res.status(400).json({
      success: false,
      message: anh.message
    });
  }

  try {
    await pool.execute(
      `UPDATE TAIKHOAN
       SET HOTEN = ?,
           EMAIL = ?,
           ANHDAIDIEN_URL = ?
       WHERE ID = ?`,
      [
        hoTen,
        email || null,
        anh.url,
        req.account.ID
      ]
    );

    const [rows] = await pool.execute(
      `SELECT
         ID,
         SODIENTHOAI,
         HOTEN,
         EMAIL,
         ANHDAIDIEN_URL,
         VAI_TRO,
         TRANGTHAI,
         CREATED_AT
       FROM TAIKHOAN
       WHERE ID = ?
       LIMIT 1`,
      [req.account.ID]
    );

    return res.json({
      success: true,
      message: 'Cập nhật thông tin tài khoản thành công.',
      data: {
        user: rows[0]
      }
    });

  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Email này đã được sử dụng.'
      });
    }

    throw error;
  }
}));

// =====================================================
// 4. POST /api/thong-tin
// Chỉ tài khoản BENH_NHAN được tạo hồ sơ bệnh nhân
// =====================================================

router.post(
  '/',
  asyncHandler(async (req, res, next) => {
    if (req.account.VAI_TRO !== 'BENH_NHAN') {
      return res.status(403).json({
        success: false,
        message: 'Chỉ tài khoản bệnh nhân mới được tạo hồ sơ bệnh nhân.'
      });
    }

    next();
  }),
  asyncHandler(async (req, res) => {
    const hoTen = String(req.body?.hoTen || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const soDienThoai = laySoDienThoaiTaiKhoan(req.account);

    const anh = kiemTraAnhDaiDien(req.body?.anhDaiDienUrl);

    if (!hoTen) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập họ tên bệnh nhân.'
      });
    }

    if (hoTen.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên không được vượt quá 100 ký tự.'
      });
    }

    if (email && !gmailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Email phải là địa chỉ Gmail hợp lệ.'
      });
    }

    if (!soDienThoai) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại tài khoản không hợp lệ.'
      });
    }

    if (!anh.hopLe) {
      return res.status(400).json({
        success: false,
        message: anh.message
      });
    }

    const connection = await pool.getConnection();

    try {
      let patientId = null;
      let taoThanhCong = false;

      await connection.beginTransaction();

      // Tạo mã bệnh nhân, thử tối đa 5 lần nếu mã trùng
      for (let i = 0; i < 5; i++) {
        const maBenhNhan = taoMaBenhNhan();

        try {
          const [insertResult] = await connection.execute(
            `INSERT INTO THONGTIN
             (
               CHU_SO_HUU_ID,
               MA_BENHNHAN,
               HOTEN,
               EMAIL,
               SODIENTHOAI,
               ANHDAIDIEN_URL
             )
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              req.account.ID,
              maBenhNhan,
              hoTen,
              email || null,
              soDienThoai,
              anh.url
            ]
          );

          patientId = insertResult.insertId;
          taoThanhCong = true;
          break;

        } catch (error) {
          if (error.code === 'ER_DUP_ENTRY') {
            const dupMsg = String(error.sqlMessage || error.message || '');

            if (dupMsg.includes('MA_BENHNHAN')) {
              continue;
            }

            await connection.rollback();

            if (dupMsg.includes('SODIENTHOAI')) {
              return res.status(409).json({
                success: false,
                message: 'Số điện thoại này đã được đăng ký cho một hồ sơ bệnh nhân.'
              });
            }

            if (dupMsg.includes('EMAIL')) {
              return res.status(409).json({
                success: false,
                message: 'Email này đã được sử dụng trong hồ sơ bệnh nhân.'
              });
            }

            return res.status(409).json({
              success: false,
              message: 'Thông tin hồ sơ bệnh nhân đã tồn tại.'
            });
          }

          throw error;
        }
      }

      if (!taoThanhCong) {
        throw new Error(
          'Không thể tạo mã bệnh nhân duy nhất. Vui lòng thử lại.'
        );
      }

      // Không tạo liên kết tự thân.
      // Chủ sở hữu được xác định bằng THONGTIN.CHU_SO_HUU_ID.

      await connection.commit();

      const [patients] = await pool.execute(
        `SELECT
           ID AS THONGTIN_ID,
           CHU_SO_HUU_ID,
           MA_BENHNHAN,
           HOTEN,
           EMAIL,
           SODIENTHOAI,
           ANHDAIDIEN_URL,
           CREATED_AT,
           UPDATED_AT
         FROM THONGTIN
         WHERE ID = ?
         LIMIT 1`,
        [patientId]
      );

      return res.status(201).json({
        success: true,
        message: 'Tạo hồ sơ bệnh nhân thành công.',
        data: {
          benhNhan: patients[0]
        }
      });

    } catch (error) {
      await connection.rollback();

      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          success: false,
          message: 'Email hoặc thông tin đã được sử dụng.'
        });
      }

      throw error;

    } finally {
      connection.release();
    }
  })
);

// =====================================================
// 5. GET /api/thong-tin/:id
// Chủ sở hữu và người thân đã liên kết được xem hồ sơ
// =====================================================

router.get('/:id', asyncHandler(async (req, res) => {
  const patientId = idHopLe(req.params.id);

  if (!patientId) {
    return res.status(400).json({
      success: false,
      message: 'Mã hồ sơ bệnh nhân không hợp lệ.'
    });
  }

  const coQuyen = await kiemTraQuyenXem(
    req.account.ID,
    patientId
  );

  if (!coQuyen) {
    return res.status(403).json({
      success: false,
      message: 'Bạn không có quyền truy cập hồ sơ bệnh nhân này.'
    });
  }

  const [rows] = await pool.execute(
    `SELECT
       ID AS THONGTIN_ID,
       CHU_SO_HUU_ID,
       MA_BENHNHAN,
       HOTEN,
       EMAIL,
       SODIENTHOAI,
       ANHDAIDIEN_URL,
       CREATED_AT,
       UPDATED_AT
     FROM THONGTIN
     WHERE ID = ?
     LIMIT 1`,
    [patientId]
  );

  if (!rows.length) {
    return res.status(404).json({
      success: false,
      message: 'Không tìm thấy hồ sơ bệnh nhân.'
    });
  }

  return res.json({
    success: true,
    data: {
      benhNhan: rows[0]
    }
  });
}));

// =====================================================
// 6. PUT /api/thong-tin/:id
// Chỉ chủ sở hữu tài khoản BENH_NHAN được sửa hồ sơ
// =====================================================

router.put('/:id', asyncHandler(async (req, res) => {
  if (req.account.VAI_TRO !== 'BENH_NHAN') {
    return res.status(403).json({
      success: false,
      message: 'Người thân không được chỉnh sửa hồ sơ bệnh nhân.'
    });
  }

  const patientId = idHopLe(req.params.id);

  if (!patientId) {
    return res.status(400).json({
      success: false,
      message: 'Mã hồ sơ bệnh nhân không hợp lệ.'
    });
  }

  const laChu = await kiemTraChuSoHuu(
    req.account.ID,
    patientId
  );

  if (!laChu) {
    return res.status(403).json({
      success: false,
      message: 'Chỉ chủ sở hữu hồ sơ mới được chỉnh sửa thông tin bệnh nhân.'
    });
  }

  const hoTen = String(req.body?.hoTen || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();

  const anh = kiemTraAnhDaiDien(req.body?.anhDaiDienUrl);

  if (!hoTen) {
    return res.status(400).json({
      success: false,
      message: 'Vui lòng nhập họ tên bệnh nhân.'
    });
  }

  if (hoTen.length > 100) {
    return res.status(400).json({
      success: false,
      message: 'Họ tên không được vượt quá 100 ký tự.'
    });
  }

  if (email && !gmailRegex.test(email)) {
    return res.status(400).json({
      success: false,
      message: 'Email phải là địa chỉ Gmail hợp lệ.'
    });
  }

  if (!anh.hopLe) {
    return res.status(400).json({
      success: false,
      message: anh.message
    });
  }

  try {
    await pool.execute(
      `UPDATE THONGTIN
       SET HOTEN = ?,
           EMAIL = ?,
           ANHDAIDIEN_URL = ?
       WHERE ID = ?
         AND CHU_SO_HUU_ID = ?`,
      [
        hoTen,
        email || null,
        anh.url,
        patientId,
        req.account.ID
      ]
    );

    const [rows] = await pool.execute(
      `SELECT
         ID AS THONGTIN_ID,
         CHU_SO_HUU_ID,
         MA_BENHNHAN,
         HOTEN,
         EMAIL,
         SODIENTHOAI,
         ANHDAIDIEN_URL,
         CREATED_AT,
         UPDATED_AT
       FROM THONGTIN
       WHERE ID = ?
       LIMIT 1`,
      [patientId]
    );

    return res.json({
      success: true,
      message: 'Cập nhật hồ sơ bệnh nhân thành công.',
      data: {
        benhNhan: rows[0]
      }
    });

  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Email này đã được sử dụng.'
      });
    }

    throw error;
  }
}));

module.exports = router;
