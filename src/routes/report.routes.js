const express = require("express");
const pool = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const router = express.Router();
const allowedRequestStatuses = new Set(["CHUA_UONG", "DA_UONG", "BO_LO"]);
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

// ======================================================
// 1. TẠO MỘT BẢN GHI BÁO CÁO CHO MỘT THUỐC
// POST /api/bao-cao
// ======================================================
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const thongTinId = Number(req.body.thongTinId);
    const thuocId = Number(req.body.thuocId);
    const ngayUong = String(req.body.ngayUong || "");

    if (!Number.isInteger(thongTinId) || thongTinId <= 0) {
      return res.status(400).json({
        success: false,
        message: "thongTinId không hợp lệ.",
      });
    }

    if (!Number.isInteger(thuocId) || thuocId <= 0) {
      return res.status(400).json({
        success: false,
        message: "thuocId không hợp lệ.",
      });
    }

    if (!dateRegex.test(ngayUong)) {
      return res.status(400).json({
        success: false,
        message: "ngayUong phải theo định dạng YYYY-MM-DD.",
      });
    }

    // Kiểm tra thuốc có thuộc người dùng này không.
    const [medications] = await pool.execute(
      `SELECT *
       FROM DANHSACHTHUOC
       WHERE ID = ?
         AND THONGTIN_ID = ?`,
      [thuocId, thongTinId],
    );

    if (!medications.length) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy thuốc của người dùng này.",
      });
    }

    const medication = medications[0];

    // Lưu snapshot thông tin thuốc vào DSBAOCAO.
    const [result] = await pool.execute(
      `INSERT INTO DSBAOCAO
       (
         THONGTIN_ID,
         THUOC_ID,
         TENTHUOC,
         SOLUONG,
         MAUTHUOC,
         GIOUONG,
         NGAYUONG,
         TRANGTHAI
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, 'CHUA_UONG')`,
      [
        thongTinId,
        thuocId,
        medication.TENTHUOC,
        medication.SOLUONG,
        medication.MAUTHUOC,
        medication.GIOUONG,
        ngayUong,
      ],
    );

    const [rows] = await pool.execute("SELECT * FROM DSBAOCAO WHERE ID = ?", [
      result.insertId,
    ]);

    return res.status(201).json({
      success: true,
      data: rows[0],
    });
  }),
);

// ======================================================
// 2. TẠO LỊCH UỐNG THUỐC CHO TẤT CẢ THUỐC TRONG NGÀY
// POST /api/bao-cao/tao-theo-ngay
// ======================================================
router.post(
  "/tao-theo-ngay",
  asyncHandler(async (req, res) => {
    const thongTinId = Number(req.body.thongTinId);
    const ngayUong = String(req.body.ngayUong || "");

    if (
      !Number.isInteger(thongTinId) ||
      thongTinId <= 0 ||
      !dateRegex.test(ngayUong)
    ) {
      return res.status(400).json({
        success: false,
        message: "Cần thongTinId hợp lệ và ngayUong theo định dạng YYYY-MM-DD.",
      });
    }

    const [result] = await pool.execute(
      `INSERT IGNORE INTO DSBAOCAO
       (
         THONGTIN_ID,
         THUOC_ID,
         TENTHUOC,
         SOLUONG,
         MAUTHUOC,
         GIOUONG,
         NGAYUONG,
         TRANGTHAI
       )
       SELECT
         THONGTIN_ID,
         ID,
         TENTHUOC,
         SOLUONG,
         MAUTHUOC,
         GIOUONG,
         ?,
         'CHUA_UONG'
       FROM DANHSACHTHUOC
       WHERE THONGTIN_ID = ?
         AND HOATDONG = TRUE`,
      [ngayUong, thongTinId],
    );

    return res.status(201).json({
      success: true,
      data: {
        createdCount: result.affectedRows,
      },
    });
  }),
);

