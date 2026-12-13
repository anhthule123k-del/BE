
const express = require("express");
const pool = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");

const { xacThucTaiKhoan } = require("../middleware/auth.middleware");

const router = express.Router();

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

// Thời gian cho phép xác nhận uống đúng giờ: 5 phút
const THOI_GIAN_UONG_TRE_PHUT = 5;

// TẤT CẢ API BÁO CÁO ĐỀU PHẢI ĐĂNG NHẬP
router.use(xacThucTaiKhoan);

// ======================================================
// 1. HÀM HỖ TRỢ
// ======================================================

function layTaiKhoanId(req) {
  return Number(req.account?.ID);
}

function laBenhNhan(req) {
  return req.account?.VAI_TRO === "BENH_NHAN";
}

function idHopLe(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function ngayHopLe(value) {
  if (!dateRegex.test(value)) return false;

  const date = new Date(`${value}T00:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function kiemTraAnhXacNhan(value) {
  if (value == null || value === "") {
    return { hopLe: true, url: null };
  }

  const urlString = String(value).trim();

  if (urlString.length > 500) {
    return {
      hopLe: false,
      message: "URL ảnh xác nhận quá dài.",
    };
  }

  try {
    const url = new URL(urlString);

    if (!["http:", "https:"].includes(url.protocol)) {
      throw new Error("URL không hợp lệ");
    }

    return {
      hopLe: true,
      url: urlString,
    };
  } catch {
    return {
      hopLe: false,
      message: "URL ảnh xác nhận không hợp lệ.",
    };
  }
}

function tinhSoLuongHopLe(soLuong, lieuDung) {
  const num = Number(soLuong);
  if (Number.isInteger(num) && num > 0) {
    return num;
  }

  const match = String(lieuDung || "").match(/\d+/);
  if (match) {
    const parsed = Number(match[0]);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return 1;
}

// ======================================================
// 2. KIỂM TRA QUYỀN TRUY CẬP HỒ SƠ
// Chủ sở hữu hoặc người thân đang liên kết
// ======================================================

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
    [thongTinId, accountId, accountId]
  );

  return Number(rows[0]?.CO_QUYEN) === 1;
}

// ======================================================
// 3. KIỂM TRA CHỦ SỞ HỮU HỒ SƠ
// ======================================================

async function laChuSoHuuHoSo(accountId, thongTinId) {
  const [rows] = await pool.execute(
    `SELECT ID
     FROM THONGTIN
     WHERE ID = ?
       AND CHU_SO_HUU_ID = ?
     LIMIT 1`,
    [thongTinId, accountId]
  );

  return rows.length > 0;
}

// ======================================================
// 4. LẤY BÁO CÁO VÀ KIỂM TRA QUYỀN
// ======================================================

async function layBaoCaoCoQuyen(accountId, baoCaoId) {
  const [rows] = await pool.execute(
    `SELECT bc.*
     FROM DSBAOCAO bc
     INNER JOIN THONGTIN tt ON tt.ID = bc.THONGTIN_ID
     WHERE bc.ID = ?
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
    [baoCaoId, accountId, accountId]
  );

  return rows[0] || null;
}

// ======================================================
// 5. TẠO MỘT BẢN GHI BÁO CÁO
// POST /api/bao-cao
// ======================================================

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const thongTinId = idHopLe(req.body?.thongTinId);
    const thuocId = idHopLe(req.body?.thuocId);
    const ngayUong = String(req.body?.ngayUong || "");

    if (!accountId || accountId <= 0) {
      return res.status(401).json({
        success: false,
        message: "Phiên đăng nhập không hợp lệ.",
      });
    }

    if (!thongTinId) {
      return res.status(400).json({
        success: false,
        message: "thongTinId không hợp lệ.",
      });
    }

    if (!thuocId) {
      return res.status(400).json({
        success: false,
        message: "thuocId không hợp lệ.",
      });
    }

    if (!ngayHopLe(ngayUong)) {
      return res.status(400).json({
        success: false,
        message: "ngayUong phải theo định dạng YYYY-MM-DD.",
      });
    }

    const duocPhep = await coQuyenTruyCapHoSo(
      accountId,
      thongTinId
    );

    if (!duocPhep) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền truy cập hồ sơ này.",
      });
    }

    const [medications] = await pool.execute(
      `SELECT *
       FROM DANHSACHTHUOC
       WHERE ID = ?
         AND THONGTIN_ID = ?
         AND HOATDONG = TRUE
       LIMIT 1`,
      [thuocId, thongTinId]
    );

    if (!medications.length) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy thuốc đang hoạt động của hồ sơ này.",
      });
    }

    const medication = medications[0];
    const soLuongBaoCao = tinhSoLuongHopLe(
      medication.SOLUONG,
      medication.LIEUDUNG
    );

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
        soLuongBaoCao,
        medication.MAUTHUOC,
        medication.GIOUONG,
        ngayUong,
      ]
    );

    const [rows] = await pool.execute(
      `SELECT bc.*, dt.LIEUDUNG
       FROM DSBAOCAO bc
       LEFT JOIN DANHSACHTHUOC dt ON dt.ID = bc.THUOC_ID
       WHERE bc.ID = ?`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: "Tạo báo cáo uống thuốc thành công.",
      data: rows[0],
    });
  })
);

