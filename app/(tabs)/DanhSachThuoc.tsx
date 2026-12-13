
import { FontAwesome } from "@expo/vector-icons";
import {
  useRouter,
  useFocusEffect,
  useLocalSearchParams,
} from "expo-router";
import React, {
  useEffect,
  useState,
  useCallback,
  useRef,
} from "react";
import {
  Alert,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import axios from "axios";
import { api } from "../../services/api";
import { useAuth } from "../../services/auth";
import {
  dongBoLichNhacTuServer,
  huyLichTheoTenVaGio,
} from "../../services/notifications";
import { docVanBan } from "../../services/speech";

interface Thuoc {
  id: string;
  tenThuoc: string;
  soLuong: string;
  lieuDung: string;
  mauSac: string;
  gioUong: string;
  anhMauUrl?: string;
}

interface KetQuaDoiChieu {
  anhDuDieuKien?: boolean;
  soVienQuanSat?: number | null;
  dacDiemQuanSat?: string | null;
  mucDoTuongDong?: string;
  nhanXet?: string;
  canhBao?: string;
}

const CLOUDINARY_URL =
  "https://api.cloudinary.com/v1_1/yszpdxwd/image/upload";

const UPLOAD_PRESET = "rswv9uqe";

const BO_CAU_HOI = [
  "Bạn đã uống đúng số lượng và đúng loại thuốc theo lịch nhắc chưa?",
  "Bạn đã uống thuốc theo đúng liều lượng được nhắc hôm nay chưa?",
  "Bạn đã uống đủ số thuốc được nhắc ở thời điểm này chưa?",
  "Bạn đã uống đúng thuốc theo lịch HappyCare nhắc chưa?",
  "Bạn đã uống thuốc này đúng liều được hướng dẫn chưa?",
  "Bạn đã uống đủ thuốc của lần nhắc này chưa?",
  "Bạn đã kiểm tra và uống đúng thuốc theo lịch chưa?",
  "Bạn đã hoàn thành việc uống thuốc theo lịch nhắc chưa?",
  "Bạn đã uống thuốc được nhắc vào thời điểm này chưa?",
  "Bạn đã uống đúng số viên thuốc cần dùng ở lần này chưa?",
  "Bạn đã kiểm tra và uống đúng thuốc theo lịch chưa?",
  "Bạn đã uống đủ liều thuốc theo lịch hôm nay chưa?",
];

const LUA_CHON_XAC_NHAN = [
  "Đã uống đúng",
  "Chưa uống",
  "Không chắc",
];

function hienThiLieuDung(value: string) {
  return value.replace(/\s*\/\s*lần\s*/gi, "").trim();
}

function layNgayHomNay() {
  const now = new Date();

  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function DanhSachThuoc() {
  const router = useRouter();
  const { benhNhanDangChon, vaiTro } = useAuth();
  const thongTinId = benhNhanDangChon?.THONGTIN_ID;
  const laBenhNhan = vaiTro === "BENH_NHAN";

  // Nhận thông tin thuốc từ thông báo điện thoại
  const params = useLocalSearchParams<{
    tuThongBao?: string;
    thuocId?: string;
    tenThuoc?: string;
    gio?: string;
  }>();

  const [danhSachThuoc, setDanhSachThuoc] = useState<Thuoc[]>([]);
  const [thuocThongBao, setThuocThongBao] = useState<Thuoc | null>(null);
  const [lastReminderThuoc, setLastReminderThuoc] =
    useState<Thuoc | null>(null);
  const [reminderCount, setReminderCount] = useState(0);

  const [dangXuLy, setDangXuLy] = useState(false);

  const [ketQuaDoiChieu, setKetQuaDoiChieu] =
    useState<KetQuaDoiChieu | null>(null);

  const [anhDaChup, setAnhDaChup] = useState<string | null>(null);

  const [cauHoiNgauNhien, setCauHoiNgauNhien] =
    useState<string | null>(null);

  const [traLoiCauHoi, setTraLoiCauHoi] =
    useState<string | null>(null);

  const [daTraLoiCauHoi, setDaTraLoiCauHoi] = useState(false);

  const [modalSauChup, setModalSauChup] = useState(false);
  const [thuocDoiChieu, setThuocDoiChieu] =
    useState<Thuoc | null>(null);

  const reminderDaPhatRef = useRef<string[]>([]);

  // ================= LOAD THUỐC =================

  const loadThuocList = useCallback(async () => {
    if (!thongTinId) {
      setDanhSachThuoc([]);
      return;
    }

    try {
      const result = await api(
        `/thuoc?thongTinId=${thongTinId}`
      );

      const list: Thuoc[] = (result.data || []).map((item: any) => ({
        id: String(item.ID),
        tenThuoc: item.TENTHUOC,
        soLuong: String(item.SOLUONG ?? ""),
        lieuDung: String(item.LIEUDUNG ?? ""),
        mauSac: item.MAUTHUOC || "",
        gioUong: String(item.GIOUONG || "").slice(0, 5),
        anhMauUrl: item.ANH_MAU_URL || "",
      }));

      setDanhSachThuoc(list);

      if (laBenhNhan) {
        dongBoLichNhacTuServer(list).catch(() => {});
      }
    } catch (error: any) {
      Alert.alert(
        "Lỗi",
        error?.message || "Không thể tải danh sách thuốc"
      );
    }
  }, [thongTinId, laBenhNhan]);

  // ================= TẠO BÁO CÁO =================

  const taoBaoCaoHomNay = useCallback(async () => {
    if (!thongTinId) return;

    try {
      await api("/bao-cao/tao-theo-ngay", {
        method: "POST",
        body: JSON.stringify({
          thongTinId,
          ngayUong: layNgayHomNay(),
        }),
      });
    } catch (error) {
      console.log("Lỗi tạo báo cáo hôm nay:", error);
    }
  }, [thongTinId]);

  // ================= TẢI LẠI KHI MỞ MÀN HÌNH =================

  useFocusEffect(
    useCallback(() => {
      let dangTai = true;

      const taiDuLieu = async () => {
        await taoBaoCaoHomNay();

        if (dangTai) {
          await loadThuocList();
        }
      };

      taiDuLieu();

      return () => {
        dangTai = false;
      };
    }, [taoBaoCaoHomNay, loadThuocList])
  );

  // ================= NHẬN THÔNG BÁO VÀ MỞ MODAL =================

  useEffect(() => {
    if (params.tuThongBao !== "true") return;

    // Đợi tải xong danh sách thuốc
    if (danhSachThuoc.length === 0) return;

    const thuocId = String(params.thuocId || "");
    const tenThuoc = String(params.tenThuoc || "")
      .trim()
      .toLowerCase();
    const gio = String(params.gio || "").slice(0, 5);

    // Tìm thuốc theo ID trước
    const thuocCanNhac = danhSachThuoc.find((item) => {
      if (thuocId && item.id === thuocId) {
        return true;
      }

      // Nếu thông báo không có ID thì tìm theo tên và giờ
      return (
        !thuocId &&
        item.tenThuoc.trim().toLowerCase() === tenThuoc &&
        item.gioUong === gio
      );
    });

    if (!thuocCanNhac) {
      console.log("Không tìm thấy thuốc từ thông báo:", {
        thuocId,
        tenThuoc,
        gio,
      });

      Alert.alert(
        "Không tìm thấy thuốc",
        "Không tìm thấy thuốc tương ứng với thông báo. Bạn hãy kiểm tra lại danh sách thuốc."
      );

      return;
    }

    console.log(
      "Đã tìm thấy thuốc cần xác nhận:",
      thuocCanNhac
    );

    // Đánh dấu đã phát thông báo để không mở Modal trùng
    const [hour, minute] = thuocCanNhac.gioUong
      .split(":")
      .map(Number);

    const reminderKey =
      `${layNgayHomNay()}_${thuocCanNhac.id}_${hour}_${minute}`;

    if (!reminderDaPhatRef.current.includes(reminderKey)) {
      reminderDaPhatRef.current.push(reminderKey);
    }

    const timer = setTimeout(() => {
      // Reset dữ liệu xác nhận cũ
      setKetQuaDoiChieu(null);
      setAnhDaChup(null);
      setCauHoiNgauNhien(null);
      setTraLoiCauHoi(null);
      setDaTraLoiCauHoi(false);

      setModalSauChup(false);
      setThuocDoiChieu(null);

      // Mở Modal đúng thuốc
      setLastReminderThuoc(thuocCanNhac);
      setReminderCount(1);
      setThuocThongBao(thuocCanNhac);

      // Xóa tham số sau khi xử lý để tránh mở lại
      router.setParams({
        tuThongBao: undefined,
        thuocId: undefined,
        tenThuoc: undefined,
        gio: undefined,
      });
    }, 0);

    return () => clearTimeout(timer);
  }, [
    params.tuThongBao,
    params.thuocId,
    params.tenThuoc,
    params.gio,
    danhSachThuoc,
    router,
  ]);

  // ================= KIỂM TRA GIỜ UỐNG =================

  useEffect(() => {
    if (!laBenhNhan) return;

    const checkThuoc = () => {
      const now = new Date();
      const currentHour = now.getHours();
      const currentMinute = now.getMinutes();
      const today = layNgayHomNay();

      danhSachThuoc.forEach((item) => {
        const [hour, minute] = item.gioUong
          .split(":")
          .map(Number);

        if (
          hour === currentHour &&
          minute === currentMinute
        ) {
          const reminderKey =
            `${today}_${item.id}_${hour}_${minute}`;

          if (
            reminderDaPhatRef.current.includes(reminderKey)
          ) {
            return;
          }

          reminderDaPhatRef.current.push(reminderKey);

          setThuocThongBao(item);
          setLastReminderThuoc(item);
          setReminderCount(1);

          setKetQuaDoiChieu(null);
          setAnhDaChup(null);
          setCauHoiNgauNhien(null);
          setTraLoiCauHoi(null);
          setDaTraLoiCauHoi(false);
          setModalSauChup(false);
          setThuocDoiChieu(null);
        }
      });
    };

    const initialTimer = setTimeout(checkThuoc, 0);

    const interval = setInterval(
      checkThuoc,
      60 * 1000
    );

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [danhSachThuoc, laBenhNhan]);

  // ================= NHẮC LẠI =================

  useEffect(() => {
    if (thuocThongBao && reminderCount > 0) {
      const hideTimer = setTimeout(() => {
        setThuocThongBao(null);
      }, 2 * 60 * 1000);

      return () => clearTimeout(hideTimer);
    }
  }, [thuocThongBao, reminderCount]);

  useEffect(() => {
    if (
      !thuocThongBao &&
      reminderCount > 0 &&
      reminderCount < 3
    ) {
      const delay =
        reminderCount === 1
          ? 2 * 60 * 1000
          : 5 * 60 * 1000;

      const showTimer = setTimeout(() => {
        if (lastReminderThuoc) {
          setThuocThongBao(lastReminderThuoc);
          setReminderCount((prev) => prev + 1);
        }
      }, delay);

      return () => clearTimeout(showTimer);
    }

    if (reminderCount >= 3) {
      const resetTimer = setTimeout(() => {
        setReminderCount(0);
        setLastReminderThuoc(null);
      }, 0);

      return () => clearTimeout(resetTimer);
    }
  }, [
    thuocThongBao,
    reminderCount,
    lastReminderThuoc,
  ]);

  // ================= CHỤP ẢNH =================

  const chupAnh = async () => {
    const permission =
      await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        "Quyền camera",
        "Bạn cần cấp quyền camera để chụp ảnh thuốc."
      );

      return null;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });

    if (result.canceled || !result.assets?.length) {
      return null;
    }

    return result.assets[0].uri;
  };

  // ================= UPLOAD CLOUDINARY =================

  const uploadCloudinary = async (photoUri: string) => {
    const formData = new FormData();

    if (Platform.OS === "web") {
      const fileRes = await fetch(photoUri);
      const blob = await fileRes.blob();
      formData.append("file", blob, "thuoc.jpg");
    } else {
      formData.append(
        "file",
        {
          uri: photoUri,
          type: "image/jpeg",
          name: "thuoc.jpg",
        } as any
      );
    }

    formData.append("upload_preset", UPLOAD_PRESET);

    const cloudRes = await axios.post(
      CLOUDINARY_URL,
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      }
    );

    return cloudRes.data.secure_url;
  };

  // ================= LƯU ẢNH MẪU =================

  const handleSaveSample = async (thuoc: Thuoc) => {
    try {
      const photoUri = await chupAnh();

      if (!photoUri) return;

      setDangXuLy(true);

      const imageUrl = await uploadCloudinary(photoUri);

      await api(`/thuoc/${thuoc.id}/anh-mau`, {
        method: "PUT",
        body: JSON.stringify({
          anhMauUrl: imageUrl,
        }),
      });

      Alert.alert(
        "Thành công",
        "Đã lưu ảnh mẫu thuốc."
      );

      await loadThuocList();
    } catch (error: any) {
      Alert.alert(
        "Lỗi",
        error?.response?.data?.message ||
          error?.message ||
          "Không thể lưu ảnh mẫu."
      );
    } finally {
      setDangXuLy(false);
    }
  };

  // ================= ĐỐI CHIẾU ẢNH =================

  const handleCompareImage = async (thuoc: Thuoc) => {
    if (!laBenhNhan) {
      Alert.alert(
        "Không có quyền",
        "Chỉ tài khoản bệnh nhân mới được đối chiếu ảnh uống thuốc."
      );
      return;
    }

    if (!thuoc.anhMauUrl) {
      Alert.alert(
        "Chưa có ảnh mẫu",
        "Bạn hãy lưu ảnh mẫu thuốc trước khi đối chiếu."
      );

      return;
    }

    const photoUri = await chupAnh();

    if (!photoUri) return;

    setAnhDaChup(photoUri);
    setThuocDoiChieu(thuoc);
    setThuocThongBao(null);

    // Ngừng nhắc lại
    setReminderCount(0);
    setLastReminderThuoc(null);

    setModalSauChup(true);

    setTraLoiCauHoi(null);
    setDaTraLoiCauHoi(false);

    const index = Math.floor(
      Math.random() * BO_CAU_HOI.length
    );

    const cauHoi = BO_CAU_HOI[index];

    setCauHoiNgauNhien(cauHoi);

    setKetQuaDoiChieu({
      nhanXet:
        "Đang tiến hành đối chiếu ảnh với thuốc mẫu...",
    });

    console.log("Ảnh đã chụp:", photoUri);
    console.log("Câu hỏi:", cauHoi);

    setDangXuLy(true);

    try {
      const formData = new FormData();

      formData.append(
        "anhHienTai",
        {
          uri: photoUri,
          type: "image/jpeg",
          name: "anh-hien-tai.jpg",
        } as any
      );

      const response = await api(
        `/thuoc/${thuoc.id}/doi-chieu-anh`,
        {
          method: "POST",
          body: formData,
        }
      );

      const result =
        response?.data?.data ||
        response?.data ||
        response?.result ||
        response;

      setKetQuaDoiChieu(
        result && typeof result === "object"
          ? result
          : {
              nhanXet:
                "Đã chụp ảnh. Bạn hãy tự kiểm tra thuốc.",
            }
      );
    } catch (error: any) {
      console.log(
        "Lỗi đối chiếu ảnh:",
        error?.response?.data || error?.message
      );

      setKetQuaDoiChieu({
        nhanXet:
          "AI chưa thể đối chiếu ảnh. Bạn hãy kiểm tra thuốc thực tế trước khi xác nhận.",
      });
    } finally {
      setDangXuLy(false);
    }
  };

  // ================= TRẢ LỜI CÂU HỎI =================

  const handleTraLoiCauHoi = (luaChon: string) => {
    setTraLoiCauHoi(luaChon);
    setDaTraLoiCauHoi(true);
  };

  // ================= XÁC NHẬN ĐÃ UỐNG =================

  const handleConfirmTaken = async (thuoc: Thuoc) => {
    try {
      if (!laBenhNhan) {
        Alert.alert(
          "Không có quyền",
          "Chỉ tài khoản bệnh nhân mới được xác nhận đã uống thuốc."
        );
        return;
      }

      if (!thongTinId) {
        Alert.alert("Thông báo", "Bạn chưa chọn hồ sơ bệnh nhân.");
        return;
      }

      if (!anhDaChup) {
        Alert.alert(
          "Thông báo",
          "Bạn hãy chụp ảnh thuốc để đối chiếu trước."
        );

        return;
      }

      if (traLoiCauHoi !== "Đã uống đúng") {
        Alert.alert(
          "Chưa thể ghi nhận",
          "Bạn cần xác nhận đã uống đúng trước khi ghi nhận vào báo cáo."
        );

        return;
      }

      setDangXuLy(true);

      const anhXacNhanUrl =
        await uploadCloudinary(anhDaChup);

      const today = layNgayHomNay();

      await api("/bao-cao/tao-theo-ngay", {
        method: "POST",
        body: JSON.stringify({
          thongTinId,
          ngayUong: today,
        }),
      }).catch(() => {});

      const resultBaoCao = await api(
        `/bao-cao?thongTinId=${thongTinId}&tuNgay=${today}&denNgay=${today}`
      );

      const baoCao = (resultBaoCao.data || []).find(
        (item: any) =>
          Number(item.THUOC_ID) === Number(thuoc.id)
      );

      if (!baoCao) {
        Alert.alert(
          "Lỗi",
          "Không tìm thấy lịch uống thuốc hôm nay."
        );

        return;
      }

      await api(
        `/bao-cao/${baoCao.ID}/trang-thai`,
        {
          method: "PATCH",
          body: JSON.stringify({
            trangThai: "DA_UONG",
            anhXacNhanUrl,
          }),
        }
      );

      setThuocThongBao(null);
      setReminderCount(0);
      setLastReminderThuoc(null);

      setModalSauChup(false);
      setThuocDoiChieu(null);

      setKetQuaDoiChieu(null);
      setAnhDaChup(null);
      setCauHoiNgauNhien(null);
      setTraLoiCauHoi(null);
      setDaTraLoiCauHoi(false);

      Alert.alert(
        "Thành công",
        "Đã ghi nhận uống thuốc kèm ảnh."
      );
    } catch (error: any) {
      Alert.alert(
        "Lỗi",
        error?.response?.data?.message ||
          error?.message ||
          "Không thể xác nhận uống thuốc."
      );
    } finally {
      setDangXuLy(false);
    }
  };

  // ================= XÓA THUỐC =================

  const handleDelete = async (thuoc: Thuoc) => {
    Alert.alert(
      "Xóa thuốc",
      `Bạn có chắc muốn xóa ${thuoc.tenThuoc} không?`,
      [
        {
          text: "Hủy",
          style: "cancel",
        },
        {
          text: "Xóa",
          style: "destructive",
          onPress: async () => {
            try {
              await api(`/thuoc/${thuoc.id}`, {
                method: "DELETE",
              });

              await huyLichTheoTenVaGio(
                thuoc.tenThuoc,
                thuoc.gioUong
              );

              await loadThuocList();

              Alert.alert(
                "Thành công",
                "Đã xóa thuốc và hủy lịch nhắc tương ứng."
              );
            } catch (error: any) {
              Alert.alert(
                "Lỗi",
                error?.message || "Không thể xóa thuốc."
              );
            }
          },
        },
      ]
    );
  };

  // ================= ĐÓNG NHẮC =================

  const handleCloseReminder = () => {
    if (dangXuLy) return;

    setThuocThongBao(null);
    setKetQuaDoiChieu(null);
    setAnhDaChup(null);
    setCauHoiNgauNhien(null);
    setTraLoiCauHoi(null);
    setDaTraLoiCauHoi(false);
  };

  // ================= ĐÓNG MODAL SAU CHỤP =================

  const handleDongModalSauChup = () => {
    if (dangXuLy) return;

    setModalSauChup(false);
    setThuocDoiChieu(null);

    setKetQuaDoiChieu(null);
    setAnhDaChup(null);
    setCauHoiNgauNhien(null);
    setTraLoiCauHoi(null);
    setDaTraLoiCauHoi(false);
  };

  // ================= CHỤP LẠI =================

  const handleChupLai = () => {
    if (dangXuLy || !thuocDoiChieu) return;

    const thuoc = thuocDoiChieu;

    setModalSauChup(false);
    setThuocDoiChieu(null);

    setKetQuaDoiChieu(null);
    setAnhDaChup(null);
    setCauHoiNgauNhien(null);
    setTraLoiCauHoi(null);
    setDaTraLoiCauHoi(false);

    setThuocThongBao(thuoc);
    setLastReminderThuoc(thuoc);
    setReminderCount(1);
  };

  // ================= XÁC NHẬN NHANH KHÔNG CẦN ẢNH =================

  const handleQuickConfirm = async (thuoc: Thuoc) => {
    if (!laBenhNhan || !thongTinId) return;

    try {
      setDangXuLy(true);
      const today = layNgayHomNay();
      const resultBaoCao = await api(
        `/bao-cao?thongTinId=${thongTinId}&tuNgay=${today}&denNgay=${today}`
      );
      const baoCao = (resultBaoCao.data || []).find(
        (item: any) => Number(item.THUOC_ID) === Number(thuoc.id)
      );

      if (!baoCao) {
        Alert.alert("Thông báo", "Chưa tìm thấy lịch uống hôm nay.");
        return;
      }

      await api(`/bao-cao/${baoCao.ID}/trang-thai`, {
        method: "PATCH",
        body: JSON.stringify({ trangThai: "DA_UONG" }),
      });

      setThuocThongBao(null);
      setReminderCount(0);
      setLastReminderThuoc(null);

      docVanBan(`Đã ghi nhận bác uống thuốc ${thuoc.tenThuoc} thành công.`);
      Alert.alert("Thành công 💚", `Đã ghi nhận uống ${thuoc.tenThuoc}.`);
    } catch (error: any) {
      const msg = error?.message || "Không thể xác nhận uống thuốc.";
      docVanBan(msg);
      Alert.alert("Thông báo", msg);
    } finally {
      setDangXuLy(false);
    }
  };

  // ================= GIAO DIỆN =================

  return (
    <View style={styles.container}>
      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <FontAwesome
              name="medkit"
              size={25}
              color="#FFFFFF"
            />
          </View>

          <Text style={styles.headerEyebrow}>
            HAPPYCARE • SỨC KHỎE CỦA BẠN
          </Text>

          <Text style={styles.listTitle}>
            Tủ thuốc của tôi
          </Text>

          <Text style={styles.headerSubtitle}>
            {benhNhanDangChon?.HOTEN
              ? `Hồ sơ: ${benhNhanDangChon.HOTEN}`
              : "Theo dõi lịch uống thuốc mỗi ngày"}
          </Text>

          <TouchableOpacity
            style={{
              marginTop: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor: "rgba(255,255,255,0.22)",
              paddingHorizontal: 14,
              paddingVertical: 8,
              borderRadius: 999,
            }}
            onPress={() =>
              docVanBan(
                danhSachThuoc.length === 0
                  ? "Hiện tại tủ thuốc chưa có thuốc nào. Hãy bấm nút Thêm thuốc mới ở dưới cùng để nhập hoặc quét đơn thuốc."
                  : `Tủ thuốc hiện có ${danhSachThuoc.length} lịch uống thuốc. Bác có thể bấm Chụp và lưu ảnh mẫu trên từng thẻ thuốc để hệ thống hỗ trợ nhận diện viên thuốc.`
              )
            }
          >
            <FontAwesome name="volume-up" size={18} color="#FFFFFF" />
            <Text style={{ color: "#FFFFFF", fontWeight: "800", fontSize: 13 }}>
              Nghe hướng dẫn tủ thuốc
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.summaryCard}>
          <View style={styles.summaryIcon}>
            <FontAwesome
              name="heartbeat"
              size={23}
              color="#168C83"
            />
          </View>

          <View style={styles.summaryTextWrap}>
            <Text style={styles.summaryLabel}>
              Thuốc đang quản lý
            </Text>

            <Text style={styles.summaryNumber}>
              {danhSachThuoc.length}
              <Text style={styles.summaryUnit}>
                {" "}loại thuốc
              </Text>
            </Text>
          </View>

          <View style={styles.summaryBadge}>
            <FontAwesome
              name="shield"
              size={13}
              color="#168C83"
            />
            <Text style={styles.summaryBadgeText}>
              An tâm
            </Text>
          </View>
        </View>

        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>
            Danh sách thuốc
          </Text>

          <Text style={styles.sectionCaption}>
            Quản lý, lưu ảnh mẫu và nhắc lịch uống
          </Text>
        </View>

        {danhSachThuoc.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <FontAwesome
                name="medkit"
                size={35}
                color="#78BDB6"
              />
            </View>

            <Text style={styles.emptyTitle}>
              Chưa có thuốc nào
            </Text>

            <Text style={styles.emptyText}>
              Thêm thuốc để HappyCare giúp bạn theo dõi lịch uống.
            </Text>
          </View>
        ) : (
          danhSachThuoc.map((item, index) => (
            <View key={item.id} style={styles.listItem}>
              <View style={styles.cardTop}>
                <View
                  style={[
                    styles.medicineIcon,
                    {
                      backgroundColor:
                        index % 2 === 0
                          ? "#E3F5F1"
                          : "#EEF1FF",
                    },
                  ]}
                >
                  <FontAwesome
                    name="medkit"
                    size={22}
                    color={
                      index % 2 === 0
                        ? "#168C83"
                        : "#6878C8"
                    }
                  />
                </View>

                <View style={styles.medicineInfo}>
                  <Text
                    style={styles.itemValue}
                    numberOfLines={2}
                  >
                    {item.tenThuoc}
                  </Text>

                  <Text style={styles.medicineMeta}>
                    Liều dùng:{" "}
                    {hienThiLieuDung(item.lieuDung) ||
                      "Chưa có liều dùng"}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => handleDelete(item)}
                >
                  <FontAwesome
                    name="trash-o"
                    size={19}
                    color="#E36B70"
                  />
                </TouchableOpacity>
              </View>

              <View style={styles.detailsRow}>
                <View style={styles.detailPill}>
                  <FontAwesome
                    name="clock-o"
                    size={15}
                    color="#168C83"
                  />
                  <Text style={styles.detailText}>
                    {item.gioUong}
                  </Text>
                </View>

                <View style={styles.detailPill}>
                  <FontAwesome
                    name="circle"
                    size={13}
                    color={item.mauSac ? "#8896A5" : "#168C83"}
                  />
                  <Text style={styles.detailText}>
                    {item.mauSac || "Chưa ghi màu"}
                  </Text>
                </View>
              </View>

              <View style={styles.sampleStatus}>
                <FontAwesome
                  name={
                    item.anhMauUrl
                      ? "check-circle"
                      : "camera"
                  }
                  size={16}
                  color={
                    item.anhMauUrl
                      ? "#168C83"
                      : "#D99A34"
                  }
                />

                <Text
                  style={[
                    styles.sampleStatusText,
                    {
                      color: item.anhMauUrl
                        ? "#168C83"
                        : "#D99A34",
                    },
                  ]}
                >
                  {item.anhMauUrl
                    ? "Đã lưu ảnh mẫu"
                    : "Chưa có ảnh mẫu"}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.sampleButton}
                onPress={() => handleSaveSample(item)}
                disabled={dangXuLy}
              >
                <FontAwesome
                  name="camera"
                  size={17}
                  color="#FFFFFF"
                />

                <Text style={styles.sampleButtonText}>
                  {item.anhMauUrl
                    ? "Chụp lại ảnh mẫu"
                    : "Chụp và lưu ảnh mẫu"}
                </Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        <TouchableOpacity
          style={styles.addButton}
          activeOpacity={0.85}
          onPress={() => router.push("/ThemThuoc")}
        >
          <FontAwesome
            name="plus-circle"
            size={21}
            color="#FFFFFF"
          />

          <Text style={styles.addButtonText}>
            Thêm thuốc mới
          </Text>

          <FontAwesome
            name="chevron-right"
            size={15}
            color="#FFFFFF"
          />
        </TouchableOpacity>

        <Text style={styles.footerNote}>
          Nhớ uống thuốc đúng theo hướng dẫn của bác sĩ.
        </Text>
      </ScrollView>

      {/* ================= MODAL NHẮC UỐNG ================= */}

      {thuocThongBao && (
        <Modal
          transparent
          animationType="fade"
          visible={!!thuocThongBao}
          onRequestClose={handleCloseReminder}
        >
          <View style={styles.modalContainer}>
            <View style={styles.modalBox}>
              <ScrollView
                showsVerticalScrollIndicator={false}
              >
                <View style={styles.reminderIcon}>
                  <FontAwesome
                    name="bell"
                    size={28}
                    color="#168C83"
                  />
                </View>

                <Text style={styles.modalTitle}>
                  Đã đến giờ uống thuốc!
                </Text>

                <Text style={styles.reminderMedicine}>
                  {thuocThongBao.tenThuoc}
                </Text>

                <Text style={styles.modalDescription}>
                  {hienThiLieuDung(thuocThongBao.lieuDung) ||
                    "Chưa có liều dùng"}{" "}
                  • {thuocThongBao.mauSac || "Không rõ màu"} •{" "}
                  {thuocThongBao.gioUong}
                </Text>

                <Text style={styles.compareInfo}>
                  Chụp ảnh thuốc hiện tại để AI hỗ trợ so sánh với ảnh mẫu.
                </Text>

                <TouchableOpacity
                  style={{
                    alignSelf: "center",
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    backgroundColor: "#EFF6FF",
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 999,
                    marginBottom: 12,
                  }}
                  onPress={() =>
                    docVanBan(
                      `Đã đến giờ uống thuốc ${thuocThongBao.tenThuoc}, liều dùng ${
                        hienThiLieuDung(thuocThongBao.lieuDung) || "theo đơn"
                      }, giờ ${thuocThongBao.gioUong}. Bác có thể bấm Đã uống rồi để ghi nhận nhanh, hoặc bấm Chụp ảnh đối chiếu để kiểm tra viên thuốc.`
                    )
                  }
                >
                  <FontAwesome name="volume-up" size={16} color="#0E6FD8" />
                  <Text
                    style={{
                      color: "#0E6FD8",
                      fontWeight: "800",
                      fontSize: 13,
                    }}
                  >
                    Nghe đọc hướng dẫn
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.confirmButton,
                    { backgroundColor: "#16A34A", marginBottom: 10 },
                    dangXuLy && styles.disabledButton,
                  ]}
                  disabled={dangXuLy}
                  onPress={() => handleQuickConfirm(thuocThongBao)}
                >
                  <FontAwesome
                    name="check-circle"
                    size={20}
                    color="#FFFFFF"
                  />

                  <Text style={styles.confirmText}>
                    Đã uống rồi (Ghi nhận nhanh)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.confirmButton,
                    !thuocThongBao.anhMauUrl &&
                      styles.disabledButton,
                  ]}
                  disabled={
                    !thuocThongBao.anhMauUrl ||
                    dangXuLy
                  }
                  onPress={() =>
                    handleCompareImage(thuocThongBao)
                  }
                >
                  <FontAwesome
                    name="camera"
                    size={20}
                    color="#FFFFFF"
                  />

                  <Text style={styles.confirmText}>
                    Chụp ảnh đối chiếu AI
                  </Text>
                </TouchableOpacity>

                {!thuocThongBao.anhMauUrl && (
                  <Text style={styles.warningText}>
                    Thuốc này chưa có ảnh mẫu. Hãy lưu ảnh mẫu trước ở danh sách thuốc.
                  </Text>
                )}

                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={handleCloseReminder}
                  disabled={dangXuLy}
                >
                  <Text style={styles.cancelText}>
                    Đóng
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* ================= MODAL RIÊNG SAU KHI CHỤP ẢNH ================= */}

      <Modal
        transparent
        animationType="fade"
        visible={modalSauChup}
        onRequestClose={handleDongModalSauChup}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalBox}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: 10 }}
            >
              <View style={styles.questionCard}>
                <View style={styles.questionHeader}>
                  <FontAwesome
                    name="question-circle"
                    size={22}
                    color="#168C83"
                  />

                  <Text style={styles.questionTitle}>
                    Xác nhận uống thuốc
                  </Text>
                </View>

                <Text style={styles.questionContent}>
                  {cauHoiNgauNhien ||
                    "Bạn đã uống đúng thuốc theo lịch nhắc chưa?"}
                </Text>

                {LUA_CHON_XAC_NHAN.map((luaChon) => (
                  <TouchableOpacity
                    key={luaChon}
                    style={[
                      styles.answerButton,
                      traLoiCauHoi === luaChon &&
                        styles.answerSelected,
                    ]}
                    onPress={() =>
                      handleTraLoiCauHoi(luaChon)
                    }
                    disabled={dangXuLy}
                  >
                    <Text
                      style={[
                        styles.answerText,
                        traLoiCauHoi === luaChon &&
                          styles.answerTextSelected,
                      ]}
                    >
                      {luaChon}
                    </Text>
                  </TouchableOpacity>
                ))}

                {daTraLoiCauHoi &&
                  traLoiCauHoi === "Đã uống đúng" && (
                    <View style={styles.successAnswer}>
                      <FontAwesome
                        name="check-circle"
                        size={20}
                        color="#168C83"
                      />

                      <Text style={styles.successAnswerText}>
                        Bạn đã xác nhận uống thuốc. Hãy bấm nút bên dưới để ghi nhận.
                      </Text>
                    </View>
                  )}

                {daTraLoiCauHoi &&
                  traLoiCauHoi === "Chưa uống" && (
                    <View style={styles.warningAnswer}>
                      <FontAwesome
                        name="exclamation-circle"
                        size={20}
                        color="#D98B32"
                      />

                      <Text style={styles.warningAnswerText}>
                        Chưa ghi nhận uống thuốc. Hãy uống theo hướng dẫn và không tự ý uống bù liều.
                      </Text>
                    </View>
                  )}

                {daTraLoiCauHoi &&
                  traLoiCauHoi === "Không chắc" && (
                    <View style={styles.warningAnswer}>
                      <FontAwesome
                        name="question-circle"
                        size={20}
                        color="#D98B32"
                      />

                      <Text style={styles.warningAnswerText}>
                        Chưa ghi nhận uống thuốc. Hãy kiểm tra lại trước khi quyết định dùng thuốc.
                      </Text>
                    </View>
                  )}
              </View>

              {traLoiCauHoi === "Đã uống đúng" && (
                <TouchableOpacity
                  style={styles.confirmButton}
                  onPress={() => {
                    if (thuocDoiChieu) {
                      handleConfirmTaken(thuocDoiChieu);
                    }
                  }}
                  disabled={dangXuLy}
                >
                  <FontAwesome
                    name="check-circle"
                    size={20}
                    color="#FFFFFF"
                  />

                  <Text style={styles.confirmText}>
                    Ghi nhận đã uống thuốc
                  </Text>
                </TouchableOpacity>
              )}

              {ketQuaDoiChieu && (
                <View style={styles.resultCard}>
                  <Text style={styles.resultTitle}>
                    Kết quả đối chiếu ảnh
                  </Text>

                  <View style={styles.resultRow}>
                    <Text style={styles.resultLabel}>
                      Số viên quan sát được:
                    </Text>

                    <Text style={styles.resultValue}>
                      {ketQuaDoiChieu.soVienQuanSat == null
                        ? "Không xác định"
                        : ketQuaDoiChieu.soVienQuanSat}
                    </Text>
                  </View>

                  <View style={styles.resultRow}>
                    <Text style={styles.resultLabel}>
                      Mức độ tương đồng:
                    </Text>

                    <Text style={styles.resultValue}>
                      {ketQuaDoiChieu.mucDoTuongDong ||
                        "Không xác định"}
                    </Text>
                  </View>

                  <Text style={styles.resultLabel}>
                    Đặc điểm:
                  </Text>

                  <Text style={styles.resultContent}>
                    {ketQuaDoiChieu.dacDiemQuanSat ||
                      "Không có mô tả"}
                  </Text>

                  <Text style={styles.resultLabel}>
                    Nhận xét:
                  </Text>

                  <Text style={styles.resultContent}>
                    {ketQuaDoiChieu.nhanXet ||
                      "Không có nhận xét"}
                  </Text>

                  {ketQuaDoiChieu.canhBao ? (
                    <>
                      <Text style={styles.warningTitle}>
                        Cảnh báo
                      </Text>

                      <Text style={styles.warningText}>
                        {ketQuaDoiChieu.canhBao}
                      </Text>
                    </>
                  ) : null}

                  <Text style={styles.disclaimer}>
                    Kết quả AI chỉ mang tính hỗ trợ quan sát hình ảnh, không xác định chắc chắn thuốc và không chứng minh đã uống thuốc.
                  </Text>
                </View>
              )}

              {dangXuLy && (
                <View style={styles.loadingInline}>
                  <ActivityIndicator
                    size="small"
                    color="#168C83"
                  />

                  <Text style={styles.loadingText}>
                    Đang xử lý ảnh thuốc...
                  </Text>
                </View>
              )}

              <TouchableOpacity
                style={styles.retakeButton}
                onPress={handleChupLai}
                disabled={dangXuLy}
              >
                <FontAwesome
                  name="refresh"
                  size={17}
                  color="#168C83"
                />

                <Text style={styles.retakeText}>
                  Chụp lại ảnh
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelButton}
                onPress={handleDongModalSauChup}
                disabled={dangXuLy}
              >
                <Text style={styles.cancelText}>
                  Đóng
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ================= STYLE =================

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F4F8F8" },
  scrollArea: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 35,
  },

  header: {
    backgroundColor: "#168C83",
    borderRadius: 26,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 26,
    alignItems: "center",
    marginBottom: 18,
  },
  headerIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 13,
  },
  headerEyebrow: {
    color: "#D8F4EF",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  listTitle: {
    fontSize: 27,
    fontWeight: "800",
    color: "#FFFFFF",
    marginTop: 7,
    textAlign: "center",
  },
  headerSubtitle: {
    fontSize: 14,
    color: "#E2F5F2",
    marginTop: 5,
    textAlign: "center",
  },

  summaryCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 17,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 25,
    borderWidth: 1,
    borderColor: "#E6EEEE",
  },
  summaryIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: "#E3F5F1",
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTextWrap: { flex: 1, marginLeft: 13 },
  summaryLabel: { fontSize: 13, color: "#75858A" },
  summaryNumber: {
    fontSize: 23,
    fontWeight: "800",
    color: "#183D3B",
    marginTop: 2,
  },
  summaryUnit: {
    fontSize: 14,
    fontWeight: "500",
    color: "#667A7A",
  },
  summaryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#E8F6F2",
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 20,
  },
  summaryBadgeText: {
    color: "#168C83",
    fontWeight: "700",
    fontSize: 12,
  },

  sectionHeading: { marginBottom: 13 },
  sectionTitle: {
    color: "#193D3B",
    fontSize: 20,
    fontWeight: "800",
  },
  sectionCaption: {
    color: "#839392",
    fontSize: 13,
    marginTop: 4,
  },

  listItem: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 17,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#E6EEEE",
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  medicineIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  medicineInfo: { flex: 1, marginLeft: 12 },
  itemValue: {
    color: "#183D3B",
    fontSize: 17,
    fontWeight: "800",
  },
  medicineMeta: {
    color: "#829190",
    fontSize: 13,
    marginTop: 5,
  },
  deleteButton: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: "#FFF0F0",
    alignItems: "center",
    justifyContent: "center",
  },

  detailsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 9,
    marginTop: 15,
  },
  detailPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    backgroundColor: "#F2F8F7",
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  detailText: {
    color: "#4E6D69",
    fontWeight: "600",
    fontSize: 13,
  },

  sampleStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 15,
  },
  sampleStatusText: {
    fontSize: 13,
    fontWeight: "700",
  },
  sampleButton: {
    backgroundColor: "#6878C8",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 13,
    borderRadius: 14,
    marginTop: 12,
  },
  sampleButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 14,
  },

  emptyCard: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E6EEEE",
  },
  emptyIcon: {
    width: 70,
    height: 70,
    borderRadius: 22,
    backgroundColor: "#E3F5F1",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    color: "#193D3B",
    fontWeight: "800",
    fontSize: 18,
    marginTop: 14,
  },
  emptyText: {
    color: "#839392",
    textAlign: "center",
    fontSize: 14,
    marginTop: 7,
    lineHeight: 21,
  },

  addButton: {
    backgroundColor: "#168C83",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 17,
    borderRadius: 17,
    marginTop: 10,
  },
  addButtonText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 16,
    flex: 1,
  },
  footerNote: {
    color: "#8A9B99",
    fontSize: 12,
    textAlign: "center",
    marginTop: 16,
  },

  modalContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(15,40,38,0.55)",
    padding: 15,
  },
  modalBox: {
    backgroundColor: "#FFFFFF",
    padding: 20,
    borderRadius: 25,
    width: "100%",
    maxHeight: "90%",
  },
  reminderIcon: {
    width: 65,
    height: 65,
    borderRadius: 22,
    backgroundColor: "#E3F5F1",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
    alignSelf: "center",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#68817D",
    textAlign: "center",
  },
  reminderMedicine: {
    fontSize: 23,
    fontWeight: "800",
    color: "#183D3B",
    textAlign: "center",
    marginTop: 10,
  },
  modalDescription: {
    fontSize: 14,
    color: "#7A8988",
    marginTop: 8,
    textAlign: "center",
  },
  compareInfo: {
    color: "#68817D",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 15,
    textAlign: "center",
  },

  confirmButton: {
    backgroundColor: "#168C83",
    flexDirection: "row",
    gap: 10,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    padding: 15,
    borderRadius: 16,
    marginTop: 18,
  },
  confirmText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  disabledButton: { backgroundColor: "#B0C5C2" },

  resultCard: {
    backgroundColor: "#F2F8F7",
    padding: 15,
    borderRadius: 18,
    marginTop: 18,
  },
  resultTitle: {
    color: "#183D3B",
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 12,
  },
  resultRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 10,
  },
  resultLabel: {
    color: "#57716D",
    fontWeight: "700",
    marginTop: 8,
  },
  resultValue: {
    color: "#168C83",
    fontWeight: "800",
    marginTop: 2,
  },
  resultContent: {
    color: "#526A67",
    lineHeight: 21,
    marginTop: 5,
  },
  warningTitle: {
    color: "#C27A22",
    fontWeight: "800",
    marginTop: 12,
  },
  warningText: {
    color: "#C27A22",
    lineHeight: 21,
    marginTop: 5,
  },
  disclaimer: {
    color: "#839392",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
    fontStyle: "italic",
  },

  retakeButton: {
    borderWidth: 1,
    borderColor: "#168C83",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 13,
    borderRadius: 15,
    marginTop: 15,
  },
  retakeText: {
    color: "#168C83",
    fontWeight: "800",
  },

  questionCard: {
    backgroundColor: "#E3F5F1",
    borderRadius: 17,
    padding: 14,
    marginTop: 5,
    borderWidth: 1,
    borderColor: "#DCECE9",
  },
  questionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    justifyContent: "center",
  },
  questionTitle: {
    color: "#168C83",
    fontSize: 16,
    fontWeight: "800",
  },
  questionContent: {
    color: "#183D3B",
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 24,
    marginTop: 14,
    marginBottom: 12,
    textAlign: "center",
  },
  answerButton: {
    borderWidth: 1,
    borderColor: "#DCECE9",
    backgroundColor: "#FFFFFF",
    borderRadius: 13,
    padding: 14,
    marginTop: 9,
  },
  answerSelected: {
    backgroundColor: "#D1EBE5",
    borderColor: "#168C83",
    borderWidth: 1.5,
  },
  answerText: {
    color: "#526A67",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },
  answerTextSelected: { color: "#168C83" },

  successAnswer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#E8F6F2",
    padding: 13,
    borderRadius: 13,
    marginTop: 15,
  },
  successAnswerText: {
    flex: 1,
    color: "#168C83",
    fontWeight: "600",
    lineHeight: 21,
  },
  warningAnswer: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: "#FFF7E9",
    padding: 13,
    borderRadius: 13,
    marginTop: 15,
  },
  warningAnswerText: {
    flex: 1,
    color: "#B77927",
    fontWeight: "600",
    lineHeight: 21,
  },

  cancelButton: {
    padding: 13,
    alignItems: "center",
    marginTop: 10,
  },
  cancelText: {
    color: "#7A8988",
    fontWeight: "700",
  },

  loadingInline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 15,
    backgroundColor: "#E3F5F1",
    borderRadius: 15,
    marginTop: 15,
  },
  loadingText: {
    color: "#183D3B",
    fontWeight: "700",
    marginTop: 5,
  },
});
