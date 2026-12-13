const express = require("express");
const pool = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { xacThucTaiKhoan } = require("../middleware/auth.middleware");
const {
  guiThongBaoChoNguoiThanCuaHoSo,
} = require("../services/notification.service");

const router = express.Router();

router.use(xacThucTaiKhoan);

function idHopLe(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// =====================================================
// 1. GET /api/canh-bao
// Lấy danh sách thông báo liên kết / quên thuốc / khẩn cấp
// =====================================================

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const accountId = req.account.ID;
    const thongTinId = req.query.thongTinId
      ? idHopLe(req.query.thongTinId)
      : null;
    const loai = req.query.loai ? String(req.query.loai).trim() : null;

    const conditions = ["tb.TAIKHOAN_NHAN_ID = ?"];
    const params = [accountId];

    if (thongTinId) {
      conditions.push("tb.THONGTIN_ID = ?");
      params.push(thongTinId);
    }

    if (loai) {
      conditions.push("tb.LOAI = ?");
      params.push(loai);
    }

    const [rows] = await pool.execute(
      `SELECT
         tb.ID,
         tb.TAIKHOAN_NHAN_ID,
         tb.TAIKHOAN_GUI_ID,
         tb.THONGTIN_ID,
         tb.BAOCAO_ID,
         tb.LOAI,
         tb.TIEU_DE,
         tb.NOI_DUNG,
         tb.MUC_DO,
         tb.DA_DOC,
         tb.CREATED_AT,
         tt.HOTEN AS TEN_BENH_NHAN,
         tt.SODIENTHOAI AS SDT_BENH_NHAN,
         tk_gui.HOTEN AS TEN_NGUOI_GUI,
         tk_gui.SODIENTHOAI AS SDT_NGUOI_GUI
       FROM THONGBAO_HETHONG tb
       LEFT JOIN THONGTIN tt ON tt.ID = tb.THONGTIN_ID
       LEFT JOIN TAIKHOAN tk_gui ON tk_gui.ID = tb.TAIKHOAN_GUI_ID
       WHERE ${conditions.join(" AND ")}
       ORDER BY tb.CREATED_AT DESC, tb.ID DESC
       LIMIT 60`,
      params
    );

    const [unreadRows] = await pool.execute(
      `SELECT COUNT(*) AS soChuaDoc
       FROM THONGBAO_HETHONG
       WHERE TAIKHOAN_NHAN_ID = ?
         AND DA_DOC = 0`,
      [accountId]
    );

    return res.json({
      success: true,
      data: {
        thongBaos: rows,
        soChuaDoc: Number(unreadRows[0]?.soChuaDoc || 0),
      },
    });
  })
);

// =====================================================
// 2. POST /api/canh-bao/khan-cap
// Bệnh nhân gửi tín hiệu SOS khẩn cấp cho người thân
// =====================================================