// ======================================================
// 3. LẤY DANH SÁCH BÁO CÁO
// GET /api/bao-cao?thongTinId=1
//
// Có thể lọc:
// &tuNgay=2026-08-01
// &denNgay=2026-08-31
// ======================================================
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const thongTinId = Number(req.query.thongTinId);

    const tuNgay = req.query.tuNgay ? String(req.query.tuNgay) : null;

    const denNgay = req.query.denNgay ? String(req.query.denNgay) : null;

    if (!Number.isInteger(thongTinId) || thongTinId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Cần truyền thongTinId hợp lệ.",
      });
    }

    if (
      (tuNgay && !dateRegex.test(tuNgay)) ||
      (denNgay && !dateRegex.test(denNgay))
    ) {
      return res.status(400).json({
        success: false,
        message: "Ngày lọc phải theo định dạng YYYY-MM-DD.",
      });
    }

    /*
     * Nếu đã sang ngày mới mà lịch cũ vẫn CHUA_UONG,
     * tự động chuyển thành BO_LO.
     *
     * Ví dụ:
     * - lịch uống ngày 30/08
     * - sang 31/08 vẫn chưa xác nhận
     * => BO_LO
     */
    await pool.execute(
      `UPDATE DSBAOCAO
       SET TRANGTHAI = 'BO_LO',
           THOIGIAN_XACNHAN = NULL
       WHERE THONGTIN_ID = ?
         AND TRANGTHAI = 'CHUA_UONG'
         AND NGAYUONG < CURDATE()`,
      [thongTinId],
    );

    const conditions = ["THONGTIN_ID = ?"];
    const params = [thongTinId];

    if (tuNgay) {
      conditions.push("NGAYUONG >= ?");
      params.push(tuNgay);
    }

    if (denNgay) {
      conditions.push("NGAYUONG <= ?");
      params.push(denNgay);
    }

    const [rows] = await pool.execute(
      `SELECT *
       FROM DSBAOCAO
       WHERE ${conditions.join(" AND ")}
       ORDER BY NGAYUONG DESC, GIOUONG ASC, ID DESC`,
      params,
    );

    return res.json({
      success: true,
      data: rows,
    });
  }),
);

