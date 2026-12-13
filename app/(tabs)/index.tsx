import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { Redirect, useFocusEffect, useRouter } from "expo-router";

import { api } from "../../services/api";
import { useAuth } from "../../services/auth";
import { dongBoLichNhacTuServer } from "../../services/notifications";
import {
  docVanBan,
  dungPhatAm,
  layTrangThaiPhatAm,
  luuTrangThaiPhatAm,
} from "../../services/speech";
import type { ThongBaoHeThong } from "./CanhBao";

type BaoCaoHomNay = {
  ID: number;
  THUOC_ID: number | null;
  TENTHUOC: string;
  SOLUONG: number | null;
  LIEUDUNG?: string | null;
  MAUTHUOC?: string | null;
  GIOUONG: string;
  NGAYUONG: string;
  TRANGTHAI: "CHUA_UONG" | "DA_UONG" | "UONG_TRE" | "BO_LO";
};

const LY_DO_KHAN_CAP = [
  "Bác thấy chóng mặt, mệt mỏi hoặc khó chịu trong người",
  "Bác bị đau tức ngực hoặc cảm thấy khó thở",
  "Bác thấy bất thường sau khi uống thuốc",
  "Bác cần con cháu / người thân gọi điện hỗ trợ ngay",
];

function layNgayHomNay() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function HomeScreen() {
  const router = useRouter();
  const { user, vaiTro, benhNhanDangChon } = useAuth();

  const thongTinId = benhNhanDangChon?.THONGTIN_ID;
  const laBenhNhan = vaiTro === "BENH_NHAN";

  const [lichHomNay, setLichHomNay] = useState<BaoCaoHomNay[]>([]);
  const [canhBaos, setCanhBaos] = useState<ThongBaoHeThong[]>([]);
  const [soChuaDoc, setSoChuaDoc] = useState(0);
  const [batAmThanh, setBatAmThanh] = useState(true);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  const [modalSOS, setModalSOS] = useState(false);
  const [sendingSOS, setSendingSOS] = useState(false);
  const [sdtNguoiThanKhanCap, setSdtNguoiThanKhanCap] = useState<
    { hoTen: string; soDienThoai: string }[]
  >([]);

  // Khởi tạo trạng thái âm thanh
  useEffect(() => {
    let active = true;
    layTrangThaiPhatAm().then((val) => {
      if (active) setBatAmThanh(val);
    });
    return () => {
      active = false;
      dungPhatAm();
    };
  }, []);

  const taiDuLieuTrangChu = useCallback(async () => {
    if (!thongTinId) {
      setLoading(false);
      return;
    }

    const today = layNgayHomNay();

    try {
      // 1. Đảm bảo sinh lịch uống thuốc hôm nay
      await api("/bao-cao/tao-theo-ngay", {
        method: "POST",
        body: JSON.stringify({
          thongTinId,
          ngayUong: today,
        }),
      }).catch(() => {});

      // 2. Tải song song lịch hôm nay, danh sách thuốc và cảnh báo
      const [baoCaoRes, thuocRes, canhBaoRes] = await Promise.all([
        api(
          `/bao-cao?thongTinId=${thongTinId}&tuNgay=${today}&denNgay=${today}`
        ),
        api(`/thuoc?thongTinId=${thongTinId}`),
        api("/canh-bao"),
      ]);

      const danhSachBaoCao: BaoCaoHomNay[] = Array.isArray(baoCaoRes?.data)
        ? [...baoCaoRes.data].sort((a, b) =>
            String(a.GIOUONG).localeCompare(String(b.GIOUONG))
          )
        : [];

      setLichHomNay(danhSachBaoCao);

      if (canhBaoRes?.success && canhBaoRes?.data) {
        setCanhBaos(
          Array.isArray(canhBaoRes.data.thongBaos)
            ? canhBaoRes.data.thongBaos
            : []
        );
        setSoChuaDoc(Number(canhBaoRes.data.soChuaDoc || 0));
      }

      // 3. Nếu đang ở máy Bệnh nhân: tự động đồng bộ lịch nhắc chuông cục bộ từ thuốc trên server
      if (laBenhNhan && Array.isArray(thuocRes?.data)) {
        const mapped = thuocRes.data.map((t: any) => ({
          id: String(t.ID),
          tenThuoc: String(t.TENTHUOC || ""),
          lieuDung: String(t.LIEUDUNG || ""),
          soLuong: String(t.SOLUONG || ""),
          gioUong: String(t.GIOUONG || "").slice(0, 5),
        }));
        dongBoLichNhacTuServer(mapped).catch(() => {});
      }
    } catch (err) {
      console.log("Lỗi tải dữ liệu trang chủ:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [thongTinId, laBenhNhan]);

  useFocusEffect(
    useCallback(() => {
      taiDuLieuTrangChu();

      // Tự động làm mới cảnh báo mỗi 15 giây để nhận SOS / quên thuốc theo thời gian thực
      const timer = setInterval(() => {
        taiDuLieuTrangChu();
      }, 15000);

      return () => clearInterval(timer);
    }, [taiDuLieuTrangChu])
  );

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (!benhNhanDangChon) {
    return <Redirect href="/chon-benh-nhan" />;
  }

  const tenBenhNhan =
    benhNhanDangChon.HOTEN?.trim() || "Bác";

  const soDaUong = lichHomNay.filter(
    (x) => x.TRANGTHAI === "DA_UONG" || x.TRANGTHAI === "UONG_TRE"
  ).length;
  const soChuaUong = lichHomNay.filter(
    (x) => x.TRANGTHAI === "CHUA_UONG"
  ).length;

  // =====================================================
  // PHÁT ÂM HƯỚNG DẪN CHO NGƯỜI BỆNH LỚN TUỔI
  // =====================================================

  const toggleAmThanh = async () => {
    const tiepTheo = !batAmThanh;
    setBatAmThanh(tiepTheo);
    await luuTrangThaiPhatAm(tiepTheo);
    if (tiepTheo) {
      docVanBan("Đã bật chế độ giọng nói hướng dẫn.");
    }
  };

  const ngheHuongDanHomNay = () => {
    if (lichHomNay.length === 0) {
      docVanBan(
        `Xin chào ${tenBenhNhan}. Hiện tại chưa có lịch uống thuốc nào hôm nay. Bác có thể nhờ người thân nhập đơn thuốc hoặc bấm nút Thêm thuốc bên dưới.`
      );
      return;
    }

    const chuaUongList = lichHomNay.filter(
      (x) => x.TRANGTHAI === "CHUA_UONG"
    );

    if (chuaUongList.length === 0) {
      docVanBan(
        `Tuyệt vời! Hôm nay ${tenBenhNhan} đã hoàn thành tất cả ${lichHomNay.length} cử thuốc. Nếu thấy mệt hoặc khó chịu, bác hãy bấm nút màu đỏ Khẩn cấp ở cuối màn hình để gọi người thân.`
      );
      return;
    }

    const tiep = chuaUongList[0];
    const gio = String(tiep.GIOUONG || "").slice(0, 5);
    const lieu =
      tiep.LIEUDUNG?.trim() ||
      (tiep.SOLUONG ? `${tiep.SOLUONG} viên` : "theo chỉ định");

    docVanBan(
      `Xin chào ${tenBenhNhan}. Hôm nay bác còn ${chuaUongList.length} cử thuốc chưa uống. Gần nhất là thuốc ${tiep.TENTHUOC}, liều ${lieu}, uống lúc ${gio}. Sau khi uống xong, bác hãy bấm nút lớn màu xanh lá Tôi đã uống thuốc. Nếu bác thấy mệt, hãy bấm nút màu đỏ Báo khẩn cấp cho người thân.`
    );
  };

  // =====================================================
  // BỆNH NHÂN XÁC NHẬN NHANH 1 CHẠM
  // =====================================================

  const xacNhanUongNhanh = async (item: BaoCaoHomNay) => {
    if (confirmingId !== null) return;

    const gio = String(item.GIOUONG || "").slice(0, 5);
    const lieu =
      item.LIEUDUNG?.trim() ||
      (item.SOLUONG ? `${item.SOLUONG} viên` : "đúng liều");

    Alert.alert(
      "Xác nhận uống thuốc",
      `Bác đã uống ${item.TENTHUOC} (${lieu} - lịch ${gio}) chưa?`,
      [
        { text: "Chưa uống", style: "cancel" },
        {
          text: "Chụp ảnh kiểm tra",
          onPress: () => router.push("/(tabs)/DanhSachThuoc" as any),
        },
        {
          text: "Đã uống rồi",
          onPress: async () => {
            try {
              setConfirmingId(item.ID);
              const res = await api(`/bao-cao/${item.ID}/trang-thai`, {
                method: "PATCH",
                body: JSON.stringify({ trangThai: "DA_UONG" }),
              });

              if (batAmThanh) {
                docVanBan(
                  `Đã ghi nhận bác uống thuốc ${item.TENTHUOC} thành công.`
                );
              }

              await taiDuLieuTrangChu();

              Alert.alert(
                "Thành công 💚",
                res?.message || `Đã ghi nhận uống ${item.TENTHUOC}.`
              );
            } catch (err: any) {
              const msg =
                err?.message || "Chưa thể ghi nhận uống thuốc.";
              if (batAmThanh) {
                docVanBan(msg);
              }
              Alert.alert("Thông báo", msg);
            } finally {
              setConfirmingId(null);
            }
          },
        },
      ]
    );
  };

  // =====================================================
  // GỬI TÍN HIỆU KHẨN CẤP SOS CHO NGƯỜI THÂN
  // =====================================================

  const guiTinHieuKhanCap = async (lyDo: string) => {
    if (sendingSOS) return;

    try {
      setSendingSOS(true);
      const res = await api("/canh-bao/khan-cap", {
        method: "POST",
        body: JSON.stringify({
          thongTinId,
          lyDo,
        }),
      });

      const dsNguoiThan = Array.isArray(res?.data?.nguoiThans)
        ? res.data.nguoiThans
        : [];
      setSdtNguoiThanKhanCap(dsNguoiThan);

      const thongDiep =
        res?.message || "Đã gửi cảnh báo khẩn cấp tới người thân!";
      docVanBan(
        `${thongDiep} Bác có thể bấm nút gọi điện trực tiếp trên màn hình.`
      );

      Alert.alert("Đã gửi tín hiệu khẩn cấp 🆘", thongDiep);
    } catch (err: any) {
      const msg =
        err?.message || "Không thể gửi cảnh báo. Bác hãy gọi điện trực tiếp.";
      docVanBan(msg);
      Alert.alert("Lỗi", msg);
    } finally {
      setSendingSOS(false);
    }
  };

  // =====================================================
  // GIAO DIỆN 1: DÀNH CHO NGƯỜI BỆNH LỚN TUỔI (ĐƠN GIẢN, CHỮ TO, PHÁT ÂM)
  // =====================================================

  if (laBenhNhan) {
    return (
      <SafeAreaView style={styles.patientContainer}>
        <ScrollView
          contentContainerStyle={styles.patientScroll}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                taiDuLieuTrangChu();
              }}
              colors={["#15803D"]}
            />
          }
        >
          {/* HEADER CHỮ LỚN */}
          <View style={styles.patientHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.patientGreetLabel}>HAPPYCARE XIN CHÀO</Text>
              <Text style={styles.patientGreetName}>{tenBenhNhan}</Text>
            </View>

            <TouchableOpacity
              style={[
                styles.soundToggle,
                !batAmThanh && styles.soundToggleOff,
              ]}
              onPress={toggleAmThanh}
            >
              <Ionicons
                name={batAmThanh ? "volume-high" : "volume-mute"}
                size={22}
                color={batAmThanh ? "#15803D" : "#64748B"}
              />
              <Text
                style={[
                  styles.soundToggleText,
                  !batAmThanh && { color: "#64748B" },
                ]}
              >
                {batAmThanh ? "Bật âm" : "Tắt âm"}
              </Text>
            </TouchableOpacity>
          </View>

          {/* NÚT NGHE HƯỚNG DẪN TO RÕ */}
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.voiceGuideBanner}
            onPress={ngheHuongDanHomNay}
          >
            <View style={styles.voiceIconCircle}>
              <Ionicons name="volume-high" size={30} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.voiceGuideTitle}>
                BẤM ĐỂ NGHE HƯỚNG DẪN
              </Text>
              <Text style={styles.voiceGuideSub}>
                Đọc to lịch thuốc hôm nay và cách thao tác
              </Text>
            </View>
          </TouchableOpacity>

          {/* DANH SÁCH THUỐC HÔM NAY NGAY TRÊN TRANG CHÍNH */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.patientSectionTitle}>
              💊 Thuốc hôm nay ({soDaUong}/{lichHomNay.length} đã uống)
            </Text>
          </View>

          {loading ? (
            <View style={styles.loadingCard}>
              <ActivityIndicator size="large" color="#15803D" />
              <Text style={styles.loadingText}>Đang tải lịch thuốc...</Text>
            </View>
          ) : lichHomNay.length === 0 ? (
            <View style={styles.emptyPatientCard}>
              <Ionicons name="medkit-outline" size={42} color="#16A34A" />
              <Text style={styles.emptyPatientTitle}>
                Chưa có lịch thuốc hôm nay
              </Text>
              <Text style={styles.emptyPatientSub}>
                Người thân có thể nhập đơn thuốc từ xa cho bác, hoặc bác bấm nút &quot;Thêm / Quét đơn thuốc&quot; bên dưới.
              </Text>
            </View>
          ) : (
            lichHomNay.map((item) => {
              const gio = String(item.GIOUONG || "").slice(0, 5);
              const lieu =
                item.LIEUDUNG?.trim() ||
                (item.SOLUONG ? `${item.SOLUONG} viên` : "Theo đơn");
              const daUong =
                item.TRANGTHAI === "DA_UONG" || item.TRANGTHAI === "UONG_TRE";

              return (
                <View
                  key={item.ID}
                  style={[
                    styles.doseCard,
                    daUong && styles.doseCardDone,
                  ]}
                >
                  <View style={styles.doseTopRow}>
                    <View style={styles.doseTimeBadge}>
                      <Ionicons name="time" size={20} color="#0E6FD8" />
                      <Text style={styles.doseTimeText}>{gio}</Text>
                    </View>

                    <TouchableOpacity
                      style={styles.doseSpeakBtn}
                      onPress={() =>
                        docVanBan(
                          `Thuốc ${item.TENTHUOC}, uống ${lieu} vào lúc ${gio}.${
                            item.MAUTHUOC ? ` Màu thuốc: ${item.MAUTHUOC}.` : ""
                          } ${
                            daUong
                              ? "Bác đã uống cử thuốc này rồi."
                              : "Nếu bác đã uống, hãy bấm nút màu xanh lá bên dưới."
                          }`
                        )
                      }
                    >
                      <Ionicons
                        name="volume-high"
                        size={18}
                        color="#0E6FD8"
                      />
                      <Text style={styles.doseSpeakText}>Nghe đọc</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.doseMedName}>{item.TENTHUOC}</Text>
                  <Text style={styles.doseMeta}>
                    Liều uống: <Text style={styles.doseBold}>{lieu}</Text>
                    {item.MAUTHUOC ? ` • Màu: ${item.MAUTHUOC}` : ""}
                  </Text>

                  {daUong ? (
                    <View style={styles.doneBanner}>
                      <Ionicons
                        name="checkmark-circle"
                        size={24}
                        color="#15803D"
                      />
                      <Text style={styles.doneBannerText}>
                        ĐÃ UỐNG ({item.TRANGTHAI === "UONG_TRE" ? "Uống trễ" : "Đúng giờ"})
                      </Text>
                    </View>
                  ) : (
                    <TouchableOpacity
                      activeOpacity={0.85}
                      style={styles.takeNowButton}
                      onPress={() => xacNhanUongNhanh(item)}
                      disabled={confirmingId === item.ID}
                    >
                      {confirmingId === item.ID ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons
                            name="checkmark-done-circle"
                            size={26}
                            color="#FFFFFF"
                          />
                          <Text style={styles.takeNowText}>
                            TÔI ĐÃ UỐNG THUỐC NÀY
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              );
            })
          )}

          {/* NÚT KHẨN CẤP SOS MÀU ĐỎ RẤT LỚN */}
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.sosBigButton}
            onPress={() => {
              setModalSOS(true);
              if (batAmThanh) {
                docVanBan(
                  "Bác đang mở bảng báo khẩn cấp. Bác hãy chọn tình trạng hiện tại để báo ngay cho người thân."
                );
              }
            }}
          >
            <Ionicons name="warning" size={30} color="#FFFFFF" />
            <View style={{ flex: 1 }}>
              <Text style={styles.sosBigTitle}>
                KHẨN CẤP - BÁO NGƯỜI THÂN
              </Text>
              <Text style={styles.sosBigSub}>
                Bấm khi thấy mệt, chóng mặt hoặc cần hỗ trợ ngay
              </Text>
            </View>
          </TouchableOpacity>

          {/* CÁC CHỨC NĂNG PHỤ CHỮ TO GỌN GÀNG */}
          <View style={styles.patientGrid}>
            <TouchableOpacity
              style={styles.patientGridCard}
              onPress={() => router.push("/(tabs)/DanhSachThuoc" as any)}
            >
              <Ionicons name="medkit" size={28} color="#0E6FD8" />
              <Text style={styles.patientGridLabel}>Tủ thuốc & Ảnh mẫu</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.patientGridCard}
              onPress={() => router.push("/(tabs)/ThemThuoc" as any)}
            >
              <Ionicons name="camera" size={28} color="#16A34A" />
              <Text style={styles.patientGridLabel}>Nhập / Quét đơn thuốc</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.patientGridCard}
              onPress={() => router.push("/(tabs)/ThongBao" as any)}
            >
              <Ionicons name="calendar" size={28} color="#D97706" />
              <Text style={styles.patientGridLabel}>Lịch sử uống thuốc</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.patientGridCard}
              onPress={() => router.push("/(tabs)/Profile" as any)}
            >
              <Ionicons name="person-circle" size={28} color="#7C3AED" />
              <Text style={styles.patientGridLabel}>Hồ sơ & Mã của tôi</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* MODAL CHỌN NHANH LÝ DO KHẨN CẤP CHO NGƯỜI LỚN TUỔI */}
        <Modal
          visible={modalSOS}
          transparent
          animationType="slide"
          onRequestClose={() => setModalSOS(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.sosModalBox}>
              <Text style={styles.sosModalTitle}>
                🆘 BÁO KHẨN CẤP CHO NGƯỜI THÂN
              </Text>
              <Text style={styles.sosModalSub}>
                Bác chạm vào 1 dòng bên dưới để gửi báo động ngay tới điện thoại con cháu / người thân:
              </Text>

              {LY_DO_KHAN_CAP.map((lyDo) => (
                <TouchableOpacity
                  key={lyDo}
                  style={styles.sosOptionBtn}
                  disabled={sendingSOS}
                  onPress={() => guiTinHieuKhanCap(lyDo)}
                >
                  <Ionicons name="alert-circle" size={22} color="#DC2626" />
                  <Text style={styles.sosOptionText}>{lyDo}</Text>
                </TouchableOpacity>
              ))}

              {sendingSOS && (
                <ActivityIndicator
                  size="large"
                  color="#DC2626"
                  style={{ marginVertical: 8 }}
                />
              )}

              {sdtNguoiThanKhanCap.map((nt) => (
                <TouchableOpacity
                  key={nt.soDienThoai}
                  style={styles.directCallBtn}
                  onPress={() =>
                    Linking.openURL(`tel:${nt.soDienThoai}`).catch(() => {})
                  }
                >
                  <Ionicons name="call" size={22} color="#FFFFFF" />
                  <Text style={styles.directCallText}>
                    GỌI NGAY: {nt.hoTen} ({nt.soDienThoai})
                  </Text>
                </TouchableOpacity>
              ))}

              <TouchableOpacity
                style={styles.closeSosBtn}
                onPress={() => setModalSOS(false)}
                disabled={sendingSOS}
              >
                <Text style={styles.closeSosText}>Đóng lại</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  }

  // =====================================================
  // GIAO DIỆN 2: BẢNG ĐIỀU KHIỂN DÀNH CHO NGƯỜI THÂN
  // =====================================================

  const canhBaoKhanMoi = canhBaos.find(
    (x) =>
      x.DA_DOC === 0 &&
      (x.LOAI === "KHAN_CAP" || x.LOAI === "DAU_HIEU_BAT_THUONG")
  );

  return (
    <SafeAreaView style={styles.relativeContainer}>
      <ScrollView
        contentContainerStyle={styles.relativeScroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              taiDuLieuTrangChu();
            }}
            colors={["#0E6FD8"]}
          />
        }
      >
        {/* THẺ BỆNH NHÂN ĐANG THEO DÕI */}
        <View style={styles.trackedPatientCard}>
          <View style={styles.trackedTopRow}>
            <View style={styles.trackedAvatar}>
              <Ionicons name="person" size={26} color="#FFFFFF" />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.trackedEyebrow}>
                BỆNH NHÂN ĐANG THEO DÕI
              </Text>
              <Text style={styles.trackedName}>
                {benhNhanDangChon.HOTEN ||
                  `Hồ sơ #${benhNhanDangChon.THONGTIN_ID}`}
              </Text>
              {!!benhNhanDangChon.SODIENTHOAI && (
                <Text style={styles.trackedPhone}>
                  SĐT: {benhNhanDangChon.SODIENTHOAI}
                </Text>
              )}
            </View>

            <TouchableOpacity
              style={styles.switchPatientBtn}
              onPress={() => router.push("/chon-benh-nhan" as any)}
            >
              <Ionicons name="swap-horizontal" size={18} color="#0E6FD8" />
              <Text style={styles.switchPatientText}>Đổi / Thêm</Text>
            </TouchableOpacity>
          </View>

          {!!benhNhanDangChon.MA_DANG_NHAP_NHANH && (
            <TouchableOpacity
              style={styles.quickPinBanner}
              onPress={async () => {
                await Clipboard.setStringAsync(
                  String(benhNhanDangChon.MA_DANG_NHAP_NHANH)
                ).catch(() => {});
                Alert.alert(
                  "Đã sao chép mã 6 số",
                  `Mã đăng nhập nhanh trên máy bệnh nhân là: ${benhNhanDangChon.MA_DANG_NHAP_NHANH}`
                );
              }}
            >
              <Ionicons name="keypad" size={18} color="#15803D" />
              <Text style={styles.quickPinText}>
                Mã đăng nhập nhanh cho máy bệnh nhân:{" "}
                <Text style={styles.quickPinCode}>
                  {benhNhanDangChon.MA_DANG_NHAP_NHANH}
                </Text>
              </Text>
              <Ionicons name="copy-outline" size={16} color="#15803D" />
            </TouchableOpacity>
          )}
        </View>

        {/* BANNER KHẨN CẤP NẾU CÓ */}
        {!!canhBaoKhanMoi && (
          <View style={styles.urgentBanner}>
            <View style={styles.urgentHeader}>
              <Ionicons name="warning" size={24} color="#FFFFFF" />
              <Text style={styles.urgentTitle}>{canhBaoKhanMoi.TIEU_DE}</Text>
            </View>
            <Text style={styles.urgentBody}>{canhBaoKhanMoi.NOI_DUNG}</Text>
            <View style={styles.urgentActions}>
              {!!(
                canhBaoKhanMoi.SDT_BENH_NHAN || benhNhanDangChon.SODIENTHOAI
              ) && (
                <TouchableOpacity
                  style={styles.urgentCallBtn}
                  onPress={() =>
                    Linking.openURL(
                      `tel:${
                        canhBaoKhanMoi.SDT_BENH_NHAN ||
                        benhNhanDangChon.SODIENTHOAI
                      }`
                    ).catch(() => {})
                  }
                >
                  <Ionicons name="call" size={16} color="#DC2626" />
                  <Text style={styles.urgentCallText}>Gọi bệnh nhân ngay</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.urgentViewBtn}
                onPress={() => router.push("/(tabs)/CanhBao" as any)}
              >
                <Text style={styles.urgentViewText}>Xem cảnh báo →</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* TIẾN ĐỘ UỐNG THUỐC HÔM NAY */}
        <View style={styles.statsRow}>
          <View style={[styles.statBox, { backgroundColor: "#EFF6FF" }]}>
            <Text style={[styles.statNum, { color: "#1D4ED8" }]}>
              {lichHomNay.length}
            </Text>
            <Text style={styles.statLabel}>Tổng cử hôm nay</Text>
          </View>

          <View style={[styles.statBox, { backgroundColor: "#F0FDF4" }]}>
            <Text style={[styles.statNum, { color: "#15803D" }]}>
              {soDaUong}
            </Text>
            <Text style={styles.statLabel}>Đã uống</Text>
          </View>

          <View style={[styles.statBox, { backgroundColor: "#FFFBEB" }]}>
            <Text style={[styles.statNum, { color: "#B45309" }]}>
              {soChuaUong}
            </Text>
            <Text style={styles.statLabel}>Chưa uống</Text>
          </View>
        </View>

        {/* CHỨC NĂNG QUẢN LÝ DÀNH CHO NGƯỜI THÂN */}
        <Text style={styles.relativeSectionTitle}>
          Chức năng chăm sóc & theo dõi
        </Text>

        <TouchableOpacity
          style={[styles.actionCard, styles.primaryActionCard]}
          onPress={() => router.push("/(tabs)/ThemThuoc" as any)}
        >
          <View style={[styles.actionIcon, { backgroundColor: "#16A34A" }]}>
            <Ionicons name="document-text" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>
              Nhập / Quét OCR đơn thuốc cho bệnh nhân
            </Text>
            <Text style={styles.actionSub}>
              Tự động lưu lịch và đồng bộ chuông nhắc sang máy người bệnh
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#16A34A" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push("/(tabs)/CanhBao" as any)}
        >
          <View style={[styles.actionIcon, { backgroundColor: "#DC2626" }]}>
            <Ionicons name="notifications" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>
              Cảnh báo quên thuốc & Khẩn cấp SOS
            </Text>
            <Text style={styles.actionSub}>
              Xem thông báo liên kết, cảnh báo bỏ cử và tín hiệu khẩn cấp
            </Text>
          </View>
          {soChuaDoc > 0 ? (
            <View style={styles.badgePill}>
              <Text style={styles.badgePillText}>{soChuaDoc}</Text>
            </View>
          ) : (
            <Ionicons name="chevron-forward" size={22} color="#94A3B8" />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push("/(tabs)/DanhSachThuoc" as any)}
        >
          <View style={[styles.actionIcon, { backgroundColor: "#0E6FD8" }]}>
            <Ionicons name="medkit" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>Tủ thuốc của bệnh nhân</Text>
            <Text style={styles.actionSub}>
              Xem danh sách thuốc, giờ uống và chụp lưu ảnh mẫu thuốc
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push("/(tabs)/ThongBao" as any)}
        >
          <View style={[styles.actionIcon, { backgroundColor: "#D97706" }]}>
            <Ionicons name="time" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>
              Lịch sử & Ảnh xác nhận uống thuốc
            </Text>
            <Text style={styles.actionSub}>
              Kiểm tra thời điểm uống thực tế và ảnh xác nhận của bệnh nhân
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push("/chon-benh-nhan" as any)}
        >
          <View style={[styles.actionIcon, { backgroundColor: "#0D9488" }]}>
            <Ionicons name="people" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>
              Tạo tài khoản bệnh nhân & Chuyển hồ sơ
            </Text>
            <Text style={styles.actionSub}>
              Tạo hồ sơ mới cho người lớn tuổi, lấy mã 6 số hoặc liên kết thêm
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionCard}
          onPress={() => router.push("/(tabs)/Profile" as any)}
        >
          <View style={[styles.actionIcon, { backgroundColor: "#6366F1" }]}>
            <Ionicons name="person" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.actionTitle}>Tài khoản cá nhân</Text>
            <Text style={styles.actionSub}>
              Cập nhật thông tin cá nhân hoặc đăng xuất
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#94A3B8" />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // ===== PATIENT ELDERLY STYLES =====
  patientContainer: {
    flex: 1,
    backgroundColor: "#F2FBF6",
  },
  patientScroll: {
    padding: 18,
    paddingBottom: 38,
    gap: 14,
  },
  patientHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  patientGreetLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: "#15803D",
    letterSpacing: 0.8,
  },
  patientGreetName: {
    fontSize: 26,
    fontWeight: "900",
    color: "#0F172A",
    marginTop: 2,
  },
  soundToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#DCFCE7",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
  soundToggleOff: {
    backgroundColor: "#E2E8F0",
  },
  soundToggleText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#15803D",
  },
  voiceGuideBanner: {
    backgroundColor: "#0E6FD8",
    borderRadius: 22,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  voiceIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center",
    justifyContent: "center",
  },
  voiceGuideTitle: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
  },
  voiceGuideSub: {
    color: "#DBEAFE",
    fontSize: 14,
    marginTop: 3,
  },
  sectionHeaderRow: {
    marginTop: 4,
  },
  patientSectionTitle: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
  },
  loadingCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    gap: 10,
  },
  loadingText: {
    fontSize: 16,
    color: "#475569",
  },
  emptyPatientCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 24,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  emptyPatientTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#0F172A",
  },
  emptyPatientSub: {
    fontSize: 15,
    lineHeight: 22,
    color: "#475569",
    textAlign: "center",
  },
  doseCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    borderWidth: 2,
    borderColor: "#BFDBFE",
    gap: 10,
  },
  doseCardDone: {
    borderColor: "#86EFAC",
    backgroundColor: "#F0FDF4",
  },
  doseTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  doseTimeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  doseTimeText: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0E6FD8",
  },
  doseSpeakBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  doseSpeakText: {
    color: "#0E6FD8",
    fontSize: 14,
    fontWeight: "800",
  },
  doseMedName: {
    fontSize: 23,
    fontWeight: "900",
    color: "#0F172A",
  },
  doseMeta: {
    fontSize: 16,
    color: "#334155",
  },
  doseBold: {
    fontWeight: "900",
    color: "#0F172A",
  },
  takeNowButton: {
    height: 58,
    borderRadius: 16,
    backgroundColor: "#16A34A",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    marginTop: 4,
  },
  takeNowText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
  },
  doneBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 10,
    backgroundColor: "#DCFCE7",
    borderRadius: 14,
  },
  doneBannerText: {
    fontSize: 16,
    fontWeight: "900",
    color: "#15803D",
  },
  sosBigButton: {
    backgroundColor: "#DC2626",
    borderRadius: 22,
    padding: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginTop: 6,
  },
  sosBigTitle: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "900",
  },
  sosBigSub: {
    color: "#FEE2E2",
    fontSize: 13,
    marginTop: 2,
  },
  patientGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 4,
  },
  patientGridCard: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  patientGridLabel: {
    fontSize: 15,
    fontWeight: "800",
    color: "#1E293B",
    textAlign: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "flex-end",
  },
  sosModalBox: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    gap: 12,
  },
  sosModalTitle: {
    fontSize: 21,
    fontWeight: "900",
    color: "#B91C1C",
    textAlign: "center",
  },
  sosModalSub: {
    fontSize: 15,
    color: "#475569",
    lineHeight: 21,
    textAlign: "center",
  },
  sosOptionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#FEF2F2",
    borderWidth: 1.5,
    borderColor: "#FECACA",
    borderRadius: 16,
    padding: 15,
  },
  sosOptionText: {
    flex: 1,
    fontSize: 16,
    fontWeight: "800",
    color: "#7F1D1D",
  },
  directCallBtn: {
    backgroundColor: "#16A34A",
    borderRadius: 16,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  directCallText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  closeSosBtn: {
    paddingVertical: 12,
    alignItems: "center",
  },
  closeSosText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#64748B",
  },

  // ===== RELATIVE DASHBOARD STYLES =====
  relativeContainer: {
    flex: 1,
    backgroundColor: "#F4F7FB",
  },
  relativeScroll: {
    padding: 18,
    paddingBottom: 36,
    gap: 14,
  },
  trackedPatientCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    gap: 12,
  },
  trackedTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  trackedAvatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "#0E6FD8",
    alignItems: "center",
    justifyContent: "center",
  },
  trackedEyebrow: {
    fontSize: 11,
    fontWeight: "800",
    color: "#0E6FD8",
    letterSpacing: 0.6,
  },
  trackedName: {
    fontSize: 20,
    fontWeight: "900",
    color: "#0F172A",
    marginTop: 2,
  },
  trackedPhone: {
    fontSize: 13,
    color: "#64748B",
    marginTop: 2,
  },
  switchPatientBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  switchPatientText: {
    color: "#0E6FD8",
    fontWeight: "800",
    fontSize: 12,
  },
  quickPinBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F0FDF4",
    borderWidth: 1,
    borderColor: "#BBF7D0",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  quickPinText: {
    flex: 1,
    fontSize: 13,
    color: "#166534",
    fontWeight: "600",
  },
  quickPinCode: {
    fontWeight: "900",
    fontSize: 15,
    letterSpacing: 1,
  },
  urgentBanner: {
    backgroundColor: "#DC2626",
    borderRadius: 20,
    padding: 16,
    gap: 8,
  },
  urgentHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  urgentTitle: {
    flex: 1,
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "900",
  },
  urgentBody: {
    color: "#FEE2E2",
    fontSize: 13,
    lineHeight: 19,
  },
  urgentActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  urgentCallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  urgentCallText: {
    color: "#DC2626",
    fontWeight: "900",
    fontSize: 13,
  },
  urgentViewBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  urgentViewText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 13,
    textDecorationLine: "underline",
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
  },
  statBox: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  statNum: {
    fontSize: 24,
    fontWeight: "900",
  },
  statLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#475569",
    marginTop: 4,
    textAlign: "center",
  },
  relativeSectionTitle: {
    fontSize: 17,
    fontWeight: "900",
    color: "#0F172A",
    marginTop: 4,
  },
  actionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  primaryActionCard: {
    borderColor: "#86EFAC",
    backgroundColor: "#F0FDF4",
  },
  actionIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#0F172A",
  },
  actionSub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 3,
    lineHeight: 17,
  },
  badgePill: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  badgePillText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "900",
  },
});