router.post(
  "/khan-cap",
  asyncHandler(async (req, res) => {
    const accountId = req.account.ID;

    if (req.account.VAI_TRO !== "BENH_NHAN") {
      return res.status(403).json({
        success: false,
        message: "Chức năng báo khẩn cấp dành cho tài khoản bệnh nhân.",
      });
    }

    let thongTinId = idHopLe(req.body?.thongTinId);
    const lyDoRaw = String(req.body?.lyDo || "").trim();
    const lyDo =
      lyDoRaw.slice(0, 300) ||
      "Người bệnh nhấn nút cần hỗ trợ khẩn cấp.";

    let patient;

    if (thongTinId) {
      const [rows] = await pool.execute(
        `SELECT ID, HOTEN, SODIENTHOAI
         FROM THONGTIN
         WHERE ID = ?
           AND CHU_SO_HUU_ID = ?
         LIMIT 1`,
        [thongTinId, accountId]
      );
      patient = rows[0];
    } else {
      const [rows] = await pool.execute(
        `SELECT ID, HOTEN, SODIENTHOAI
         FROM THONGTIN
         WHERE CHU_SO_HUU_ID = ?
         ORDER BY ID ASC
         LIMIT 1`,
        [accountId]
      );
      patient = rows[0];
      thongTinId = patient?.ID || null;
    }

    if (!patient || !thongTinId) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy hồ sơ bệnh nhân để gửi cảnh báo.",
      });
    }

    const tenBenhNhan =
      patient.HOTEN?.trim() ||
      req.account.HOTEN?.trim() ||
      req.account.SODIENTHOAI;
    const sdtBenhNhan =
      patient.SODIENTHOAI || req.account.SODIENTHOAI || "";

    const tieuDe = `🆘 KHẨN CẤP: ${tenBenhNhan} cần hỗ trợ ngay!`;
    const noiDung = `${tenBenhNhan}${
      sdtBenhNhan ? ` (${sdtBenhNhan})` : ""
    } vừa gửi tín hiệu khẩn cấp: "${lyDo}". Vui lòng gọi điện hoặc kiểm tra người bệnh ngay lập tức!`;

    const ketQua = await guiThongBaoChoNguoiThanCuaHoSo({
      thongTinId,
      taiKhoanGuiId: accountId,
      loai: "KHAN_CAP",
      tieuDe,
      noiDung,
      mucDo: "KHAN_CAP",
      pushData: {
        type: "EMERGENCY_SOS",
        sdtBenhNhan,
        tenBenhNhan,
      },
    });

    // Lấy thêm SĐT khẩn cấp từ HOSOSUCKHOE nếu có
    const [hosoRows] = await pool.execute(
      `SELECT NGUOILIENHE, SDTKHANCAP
       FROM HOSOSUCKHOE
       WHERE THONGTIN_ID = ?
       LIMIT 1`,
      [thongTinId]
    );

    const danhSachSdtNguoiThan = ketQua.nguoiThans.map((nt) => ({
      hoTen: nt.HOTEN || "Người thân",
      soDienThoai: nt.SODIENTHOAI,
    }));

    if (
      hosoRows[0]?.SDTKHANCAP &&
      !danhSachSdtNguoiThan.some(
        (x) => x.soDienThoai === hosoRows[0].SDTKHANCAP
      )
    ) {
      danhSachSdtNguoiThan.push({
        hoTen: hosoRows[0].NGUOILIENHE || "Liên hệ khẩn cấp",
        soDienThoai: hosoRows[0].SDTKHANCAP,
      });
    }

    return res.status(201).json({
      success: true,
      message:
        ketQua.soNguoiNhan > 0
          ? `Đã gửi cảnh báo khẩn cấp tới ${ketQua.soNguoiNhan} người thân!`
          : "Chưa có người thân nào liên kết trên ứng dụng. Hãy gọi điện trực tiếp cho người thân!",
      data: {
        soNguoiNhan: ketQua.soNguoiNhan,
        nguoiThans: danhSachSdtNguoiThan,
      },
    });
  })
);

// =====================================================
// 3. PATCH /api/canh-bao/doc-tat-ca
// =====================================================

router.patch(
  "/doc-tat-ca",
  asyncHandler(async (req, res) => {
    await pool.execute(
      `UPDATE THONGBAO_HETHONG
       SET DA_DOC = 1
       WHERE TAIKHOAN_NHAN_ID = ?
         AND DA_DOC = 0`,
      [req.account.ID]
    );

    return res.json({
      success: true,
      message: "Đã đánh dấu đọc tất cả thông báo.",
    });
  })
);

// =====================================================
// 4. PATCH /api/canh-bao/:id/da-doc
// =====================================================

router.patch(
  "/:id/da-doc",
  asyncHandler(async (req, res) => {
    const id = idHopLe(req.params.id);

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "ID thông báo không hợp lệ.",
      });
    }

    await pool.execute(
      `UPDATE THONGBAO_HETHONG
       SET DA_DOC = 1
       WHERE ID = ?
         AND TAIKHOAN_NHAN_ID = ?`,
      [id, req.account.ID]
    );

    return res.json({
      success: true,
      message: "Đã đánh dấu đã đọc.",
    });
  })
);

module.exports = router;
