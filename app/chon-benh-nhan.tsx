
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BenhNhan, useAuth } from "../services/auth";
import { api } from "../services/api";

type ModalMode = "tao" | "lienket" | "taobenhnhan" | null;

type YeuCauLienKet = {
  YEUCAU_ID: number;
  TAIKHOAN_ID: number;
  SODIENTHOAI: string;
  THONGTIN_ID: number;
  TRANGTHAI: string;
  NGAY_GUI: string;
};

type NhomYeuCau = {
  thongTinId: number;
  yeuCaus: YeuCauLienKet[];
};

const SESSION_KEY = "happycare.user";
const PHONE_KEY = "happycare.phone";

export default function ChonBenhNhanScreen() {
  const router = useRouter();

  const {
    user,
    vaiTro,
    benhNhans,
    chonBenhNhan,
    taiDanhSachBenhNhan,
    signOut,
  } = useAuth();

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [modalMode, setModalMode] = useState<ModalMode>(null);

  const [hoTen, setHoTen] = useState("");
  const [soDienThoaiBN, setSoDienThoaiBN] = useState("");
  const [email, setEmail] = useState("");
  const [maBenhNhan, setMaBenhNhan] = useState("");

  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");

  const [danhSachYeuCau, setDanhSachYeuCau] = useState<NhomYeuCau[]>([]);
  const [loadingYeuCau, setLoadingYeuCau] = useState(false);
  const [requestingId, setRequestingId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [layMaLoading, setLayMaLoading] = useState(false);

  const [soDienThoaiHienThi, setSoDienThoaiHienThi] = useState("");

  const [choTuDongChonHoSo, setChoTuDongChonHoSo] = useState(false);

  // =====================================================
  // PHÂN LOẠI HỒ SƠ THEO VAI TRÒ TÀI KHOẢN
  // =====================================================

  const danhSachHoSoCuaToi = useMemo(() => {
    if (vaiTro !== "BENH_NHAN") return [];

    return benhNhans.filter(
      (item) => item.VAI_TRO === "BENH_NHAN"
    );
  }, [benhNhans, vaiTro]);

  const danhSachBenhNhanLienKet = useMemo(() => {
    if (vaiTro !== "NGUOI_THAN") return [];

    return benhNhans.filter(
      (item) => item.VAI_TRO === "NGUOI_THAN"
    );
  }, [benhNhans, vaiTro]);

  // =====================================================
  // ĐỌC SỐ ĐIỆN THOẠI TÀI KHOẢN
  // =====================================================

  useEffect(() => {
    let conHoatDong = true;

    const laySoDienThoai = async () => {
      try {
        const phoneContext = String(
          user?.SODIENTHOAI ||
            user?.soDienThoai ||
            user?.phone ||
            ""
        ).trim();

        if (phoneContext) {
          if (conHoatDong) {
            setSoDienThoaiHienThi(phoneContext);
          }
          return;
        }

        const phoneSaved = await AsyncStorage.getItem(PHONE_KEY);

        if (phoneSaved?.trim()) {
          if (conHoatDong) {
            setSoDienThoaiHienThi(phoneSaved.trim());
          }
          return;
        }

        const raw = await AsyncStorage.getItem(SESSION_KEY);

        if (!raw) {
          if (conHoatDong) {
            setSoDienThoaiHienThi("");
          }
          return;
        }

        const session = JSON.parse(raw);
        const savedUser = session?.user;

        const phoneStorage = String(
          savedUser?.SODIENTHOAI ||
            savedUser?.soDienThoai ||
            savedUser?.phone ||
            ""
        ).trim();

        if (conHoatDong) {
          setSoDienThoaiHienThi(phoneStorage);
        }
      } catch (e) {
        console.error("[CHON BENH NHAN] Lỗi đọc số điện thoại:", e);

        if (conHoatDong) {
          setSoDienThoaiHienThi("");
        }
      }
    };

    laySoDienThoai();

    return () => {
      conHoatDong = false;
    };
  }, [user]);

  // =====================================================
  // TỰ ĐỘNG CHỌN HỒ SƠ SAU KHI TẠO
  // =====================================================

  useEffect(() => {
    if (!choTuDongChonHoSo) return;
    if (vaiTro !== "BENH_NHAN") return;

    const danhSachSapXep = [...danhSachHoSoCuaToi].sort(
      (a, b) => b.THONGTIN_ID - a.THONGTIN_ID
    );

    const hoSoMoi = danhSachSapXep[0];

    if (!hoSoMoi) return;

    let cancelled = false;

    const chonHoSoMoi = async () => {
      await Promise.resolve();
      if (cancelled) return;

      try {
        setChoTuDongChonHoSo(false);
        setSelectedId(hoSoMoi.THONGTIN_ID);
        setError("");

        await chonBenhNhan(hoSoMoi);

        if (!cancelled) {
          router.replace("/(tabs)" as any);
        }
      } catch (e) {
        console.error("[TU DONG CHON HO SO]", e);

        if (!cancelled) {
          setSelectedId(null);

          setError(
            e instanceof Error
              ? e.message
              : "Không thể chọn hồ sơ vừa tạo."
          );
        }
      }
    };

    chonHoSoMoi();

    return () => {
      cancelled = true;
    };
  }, [
    choTuDongChonHoSo,
    danhSachHoSoCuaToi,
    chonBenhNhan,
    router,
    vaiTro,
  ]);

  // =====================================================
  // TẢI YÊU CẦU LIÊN KẾT
  // CHỈ BỆNH NHÂN MỚI ĐƯỢC TẢI
  // =====================================================

  const taiDanhSachYeuCau = useCallback(async () => {
    if (vaiTro !== "BENH_NHAN") {
      setDanhSachYeuCau([]);
      return;
    }

    if (danhSachHoSoCuaToi.length === 0) {
      setDanhSachYeuCau([]);
      return;
    }

    try {
      setLoadingYeuCau(true);
      setError("");

      const ketQua = await Promise.all(
        danhSachHoSoCuaToi.map(async (benhNhan) => {
          const result = await api(
            `/nguoi-than/yeu-cau/${benhNhan.THONGTIN_ID}`
          );

          return {
            thongTinId: benhNhan.THONGTIN_ID,
            yeuCaus: Array.isArray(result?.data?.yeuCaus)
              ? result.data.yeuCaus
              : [],
          };
        })
      );

      setDanhSachYeuCau(ketQua);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Không thể tải danh sách yêu cầu liên kết."
      );
    } finally {
      setLoadingYeuCau(false);
    }
  }, [danhSachHoSoCuaToi, vaiTro]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      await Promise.resolve();
      if (active) {
        await taiDanhSachYeuCau();
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [taiDanhSachYeuCau]);

  // =====================================================
  // CHỌN HỒ SƠ
  // =====================================================

  const handleSelect = async (benhNhan: BenhNhan) => {
    if (selectedId !== null || saving) return;

    try {
      setError("");
      setSelectedId(benhNhan.THONGTIN_ID);

      // Chỉ thay đổi hồ sơ đang sử dụng, không thay vai trò.
      await chonBenhNhan(benhNhan);

      router.replace("/(tabs)" as any);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Không thể chọn hồ sơ bệnh nhân."
      );

      setSelectedId(null);
    }
  };

  // =====================================================
  // MỞ / ĐÓNG MODAL
  // =====================================================

  const moModal = (mode: ModalMode) => {
    if (saving) return;

    if (mode === "tao" && vaiTro !== "BENH_NHAN") {
      Alert.alert(
        "Không được phép",
        "Chỉ tài khoản bệnh nhân mới được tạo hồ sơ."
      );
      return;
    }

    if (
      (mode === "lienket" || mode === "taobenhnhan") &&
      vaiTro !== "NGUOI_THAN"
    ) {
      Alert.alert(
        "Không được phép",
        "Chức năng này dành cho tài khoản người thân."
      );
      return;
    }

    setHoTen("");
    setSoDienThoaiBN("");
    setEmail("");
    setMaBenhNhan("");
    setModalError("");
    setModalMode(mode);
  };

  const dongModal = () => {
    if (saving) return;

    setModalMode(null);
    setModalError("");
  };

  // =====================================================
  // TẠO HỒ SƠ BỆNH NHÂN
  // =====================================================

  const handleTaoHoSo = async () => {
    if (vaiTro !== "BENH_NHAN") {
      setModalError("Chỉ tài khoản bệnh nhân mới được tạo hồ sơ.");
      return;
    }

    if (!hoTen.trim()) {
      setModalError("Vui lòng nhập họ tên bệnh nhân.");
      return;
    }

    try {
      setSaving(true);
      setModalError("");
      setError("");

      const result = await api("/thong-tin", {
        method: "POST",
        body: JSON.stringify({
          hoTen: hoTen.trim(),
          email: email.trim() || null,
          anhDaiDienUrl: null,
        }),
      });

      console.log("[TAO HO SO] Kết quả:", result);

      if (result?.success === false) {
        throw new Error(
          result?.message || "Không thể tạo hồ sơ bệnh nhân."
        );
      }

      setModalMode(null);
      setHoTen("");
      setEmail("");

      await taiDanhSachBenhNhan();

      setChoTuDongChonHoSo(true);
    } catch (e) {
      console.error("[TAO HO SO]", e);

      setModalError(
        e instanceof Error
          ? e.message
          : "Không thể tạo hồ sơ bệnh nhân."
      );

      setChoTuDongChonHoSo(false);
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // NGƯỜI THÂN TẠO TÀI KHOẢN + HỒ SƠ CHO BỆNH NHÂN LỚN TUỔI
  // =====================================================

  const handleNguoiThanTaoBenhNhan = async () => {
    if (vaiTro !== "NGUOI_THAN") {
      setModalError("Chức năng này dành cho Người thân.");
      return;
    }

    if (!hoTen.trim()) {
      setModalError("Vui lòng nhập họ tên bệnh nhân (ví dụ: Bà Nguyễn Thị Hoa).");
      return;
    }

    const cleanPhone = soDienThoaiBN.replace(/\D/g, "").trim();
    if (!/^0[35789]\d{8}$/.test(cleanPhone)) {
      setModalError(
        "Vui lòng nhập số điện thoại 10 số hợp lệ của bệnh nhân."
      );
      return;
    }

    try {
      setSaving(true);
      setModalError("");
      setError("");

      const result = await api("/nguoi-than/tao-benh-nhan", {
        method: "POST",
        body: JSON.stringify({
          hoTen: hoTen.trim(),
          soDienThoai: cleanPhone,
          email: email.trim() || null,
        }),
      });

      if (result?.success === false) {
        throw new Error(
          result?.message || "Không thể tạo tài khoản bệnh nhân."
        );
      }

      const maNhanh = result?.data?.maDangNhapNhanh || "";
      const createdBN = result?.data?.benhNhan;

      setModalMode(null);
      setHoTen("");
      setSoDienThoaiBN("");
      setEmail("");

      const updatedList = await taiDanhSachBenhNhan();
      const matched = updatedList.find(
        (x) => x.THONGTIN_ID === Number(createdBN?.THONGTIN_ID)
      );

      Alert.alert(
        "Tạo tài khoản bệnh nhân thành công!",
        `Mã đăng nhập nhanh 6 số cho máy của bệnh nhân là:\n\n👉 ${maNhanh} 👈\n\nTrên điện thoại của người bệnh, chỉ cần chọn "Bệnh nhân vào nhanh" và nhập 6 số này là vào thẳng ứng dụng.`,
        [
          {
            text: "Sao chép mã & Theo dõi ngay",
            onPress: async () => {
              if (maNhanh) {
                await Clipboard.setStringAsync(String(maNhanh)).catch(() => {});
              }
              if (matched) {
                await chonBenhNhan(matched);
                router.replace("/(tabs)" as any);
              }
            },
          },
          { text: "Đóng" },
        ]
      );
    } catch (e) {
      setModalError(
        e instanceof Error
          ? e.message
          : "Không thể tạo tài khoản bệnh nhân."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // XEM MÃ ĐĂNG NHẬP NHANH 6 SỐ CHO BỆNH NHÂN
  // =====================================================

  const handleLayMaDangNhapNhanh = async (thongTinId: number) => {
    if (layMaLoading) return;

    try {
      setLayMaLoading(true);
      const result = await api("/nguoi-than/ma-dang-nhap-nhanh", {
        method: "POST",
        body: JSON.stringify({ thongTinId }),
      });

      const ma6So = result?.data?.maDangNhapNhanh;
      if (!ma6So) {
        throw new Error("Chưa lấy được mã đăng nhập nhanh.");
      }

      await taiDanhSachBenhNhan().catch(() => {});

      Alert.alert(
        "Mã đăng nhập nhanh 6 số",
        `Mã vào nhanh cho máy bệnh nhân: ${ma6So}\n\nNgười bệnh chỉ cần nhập 6 số này ở màn hình Đăng nhập nhanh là sử dụng được ngay.`,
        [
          { text: "Đóng", style: "cancel" },
          {
            text: "Sao chép mã 6 số",
            onPress: async () => {
              await Clipboard.setStringAsync(String(ma6So)).catch(() => {});
              Alert.alert("Đã sao chép", `Đã sao chép mã ${ma6So}.`);
            },
          },
        ]
      );
    } catch (e) {
      Alert.alert(
        "Thông báo",
        e instanceof Error ? e.message : "Không thể lấy mã 6 số."
      );
    } finally {
      setLayMaLoading(false);
    }
  };

  // =====================================================
  // GỬI YÊU CẦU LIÊN KẾT
  // =====================================================

  const handleLienKet = async () => {
    if (vaiTro !== "NGUOI_THAN") {
      setModalError("Chỉ tài khoản người thân mới được liên kết.");
      return;
    }

    const code = maBenhNhan.trim().toUpperCase();

    if (!code) {
      setModalError("Vui lòng nhập mã bệnh nhân.");
      return;
    }

    if (!/^HC-[A-F0-9]{8}$/.test(code)) {
      setModalError(
        "Mã bệnh nhân không đúng định dạng. Ví dụ: HC-7A3B9C2D."
      );
      return;
    }

    try {
      setSaving(true);
      setModalError("");

      const result = await api("/nguoi-than/lien-ket", {
        method: "POST",
        body: JSON.stringify({
          maBenhNhan: code,
        }),
      });

      if (result?.success === false) {
        throw new Error(
          result?.message || "Không thể gửi yêu cầu liên kết."
        );
      }

      setModalMode(null);
      setMaBenhNhan("");

      Alert.alert(
        "Đã gửi yêu cầu liên kết",
        result?.message ||
          "Yêu cầu đã được gửi. Vui lòng chờ bệnh nhân duyệt."
      );
    } catch (e) {
      setModalError(
        e instanceof Error
          ? e.message
          : "Không thể gửi yêu cầu liên kết."
      );
    } finally {
      setSaving(false);
    }
  };

  // =====================================================
  // DUYỆT / TỪ CHỐI YÊU CẦU
  // =====================================================

  const xuLyYeuCau = (
    yeuCauId: number,
    hanhDong: "duyet" | "tu-choi"
  ) => {
    if (vaiTro !== "BENH_NHAN") {
      Alert.alert(
        "Không được phép",
        "Chỉ bệnh nhân mới được duyệt yêu cầu liên kết."
      );
      return;
    }

    if (requestingId !== null) return;

    Alert.alert(
      hanhDong === "duyet"
        ? "Duyệt yêu cầu liên kết?"
        : "Từ chối yêu cầu liên kết?",
      hanhDong === "duyet"
        ? "Người thân sẽ được quyền truy cập hồ sơ này."
        : "Yêu cầu liên kết này sẽ bị từ chối.",
      [
        {
          text: "Hủy",
          style: "cancel",
        },
        {
          text: hanhDong === "duyet" ? "Duyệt" : "Từ chối",
          style: hanhDong === "duyet" ? "default" : "destructive",
          onPress: async () => {
            try {
              setRequestingId(yeuCauId);

              const result = await api(
                `/nguoi-than/yeu-cau/${yeuCauId}/${hanhDong}`,
                { method: "POST" }
              );

              if (result?.success === false) {
                throw new Error(
                  result?.message || "Không thể xử lý yêu cầu."
                );
              }

              await taiDanhSachYeuCau();

              Alert.alert(
                "Thành công",
                result?.message || "Đã xử lý yêu cầu liên kết."
              );
            } catch (e) {
              Alert.alert(
                "Lỗi",
                e instanceof Error
                  ? e.message
                  : "Không thể xử lý yêu cầu."
              );
            } finally {
              setRequestingId(null);
            }
          },
        },
      ]
    );
  };

  // =====================================================
  // LÀM MỚI DANH SÁCH
  // =====================================================

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      setError("");

      await taiDanhSachBenhNhan();

      if (vaiTro === "BENH_NHAN") {
        await taiDanhSachYeuCau();
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Không thể tải lại danh sách hồ sơ."
      );
    } finally {
      setRefreshing(false);
    }
  };

  // =====================================================
  // LẤY MÃ CHIA SẺ
  // =====================================================

  const handleLayMa = async (thongTinId: number) => {
    if (vaiTro !== "BENH_NHAN") {
      Alert.alert(
        "Không được phép",
        "Chỉ bệnh nhân mới được lấy mã chia sẻ."
      );
      return;
    }

    if (layMaLoading) return;

    try {
      setLayMaLoading(true);

      const result = await api("/nguoi-than/tao-ma", {
        method: "POST",
        body: JSON.stringify({ thongTinId }),
      });

      if (result?.success === false) {
        throw new Error(
          result?.message || "Không thể lấy mã bệnh nhân."
        );
      }

      const code = result?.data?.maBenhNhan;

      if (!code) {
        throw new Error("Backend chưa trả về mã bệnh nhân.");
      }

      Alert.alert(
        "Mã bệnh nhân của bạn",
        code,
        [
          { text: "Đóng", style: "cancel" },
          {
            text: "Sao chép",
            onPress: async () => {
              try {
                await Clipboard.setStringAsync(code);
                Alert.alert(
                  "Đã sao chép",
                  `Mã bệnh nhân ${code} đã được sao chép. Hãy chia sẻ với người thân.`
                );
              } catch {
                Alert.alert(
                  "Mã bệnh nhân",
                  `Hãy chia sẻ mã này với người thân:\n${code}`
                );
              }
            },
          },
        ]
      );
    } catch (e) {
      Alert.alert(
        "Không lấy được mã",
        e instanceof Error ? e.message : "Vui lòng thử lại."
      );
    } finally {
      setLayMaLoading(false);
    }
  };

  // =====================================================
  // ĐĂNG XUẤT
  // =====================================================

  const handleLogout = async () => {
    if (
      saving ||
      selectedId !== null ||
      requestingId !== null
    ) {
      return;
    }

    try {
      await signOut();
      await AsyncStorage.removeItem(PHONE_KEY);
      router.replace("/login" as any);
    } catch {
      Alert.alert(
        "Thông báo",
        "Không thể đăng xuất. Vui lòng thử lại."
      );
    }
  };

  // =====================================================
  // HIỂN THỊ MỘT HỒ SƠ
  // =====================================================

  const renderPatientCard = (
    benhNhan: BenhNhan,
    laHoSoCuaToi: boolean
  ) => {
    const isLoading = selectedId === benhNhan.THONGTIN_ID;

    return (
      <View
        key={benhNhan.THONGTIN_ID}
        style={styles.patientCard}
      >
        <Pressable
          style={styles.patientMain}
          onPress={() => handleSelect(benhNhan)}
          disabled={selectedId !== null || saving}
        >
          <View style={styles.avatar}>
            <Ionicons
              name="person"
              size={28}
              color="#1677E8"
            />
          </View>

          <View style={styles.patientInfo}>
            <Text style={styles.patientName}>
              {benhNhan.HOTEN?.trim() ||
                `Hồ sơ bệnh nhân ${benhNhan.THONGTIN_ID}`}
            </Text>

            <Text style={styles.patientId}>
              Mã hồ sơ: {benhNhan.MA_BENHNHAN || "Chưa có mã"}
            </Text>

            {!!benhNhan.MA_DANG_NHAP_NHANH && (
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "800",
                  color: "#15803D",
                  marginTop: 2,
                }}
              >
                Mã vào nhanh 6 số: {benhNhan.MA_DANG_NHAP_NHANH}
              </Text>
            )}

            {!!benhNhan.EMAIL && (
              <Text style={styles.patientEmail}>
                {benhNhan.EMAIL}
              </Text>
            )}

            <Text style={styles.roleTag}>
              {laHoSoCuaToi
                ? "Hồ sơ do bạn sở hữu"
                : "Đã được bệnh nhân duyệt liên kết"}
            </Text>
          </View>

          {isLoading ? (
            <ActivityIndicator color="#1677E8" />
          ) : (
            <Ionicons
              name="chevron-forward-circle"
              size={28}
              color="#1677E8"
            />
          )}
        </Pressable>

        <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
          <Pressable
            style={[styles.getCodeButton, { flex: 1, marginTop: 0 }]}
            onPress={() => handleLayMaDangNhapNhanh(benhNhan.THONGTIN_ID)}
            disabled={selectedId !== null || saving || layMaLoading}
          >
            <Ionicons name="keypad-outline" size={17} color="#15803D" />
            <Text style={[styles.getCodeText, { color: "#15803D" }]}>
              Mã 6 số cho bệnh nhân
            </Text>
          </Pressable>

          {laHoSoCuaToi && (
            <Pressable
              style={[styles.getCodeButton, { flex: 1, marginTop: 0 }]}
              onPress={() => handleLayMa(benhNhan.THONGTIN_ID)}
              disabled={selectedId !== null || saving || layMaLoading}
            >
              <Ionicons name="qr-code-outline" size={17} color="#1677E8" />
              <Text style={styles.getCodeText}>Mã liên kết HC</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  };

  // =====================================================
  // GIAO DIỆN
  // =====================================================

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.logoCircle}>
            <Ionicons
              name="heart"
              size={34}
              color="#FFFFFF"
            />
          </View>

          <Text style={styles.appName}>HAPPYCARE</Text>

          <Text style={styles.title}>
            Quản lý hồ sơ
          </Text>

          <Text style={styles.subtitle}>
            {vaiTro === "BENH_NHAN"
              ? "Quản lý hồ sơ cá nhân và chấp nhận yêu cầu liên kết."
              : "Chọn bệnh nhân đã liên kết để theo dõi việc uống thuốc."}
          </Text>
        </View>

        {/* TÀI KHOẢN */}
        <View style={styles.accountBox}>
          <Ionicons
            name="person-circle-outline"
            size={24}
            color="#1677E8"
          />

          <View style={styles.accountInfo}>
            <Text style={styles.accountLabel}>
              Tài khoản đang đăng nhập
            </Text>

            <Text style={styles.accountPhone}>
              {soDienThoaiHienThi || "Chưa có số điện thoại"}
            </Text>

            <Text style={styles.accountRole}>
              {vaiTro === "BENH_NHAN"
                ? "Tài khoản bệnh nhân"
                : vaiTro === "NGUOI_THAN"
                ? "Tài khoản người thân"
                : "Chưa xác định vai trò"}
            </Text>
          </View>
        </View>

        {/* CHỨC NĂNG THEO VAI TRÒ */}
        <View style={styles.actionContainer}>
          {vaiTro === "BENH_NHAN" && (
            <Pressable
              style={styles.createButton}
              onPress={() => moModal("tao")}
              disabled={selectedId !== null || saving}
            >
              <Ionicons
                name="person-add-outline"
                size={22}
                color="#FFFFFF"
              />
              <Text style={styles.createButtonText}>
                Tạo hồ sơ của tôi
              </Text>
            </Pressable>
          )}

          {vaiTro === "NGUOI_THAN" && (
            <>
              <Pressable
                style={styles.createButton}
                onPress={() => moModal("taobenhnhan")}
                disabled={selectedId !== null || saving}
              >
                <Ionicons
                  name="person-add-outline"
                  size={22}
                  color="#FFFFFF"
                />
                <Text style={styles.createButtonText}>
                  Tạo tài khoản & hồ sơ cho Bệnh nhân
                </Text>
              </Pressable>

              <Pressable
                style={styles.linkButton}
                onPress={() => moModal("lienket")}
                disabled={selectedId !== null || saving}
              >
                <Ionicons
                  name="link-outline"
                  size={22}
                  color="#1677E8"
                />
                <Text style={styles.linkButtonText}>
                  Liên kết bằng mã bệnh nhân có sẵn (HC-...)
                </Text>
              </Pressable>
            </>
          )}

          <Pressable
            style={styles.refreshButton}
            onPress={handleRefresh}
            disabled={refreshing || saving}
          >
            {refreshing ? (
              <ActivityIndicator color="#1677E8" />
            ) : (
              <>
                <Ionicons
                  name="refresh-outline"
                  size={20}
                  color="#1677E8"
                />
                <Text style={styles.refreshButtonText}>
                  Làm mới danh sách hồ sơ
                </Text>
              </>
            )}
          </Pressable>

          <View style={styles.roleInfoBox}>
            <Ionicons
              name="information-circle-outline"
              size={20}
              color="#1677E8"
            />
            <Text style={styles.roleInfoText}>
              {vaiTro === "BENH_NHAN"
                ? "Bạn có thể tạo hồ sơ, chia sẻ mã bệnh nhân và duyệt yêu cầu liên kết từ người thân."
                : "Bạn chỉ có thể xem hồ sơ bệnh nhân sau khi chủ sở hữu đồng ý liên kết."}
            </Text>
          </View>
        </View>

        {/* =================================================
            HỒ SƠ CỦA BỆNH NHÂN
        ================================================= */}

        {vaiTro === "BENH_NHAN" && (
          <>
            <Text style={styles.sectionTitle}>
              HỒ SƠ CỦA TÔI
            </Text>

            {danhSachHoSoCuaToi.length > 0 ? (
              danhSachHoSoCuaToi.map((benhNhan) =>
                renderPatientCard(benhNhan, true)
              )
            ) : (
              <View style={styles.emptyBox}>
                <Ionicons
                  name="folder-open-outline"
                  size={48}
                  color="#8A9BB0"
                />

                <Text style={styles.emptyTitle}>
                  Bạn chưa có hồ sơ cá nhân
                </Text>

                <Text style={styles.emptyText}>
                  Nhấn &quot;Tạo hồ sơ của tôi&quot; để bắt đầu sử dụng HappyCare.
                </Text>
              </View>
            )}
          </>
        )}

        {/* =================================================
            HỒ SƠ NGƯỜI THÂN ĐƯỢC LIÊN KẾT
        ================================================= */}

        {vaiTro === "NGUOI_THAN" && (
          <>
            <Text style={styles.sectionTitle}>
              BỆNH NHÂN TÔI ĐANG CHĂM SÓC
            </Text>

            {danhSachBenhNhanLienKet.length > 0 ? (
              danhSachBenhNhanLienKet.map((benhNhan) =>
                renderPatientCard(benhNhan, false)
              )
            ) : (
              <View style={styles.emptyBox}>
                <Ionicons
                  name="people-outline"
                  size={48}
                  color="#8A9BB0"
                />

                <Text style={styles.emptyTitle}>
                  Chưa có bệnh nhân được liên kết
                </Text>

                <Text style={styles.emptyText}>
                  Nhập mã bệnh nhân để gửi yêu cầu liên kết.
                  Sau khi bệnh nhân duyệt, hồ sơ sẽ xuất hiện tại đây.
                </Text>
              </View>
            )}
          </>
        )}

        {/* =================================================
            YÊU CẦU LIÊN KẾT - CHỈ BỆNH NHÂN
        ================================================= */}

        {vaiTro === "BENH_NHAN" &&
          danhSachHoSoCuaToi.length > 0 && (
            <View style={styles.requestSection}>
              <View style={styles.requestHeader}>
                <Text style={styles.sectionTitle}>
                  YÊU CẦU LIÊN KẾT
                </Text>

                <Pressable
                  onPress={taiDanhSachYeuCau}
                  disabled={loadingYeuCau}
                  style={styles.smallRefreshButton}
                >
                  {loadingYeuCau ? (
                    <ActivityIndicator
                      size="small"
                      color="#1677E8"
                    />
                  ) : (
                    <Ionicons
                      name="refresh"
                      size={19}
                      color="#1677E8"
                    />
                  )}
                </Pressable>
              </View>

              {danhSachYeuCau.some(
                (nhom) => nhom.yeuCaus.length > 0
              ) ? (
                danhSachYeuCau.map((nhom) => {
                  if (nhom.yeuCaus.length === 0) return null;

                  const hoSo = danhSachHoSoCuaToi.find(
                    (item) =>
                      item.THONGTIN_ID === nhom.thongTinId
                  );

                  return (
                    <View
                      key={nhom.thongTinId}
                      style={styles.requestGroup}
                    >
                      <Text style={styles.requestPatientName}>
                        Hồ sơ:{" "}
                        {hoSo?.HOTEN || `#${nhom.thongTinId}`}
                      </Text>

                      {nhom.yeuCaus.map((yeuCau) => (
                        <View
                          key={yeuCau.YEUCAU_ID}
                          style={styles.requestCard}
                        >
                          <View style={styles.requestIcon}>
                            <Ionicons
                              name="person-add-outline"
                              size={23}
                              color="#1677E8"
                            />
                          </View>

                          <View style={styles.requestInfo}>
                            <Text style={styles.requestPhone}>
                              {yeuCau.SODIENTHOAI}
                            </Text>

                            <Text style={styles.requestStatus}>
                              Đang chờ bạn xác nhận liên kết
                            </Text>
                          </View>

                          {requestingId === yeuCau.YEUCAU_ID && (
                            <ActivityIndicator
                              color="#1677E8"
                              style={{ marginBottom: 10 }}
                            />
                          )}

                          <View style={styles.requestActions}>
                            <Pressable
                              style={styles.approveButton}
                              onPress={() =>
                                xuLyYeuCau(
                                  yeuCau.YEUCAU_ID,
                                  "duyet"
                                )
                              }
                              disabled={requestingId !== null}
                            >
                              <Ionicons
                                name="checkmark"
                                size={18}
                                color="#FFFFFF"
                              />
                              <Text style={styles.approveText}>
                                Duyệt
                              </Text>
                            </Pressable>

                            <Pressable
                              style={styles.rejectButton}
                              onPress={() =>
                                xuLyYeuCau(
                                  yeuCau.YEUCAU_ID,
                                  "tu-choi"
                                )
                              }
                              disabled={requestingId !== null}
                            >
                              <Text style={styles.rejectText}>
                                Từ chối
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </View>
                  );
                })
              ) : (
                <View style={styles.noRequestBox}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={35}
                    color="#20A66A"
                  />

                  <Text style={styles.noRequestText}>
                    {loadingYeuCau
                      ? "Đang tải yêu cầu liên kết..."
                      : "Hiện không có yêu cầu liên kết nào đang chờ duyệt."}
                  </Text>
                </View>
              )}
            </View>
          )}

        {!!error && (
          <Text style={styles.error}>
            {error}
          </Text>
        )}

        <View style={styles.noteBox}>
          <Ionicons
            name="information-circle-outline"
            size={20}
            color="#1677E8"
          />

          <Text style={styles.noteText}>
            Người thân có thể theo dõi và quản lý thuốc trong hồ sơ được
            liên kết. Quyền xác nhận uống thuốc thuộc về bệnh nhân.
          </Text>
        </View>

        {/* ĐĂNG XUẤT */}
        <Pressable
          style={styles.logoutButton}
          onPress={handleLogout}
          disabled={
            selectedId !== null ||
            saving ||
            requestingId !== null
          }
        >
          <Ionicons
            name="log-out-outline"
            size={20}
            color="#E05252"
          />

          <Text style={styles.logoutText}>
            Đăng xuất
          </Text>
        </Pressable>
      </ScrollView>

      {/* =================================================
          MODAL TẠO HỒ SƠ / LIÊN KẾT
      ================================================= */}

      <Modal
        visible={modalMode !== null}
        transparent
        animationType="fade"
        onRequestClose={dongModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Pressable
              style={styles.closeButton}
              onPress={dongModal}
              disabled={saving}
            >
              <Ionicons
                name="close"
                size={24}
                color="#718096"
              />
            </Pressable>

            {modalMode === "tao" && vaiTro === "BENH_NHAN" && (
              <>
                <View style={styles.modalIcon}>
                  <Ionicons
                    name="person-add-outline"
                    size={30}
                    color="#1677E8"
                  />
                </View>

                <Text style={styles.modalTitle}>
                  Tạo hồ sơ của tôi
                </Text>

                <Text style={styles.modalSubtitle}>
                  Nhập thông tin cơ bản để tạo hồ sơ quản lý thuốc.
                </Text>

                <Text style={styles.inputLabel}>
                  Họ và tên *
                </Text>

                <TextInput
                  style={styles.textInput}
                  placeholder="Ví dụ: Nguyễn Thị Hoa"
                  placeholderTextColor="#A0AEC0"
                  value={hoTen}
                  onChangeText={setHoTen}
                  editable={!saving}
                  maxLength={100}
                />

                <Text style={styles.inputLabel}>
                  Email (không bắt buộc)
                </Text>

                <TextInput
                  style={styles.textInput}
                  placeholder="Nhập email nếu có"
                  placeholderTextColor="#A0AEC0"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  editable={!saving}
                />
              </>
            )}

            {modalMode === "taobenhnhan" && vaiTro === "NGUOI_THAN" && (
              <>
                <View style={styles.modalIcon}>
                  <Ionicons
                    name="person-add-outline"
                    size={30}
                    color="#1677E8"
                  />
                </View>

                <Text style={styles.modalTitle}>
                  Tạo tài khoản cho Bệnh nhân
                </Text>

                <Text style={styles.modalSubtitle}>
                  Dành cho ông bà, bố mẹ lớn tuổi: bạn tạo sẵn hồ sơ tại đây và nhận mã 6 số để đăng nhập giúp người bệnh.
                </Text>

                <Text style={styles.inputLabel}>
                  Họ và tên bệnh nhân *
                </Text>

                <TextInput
                  style={styles.textInput}
                  placeholder="Ví dụ: Bà Nguyễn Thị Hoa"
                  placeholderTextColor="#A0AEC0"
                  value={hoTen}
                  onChangeText={setHoTen}
                  editable={!saving}
                  maxLength={100}
                />

                <Text style={styles.inputLabel}>
                  Số điện thoại của bệnh nhân *
                </Text>

                <TextInput
                  style={styles.textInput}
                  placeholder="Nhập 10 chữ số (ví dụ: 0912345678)"
                  placeholderTextColor="#A0AEC0"
                  value={soDienThoaiBN}
                  onChangeText={(t) =>
                    setSoDienThoaiBN(t.replace(/\D/g, "").slice(0, 10))
                  }
                  keyboardType="number-pad"
                  maxLength={10}
                  editable={!saving}
                />

                <Text style={styles.inputLabel}>
                  Email Gmail (không bắt buộc)
                </Text>

                <TextInput
                  style={styles.textInput}
                  placeholder="example@gmail.com"
                  placeholderTextColor="#A0AEC0"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  editable={!saving}
                />
              </>
            )}

            {modalMode === "lienket" && vaiTro === "NGUOI_THAN" && (
              <>
                <View style={styles.modalIcon}>
                  <Ionicons
                    name="link-outline"
                    size={30}
                    color="#1677E8"
                  />
                </View>

                <Text style={styles.modalTitle}>
                  Gửi yêu cầu liên kết
                </Text>

                <Text style={styles.modalSubtitle}>
                  Nhập mã bệnh nhân do chủ sở hữu hồ sơ cung cấp.
                </Text>

                <Text style={styles.inputLabel}>
                  Mã bệnh nhân
                </Text>

                <TextInput
                  style={[styles.textInput, styles.codeInput]}
                  placeholder="HC-7A3B9C2D"
                  placeholderTextColor="#A0AEC0"
                  value={maBenhNhan}
                  onChangeText={(value) =>
                    setMaBenhNhan(
                      value
                        .toUpperCase()
                        .replace(/[^A-Z0-9-]/g, "")
                        .slice(0, 11)
                    )
                  }
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={11}
                  editable={!saving}
                />

                <Text style={styles.codeHint}>
                  Định dạng: HC- và 8 ký tự chữ hoặc số A-F
                </Text>
              </>
            )}

            {!!modalError && (
              <Text style={styles.modalError}>
                {modalError}
              </Text>
            )}

            <Pressable
              style={[
                styles.submitButton,
                saving && styles.disabledButton,
              ]}
              onPress={
                modalMode === "tao"
                  ? handleTaoHoSo
                  : modalMode === "taobenhnhan"
                  ? handleNguoiThanTaoBenhNhan
                  : handleLienKet
              }
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitButtonText}>
                  {modalMode === "tao"
                    ? "Tạo hồ sơ"
                    : modalMode === "taobenhnhan"
                    ? "Tạo tài khoản & lấy mã 6 số"
                    : "Gửi yêu cầu liên kết"}
                </Text>
              )}
            </Pressable>

            <Pressable
              style={styles.cancelButton}
              onPress={dongModal}
              disabled={saving}
            >
              <Text style={styles.cancelButtonText}>
                Hủy
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F8FF",
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 35,
  },
  header: {
    alignItems: "center",
    marginBottom: 28,
  },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#1677E8",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  appName: {
    fontSize: 23,
    fontWeight: "900",
    color: "#1677E8",
    letterSpacing: 2,
  },
  title: {
    fontSize: 23,
    fontWeight: "800",
    color: "#172B4D",
    marginTop: 24,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: "#718096",
    textAlign: "center",
    lineHeight: 21,
    marginTop: 8,
  },
  accountBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E8F2FF",
    borderRadius: 15,
    padding: 15,
    marginBottom: 22,
  },
  accountInfo: {
    marginLeft: 12,
  },
  accountLabel: {
    color: "#718096",
    fontSize: 12,
  },
  accountPhone: {
    color: "#172B4D",
    fontSize: 16,
    fontWeight: "700",
    marginTop: 3,
  },
  accountRole: {
    color: "#1677E8",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },
  actionContainer: {
    gap: 11,
    marginBottom: 25,
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1677E8",
    borderRadius: 14,
    padding: 15,
    gap: 9,
  },
  createButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  linkButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    gap: 9,
    borderWidth: 1,
    borderColor: "#1677E8",
  },
  linkButtonText: {
    color: "#1677E8",
    fontSize: 15,
    fontWeight: "800",
  },
  refreshButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 13,
    padding: 13,
    borderWidth: 1,
    borderColor: "#DCE8F8",
    gap: 8,
  },
  refreshButtonText: {
    color: "#1677E8",
    fontSize: 14,
    fontWeight: "700",
  },
  roleInfoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#E8F2FF",
    borderRadius: 13,
    padding: 13,
  },
  roleInfoText: {
    flex: 1,
    color: "#45617F",
    fontSize: 12,
    lineHeight: 19,
    marginLeft: 9,
  },
  sectionTitle: {
    color: "#718096",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 12,
  },
  patientCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 17,
    padding: 14,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#E5EDF8",
  },
  patientMain: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: "#E8F2FF",
    alignItems: "center",
    justifyContent: "center",
  },
  patientInfo: {
    flex: 1,
    marginLeft: 13,
  },
  patientName: {
    color: "#172B4D",
    fontSize: 16,
    fontWeight: "800",
  },
  patientId: {
    color: "#718096",
    fontSize: 12,
    marginTop: 5,
  },
  patientEmail: {
    color: "#718096",
    fontSize: 12,
    marginTop: 3,
  },
  roleTag: {
    color: "#1677E8",
    fontSize: 11,
    fontWeight: "700",
    marginTop: 6,
  },
  getCodeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderTopWidth: 1,
    borderTopColor: "#EDF2F7",
    paddingTop: 12,
    marginTop: 13,
  },
  getCodeText: {
    color: "#1677E8",
    fontSize: 13,
    fontWeight: "800",
  },
  emptyBox: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 17,
    padding: 25,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#172B4D",
    marginTop: 12,
    textAlign: "center",
  },
  emptyText: {
    color: "#718096",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 21,
    marginTop: 8,
  },
  requestSection: {
    marginTop: 24,
  },
  requestHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  smallRefreshButton: {
    padding: 7,
  },
  requestGroup: {
    marginBottom: 15,
  },
  requestPatientName: {
    color: "#172B4D",
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 9,
  },
  requestCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    padding: 13,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E5EDF8",
  },
  requestIcon: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: "#E8F2FF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 9,
  },
  requestInfo: {
    marginBottom: 12,
  },
  requestPhone: {
    color: "#172B4D",
    fontSize: 15,
    fontWeight: "800",
  },
  requestStatus: {
    color: "#D18A21",
    fontSize: 12,
    marginTop: 5,
  },
  requestActions: {
    flexDirection: "row",
    gap: 9,
  },
  approveButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#20A66A",
    borderRadius: 10,
    padding: 11,
    gap: 5,
  },
  approveText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },
  rejectButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFF0F0",
    borderRadius: 10,
    padding: 11,
  },
  rejectText: {
    color: "#D93030",
    fontSize: 13,
    fontWeight: "800",
  },
  noRequestBox: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 15,
    padding: 20,
  },
  noRequestText: {
    color: "#718096",
    fontSize: 13,
    textAlign: "center",
    marginTop: 9,
    lineHeight: 20,
  },
  error: {
    color: "#D93030",
    fontSize: 13,
    marginTop: 10,
    textAlign: "center",
  },
  noteBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#E8F2FF",
    padding: 14,
    borderRadius: 13,
    marginTop: 20,
  },
  noteText: {
    flex: 1,
    color: "#45617F",
    fontSize: 12,
    lineHeight: 19,
    marginLeft: 9,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 28,
    padding: 12,
    gap: 8,
  },
  logoutText: {
    color: "#E05252",
    fontSize: 14,
    fontWeight: "700",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 22,
  },
  modalBox: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 22,
  },
  closeButton: {
    alignSelf: "flex-end",
    padding: 3,
  },
  modalIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: "#E8F2FF",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 13,
  },
  modalTitle: {
    color: "#172B4D",
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  modalSubtitle: {
    color: "#718096",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 8,
    marginBottom: 20,
  },
  inputLabel: {
    color: "#344563",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 8,
    marginTop: 12,
  },
  textInput: {
    backgroundColor: "#F5F8FC",
    borderWidth: 1,
    borderColor: "#DCE6F2",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: "#172B4D",
    fontSize: 15,
  },
  codeInput: {
    textAlign: "center",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 2,
  },
  codeHint: {
    color: "#718096",
    fontSize: 11,
    marginTop: 7,
  },
  modalError: {
    color: "#D93030",
    fontSize: 13,
    marginTop: 12,
    textAlign: "center",
  },
  submitButton: {
    backgroundColor: "#1677E8",
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    padding: 15,
    marginTop: 22,
    minHeight: 50,
  },
  disabledButton: {
    opacity: 0.65,
  },
  submitButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
  cancelButton: {
    alignItems: "center",
    padding: 13,
    marginTop: 5,
  },
  cancelButtonText: {
    color: "#718096",
    fontSize: 14,
    fontWeight: "700",
  },
});
