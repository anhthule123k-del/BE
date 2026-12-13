
const express = require('express');
const crypto = require('crypto');
const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { xacThucTaiKhoan } = require('../middleware/auth.middleware');
const {
  guiThongBaoChoTaiKhoan,
} = require('../services/notification.service');

const router = express.Router();
const phoneRegex = /^0[35789]\d{8}$/;
const gmailRegex = /^[A-Z0-9._%+-]+@gmail\.com$/i;

router.use(xacThucTaiKhoan);

// =====================================================
// 1. HÀM HỖ TRỢ
// =====================================================

function idHopLe(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function batBuocVaiTro(...vaiTros) {
  return (req, res, next) => {
    if (!req.account?.VAI_TRO) {
      return res.status(403).json({
        success: false,
        message: 'Tài khoản chưa được xác định vai trò.'
      });
    }

    if (!vaiTros.includes(req.account.VAI_TRO)) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền thực hiện chức năng này.'
      });
    }

    next();
  };
}

// Tạo mã bệnh nhân dạng HC-XXXXXXXX
function taoMaBenhNhan() {
  return 'HC-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}

// Tạo hoặc lấy mã đăng nhập nhanh 6 số cho tài khoản bệnh nhân
async function damBaoMaDangNhapNhanh(
  connection,
  accountId,
  taoMoi = false
) {
  if (!taoMoi) {
    const [existing] = await connection.execute(
      `SELECT MA_DANG_NHAP_NHANH
       FROM TAIKHOAN
       WHERE ID = ?
       LIMIT 1`,
      [accountId]
    );

    if (existing[0]?.MA_DANG_NHAP_NHANH) {
      return existing[0].MA_DANG_NHAP_NHANH;
    }
  }

  for (let i = 0; i < 15; i++) {
    const code = crypto.randomInt(100000, 1000000).toString();
    try {
      await connection.execute(
        `UPDATE TAIKHOAN
         SET MA_DANG_NHAP_NHANH = ?
         WHERE ID = ?`,
        [code, accountId]
      );
      return code;
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        continue;
      }
      throw error;
    }
  }

  throw new Error('Không thể tạo mã đăng nhập nhanh 6 số. Vui lòng thử lại.');
}

// Kiểm tra tài khoản có phải chủ sở hữu hồ sơ không
async function laChuSoHuu(accountId, thongTinId, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT ID
     FROM THONGTIN
     WHERE ID = ?
       AND CHU_SO_HUU_ID = ?
     LIMIT 1`,
    [thongTinId, accountId]
  );

  return rows.length > 0;
}

// Kiểm tra tài khoản có quyền truy cập hồ sơ
async function coQuyenTruyCap(accountId, thongTinId, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT tt.ID
     FROM THONGTIN tt
     WHERE tt.ID = ?
       AND (
         tt.CHU_SO_HUU_ID = ?
         OR EXISTS (
           SELECT 1
           FROM LIENKET_BENHNHAN lk
           WHERE lk.TAIKHOAN_ID = ?
             AND lk.THONGTIN_ID = tt.ID
             AND lk.TRANGTHAI = 'DANG_LIEN_KET'
         )
       )
     LIMIT 1`,
    [thongTinId, accountId, accountId]
  );

  return rows.length > 0;
}

