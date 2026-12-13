
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const multer = require('multer');

const { xacThucTaiKhoan } = require('../middleware/auth.middleware');

const {
  verifyMedicationImages,
} = require('../services/verifyMedication.service');
const {
  guiThongBaoChoTaiKhoan,
} = require('../services/notification.service');

const router = express.Router();

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

// =====================================================
// 1. XÁC THỰC TÀI KHOẢN
// =====================================================

router.use(xacThucTaiKhoan);

function layTaiKhoanId(req) {
  return Number(req.account?.ID);
}

function laBenhNhan(req) {
  return req.account?.VAI_TRO === 'BENH_NHAN';
}

// =====================================================
// 2. KIỂM TRA QUYỀN TRUY CẬP HỒ SƠ
// Chủ sở hữu hoặc người thân đang liên kết
// =====================================================

async function coQuyenTruyCapHoSo(accountId, thongTinId) {
  const [rows] = await pool.execute(
    `SELECT EXISTS (
       SELECT 1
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
     ) AS CO_QUYEN`,
    [thongTinId, accountId, accountId],
  );

  return Number(rows[0]?.CO_QUYEN) === 1;
}

// =====================================================
// 3. KIỂM TRA CHỦ SỞ HỮU HỒ SƠ
// =====================================================

async function laChuSoHuuHoSo(accountId, thongTinId) {
  const [rows] = await pool.execute(
    `SELECT ID
     FROM THONGTIN
     WHERE ID = ?
       AND CHU_SO_HUU_ID = ?
     LIMIT 1`,
    [thongTinId, accountId],
  );

  return rows.length > 0;
}

// =====================================================
// 4. LẤY THUỐC KÈM KIỂM TRA QUYỀN TRUY CẬP
// =====================================================

