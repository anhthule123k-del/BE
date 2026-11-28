
const express = require('express');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const multer = require('multer');

const {
  verifyMedicationImages,
} = require('../services/verifyMedication.service');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
});

const router = express.Router();
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

// KIỂM TRA DỮ LIỆU THUỐC
function validateMedication(body) {
  const thongTinId = Number(body.thongTinId);
  const tenThuoc = String(body.tenThuoc || '').trim();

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

  if (!Number.isInteger(thongTinId) || thongTinId <= 0) {
    return { error: 'thongTinId không hợp lệ.' };
  }

  if (!tenThuoc) {
    return { error: 'Tên thuốc không được để trống.' };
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
      mauThuoc,
      lieuDung,
      lanMoiNgay,
      gioUong,
    },
  };
}

// THÊM THUỐC
router.post(
  '/',
  asyncHandler(async (req, res) => {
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

    const [result] = await pool.execute(
      `INSERT INTO DANHSACHTHUOC
        (THONGTIN_ID, TENTHUOC, SOLUONG, MAUTHUOC, GIOUONG, LIEUDUNG, LANMOINGAY)
       VALUES (?, ?, NULL, ?, ?, ?, ?)`,
      [
        thongTinId,
        tenThuoc,
        mauThuoc,
        `${gioUong}:00`,
        lieuDung,
        lanMoiNgay,
      ],
    );

    const [rows] = await pool.execute(
      'SELECT * FROM DANHSACHTHUOC WHERE ID = ?',
      [result.insertId],
    );

    return res.status(201).json({
      success: true,
      data: rows[0],
    });
  })
);

// DANH SÁCH THUỐC
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const thongTinId = Number(req.query.thongTinId);

    if (!Number.isInteger(thongTinId) || thongTinId <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Cần truyền thongTinId hợp lệ.',
      });
    }

    const [rows] = await pool.execute(
      `SELECT * FROM DANHSACHTHUOC
       WHERE THONGTIN_ID = ? AND HOATDONG = TRUE
       ORDER BY GIOUONG ASC, ID ASC`,
      [thongTinId],
    );

    return res.json({
      success: true,
      data: rows,
    });
  })
);

// LƯU URL ẢNH MẪU THUỐC
router.put(
  '/:id/anh-mau',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const anhMauUrl = String(req.body.anhMauUrl || '').trim();

    if (!Number.isInteger(id) || id <= 0) {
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

    if (!/^https?:\/\/.+/i.test(anhMauUrl)) {
      return res.status(400).json({
        success: false,
        message: 'URL ảnh mẫu không hợp lệ.',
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
        message: 'Không tìm thấy thuốc.',
      });
    }

    const [rows] = await pool.execute(
      'SELECT * FROM DANHSACHTHUOC WHERE ID = ?',
      [id],
    );

    return res.json({
      success: true,
      message: 'Đã lưu ảnh mẫu thuốc.',
      data: rows[0],
    });
  })
);

// ĐỐI CHIẾU ẢNH HIỆN TẠI VỚI ẢNH MẪU ĐÃ LƯU
router.post(
  '/:id/doi-chieu-anh',
  upload.single('anhHienTai'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const anhHienTai = req.file;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: 'ID thuốc không hợp lệ.',
      });
    }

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

    // LẤY THUỐC VÀ URL ẢNH MẪU
    const [rows] = await pool.execute(
      `SELECT ID, TENTHUOC, ANH_MAU_URL
       FROM DANHSACHTHUOC
       WHERE ID = ?`,
      [id],
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc.',
      });
    }

    const thuoc = rows[0];

    if (!thuoc.ANH_MAU_URL) {
      return res.status(400).json({
        success: false,
        message: 'Thuốc chưa có ảnh mẫu. Vui lòng lưu ảnh mẫu trước.',
      });
    }

    // GỬI URL ẢNH MẪU VÀ ẢNH HIỆN TẠI ĐẾN SERVICE
    const data = await verifyMedicationImages(
      thuoc.ANH_MAU_URL,
      {
        buffer: anhHienTai.buffer,
        mimetype: anhHienTai.mimetype,
      }
    );

    return res.json({
      success: true,
      message: 'Đã hoàn thành đối chiếu hình ảnh.',
      data,
    });
  })
);

// CHI TIẾT THUỐC
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const [rows] = await pool.execute(
      'SELECT * FROM DANHSACHTHUOC WHERE ID = ?',
      [req.params.id],
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc.',
      });
    }

    return res.json({
      success: true,
      data: rows[0],
    });
  })
);

// CẬP NHẬT THUỐC
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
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

    const [result] = await pool.execute(
      `UPDATE DANHSACHTHUOC
       SET THONGTIN_ID = ?,
           TENTHUOC = ?,
           SOLUONG = NULL,
           MAUTHUOC = ?,
           GIOUONG = ?,
           LIEUDUNG = ?,
           LANMOINGAY = ?
       WHERE ID = ?`,
      [
        thongTinId,
        tenThuoc,
        mauThuoc,
        `${gioUong}:00`,
        lieuDung,
        lanMoiNgay,
        req.params.id,
      ],
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc.',
      });
    }

    const [rows] = await pool.execute(
      'SELECT * FROM DANHSACHTHUOC WHERE ID = ?',
      [req.params.id],
    );

    return res.json({
      success: true,
      data: rows[0],
    });
  })
);

// XÓA THUỐC
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const [result] = await pool.execute(
      'DELETE FROM DANHSACHTHUOC WHERE ID = ?',
      [req.params.id],
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy thuốc.',
      });
    }

    return res.status(204).send();
  })
);

module.exports = router;