// Kiểm tra tài khoản có vai trò NGUOI_THAN
async function laNguoiThan(accountId, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT ID
     FROM TAIKHOAN
     WHERE ID = ?
       AND VAI_TRO = 'NGUOI_THAN'
       AND TRANGTHAI = 'HOAT_DONG'
     LIMIT 1`,
    [accountId]
  );

  return rows.length > 0;
}

// =====================================================
// 2. GET /api/nguoi-than/benh-nhan-cua-toi
// Bệnh nhân: lấy hồ sơ sở hữu
// Người thân: lấy hồ sơ được liên kết
// =====================================================

router.get(
  '/benh-nhan-cua-toi',
  batBuocVaiTro('BENH_NHAN', 'NGUOI_THAN'),
  asyncHandler(async (req, res) => {
    const accountId = req.account.ID;
    let rows = [];

    if (req.account.VAI_TRO === 'BENH_NHAN') {
      const [result] = await pool.execute(
        `SELECT
           tt.ID AS THONGTIN_ID,
           tt.MA_BENHNHAN,
           tt.HOTEN,
           tt.EMAIL,
           tt.SODIENTHOAI,
           tt.ANHDAIDIEN_URL,
           tk_bn.MA_DANG_NHAP_NHANH,
           'BENH_NHAN' AS VAI_TRO,
           tt.CREATED_AT AS NGAY_LIEN_KET
         FROM THONGTIN tt
         LEFT JOIN TAIKHOAN tk_bn
           ON tk_bn.ID = tt.CHU_SO_HUU_ID
         WHERE tt.CHU_SO_HUU_ID = ?
         ORDER BY tt.ID DESC`,
        [accountId]
      );

      rows = result;
    } else {
      const [result] = await pool.execute(
        `SELECT
           tt.ID AS THONGTIN_ID,
           tt.MA_BENHNHAN,
           tt.HOTEN,
           tt.EMAIL,
           tt.SODIENTHOAI,
           tt.ANHDAIDIEN_URL,
           tk_bn.MA_DANG_NHAP_NHANH,
           'NGUOI_THAN' AS VAI_TRO,
           lk.CREATED_AT AS NGAY_LIEN_KET
         FROM LIENKET_BENHNHAN lk
         INNER JOIN THONGTIN tt
           ON tt.ID = lk.THONGTIN_ID
         LEFT JOIN TAIKHOAN tk_bn
           ON tk_bn.ID = tt.CHU_SO_HUU_ID
         WHERE lk.TAIKHOAN_ID = ?
           AND lk.TRANGTHAI = 'DANG_LIEN_KET'
         ORDER BY lk.CREATED_AT DESC, tt.ID DESC`,
        [accountId]
      );

      rows = result;
    }

    return res.json({
      success: true,
      message: 'Lấy danh sách hồ sơ thành công.',
      data: {
        benhNhans: rows
      }
    });
  })
);

// =====================================================
// 2B. POST /api/nguoi-than/tao-benh-nhan
// Người thân tạo sẵn tài khoản + hồ sơ cho bệnh nhân lớn tuổi
// và tự động liên kết theo dõi + cấp mã đăng nhập 6 số
// =====================================================

router.post(
  '/tao-benh-nhan',
  batBuocVaiTro('NGUOI_THAN'),
  asyncHandler(async (req, res) => {
    const hoTen = String(req.body?.hoTen || '').trim();
    const soDienThoai = String(req.body?.soDienThoai || '')
      .replace(/\D/g, '')
      .trim();
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!hoTen) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập họ tên bệnh nhân.',
      });
    }

    if (hoTen.length > 100) {
      return res.status(400).json({
        success: false,
        message: 'Họ tên không được vượt quá 100 ký tự.',
      });
    }

    if (!phoneRegex.test(soDienThoai)) {
      return res.status(400).json({
        success: false,
        message:
          'Số điện thoại bệnh nhân gồm 10 chữ số (bắt đầu bằng 03, 05, 07, 08, 09).',
      });
    }

    if (soDienThoai === req.account.SODIENTHOAI) {
      return res.status(400).json({
        success: false,
        message:
          'Vui lòng nhập số điện thoại riêng của bệnh nhân (không trùng số của bạn).',
      });
    }

    if (email && !gmailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Email bệnh nhân (nếu có) phải là địa chỉ @gmail.com.',
      });
    }

    const connection = await pool.getConnection();
    let patientAccountId = null;
    let patientProfileId = null;
    let maDangNhapNhanh = null;

    try {
      await connection.beginTransaction();

      // 1. Tìm hoặc tạo tài khoản BENH_NHAN
      const [accRows] = await connection.execute(
        `SELECT ID, VAI_TRO, TRANGTHAI, HOTEN
         FROM TAIKHOAN
         WHERE SODIENTHOAI = ?
         LIMIT 1
         FOR UPDATE`,
        [soDienThoai]
      );

      if (accRows.length > 0) {
        const existingAcc = accRows[0];

        if (existingAcc.VAI_TRO === 'NGUOI_THAN') {
          await connection.rollback();
          return res.status(409).json({
            success: false,
            message:
              'Số điện thoại này đang là tài khoản Người thân, không thể tạo làm tài khoản Bệnh nhân.',
          });
        }

        if (existingAcc.TRANGTHAI !== 'HOAT_DONG') {
          await connection.rollback();
          return res.status(403).json({
            success: false,
            message: 'Tài khoản bệnh nhân này hiện đang bị khóa.',
          });
        }

        patientAccountId = Number(existingAcc.ID);

        await connection.execute(
          `UPDATE TAIKHOAN
           SET VAI_TRO = 'BENH_NHAN',
               HOTEN = COALESCE(NULLIF(HOTEN, ''), ?)
           WHERE ID = ?`,
          [hoTen, patientAccountId]
        );
      } else {
        const [insAcc] = await connection.execute(
          `INSERT INTO TAIKHOAN
             (SODIENTHOAI, VAI_TRO, HOTEN, EMAIL, TRANGTHAI)
           VALUES (?, 'BENH_NHAN', ?, ?, 'HOAT_DONG')`,
          [soDienThoai, hoTen, email || null]
        );
        patientAccountId = Number(insAcc.insertId);
      }

      // 2. Đảm bảo mã đăng nhập nhanh 6 số cho bệnh nhân
      maDangNhapNhanh = await damBaoMaDangNhapNhanh(
        connection,
        patientAccountId,
        false
      );

      // 3. Tìm hoặc tạo hồ sơ THONGTIN cho bệnh nhân
      const [ownedProfiles] = await connection.execute(
        `SELECT ID
         FROM THONGTIN
         WHERE CHU_SO_HUU_ID = ?
         ORDER BY ID ASC
         LIMIT 1
         FOR UPDATE`,
        [patientAccountId]
      );

      if (ownedProfiles.length > 0) {
        patientProfileId = Number(ownedProfiles[0].ID);
      } else {
        const [orphanRows] = await connection.execute(
          `SELECT ID, CHU_SO_HUU_ID
           FROM THONGTIN
           WHERE SODIENTHOAI = ?
           LIMIT 1
           FOR UPDATE`,
          [soDienThoai]
        );

        if (orphanRows.length > 0 && orphanRows[0].CHU_SO_HUU_ID === null) {
          patientProfileId = Number(orphanRows[0].ID);
          await connection.execute(
            `UPDATE THONGTIN
             SET CHU_SO_HUU_ID = ?,
                 HOTEN = COALESCE(NULLIF(HOTEN, ''), ?)
             WHERE ID = ?`,
            [patientAccountId, hoTen, patientProfileId]
          );
        } else {
          const canSetPhone = orphanRows.length === 0;
          let created = false;

          for (let i = 0; i < 8; i++) {
            const maBN = taoMaBenhNhan();
            try {
              const [insProfile] = await connection.execute(
                `INSERT INTO THONGTIN
                   (CHU_SO_HUU_ID, MA_BENHNHAN, HOTEN, EMAIL, SODIENTHOAI)
                 VALUES (?, ?, ?, ?, ?)`,
                [
                  patientAccountId,
                  maBN,
                  hoTen,
                  email || null,
                  canSetPhone ? soDienThoai : null,
                ]
              );
              patientProfileId = Number(insProfile.insertId);
              created = true;
              break;
            } catch (err) {
              if (
                err.code === 'ER_DUP_ENTRY' &&
                String(err.sqlMessage || err.message || '').includes(
                  'MA_BENHNHAN'
                )
              ) {
                continue;
              }
              throw err;
            }
          }

          if (!created) {
            throw new Error('Không thể tạo mã hồ sơ bệnh nhân.');
          }
        }
      }

      // 4. Liên kết ngay lập tức cho Người thân
      const [existingLink] = await connection.execute(
        `SELECT ID, TRANGTHAI
         FROM LIENKET_BENHNHAN
         WHERE TAIKHOAN_ID = ?
           AND THONGTIN_ID = ?
         LIMIT 1
         FOR UPDATE`,
        [req.account.ID, patientProfileId]
      );

      if (existingLink.length > 0) {
        if (existingLink[0].TRANGTHAI !== 'DANG_LIEN_KET') {
          await connection.execute(
            `UPDATE LIENKET_BENHNHAN
             SET TRANGTHAI = 'DANG_LIEN_KET',
                 CREATED_AT = NOW()
             WHERE ID = ?`,
            [existingLink[0].ID]
          );
        }
      } else {
        await connection.execute(
          `INSERT INTO LIENKET_BENHNHAN
             (TAIKHOAN_ID, THONGTIN_ID, TRANGTHAI)
           VALUES (?, ?, 'DANG_LIEN_KET')`,
          [req.account.ID, patientProfileId]
        );
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
          success: false,
          message: 'Email này đã được sử dụng cho một hồ sơ khác.',
        });
      }
      throw error;
    } finally {
      connection.release();
    }

    const [patientRows] = await pool.execute(
      `SELECT
         tt.ID AS THONGTIN_ID,
         tt.MA_BENHNHAN,
         tt.HOTEN,
         tt.EMAIL,
         tt.SODIENTHOAI,
         tt.ANHDAIDIEN_URL,
         ? AS MA_DANG_NHAP_NHANH,
         'NGUOI_THAN' AS VAI_TRO,
         NOW() AS NGAY_LIEN_KET
       FROM THONGTIN tt
       WHERE tt.ID = ?
       LIMIT 1`,
      [maDangNhapNhanh, patientProfileId]
    );

    const tenNT = req.account.HOTEN?.trim() || req.account.SODIENTHOAI;

    await guiThongBaoChoTaiKhoan({
      taiKhoanNhanIds: [patientAccountId, req.account.ID],
      taiKhoanGuiId: req.account.ID,
      thongTinId: patientProfileId,
      loai: 'LIEN_KET',
      tieuDe: '🔗 Đã thiết lập liên kết người thân - bệnh nhân',
      noiDung: `Người thân ${tenNT} đã tạo và liên kết theo dõi hồ sơ của ${hoTen}. Mã đăng nhập 6 số cho máy bệnh nhân: ${maDangNhapNhanh}.`,
      mucDo: 'THONG_TIN',
    });

    return res.status(201).json({
      success: true,
      message: 'Đã tạo tài khoản, hồ sơ bệnh nhân và liên kết thành công.',
      data: {
        benhNhan: patientRows[0],
        maDangNhapNhanh,
      },
    });
  })
);

// =====================================================
// 2C. POST /api/nguoi-than/ma-dang-nhap-nhanh
// Xem hoặc tạo mới mã đăng nhập nhanh 6 số cho bệnh nhân
// =====================================================

router.post(
  '/ma-dang-nhap-nhanh',
  batBuocVaiTro('BENH_NHAN', 'NGUOI_THAN'),
  asyncHandler(async (req, res) => {
    const thongTinId = idHopLe(req.body?.thongTinId);
    const taoMoi = Boolean(req.body?.taoMoi);

    if (!thongTinId) {
      return res.status(400).json({
        success: false,
        message: 'ID hồ sơ bệnh nhân không hợp lệ.',
      });
    }

    const duocPhep = await coQuyenTruyCap(req.account.ID, thongTinId);
    if (!duocPhep) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền truy cập hồ sơ bệnh nhân này.',
      });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [ttRows] = await connection.execute(
        `SELECT ID, CHU_SO_HUU_ID, HOTEN, SODIENTHOAI
         FROM THONGTIN
         WHERE ID = ?
         LIMIT 1
         FOR UPDATE`,
        [thongTinId]
      );

      if (!ttRows.length) {
        await connection.rollback();
        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy hồ sơ bệnh nhân.',
        });
      }

      let ownerId = ttRows[0].CHU_SO_HUU_ID
        ? Number(ttRows[0].CHU_SO_HUU_ID)
        : null;

      if (!ownerId && ttRows[0].SODIENTHOAI) {
        const [accByPhone] = await connection.execute(
          `SELECT ID, VAI_TRO
           FROM TAIKHOAN
           WHERE SODIENTHOAI = ?
           LIMIT 1
           FOR UPDATE`,
          [ttRows[0].SODIENTHOAI]
        );

        if (accByPhone.length === 0) {
          const [ins] = await connection.execute(
            `INSERT INTO TAIKHOAN (SODIENTHOAI, VAI_TRO, HOTEN, TRANGTHAI)
             VALUES (?, 'BENH_NHAN', ?, 'HOAT_DONG')`,
            [ttRows[0].SODIENTHOAI, ttRows[0].HOTEN || 'Bệnh nhân']
          );
          ownerId = Number(ins.insertId);
          await connection.execute(
            `UPDATE THONGTIN SET CHU_SO_HUU_ID = ? WHERE ID = ?`,
            [ownerId, thongTinId]
          );
        } else if (accByPhone[0].VAI_TRO !== 'NGUOI_THAN') {
          ownerId = Number(accByPhone[0].ID);
          await connection.execute(
            `UPDATE TAIKHOAN SET VAI_TRO = 'BENH_NHAN' WHERE ID = ? AND VAI_TRO IS NULL`,
            [ownerId]
          );
          await connection.execute(
            `UPDATE THONGTIN SET CHU_SO_HUU_ID = ? WHERE ID = ?`,
            [ownerId, thongTinId]
          );
        }
      }

      if (!ownerId) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message:
            'Hồ sơ cũ này chưa gắn tài khoản bệnh nhân riêng. Bạn hãy tạo hồ sơ bệnh nhân mới để cấp mã đăng nhập 6 số.',
        });
      }

      const maDangNhapNhanh = await damBaoMaDangNhapNhanh(
        connection,
        ownerId,
        taoMoi
      );

      await connection.commit();

      return res.json({
        success: true,
        message: 'Lấy mã đăng nhập nhanh thành công.',
        data: {
          thongTinId,
          maDangNhapNhanh,
        },
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

// =====================================================
// 3. POST /api/nguoi-than/tao-ma
// Chỉ bệnh nhân được tạo hoặc xem mã bệnh nhân
// =====================================================

router.post(
  '/tao-ma',
  batBuocVaiTro('BENH_NHAN'),
  asyncHandler(async (req, res) => {
    const thongTinId = idHopLe(req.body?.thongTinId);

    if (!thongTinId) {
      return res.status(400).json({
        success: false,
        message: 'ID hồ sơ bệnh nhân không hợp lệ.'
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [rows] = await connection.execute(
        `SELECT ID, MA_BENHNHAN
         FROM THONGTIN
         WHERE ID = ?
           AND CHU_SO_HUU_ID = ?
         LIMIT 1
         FOR UPDATE`,
        [thongTinId, req.account.ID]
      );

      if (!rows.length) {
        await connection.rollback();

        return res.status(403).json({
          success: false,
          message: 'Chỉ chủ sở hữu hồ sơ mới được xem mã bệnh nhân.'
        });
      }

      let maBenhNhan = rows[0].MA_BENHNHAN;

      if (!maBenhNhan) {
        let taoThanhCong = false;

        for (let i = 0; i < 10; i++) {
          const maMoi = taoMaBenhNhan();

          try {
            const [updated] = await connection.execute(
              `UPDATE THONGTIN
               SET MA_BENHNHAN = ?
               WHERE ID = ?
                 AND CHU_SO_HUU_ID = ?
                 AND (MA_BENHNHAN IS NULL OR MA_BENHNHAN = '')`,
              [maMoi, thongTinId, req.account.ID]
            );

            if (updated.affectedRows > 0) {
              maBenhNhan = maMoi;
              taoThanhCong = true;
              break;
            }

            const [checkRows] = await connection.execute(
              `SELECT MA_BENHNHAN
               FROM THONGTIN
               WHERE ID = ?
               LIMIT 1`,
              [thongTinId]
            );

            if (checkRows.length && checkRows[0].MA_BENHNHAN) {
              maBenhNhan = checkRows[0].MA_BENHNHAN;
              taoThanhCong = true;
              break;
            }
          } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
              continue;
            }

            throw error;
          }
        }

        if (!taoThanhCong) {
          throw new Error(
            'Không thể tạo mã bệnh nhân duy nhất. Vui lòng thử lại.'
          );
        }
      }

      await connection.commit();

      return res.json({
        success: true,
        message: 'Lấy mã bệnh nhân thành công. Mã này không hết hạn.',
        data: {
          thongTinId,
          maBenhNhan
        }
      });

    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

// =====================================================
// 4. POST /api/nguoi-than/lien-ket
// Chỉ người thân được gửi yêu cầu liên kết
// =====================================================

router.post(
  '/lien-ket',
  batBuocVaiTro('NGUOI_THAN'),
  asyncHandler(async (req, res) => {
    const maBenhNhan = String(req.body?.maBenhNhan || '')
      .trim()
      .toUpperCase();

    if (!/^HC-[A-F0-9]{8}$/.test(maBenhNhan)) {
      return res.status(400).json({
        success: false,
        message: 'Mã bệnh nhân không đúng định dạng. Ví dụ: HC-7A3B9C2D.'
      });
    }

    const [patients] = await pool.execute(
      `SELECT ID, MA_BENHNHAN, HOTEN, CHU_SO_HUU_ID
       FROM THONGTIN
       WHERE MA_BENHNHAN = ?
       LIMIT 1`,
      [maBenhNhan]
    );

    if (!patients.length) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy hồ sơ bệnh nhân với mã này.'
      });
    }

    const patient = patients[0];
    const accountId = req.account.ID;
    const thongTinId = Number(patient.ID);

    if (
      patient.CHU_SO_HUU_ID !== null &&
      Number(patient.CHU_SO_HUU_ID) === Number(accountId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Đây là hồ sơ do bạn sở hữu, không cần gửi yêu cầu liên kết.'
      });
    }

    const [linkedRows] = await pool.execute(
      `SELECT ID
       FROM LIENKET_BENHNHAN
       WHERE TAIKHOAN_ID = ?
         AND THONGTIN_ID = ?
         AND TRANGTHAI = 'DANG_LIEN_KET'
       LIMIT 1`,
      [accountId, thongTinId]
    );

    if (linkedRows.length) {
      return res.status(409).json({
        success: false,
        message: 'Tài khoản của bạn đã liên kết với hồ sơ này rồi.'
      });
    }

    const [pending] = await pool.execute(
      `SELECT ID
       FROM YEUCAU_LIENKET_BENHNHAN
       WHERE TAIKHOAN_ID = ?
         AND THONGTIN_ID = ?
         AND TRANGTHAI = 'CHO_DUYET'
       LIMIT 1`,
      [accountId, thongTinId]
    );

    if (pending.length) {
      return res.status(409).json({
        success: false,
        message: 'Bạn đã gửi yêu cầu liên kết. Vui lòng chờ duyệt.'
      });
    }

    const [result] = await pool.execute(
      `INSERT INTO YEUCAU_LIENKET_BENHNHAN
         (TAIKHOAN_ID, THONGTIN_ID, TRANGTHAI)
       VALUES (?, ?, 'CHO_DUYET')`,
      [accountId, thongTinId]
    );

    if (patient.CHU_SO_HUU_ID) {
      const tenNT = req.account.HOTEN?.trim() || req.account.SODIENTHOAI;
      await guiThongBaoChoTaiKhoan({
        taiKhoanNhanIds: [Number(patient.CHU_SO_HUU_ID)],
        taiKhoanGuiId: accountId,
        thongTinId,
        loai: 'LIEN_KET',
        tieuDe: '🔗 Yêu cầu liên kết người thân mới',
        noiDung: `${tenNT} (${req.account.SODIENTHOAI}) vừa gửi yêu cầu liên kết theo dõi hồ sơ ${patient.HOTEN || maBenhNhan}.`,
        mucDo: 'THONG_TIN',
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Đã gửi yêu cầu liên kết. Vui lòng chờ bệnh nhân duyệt.',
      data: {
        yeuCauId: result.insertId,
        maBenhNhan: patient.MA_BENHNHAN,
        thongTinId: patient.ID,
        hoTen: patient.HOTEN,
        trangThai: 'CHO_DUYET'
      }
    });
  })
);

// =====================================================
// 5. GET /api/nguoi-than/yeu-cau/:thongTinId
// Chỉ bệnh nhân sở hữu hồ sơ được xem yêu cầu
// =====================================================

router.get(
  '/yeu-cau/:thongTinId',
  batBuocVaiTro('BENH_NHAN'),
  asyncHandler(async (req, res) => {
    const thongTinId = idHopLe(req.params.thongTinId);

    if (!thongTinId) {
      return res.status(400).json({
        success: false,
        message: 'ID hồ sơ không hợp lệ.'
      });
    }

    const laChu = await laChuSoHuu(req.account.ID, thongTinId);

    if (!laChu) {
      return res.status(403).json({
        success: false,
        message: 'Chỉ chủ sở hữu hồ sơ mới được xem yêu cầu liên kết.'
      });
    }

    const [rows] = await pool.execute(
      `SELECT
          yc.ID AS YEUCAU_ID,
          yc.TAIKHOAN_ID,
          tk.SODIENTHOAI,
          tk.HOTEN,
          tk.EMAIL,
          tk.ANHDAIDIEN_URL,
          yc.THONGTIN_ID,
          yc.TRANGTHAI,
          yc.CREATED_AT AS NGAY_GUI
       FROM YEUCAU_LIENKET_BENHNHAN yc
       INNER JOIN TAIKHOAN tk
         ON tk.ID = yc.TAIKHOAN_ID
       WHERE yc.THONGTIN_ID = ?
         AND yc.TRANGTHAI = 'CHO_DUYET'
         AND tk.VAI_TRO = 'NGUOI_THAN'
       ORDER BY yc.CREATED_AT DESC`,
      [thongTinId]
    );

    return res.json({
      success: true,
      message: 'Lấy danh sách yêu cầu thành công.',
      data: {
        yeuCaus: rows
      }
    });
  })
);

// =====================================================
// 6. POST /api/nguoi-than/yeu-cau/:yeuCauId/duyet
// Chỉ bệnh nhân sở hữu hồ sơ được duyệt
// =====================================================

router.post(
  '/yeu-cau/:yeuCauId/duyet',
  batBuocVaiTro('BENH_NHAN'),
  asyncHandler(async (req, res) => {
    const yeuCauId = idHopLe(req.params.yeuCauId);

    if (!yeuCauId) {
      return res.status(400).json({
        success: false,
        message: 'ID yêu cầu không hợp lệ.'
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [requests] = await connection.execute(
        `SELECT
           yc.ID,
           yc.TAIKHOAN_ID,
           yc.THONGTIN_ID,
           yc.TRANGTHAI,
           tk.VAI_TRO AS VAI_TRO_NGUOI_GUI,
           tk.TRANGTHAI AS TRANGTHAI_TAIKHOAN
         FROM YEUCAU_LIENKET_BENHNHAN yc
         INNER JOIN TAIKHOAN tk
           ON tk.ID = yc.TAIKHOAN_ID
         WHERE yc.ID = ?
         LIMIT 1
         FOR UPDATE`,
        [yeuCauId]
      );

      if (!requests.length) {
        await connection.rollback();

        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy yêu cầu liên kết.'
        });
      }

      const request = requests[0];
      const thongTinId = Number(request.THONGTIN_ID);
      const accountId = Number(request.TAIKHOAN_ID);

      const laChu = await laChuSoHuu(
        req.account.ID,
        thongTinId,
        connection
      );

      if (!laChu) {
        await connection.rollback();

        return res.status(403).json({
          success: false,
          message: 'Chỉ chủ sở hữu hồ sơ mới được duyệt yêu cầu.'
        });
      }

      if (accountId === Number(req.account.ID)) {
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message: 'Bạn không thể tự duyệt yêu cầu của chính mình.'
        });
      }

      if (request.TRANGTHAI !== 'CHO_DUYET') {
        await connection.rollback();

        return res.status(409).json({
          success: false,
          message: 'Yêu cầu này đã được xử lý trước đó.'
        });
      }

      if (
        request.VAI_TRO_NGUOI_GUI !== 'NGUOI_THAN' ||
        request.TRANGTHAI_TAIKHOAN !== 'HOAT_DONG'
      ) {
        await connection.rollback();

        return res.status(403).json({
          success: false,
          message: 'Tài khoản gửi yêu cầu không hợp lệ hoặc không còn là người thân.'
        });
      }

      const [existing] = await connection.execute(
        `SELECT ID, TRANGTHAI
         FROM LIENKET_BENHNHAN
         WHERE TAIKHOAN_ID = ?
           AND THONGTIN_ID = ?
         LIMIT 1
         FOR UPDATE`,
        [accountId, thongTinId]
      );

      if (existing.length) {
        if (existing[0].TRANGTHAI !== 'DANG_LIEN_KET') {
          await connection.execute(
            `UPDATE LIENKET_BENHNHAN
             SET TRANGTHAI = 'DANG_LIEN_KET',
                 CREATED_AT = NOW()
             WHERE ID = ?`,
            [existing[0].ID]
          );
        }
      } else {
        await connection.execute(
          `INSERT INTO LIENKET_BENHNHAN
             (TAIKHOAN_ID, THONGTIN_ID, TRANGTHAI)
           VALUES (?, ?, 'DANG_LIEN_KET')`,
          [accountId, thongTinId]
        );
      }

      await connection.execute(
        `UPDATE YEUCAU_LIENKET_BENHNHAN
         SET TRANGTHAI = 'DA_DUYET',
             NGUOI_DUYET_ID = ?,
             DECIDED_AT = NOW()
         WHERE ID = ?
           AND TRANGTHAI = 'CHO_DUYET'`,
        [req.account.ID, yeuCauId]
      );

      await connection.commit();

      await guiThongBaoChoTaiKhoan({
        taiKhoanNhanIds: [accountId],
        taiKhoanGuiId: req.account.ID,
        thongTinId,
        loai: 'LIEN_KET',
        tieuDe: '✅ Yêu cầu liên kết đã được chấp thuận',
        noiDung: `Bệnh nhân đã đồng ý yêu cầu liên kết. Bạn hiện có thể theo dõi và nhập đơn thuốc cho bệnh nhân.`,
        mucDo: 'THONG_TIN',
      });

      return res.json({
        success: true,
        message: 'Đã duyệt yêu cầu. Người thân hiện đã được liên kết với hồ sơ.'
      });

    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

// =====================================================
// 7. POST /api/nguoi-than/yeu-cau/:yeuCauId/tu-choi
// Chỉ bệnh nhân sở hữu hồ sơ được từ chối
// =====================================================

router.post(
  '/yeu-cau/:yeuCauId/tu-choi',
  batBuocVaiTro('BENH_NHAN'),
  asyncHandler(async (req, res) => {
    const yeuCauId = idHopLe(req.params.yeuCauId);

    if (!yeuCauId) {
      return res.status(400).json({
        success: false,
        message: 'ID yêu cầu không hợp lệ.'
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      const [requests] = await connection.execute(
        `SELECT
           yc.ID,
           yc.TAIKHOAN_ID,
           yc.THONGTIN_ID,
           yc.TRANGTHAI,
           tk.VAI_TRO AS VAI_TRO_NGUOI_GUI
         FROM YEUCAU_LIENKET_BENHNHAN yc
         INNER JOIN TAIKHOAN tk
           ON tk.ID = yc.TAIKHOAN_ID
         WHERE yc.ID = ?
         LIMIT 1
         FOR UPDATE`,
        [yeuCauId]
      );

      if (!requests.length) {
        await connection.rollback();

        return res.status(404).json({
          success: false,
          message: 'Không tìm thấy yêu cầu liên kết.'
        });
      }

      const request = requests[0];
      const thongTinId = Number(request.THONGTIN_ID);

      const laChu = await laChuSoHuu(
        req.account.ID,
        thongTinId,
        connection
      );

      if (!laChu) {
        await connection.rollback();

        return res.status(403).json({
          success: false,
          message: 'Chỉ chủ sở hữu hồ sơ mới được từ chối yêu cầu.'
        });
      }

      if (request.TRANGTHAI !== 'CHO_DUYET') {
        await connection.rollback();

        return res.status(409).json({
          success: false,
          message: 'Yêu cầu này đã được xử lý trước đó.'
        });
      }

      if (request.VAI_TRO_NGUOI_GUI !== 'NGUOI_THAN') {
        await connection.rollback();

        return res.status(403).json({
          success: false,
          message: 'Tài khoản gửi yêu cầu không có vai trò người thân.'
        });
      }

      await connection.execute(
        `UPDATE YEUCAU_LIENKET_BENHNHAN
         SET TRANGTHAI = 'TU_CHOI',
             NGUOI_DUYET_ID = ?,
             DECIDED_AT = NOW()
         WHERE ID = ?
           AND TRANGTHAI = 'CHO_DUYET'`,
        [req.account.ID, yeuCauId]
      );

      await connection.commit();

      await guiThongBaoChoTaiKhoan({
        taiKhoanNhanIds: [Number(request.TAIKHOAN_ID)],
        taiKhoanGuiId: req.account.ID,
        thongTinId,
        loai: 'LIEN_KET',
        tieuDe: 'ℹ️ Yêu cầu liên kết bị từ chối',
        noiDung: `Yêu cầu liên kết hồ sơ bệnh nhân chưa được chấp thuận.`,
        mucDo: 'THONG_TIN',
      });

      return res.json({
        success: true,
        message: 'Đã từ chối yêu cầu liên kết.'
      });

    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })
);

// =====================================================
// 8. GET /api/nguoi-than/:thongTinId
// Bệnh nhân xem danh sách người thân đã liên kết
// =====================================================

router.get(
  '/:thongTinId',
  batBuocVaiTro('BENH_NHAN'),
  asyncHandler(async (req, res) => {
    const thongTinId = idHopLe(req.params.thongTinId);

    if (!thongTinId) {
      return res.status(400).json({
        success: false,
        message: 'ID hồ sơ không hợp lệ.'
      });
    }

    const laChu = await laChuSoHuu(req.account.ID, thongTinId);

    if (!laChu) {
      return res.status(403).json({
        success: false,
        message: 'Chỉ chủ sở hữu hồ sơ mới được quản lý danh sách người liên kết.'
      });
    }

    const [rows] = await pool.execute(
      `SELECT
          tk.ID AS TAIKHOAN_ID,
          tk.SODIENTHOAI,
          tk.HOTEN,
          tk.EMAIL,
          tk.ANHDAIDIEN_URL,
          lk.CREATED_AT AS NGAY_LIEN_KET
       FROM LIENKET_BENHNHAN lk
       INNER JOIN TAIKHOAN tk
         ON tk.ID = lk.TAIKHOAN_ID
       WHERE lk.THONGTIN_ID = ?
         AND lk.TRANGTHAI = 'DANG_LIEN_KET'
         AND tk.VAI_TRO = 'NGUOI_THAN'
       ORDER BY lk.CREATED_AT ASC`,
      [thongTinId]
    );

    return res.json({
      success: true,
      message: 'Lấy danh sách tài khoản liên kết thành công.',
      data: rows
    });
  })
);

// =====================================================
// 9. DELETE /api/nguoi-than/:thongTinId/:taiKhoanId
// Bệnh nhân thu hồi quyền truy cập người thân
// =====================================================

router.delete(
  '/:thongTinId/:taiKhoanId',
  batBuocVaiTro('BENH_NHAN'),
  asyncHandler(async (req, res) => {
    const thongTinId = idHopLe(req.params.thongTinId);
    const taiKhoanId = idHopLe(req.params.taiKhoanId);

    if (!thongTinId || !taiKhoanId) {
      return res.status(400).json({
        success: false,
        message: 'ID hồ sơ hoặc tài khoản không hợp lệ.'
      });
    }

    const laChu = await laChuSoHuu(req.account.ID, thongTinId);

    if (!laChu) {
      return res.status(403).json({
        success: false,
        message: 'Chỉ chủ sở hữu hồ sơ mới được thu hồi liên kết.'
      });
    }

    if (Number(taiKhoanId) === Number(req.account.ID)) {
      return res.status(400).json({
        success: false,
        message: 'Không thể thu hồi liên kết của chính chủ sở hữu hồ sơ.'
      });
    }

    const [updated] = await pool.execute(
      `UPDATE LIENKET_BENHNHAN
       SET TRANGTHAI = 'DA_HUY'
       WHERE TAIKHOAN_ID = ?
         AND THONGTIN_ID = ?
         AND TRANGTHAI = 'DANG_LIEN_KET'`,
      [taiKhoanId, thongTinId]
    );

    if (!updated.affectedRows) {
      return res.status(404).json({
        success: false,
        message: 'Không tìm thấy liên kết đang hoạt động.'
      });
    }

    return res.json({
      success: true,
      message: 'Đã thu hồi quyền truy cập của người thân khỏi hồ sơ.'
    });
  })
);

// =====================================================
// 10. POST /api/nguoi-than/push-token
// Cả hai vai trò được đăng ký thông báo nếu có quyền
// =====================================================

router.post(
  '/push-token',
  batBuocVaiTro('BENH_NHAN', 'NGUOI_THAN'),
  asyncHandler(async (req, res) => {
    const thongTinId = idHopLe(req.body?.thongTinId);

    const expoPushToken = String(
      req.body?.expoPushToken || ''
    ).trim();

    const deviceType = String(
      req.body?.deviceType || ''
    ).trim();

    if (!thongTinId) {
      return res.status(400).json({
        success: false,
        message: 'ID hồ sơ bệnh nhân không hợp lệ.'
      });
    }

    if (!expoPushToken || expoPushToken.length > 255) {
      return res.status(400).json({
        success: false,
        message: 'Push Token không hợp lệ.'
      });
    }

    if (deviceType.length > 20) {
      return res.status(400).json({
        success: false,
        message: 'Loại thiết bị không hợp lệ.'
      });
    }

    const coQuyen = await coQuyenTruyCap(
      req.account.ID,
      thongTinId
    );

    if (!coQuyen) {
      return res.status(403).json({
        success: false,
        message: 'Bạn không có quyền đăng ký thông báo cho hồ sơ này.'
      });
    }

    await pool.execute(
      `INSERT INTO push_tokens
         (TAIKHOAN_ID, THONGTIN_ID, EXPO_PUSH_TOKEN, DEVICE_TYPE)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         TAIKHOAN_ID = VALUES(TAIKHOAN_ID),
         THONGTIN_ID = VALUES(THONGTIN_ID),
         DEVICE_TYPE = VALUES(DEVICE_TYPE)`,
      [
        req.account.ID,
        thongTinId,
        expoPushToken,
        deviceType || null
      ]
    );

    return res.json({
      success: true,
      message: 'Lưu Push Token thành công.'
    });
  })
);

module.exports = router;
