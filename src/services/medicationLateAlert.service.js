const pool = require("../config/db");

let dangKiemTra = false;

// THỜI GIAN CHỜ CẢNH BÁO
// Tạm 5 phút để test.
// Test xong đổi thành 15.
const SO_PHUT_CHO = 5;

// TẠM CHỈ TEST NGƯỜI DÙNG ID 1.
// Test xong bỏ điều kiện THONGTIN_ID ở truy vấn.
const TEST_THONGTIN_ID = 1;

const EXPO_URL = "https://exp.host/--/api/v2/push/send";

async function guiPush(messages) {
  if (!messages.length) return false;

  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);

    const response = await fetch(EXPO_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(chunk),
    });

    const responseText = await response.text();

    let data;

    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error(
        `Expo trả về dữ liệu không phải JSON: ${responseText}`,
      );
    }

    if (!response.ok) {
      console.error("Expo HTTP error:", JSON.stringify(data, null, 2));
      throw new Error(`Expo Push API lỗi HTTP ${response.status}`);
    }

    const tickets = data.data || [];

    console.log("Expo trả ticket:", JSON.stringify(tickets, null, 2));

    if (tickets.length !== chunk.length) {
      throw new Error(
        `Số ticket không khớp. Gửi ${chunk.length}, nhận ${tickets.length}`,
      );
    }

    for (let j = 0; j < tickets.length; j++) {
      const ticket = tickets[j];

      if (ticket.status !== "ok") {
        console.error("Ticket bị từ chối:", {
          token: chunk[j].to,
          status: ticket.status,
          message: ticket.message,
          details: ticket.details,
        });

        throw new Error(
          `Expo từ chối Push: ${ticket.message || "Không rõ nguyên nhân"} | ${JSON.stringify(ticket.details || {})}`,
        );
      }
    }
  }

  return true;
}

async function kiemTraThuocTre() {
  if (dangKiemTra) return;

  dangKiemTra = true;

  try {
    const [baoCao] = await pool.execute(
      `SELECT
          ID,
          THONGTIN_ID,
          THUOC_ID,
          TENTHUOC,
          SOLUONG,
          GIOUONG,
          NGAYUONG
       FROM DSBAOCAO
       WHERE THONGTIN_ID = ?
         AND TRANGTHAI = 'CHUA_UONG'
         AND DA_BAO_NGUOITHAN = 0
         AND TIMESTAMP(NGAYUONG, GIOUONG)
             <= DATE_SUB(NOW(), INTERVAL ${SO_PHUT_CHO} MINUTE)
       ORDER BY NGAYUONG ASC, GIOUONG ASC`,
      [TEST_THONGTIN_ID],
    );

    if (!baoCao.length) {
      return;
    }

    console.log(
      `Đang kiểm tra ${baoCao.length} lịch uống thuốc trễ ${SO_PHUT_CHO} phút của người dùng ${TEST_THONGTIN_ID}.`,
    );

    for (const item of baoCao) {
      try {
        const [nguoiThan] = await pool.execute(
          `SELECT DISTINCT
              pt.EXPO_PUSH_TOKEN
           FROM NGUOITHAN nt
           JOIN push_tokens pt
             ON pt.THONGTIN_ID = nt.NGUOITHAN_THONGTIN_ID
           WHERE nt.THONGTIN_ID = ?
             AND nt.NGUOITHAN_THONGTIN_ID IS NOT NULL`,
          [item.THONGTIN_ID],
        );

        if (!nguoiThan.length) {
          console.log(
            `Báo cáo ${item.ID}: chưa có người thân hoặc token thiết bị.`,
          );
          continue;
        }

        const tokens = nguoiThan
          .map((nt) => nt.EXPO_PUSH_TOKEN)
          .filter(
            (token) =>
              typeof token === "string" &&
              /^ExponentPushToken\[.+\]$|^ExpoPushToken\[.+\]$/.test(token),
          );

        if (!tokens.length) {
          console.log(
            `Báo cáo ${item.ID}: token không đúng định dạng Expo.`,
          );
          continue;
        }

        // Đánh dấu tạm để tránh xử lý trùng.
        const [claim] = await pool.execute(
          `UPDATE DSBAOCAO
           SET DA_BAO_NGUOITHAN = 1
           WHERE ID = ?
             AND THONGTIN_ID = ?
             AND TRANGTHAI = 'CHUA_UONG'
             AND DA_BAO_NGUOITHAN = 0
             AND TIMESTAMP(NGAYUONG, GIOUONG)
                 <= DATE_SUB(NOW(), INTERVAL ${SO_PHUT_CHO} MINUTE)`,
          [item.ID, item.THONGTIN_ID],
        );

        if (!claim.affectedRows) continue;

        const messages = tokens.map((token) => ({
          to: token,
          sound: "default",
          title: "Nhắc nhở hỗ trợ bệnh nhân",
          body: `Người bệnh chưa xác nhận uống thuốc ${item.TENTHUOC} sau thời gian nhắc nhở. Vui lòng kiểm tra và hỗ trợ người bệnh uống thuốc đúng giờ.`,
          data: {
            type: "MEDICATION_LATE",
            reportId: item.ID,
            medicationId: item.THUOC_ID,
          },
        }));

        try {
          await guiPush(messages);

          console.log(
            `Đã gửi cảnh báo báo cáo ${item.ID} đến ${messages.length} thiết bị.`,
          );
        } catch (pushError) {
          await pool.execute(
            `UPDATE DSBAOCAO
             SET DA_BAO_NGUOITHAN = 0
             WHERE ID = ?
               AND THONGTIN_ID = ?
               AND TRANGTHAI = 'CHUA_UONG'`,
            [item.ID, item.THONGTIN_ID],
          );

          throw pushError;
        }
      } catch (error) {
        console.error(
          `Lỗi cảnh báo báo cáo ${item.ID}:`,
          error.message,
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
    `Đã khởi động hệ thống nhắc nhở hỗ trợ bệnh nhân khi uống thuốc trễ ${SO_PHUT_CHO} phút.`,
  );

  kiemTraThuocTre();

  setInterval(() => {
    kiemTraThuocTre();
  }, 60 * 1000);
}

module.exports = {
  khoiDongCanhBaoThuocTre,
};
