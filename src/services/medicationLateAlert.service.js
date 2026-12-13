const pool = require("../config/db");
const {
  guiThongBaoChoNguoiThanCuaHoSo,
} = require("./notification.service");

let dangKiemTra = false;

// Thời gian chờ cảnh báo quên uống thuốc (phút)
const SO_PHUT_CHO = Number(process.env.LATE_ALERT_MINUTES || 5);

/**
 * Tự động tạo bản ghi DSBAOCAO đầu ngày cho TẤT CẢ bệnh nhân có thuốc đang hoạt động.
 * Đảm bảo ngay cả khi người bệnh lớn tuổi quên không mở app hôm đó, hệ thống vẫn theo dõi và báo người thân.
 */
async function taoBaoCaoTuDongHomNay() {
  await pool.execute(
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
       CURDATE(),
       'CHUA_UONG'
     FROM DANHSACHTHUOC
     WHERE HOATDONG = TRUE`
  );
}

async function kiemTraThuocTre() {
  if (dangKiemTra) return;

  dangKiemTra = true;

  try {
    await taoBaoCaoTuDongHomNay();

    const [baoCao] = await pool.execute(
      `SELECT
          bc.ID,
          bc.THONGTIN_ID,
          bc.THUOC_ID,
          bc.TENTHUOC,
          bc.SOLUONG,
          bc.GIOUONG,
          bc.NGAYUONG,
          tt.HOTEN AS TEN_BENH_NHAN,
          tt.SODIENTHOAI AS SDT_BENH_NHAN
       FROM DSBAOCAO bc
       INNER JOIN THONGTIN tt ON tt.ID = bc.THONGTIN_ID
       WHERE bc.NGAYUONG = CURDATE()
         AND bc.TRANGTHAI = 'CHUA_UONG'
         AND bc.DA_BAO_NGUOITHAN = 0
         AND TIMESTAMP(bc.NGAYUONG, bc.GIOUONG)
             <= DATE_SUB(NOW(), INTERVAL ? MINUTE)
       ORDER BY bc.NGAYUONG ASC, bc.GIOUONG ASC`,
      [SO_PHUT_CHO]
    );

    if (!baoCao.length) {
      return;
    }

    console.log(
      `Đang xử lý ${baoCao.length} cử thuốc quá giờ ${SO_PHUT_CHO} phút hôm nay.`
    );

    for (const item of baoCao) {
      try {
        const [claim] = await pool.execute(
          `UPDATE DSBAOCAO
           SET DA_BAO_NGUOITHAN = 1
           WHERE ID = ?
             AND THONGTIN_ID = ?
             AND TRANGTHAI = 'CHUA_UONG'
             AND DA_BAO_NGUOITHAN = 0`,
          [item.ID, item.THONGTIN_ID]
        );

        if (!claim.affectedRows) continue;

        const gioHienThi = String(item.GIOUONG || "").slice(0, 5);
        const tenBN =
          item.TEN_BENH_NHAN?.trim() || `Hồ sơ #${item.THONGTIN_ID}`;

        // Đếm tổng số cử thuốc quá hạn chưa uống hôm nay của bệnh nhân này
        const [overdueCountRows] = await pool.execute(
          `SELECT COUNT(*) AS soCuTre
           FROM DSBAOCAO
           WHERE THONGTIN_ID = ?
             AND NGAYUONG = CURDATE()
             AND TRANGTHAI IN ('CHUA_UONG', 'BO_LO')
             AND TIMESTAMP(NGAYUONG, GIOUONG)
                 <= DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
          [item.THONGTIN_ID, SO_PHUT_CHO]
        );

        const soCuTre = Number(overdueCountRows[0]?.soCuTre || 1);
        const laBatThuong = soCuTre >= 2;

        const loai = laBatThuong ? "DAU_HIEU_BAT_THUONG" : "QUEN_THUOC";
        const mucDo = laBatThuong ? "KHAN_CAP" : "CANH_BAO";
        const tieuDe = laBatThuong
          ? `⚠️ Cảnh báo bất thường: ${tenBN} bỏ lỡ ${soCuTre} cử thuốc`
          : `⏰ Nhắc hỗ trợ: ${tenBN} chưa uống thuốc`;
        const noiDung = laBatThuong
          ? `${tenBN} chưa xác nhận uống ${soCuTre} cử thuốc hôm nay (gần nhất: ${item.TENTHUOC} lúc ${gioHienThi}). Vui lòng gọi điện kiểm tra sức khỏe người bệnh ngay!`
          : `${tenBN} chưa xác nhận uống thuốc ${item.TENTHUOC} (lịch ${gioHienThi}). Vui lòng kiểm tra và nhắc người bệnh uống thuốc đúng giờ.`;

        const ketQua = await guiThongBaoChoNguoiThanCuaHoSo({
          thongTinId: item.THONGTIN_ID,
          baoCaoId: item.ID,
          loai,
          tieuDe,
          noiDung,
          mucDo,
          pushData: {
            type: laBatThuong ? "MEDICATION_ABNORMAL" : "MEDICATION_LATE",
            reportId: item.ID,
            medicationId: item.THUOC_ID,
          },
        });

        console.log(
          `Đã ghi nhận cảnh báo [${loai}] báo cáo #${item.ID} tới ${ketQua.soNguoiNhan} người thân.`
        );
      } catch (error) {
        console.error(
          `Lỗi xử lý cảnh báo báo cáo ${item.ID}:`,
          error.message
        );
      }
    }
  } catch (error) {
    console.error("Lỗi kiểm tra lịch uống thuốc:", error.message);
  } finally {
    dangKiemTra = false;
  }
}

function khoiDongCanhBaoThuocTre() {
  console.log(
    `Đã khởi động hệ thống tự sinh lịch & cảnh báo quên uống thuốc sau ${SO_PHUT_CHO} phút.`
  );

  kiemTraThuocTre();

  setInterval(() => {
    kiemTraThuocTre();
  }, 60 * 1000);
}

module.exports = {
  khoiDongCanhBaoThuocTre,
  kiemTraThuocTre,
};