// ======================================================
// 6. TẠO LỊCH UỐNG THUỐC CHO TẤT CẢ THUỐC TRONG NGÀY
// POST /api/bao-cao/tao-theo-ngay
// ======================================================

router.post(
  "/tao-theo-ngay",
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const thongTinId = idHopLe(req.body?.thongTinId);
    const ngayUong = String(req.body?.ngayUong || "");

    if (!thongTinId || !ngayHopLe(ngayUong)) {
      return res.status(400).json({
        success: false,
        message: "Cần thongTinId hợp lệ và ngayUong theo định dạng YYYY-MM-DD.",
      });
    }

    const duocPhep = await coQuyenTruyCapHoSo(
      accountId,
      thongTinId
    );

    if (!duocPhep) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền tạo lịch cho hồ sơ này.",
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
         COALESCE(NULLIF(SOLUONG, 0), 1),
         MAUTHUOC,
         GIOUONG,
         ?,
         'CHUA_UONG'
       FROM DANHSACHTHUOC
       WHERE THONGTIN_ID = ?
         AND HOATDONG = TRUE`,
      [ngayUong, thongTinId]
    );

    return res.status(201).json({
      success: true,
      message: "Đã tạo lịch uống thuốc.",
      data: {
        createdCount: result.affectedRows,
      },
    });
  })
);

// ======================================================
// 7. LẤY DANH SÁCH BÁO CÁO
// GET /api/bao-cao?thongTinId=1
// ======================================================

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const thongTinId = idHopLe(req.query.thongTinId);

    const tuNgay = req.query.tuNgay
      ? String(req.query.tuNgay)
      : null;

    const denNgay = req.query.denNgay
      ? String(req.query.denNgay)
      : null;

    if (!thongTinId) {
      return res.status(400).json({
        success: false,
        message: "Cần truyền thongTinId hợp lệ.",
      });
    }

    if (
      (tuNgay && !ngayHopLe(tuNgay)) ||
      (denNgay && !ngayHopLe(denNgay))
    ) {
      return res.status(400).json({
        success: false,
        message: "Ngày lọc phải theo định dạng YYYY-MM-DD.",
      });
    }

    if (tuNgay && denNgay && tuNgay > denNgay) {
      return res.status(400).json({
        success: false,
        message: "Từ ngày không được lớn hơn đến ngày.",
      });
    }

    const duocPhep = await coQuyenTruyCapHoSo(
      accountId,
      thongTinId
    );

    if (!duocPhep) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền xem báo cáo của hồ sơ này.",
      });
    }

    // API GET chỉ đọc dữ liệu, không tự thay đổi trạng thái.
    const conditions = ["bc.THONGTIN_ID = ?"];
    const params = [thongTinId];

    if (tuNgay) {
      conditions.push("bc.NGAYUONG >= ?");
      params.push(tuNgay);
    }

    if (denNgay) {
      conditions.push("bc.NGAYUONG <= ?");
      params.push(denNgay);
    }

    const [rows] = await pool.execute(
      `SELECT bc.*, dt.LIEUDUNG
       FROM DSBAOCAO bc
       LEFT JOIN DANHSACHTHUOC dt ON dt.ID = bc.THUOC_ID
       WHERE ${conditions.join(" AND ")}
       ORDER BY bc.NGAYUONG DESC, bc.GIOUONG DESC, bc.ID DESC`,
      params
    );

    return res.json({
      success: true,
      data: rows,
    });
  })
);

// ======================================================
// 8. CẬP NHẬT TRẠNG THÁI UỐNG THUỐC
// PATCH /api/bao-cao/:id/trang-thai
// CHỈ BỆNH NHÂN ĐƯỢC THỰC HIỆN
// ======================================================

router.patch(
  "/:id/trang-thai",
  asyncHandler(async (req, res) => {
    const accountId = layTaiKhoanId(req);
    const id = idHopLe(req.params.id);

    const yeuCau = String(
      req.body?.trangThai || ""
    ).toUpperCase();

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "ID báo cáo không hợp lệ.",
      });
    }

    if (!laBenhNhan(req)) {
      return res.status(403).json({
        success: false,
        message: "Chỉ tài khoản bệnh nhân mới được thay đổi trạng thái uống thuốc.",
      });
    }

    if (!["CHUA_UONG", "DA_UONG", "BO_LO"].includes(yeuCau)) {
      return res.status(400).json({
        success: false,
        message: "trangThai chỉ được gửi CHUA_UONG, DA_UONG hoặc BO_LO.",
      });
    }

    const baoCao = await layBaoCaoCoQuyen(accountId, id);

    if (!baoCao) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy báo cáo hoặc bạn không có quyền truy cập.",
      });
    }

    const laChu = await laChuSoHuuHoSo(
      accountId,
      baoCao.THONGTIN_ID
    );

    if (!laChu) {
      return res.status(403).json({
        success: false,
        message: "Bạn không phải chủ sở hữu hồ sơ bệnh nhân này.",
      });
    }

    // ==================================================
    // CASE 1: ĐẶT LẠI TRẠNG THÁI
    // ==================================================

    if (yeuCau === "CHUA_UONG") {
      const [result] = await pool.execute(
        `UPDATE DSBAOCAO
         SET TRANGTHAI = 'CHUA_UONG',
             THOIGIAN_XACNHAN = NULL,
             ANH_XACNHAN_URL = NULL
         WHERE ID = ?`,
        [id]
      );

      if (!result.affectedRows) {
        return res.status(404).json({
          success: false,
          message: "Không thể đặt lại trạng thái thuốc.",
        });
      }

      const [rows] = await pool.execute(
        "SELECT * FROM DSBAOCAO WHERE ID = ?",
        [id]
      );

      return res.json({
        success: true,
        message: "Đã đặt lại trạng thái thuốc.",
        data: rows[0],
      });
    }

    // ==================================================
    // CASE 2 VÀ 3: LẤY THỜI GIAN TỪ MYSQL
    // ==================================================

    const [timeRows] = await pool.execute(
      `SELECT
         ID,
         TRANGTHAI,
         NOW() AS THOI_GIAN_HIEN_TAI,

         TIMESTAMP(NGAYUONG, GIOUONG) AS THOI_GIAN_DU_KIEN,

         NOW() < TIMESTAMP(NGAYUONG, GIOUONG)
           AS CHUA_DEN_GIO,

         NOW() > DATE_ADD(
           TIMESTAMP(NGAYUONG, GIOUONG),
           INTERVAL ? MINUTE
         ) AS UONG_TRE

       FROM DSBAOCAO
       WHERE ID = ?`,
      [THOI_GIAN_UONG_TRE_PHUT, id]
    );

    if (!timeRows.length) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy báo cáo.",
      });
    }

    const baoCaoHienTai = timeRows[0];

    if (baoCaoHienTai.TRANGTHAI !== "CHUA_UONG") {
      return res.status(409).json({
        success: false,
        message: "Thuốc này đã được xử lý trước đó.",
      });
    }

    if (Number(baoCaoHienTai.CHUA_DEN_GIO) === 1) {
      return res.status(400).json({
        success: false,
        message: "Chưa đến giờ uống thuốc.",
        gioUongDuKien: baoCaoHienTai.THOI_GIAN_DU_KIEN,
      });
    }

    // ==================================================
    // CASE 2: BỎ LỠ THUỐC
    // ==================================================

    if (yeuCau === "BO_LO") {
      const [result] = await pool.execute(
        `UPDATE DSBAOCAO
         SET TRANGTHAI = 'BO_LO',
             THOIGIAN_XACNHAN = NULL,
             ANH_XACNHAN_URL = NULL
         WHERE ID = ?
           AND TRANGTHAI = 'CHUA_UONG'`,
        [id]
      );

      if (!result.affectedRows) {
        return res.status(409).json({
          success: false,
          message: "Trạng thái thuốc đã được cập nhật trước đó.",
        });
      }

      const [rows] = await pool.execute(
        "SELECT * FROM DSBAOCAO WHERE ID = ?",
        [id]
      );

      return res.json({
        success: true,
        message: "Đã ghi nhận bỏ lỡ thuốc.",
        data: rows[0],
      });
    }

    // ==================================================
    // CASE 3: XÁC NHẬN ĐÃ UỐNG
    // ==================================================

    const anh = kiemTraAnhXacNhan(
      req.body?.anhXacNhanUrl
    );

    if (!anh.hopLe) {
      return res.status(400).json({
        success: false,
        message: anh.message,
      });
    }

    const trangThaiTuDong =
      Number(baoCaoHienTai.UONG_TRE) === 1
        ? "UONG_TRE"
        : "DA_UONG";

    const [result] = await pool.execute(
      `UPDATE DSBAOCAO
       SET TRANGTHAI = ?,
           THOIGIAN_XACNHAN = NOW(),
           ANH_XACNHAN_URL = ?
       WHERE ID = ?
         AND TRANGTHAI = 'CHUA_UONG'`,
      [trangThaiTuDong, anh.url, id]
    );

    if (!result.affectedRows) {
      return res.status(409).json({
        success: false,
        message: "Trạng thái thuốc đã được cập nhật trước đó.",
      });
    }

    const [rows] = await pool.execute(
      "SELECT * FROM DSBAOCAO WHERE ID = ?",
      [id]
    );

    return res.json({
      success: true,
      message:
        trangThaiTuDong === "UONG_TRE"
          ? "Đã ghi nhận bệnh nhân uống thuốc trễ."
          : "Đã ghi nhận bệnh nhân uống thuốc.",
      data: rows[0],
    });
  })
);

module.exports = router;