// ======================================================
// 4. CẬP NHẬT TRẠNG THÁI UỐNG THUỐC
//
// PATCH /api/bao-cao/:id/trang-thai
//
// Frontend gửi:
// CHUA_UONG -> reset trạng thái, phục vụ chỉnh sửa/test
// DA_UONG   -> bệnh nhân xác nhận đã uống
// BO_LO     -> bệnh nhân chưa uống / bỏ lỡ
//
// UONG_TRE không gửi từ frontend.
// Backend tự tính DA_UONG hoặc UONG_TRE.
// ======================================================
router.patch(
  "/:id/trang-thai",
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const yeuCau = String(req.body.trangThai || "").toUpperCase();
    const anhXacNhanUrl = req.body.anhXacNhanUrl || null;

    // --------------------------------------------------
    // Validate ID
    // --------------------------------------------------
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID báo cáo không hợp lệ.",
      });
    }

    // --------------------------------------------------
    // Validate trạng thái frontend gửi
    // --------------------------------------------------
    if (!allowedRequestStatuses.has(yeuCau)) {
      return res.status(400).json({
        success: false,
        message: "trangThai chỉ được gửi CHUA_UONG, DA_UONG hoặc BO_LO.",
      });
    }

    // ==================================================
    // CASE 1: RESET VỀ CHUA_UONG
    // Chủ yếu phục vụ chỉnh sửa / kiểm thử
    // ==================================================
  if (yeuCau === "CHUA_UONG") {
  const [result] = await pool.execute(
    `UPDATE DSBAOCAO
     SET TRANGTHAI = 'CHUA_UONG',
         THOIGIAN_XACNHAN = NULL,
         ANH_XACNHAN_URL = NULL
     WHERE ID = ?`,
    [id],
  );

  if (!result.affectedRows) {
    return res.status(404).json({
      success: false,
      message: "Không tìm thấy báo cáo.",
    });
  }

  const [rows] = await pool.execute("SELECT * FROM DSBAOCAO WHERE ID = ?", [
    id,
  ]);

  return res.json({
    success: true,
    data: rows[0],
  });
}

    // ==================================================
    // LẤY THÔNG TIN BÁO CÁO
    // MySQL tự tính thời gian để tránh lệch timezone Node.js
    // ==================================================
    const [baoCaoRows] = await pool.execute(
      `SELECT
         ID,
         TRANGTHAI,
         NGAYUONG,
         GIOUONG,

         NOW() AS THOI_GIAN_HIEN_TAI,

         TIMESTAMP(
           NGAYUONG,
           GIOUONG
         ) AS THOI_GIAN_DU_KIEN,

         NOW() < TIMESTAMP(
           NGAYUONG,
           GIOUONG
         ) AS CHUA_DEN_GIO,

         NOW() > DATE_ADD(
           TIMESTAMP(
             NGAYUONG,
             GIOUONG
           ),
           INTERVAL 15 MINUTE
         ) AS BI_TRE

       FROM DSBAOCAO
       WHERE ID = ?`,
      [id],
    );

    if (!baoCaoRows.length) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy báo cáo.",
      });
    }

    const baoCao = baoCaoRows[0];

    // ==================================================
    // Không cho cập nhật lại nếu thuốc đã được xử lý
    // ==================================================
    if (baoCao.TRANGTHAI !== "CHUA_UONG") {
      return res.status(409).json({
        success: false,
        message: "Thuốc này đã được xử lý trước đó.",
      });
    }

    // ==================================================
    // CASE 2: BO_LO
    // missed
    // ==================================================
    if (yeuCau === "BO_LO") {
      // Không cho đánh dấu bỏ lỡ khi chưa tới giờ uống.
      if (Number(baoCao.CHUA_DEN_GIO) === 1) {
        return res.status(400).json({
          success: false,
          message: "Chưa đến giờ uống thuốc nên chưa thể đánh dấu bỏ lỡ.",
          gioUongDuKien: baoCao.THOI_GIAN_DU_KIEN,
        });
      }

      await pool.execute(
        `UPDATE DSBAOCAO
         SET TRANGTHAI = 'BO_LO',
             THOIGIAN_XACNHAN = NULL
         WHERE ID = ?
           AND TRANGTHAI = 'CHUA_UONG'`,
        [id],
      );

      const [rows] = await pool.execute("SELECT * FROM DSBAOCAO WHERE ID = ?", [
        id,
      ]);

      return res.json({
        success: true,
        message: "Đã ghi nhận bệnh nhân bỏ lỡ thuốc.",
        data: rows[0],
      });
    }

    // ==================================================
    // CASE 3: DA_UONG
    //
    // Frontend chỉ nói bệnh nhân đã uống.
    // Backend tự xác định:
    //
    // <= 15 phút -> DA_UONG
    // > 15 phút  -> UONG_TRE
    // ==================================================

    // Không cho xác nhận trước giờ uống.
    // Không cho xác nhận trước giờ uống.
if (Number(baoCao.CHUA_DEN_GIO) === 1) {
  return res.status(400).json({
    success: false,
    message: "Chưa đến giờ uống thuốc.",
    gioUongDuKien: baoCao.THOI_GIAN_DU_KIEN,
  });
}

const trangThaiTuDong =
  Number(baoCao.BI_TRE) === 1 ? "UONG_TRE" : "DA_UONG";

await pool.execute(
  `UPDATE DSBAOCAO
   SET TRANGTHAI = ?,
       THOIGIAN_XACNHAN = NOW(),
       ANH_XACNHAN_URL = ?
   WHERE ID = ?
     AND TRANGTHAI = 'CHUA_UONG'`,
  [trangThaiTuDong, anhXacNhanUrl, id],
);

const [rows] = await pool.execute("SELECT * FROM DSBAOCAO WHERE ID = ?", [
  id,
]);

return res.json({
  success: true,
  message:
    trangThaiTuDong === "UONG_TRE"
      ? "Đã ghi nhận bệnh nhân uống thuốc trễ."
      : "Đã ghi nhận bệnh nhân uống thuốc.",
  data: rows[0],
});
  }),
); // <-- đóng router.patch

module.exports = router;