async function layThuocCoQuyen(accountId, thuocId) {
  const [rows] = await pool.execute(
    `SELECT dt.*
     FROM DANHSACHTHUOC dt
     INNER JOIN THONGTIN tt ON tt.ID = dt.THONGTIN_ID
     WHERE dt.ID = ?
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
    [thuocId, accountId, accountId],
  );

  return rows[0] || null;
}

// =====================================================
// 5. KIỂM TRA DỮ LIỆU THUỐC
// =====================================================

function validateMedication(body) {
  const thongTinId = Number(body.thongTinId);

  const tenThuoc = String(body.tenThuoc || '').trim();

  const soLuong =
    body.soLuong == null || body.soLuong === ''
      ? null
      : Number(body.soLuong);

  const mauThuoc = body.mauThuoc
    ? String(body.mauThuoc).trim()
    : null;

  const lieuDung = body.lieuDung
    ? String(body.lieuDung).trim()
    : null;

  const lanMoiNgay =
    body.lanMoiNgay == null || body.lanMoiNgay === ''
      ? null
      : Number(body.lanMoiNgay);

  const gioUong = String(body.gioUong || '').slice(0, 5);

  if (!Number.isSafeInteger(thongTinId) || thongTinId <= 0) {
    return {
      error: 'thongTinId không hợp lệ.',
    };
  }

  if (!tenThuoc) {
    return {
      error: 'Tên thuốc không được để trống.',
    };
  }

  if (tenThuoc.length > 150) {
    return {
      error: 'Tên thuốc không được vượt quá 150 ký tự.',
    };
  }

  if (
    soLuong !== null &&
    (!Number.isInteger(soLuong) || soLuong <= 0)
  ) {
    return {
      error: 'Số lượng thuốc phải là số nguyên lớn hơn 0.',
    };
  }

  if (!timeRegex.test(gioUong)) {
    return {
      error: 'Giờ uống phải theo định dạng HH:mm, ví dụ 08:30.',
    };
  }

  if (
    lanMoiNgay !== null &&
    (!Number.isInteger(lanMoiNgay) || lanMoiNgay <= 0)
  ) {
    return {
      error: 'Số lần uống mỗi ngày phải là số nguyên lớn hơn 0.',
    };
  }

  return {
    value: {
      thongTinId,
      tenThuoc,
      soLuong,
      mauThuoc,
      lieuDung,
      lanMoiNgay,
      gioUong,
    },
  };
}

// =====================================================
// 6. THÊM THUỐC
// Bệnh nhân và người thân đều được thêm thuốc
// =====================================================

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);

    if (!Number.isSafeInteger(accountId) || accountId <= 0) {
      return res.status(401).json({
        success: false,
        message: 'Phiên đăng nhập không hợp lệ.',
      });
    }

    const validation = validateMedication(req.body);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }

    const {
      thongTinId,
      tenThuoc,
      soLuong,
      mauThuoc,
      lieuDung,
      lanMoiNgay,
      gioUong,
    } = validation.value;

    const duocPhep = await coQuyenTruyCapHoSo(
      accountId,
      thongTinId,
    );

    if (!duocPhep) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền thêm thuốc vào hồ sơ này.',
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO DANHSACHTHUOC
       (
         THONGTIN_ID,
         TENTHUOC,
         SOLUONG,
         MAUTHUOC,
         GIOUONG,
         LIEUDUNG,
         LANMOINGAY
       )
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        thongTinId,
        tenThuoc,
        soLuong,
        mauThuoc,
        `${gioUong}:00`,
        lieuDung,
        lanMoiNgay,
      ],
    );

    const [rows] = await pool.execute(
      `SELECT *
       FROM DANHSACHTHUOC
       WHERE ID = ?`,
      [result.insertId],
    );

    // Nếu Người thân thêm thuốc, gửi thông báo để máy Bệnh nhân đồng bộ lịch nhắc
    if (req.account?.VAI_TRO === 'NGUOI_THAN') {
      const [ttRows] = await pool.execute(
        `SELECT CHU_SO_HUU_ID FROM THONGTIN WHERE ID = ? LIMIT 1`,
        [thongTinId]
      );
      if (ttRows[0]?.CHU_SO_HUU_ID) {
        const tenNT = req.account.HOTEN?.trim() || 'Người thân';
        await guiThongBaoChoTaiKhoan({
          taiKhoanNhanIds: [Number(ttRows[0].CHU_SO_HUU_ID)],
          taiKhoanGuiId: accountId,
          thongTinId,
          loai: 'CAP_NHAT_THUOC',
          tieuDe: '💊 Lịch uống thuốc mới từ người thân',
          noiDung: `${tenNT} vừa thêm thuốc "${tenThuoc}" (${lieuDung || 'theo chỉ định'}) vào lúc ${gioUong}.`,
          mucDo: 'THONG_TIN',
          pushData: { type: 'MEDICATION_SYNC', thongTinId },
        });
      }
    }

    return res.status(201).json({
      success: true,
      message: 'Thêm thuốc thành công.',
      data: rows[0],
    });
  }),
);

// =====================================================
// 7. LẤY DANH SÁCH THUỐC
// =====================================================

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const thongTinId = Number(req.query.thongTinId);

    if (
      !Number.isSafeInteger(accountId) ||
      accountId <= 0 ||
      !Number.isSafeInteger(thongTinId) ||
      thongTinId <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: 'Cần truyền thongTinId hợp lệ.',
      });
    }

    const duocPhep = await coQuyenTruyCapHoSo(
      accountId,
      thongTinId,
    );

    if (!duocPhep) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền xem thuốc của hồ sơ này.',
      });
    }

    const [rows] = await pool.execute(
      `SELECT *
       FROM DANHSACHTHUOC
       WHERE THONGTIN_ID = ?
         AND HOATDONG = TRUE
       ORDER BY GIOUONG ASC, ID ASC`,
      [thongTinId],
    );

    return res.json({
      success: true,
      data: rows,
    });
  }),
);

// =====================================================
// 8. LƯU ẢNH MẪU THUỐC
// Bệnh nhân và người thân đều được lưu
// =====================================================

router.put(
  '/:id/anh-mau',
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const id = Number(req.params.id);

    const anhMauUrl = String(
      req.body?.anhMauUrl || '',
    ).trim();

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID thuốc không hợp lệ.',
      });
    }

    if (!anhMauUrl) {
      return res.status(400).json({
        success: false,
        message: 'URL ảnh mẫu không được để trống.',
      });
    }

    if (anhMauUrl.length > 500) {
      return res.status(400).json({
        success: false,
        message: 'URL ảnh mẫu quá dài.',
      });
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(anhMauUrl);
    } catch {
      return res.status(400).json({
        success: false,
        message: 'URL ảnh mẫu không hợp lệ.',
      });
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return res.status(400).json({
        success: false,
        message: 'URL ảnh mẫu không hợp lệ.',
      });
    }

    const thuoc = await layThuocCoQuyen(accountId, id);

    if (!thuoc) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc hoặc bạn không có quyền truy cập.',
      });
    }

    const [result] = await pool.execute(
      `UPDATE DANHSACHTHUOC
       SET ANH_MAU_URL = ?
       WHERE ID = ?`,
      [anhMauUrl, id],
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: 'Không thể lưu ảnh mẫu thuốc.',
      });
    }

    const [rows] = await pool.execute(
      `SELECT *
       FROM DANHSACHTHUOC
       WHERE ID = ?`,
      [id],
    );

    return res.json({
      success: true,
      message: 'Đã lưu ảnh mẫu thuốc.',
      data: rows[0],
    });
  }),
);

// =====================================================
// 9. ĐỐI CHIẾU ẢNH THUỐC
// CHỈ TÀI KHOẢN BENH_NHAN ĐƯỢC SỬ DỤNG
// =====================================================

router.post(
  '/:id/doi-chieu-anh',
  upload.single('anhHienTai'),
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const id = Number(req.params.id);

    // Kiểm tra vai trò tài khoản
    if (!laBenhNhan(req)) {
      return res.status(403).json({
        success: false,
        message: 'Chỉ tài khoản bệnh nhân mới được đối chiếu ảnh thuốc.',
      });
    }

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID thuốc không hợp lệ.',
      });
    }

    const thuoc = await layThuocCoQuyen(accountId, id);

    if (!thuoc) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc hoặc bạn không có quyền truy cập.',
      });
    }

    // Kiểm tra chủ sở hữu hồ sơ
    const laChu = await laChuSoHuuHoSo(
      accountId,
      thuoc.THONGTIN_ID,
    );

    if (!laChu) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không phải chủ sở hữu hồ sơ bệnh nhân này.',
      });
    }

    const anhHienTai = req.file;

    if (!anhHienTai) {
      return res.status(400).json({
        success: false,
        message: 'Bạn chưa gửi ảnh thuốc hiện tại.',
      });
    }

    const allowedMimeTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedMimeTypes.includes(anhHienTai.mimetype)) {
      return res.status(400).json({
        success: false,
        message: 'Ảnh phải có định dạng JPEG, PNG hoặc WEBP.',
      });
    }

    if (!thuoc.ANH_MAU_URL) {
      return res.status(400).json({
        success: false,
        message: 'Thuốc chưa có ảnh mẫu. Vui lòng lưu ảnh mẫu trước.',
      });
    }

    const data = await verifyMedicationImages(
      thuoc.ANH_MAU_URL,
      {
        buffer: anhHienTai.buffer,
        mimetype: anhHienTai.mimetype,
      },
    );

    return res.json({
      success: true,
      message: 'Đã hoàn thành đối chiếu hình ảnh.',
      data,
    });
  }),
);

// =====================================================
// 10. CHI TIẾT THUỐC
// =====================================================

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID thuốc không hợp lệ.',
      });
    }

    const thuoc = await layThuocCoQuyen(accountId, id);

    if (!thuoc) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc hoặc bạn không có quyền truy cập.',
      });
    }

    return res.json({
      success: true,
      data: thuoc,
    });
  }),
);

// =====================================================
// 11. CẬP NHẬT THUỐC
// Không được chuyển thuốc sang hồ sơ khác
// =====================================================

router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID thuốc không hợp lệ.',
      });
    }

    const thuocCu = await layThuocCoQuyen(accountId, id);

    if (!thuocCu) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc hoặc bạn không có quyền truy cập.',
      });
    }

    const validation = validateMedication(req.body);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }

    const {
      thongTinId,
      tenThuoc,
      mauThuoc,
      lieuDung,
      lanMoiNgay,
      gioUong,
    } = validation.value;

    // Không cho chuyển thuốc sang hồ sơ bệnh nhân khác
    if (Number(thuocCu.THONGTIN_ID) !== thongTinId) {
      return res.status(400).json({
        success: false,
        message: 'Không được chuyển thuốc sang hồ sơ bệnh nhân khác.',
      });
    }

    const duocPhep = await coQuyenTruyCapHoSo(
      accountId,
      thongTinId,
    );

    if (!duocPhep) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền cập nhật thuốc trong hồ sơ này.',
      });
    }

    // Không ghi đè SOLUONG để tránh mất dữ liệu số lượng cũ
    const [result] = await pool.execute(
      `UPDATE DANHSACHTHUOC
       SET TENTHUOC = ?,
           MAUTHUOC = ?,
           GIOUONG = ?,
           LIEUDUNG = ?,
           LANMOINGAY = ?
       WHERE ID = ?
         AND THONGTIN_ID = ?`,
      [
        tenThuoc,
        mauThuoc,
        `${gioUong}:00`,
        lieuDung,
        lanMoiNgay,
        id,
        thongTinId,
      ],
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: 'Không thể cập nhật thuốc.',
      });
    }

    const [rows] = await pool.execute(
      `SELECT *
       FROM DANHSACHTHUOC
       WHERE ID = ?`,
      [id],
    );

    return res.json({
      success: true,
      message: 'Cập nhật thuốc thành công.',
      data: rows[0],
    });
  }),
);

// =====================================================
// 12. XÓA THUỐC
// =====================================================

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID thuốc không hợp lệ.',
      });
    }

    const thuoc = await layThuocCoQuyen(accountId, id);

    if (!thuoc) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc hoặc bạn không có quyền truy cập.',
      });
    }

    const [result] = await pool.execute(
      `DELETE FROM DANHSACHTHUOC
       WHERE ID = ?`,
      [id],
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: 'Không thể xóa thuốc.',
      });
    }

    return res.status(204).send();
  }),
);

module.exports = router;
