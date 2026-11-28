const express = require("express");

const asyncHandler = require("../utils/asyncHandler");

const {
  extractMedicationFromPrescription,
} = require("../services/gemini.service");

const router = express.Router();

const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

router.post(
  "/quet",
  asyncHandler(async (req, res) => {
    const {
      imageBase64,
      mimeType = "image/jpeg",
    } = req.body || {};

    // Kiểm tra ảnh
    if (!imageBase64) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng gửi ảnh đơn thuốc.",
      });
    }

    // Kiểm tra kiểu ảnh
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      return res.status(400).json({
        success: false,
        message: "Định dạng ảnh không được hỗ trợ.",
      });
    }

    // Kiểm tra dữ liệu Base64
    if (
      typeof imageBase64 !== "string" ||
      imageBase64.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Ảnh không hợp lệ.",
      });
    }

    // Giới hạn dữ liệu ảnh
    const MAX_BASE64_LENGTH = 8 * 1024 * 1024;

    if (imageBase64.length > MAX_BASE64_LENGTH) {
      return res.status(413).json({
        success: false,
        message: "Ảnh quá lớn. Vui lòng chọn ảnh nhỏ hơn.",
      });
    }

    // Loại bỏ prefix Base64 nếu có
    const cleanBase64 = imageBase64.replace(
      /^data:image\/\w+;base64,/,
      ""
    );

    // Gọi Gemini OCR
    const medications =
      await extractMedicationFromPrescription(
        cleanBase64,
        mimeType
      );

    // Trả kết quả về FE
    return res.status(200).json({
      success: true,
      message: "OCR đơn thuốc thành công.",
      data: medications,
    });
  })
);

module.exports = router;