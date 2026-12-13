
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import * as Clipboard from "expo-clipboard";

import { useAuth } from "../../services/auth";
import {
  api,
  layThongTinTaiKhoan,
} from "../../services/api";

// =====================================================
// KIỂU DỮ LIỆU
// =====================================================

type AccountData = {
  ID: number;
  HOTEN: string | null;
  EMAIL: string | null;
  SODIENTHOAI: string | null;
  ANHDAIDIEN_URL: string | null;
};

// =====================================================
// COMPONENT PROFILE
// =====================================================

export default function Profile() {
  const router = useRouter();

  const {
    user,
    vaiTro,
    benhNhanDangChon,
    signOut,
  } = useAuth();

  const [account, setAccount] =
    useState<AccountData | null>(null);

  const [loadingAccount, setLoadingAccount] =
    useState(false);

  const [refreshing, setRefreshing] = useState(false);

  const [maChiaSe, setMaChiaSe] = useState("");
  const [loadingMa, setLoadingMa] = useState(false);

  const thongTinId = benhNhanDangChon?.THONGTIN_ID;

  const laBenhNhan = vaiTro === "BENH_NHAN";
  const laNguoiThan = vaiTro === "NGUOI_THAN";

  // =====================================================
  // THÔNG TIN TÀI KHOẢN ĐĂNG NHẬP
  // =====================================================

  const tenTaiKhoan =
    account?.HOTEN?.trim() || "Chưa cập nhật họ tên";

  const emailTaiKhoan =
    account?.EMAIL?.trim() || "Chưa cập nhật email";

  const soDienThoaiTaiKhoan =
    account?.SODIENTHOAI ||
    user?.SODIENTHOAI ||
    "Chưa cập nhật";

  const anhTaiKhoan = account?.ANHDAIDIEN_URL;

  // =====================================================
  // TẢI THÔNG TIN TÀI KHOẢN TỪ TAIKHOAN
  // =====================================================

  const taiTaiKhoan = useCallback(async () => {
    try {
      setLoadingAccount(true);

      const result = await layThongTinTaiKhoan();

      console.log(
        "[ACCOUNT] Kết quả tải tài khoản:",
        JSON.stringify(result, null, 2)
      );

      const userData = result?.data?.user ?? result?.data;

      if (result?.success && userData && typeof userData === "object") {
        setAccount(userData);
      } else {
        setAccount(null);
      }
    } catch (error: any) {
      console.log(
        "[ACCOUNT] Lỗi tải tài khoản:",
        error?.message || error
      );
    } finally {
      setLoadingAccount(false);
    }
  }, []);

  // =====================================================
  // TẢI DỮ LIỆU KHI MỞ MÀN HÌNH
  // =====================================================

  useFocusEffect(
    useCallback(() => {
      taiTaiKhoan();
    }, [taiTaiKhoan])
  );

  // =====================================================
  // LÀM MỚI
  // =====================================================

  const lamMoi = async () => {
    setRefreshing(true);

    try {
      await taiTaiKhoan();
    } finally {
      setRefreshing(false);
    }
  };

  // =====================================================
  // CHUYỂN HỒ SƠ BỆNH NHÂN
  // =====================================================

  const handleChangeProfile = () => {
    router.push("/chon-benh-nhan" as any);
  };

  // =====================================================
  // XEM THÔNG TIN CHI TIẾT HỒ SƠ
  // =====================================================

  const handleDetail = () => {
    if (!thongTinId) {
      Alert.alert(
        "Chưa có hồ sơ",
        "Vui lòng tạo hoặc chọn hồ sơ bệnh nhân trước."
      );
      return;
    }

    router.push("/ThongTinChiTiet" as any);
  };

  // =====================================================
  // CHỈNH SỬA HỒ SƠ
  // =====================================================

  const handleEdit = () => {
    if (!laBenhNhan) {
      Alert.alert(
        "Không có quyền",
        "Chỉ chủ sở hữu hồ sơ bệnh nhân mới được chỉnh sửa thông tin."
      );
      return;
    }

    if (!thongTinId) {
      Alert.alert(
        "Chưa có hồ sơ",
        "Vui lòng chọn hồ sơ bệnh nhân trước."
      );
      return;
    }

    router.push("/ChinhSuaThongTin" as any);
  };

  // =====================================================
  // LẤY MÃ CHIA SẺ
  // =====================================================

  const handleLayMaChiaSe = async () => {
    if (!thongTinId) {
      Alert.alert(
        "Chưa có hồ sơ",
        "Bạn cần tạo hoặc chọn hồ sơ bệnh nhân trước."
      );
      return;
    }

    if (!laBenhNhan) {
      Alert.alert(
        "Không có quyền",
        "Chỉ chủ sở hữu hồ sơ bệnh nhân mới được lấy mã chia sẻ."
      );
      return;
    }

    try {
      setLoadingMa(true);

      const result = await api("/nguoi-than/tao-ma", {
        method: "POST",
        body: JSON.stringify({
          thongTinId,
        }),
      });

      const ma =
        result?.data?.maBenhNhan ||
        result?.data?.maChiaSe;

      if (!result?.success || !ma) {
        Alert.alert(
          "Không thành công",
          result?.message || "Không thể tạo mã chia sẻ."
        );
        return;
      }

      setMaChiaSe(ma);

      await Share.share({
        message:
          `Mã chia sẻ hồ sơ HappyCare của tôi là: ${ma}\n\n` +
          "Hãy nhập mã này trong ứng dụng HappyCare để gửi yêu cầu liên kết hồ sơ.",
      });
    } catch (error: any) {
      console.log(
        "[PROFILE] Lỗi lấy mã:",
        error?.message || error
      );

      Alert.alert(
        "Lỗi",
        error?.message ||
          "Không thể lấy mã chia sẻ. Vui lòng thử lại."
      );
    } finally {
      setLoadingMa(false);
    }
  };

  // =====================================================
  // SAO CHÉP MÃ CHIA SẺ
  // =====================================================

  const handleSaoChepMa = async () => {
    const ma =
      maChiaSe ||
      benhNhanDangChon?.MA_BENHNHAN;

    if (!ma) {
      Alert.alert(
        "Chưa có mã chia sẻ",
        "Vui lòng nhấn Chia sẻ mã để lấy mã trước."
      );
      return;
    }

    try {
      await Clipboard.setStringAsync(ma);

      Alert.alert(
        "Đã sao chép",
        "Mã chia sẻ đã được sao chép."
      );
    } catch (error) {
      console.log("Lỗi sao chép mã:", error);

      Alert.alert(
        "Lỗi",
        "Không thể sao chép mã. Vui lòng thử lại."
      );
    }
  };

  // =====================================================
  // ĐĂNG XUẤT
  // =====================================================

  const handleLogout = () => {
    Alert.alert(
      "Đăng xuất",
      "Bạn có chắc chắn muốn đăng xuất khỏi HappyCare?",
      [
        {
          text: "Hủy",
          style: "cancel",
        },
        {
          text: "Đăng xuất",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut();
              router.replace("/login" as any);
            } catch (error) {
              console.log("Lỗi đăng xuất:", error);

              Alert.alert(
                "Lỗi",
                "Không thể đăng xuất. Vui lòng thử lại."
              );
            }
          },
        },
      ]
    );
  };

  // =====================================================
  // ẢNH ĐẠI DIỆN TÀI KHOẢN
  // =====================================================

  const avatarSource = anhTaiKhoan
    ? { uri: anhTaiKhoan }
    : require("../../assets/images/anh-dai-dien-facebook-6.jpg");

  // =====================================================
  // GIAO DIỆN
  // =====================================================

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={lamMoi}
          colors={["#168C83"]}
        />
      }
    >
      <StatusBar barStyle="light-content" />

      {/* HEADER */}

      <LinearGradient
        colors={["#168C83", "#42B8A7", "#7DD9C7"]}
        style={styles.header}
      >
        <View style={styles.headerTop}>
          <View style={styles.logoIcon}>
            <Ionicons
              name="heart"
              size={22}
              color="#168C83"
            />
          </View>

          <Text style={styles.headerBrand}>
            HAPPYCARE
          </Text>
        </View>

        <View style={styles.avatarWrapper}>
          <Image
            source={avatarSource}
            style={styles.avatar}
          />
        </View>

        {loadingAccount ? (
          <ActivityIndicator
            color="#FFFFFF"
            style={{ marginTop: 10 }}
          />
        ) : (
          <Text style={styles.name}>
            {tenTaiKhoan}
          </Text>
        )}

        {/* VAI TRÒ TÀI KHOẢN */}

        <View style={styles.roleBadge}>
          <Ionicons
            name={laBenhNhan ? "person" : "people"}
            size={15}
            color="#FFFFFF"
          />

          <Text style={styles.roleText}>
            {laBenhNhan
              ? "Bệnh nhân"
              : laNguoiThan
              ? "Người thân"
              : "Chưa chọn vai trò"}
          </Text>
        </View>

        <Text style={styles.headerSubtitle}>
          Chăm sóc và nhắc nhở uống thuốc mỗi ngày
        </Text>
      </LinearGradient>

      {/* NỘI DUNG */}

      <View style={styles.body}>

        {/* THÔNG TIN TÀI KHOẢN */}

        <View style={styles.profileCard}>
          <View style={styles.cardHeading}>
            <View style={styles.headingIcon}>
              <Ionicons
                name="person"
                size={25}
                color="#168C83"
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>
                Thông tin cá nhân
              </Text>

              <Text style={styles.cardSubtitle}>
                Thông tin tài khoản đang đăng nhập
              </Text>
            </View>
          </View>

          {loadingAccount ? (
            <ActivityIndicator color="#168C83" />
          ) : (
            <>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>
                  Họ và tên
                </Text>

                <Text style={styles.infoValue}>
                  {tenTaiKhoan}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>
                  Email
                </Text>

                <Text style={styles.infoValue}>
                  {emailTaiKhoan}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>
                  Số điện thoại đăng nhập
                </Text>

                <Text style={styles.infoValue}>
                  {soDienThoaiTaiKhoan}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>
                  Vai trò
                </Text>

                <Text style={styles.roleValue}>
                  {laBenhNhan
                    ? "Bệnh nhân"
                    : laNguoiThan
                    ? "Người thân"
                    : "Chưa xác định"}
                </Text>
              </View>
            </>
          )}
        </View>

        {/* CHUYỂN HỒ SƠ */}

        <Text style={styles.sectionTitle}>
          Quản lý hồ sơ
        </Text>

        <TouchableOpacity
          style={styles.menuCard}
          activeOpacity={0.75}
          onPress={handleChangeProfile}
        >
          <View
            style={[
              styles.menuIcon,
              { backgroundColor: "#E5F5F1" },
            ]}
          >
            <Ionicons
              name="swap-horizontal"
              size={24}
              color="#168C83"
            />
          </View>

          <View style={styles.menuContent}>
            <Text style={styles.menuTitle}>
              Chuyển hồ sơ bệnh nhân
            </Text>

            <Text style={styles.menuSubtitle}>
              Chọn hồ sơ để xem thuốc và lịch nhắc
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={22}
            color="#94A3B8"
          />
        </TouchableOpacity>

        {/* XEM CHI TIẾT HỒ SƠ */}

        <TouchableOpacity
          style={styles.menuCard}
          activeOpacity={0.75}
          onPress={handleDetail}
        >
          <View
            style={[
              styles.menuIcon,
              { backgroundColor: "#E5F5F1" },
            ]}
          >
            <Ionicons
              name="document-text-outline"
              size={24}
              color="#168C83"
            />
          </View>

          <View style={styles.menuContent}>
            <Text style={styles.menuTitle}>
              Thông tin chi tiết
            </Text>

            <Text style={styles.menuSubtitle}>
              Xem thông tin hồ sơ bệnh nhân đang chọn
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={22}
            color="#94A3B8"
          />
        </TouchableOpacity>

        {/* CHỈNH SỬA HỒ SƠ */}

        {laBenhNhan && benhNhanDangChon && (
          <TouchableOpacity
            style={styles.menuCard}
            activeOpacity={0.75}
            onPress={handleEdit}
          >
            <View
              style={[
                styles.menuIcon,
                { backgroundColor: "#EAF2FF" },
              ]}
            >
              <Ionicons
                name="create-outline"
                size={24}
                color="#3B82F6"
              />
            </View>

            <View style={styles.menuContent}>
              <Text style={styles.menuTitle}>
                Chỉnh sửa hồ sơ bệnh nhân
              </Text>

              <Text style={styles.menuSubtitle}>
                Cập nhật thông tin hồ sơ
              </Text>
            </View>

            <Ionicons
              name="chevron-forward"
              size={22}
              color="#94A3B8"
            />
          </TouchableOpacity>
        )}

        {/* CHIA SẺ MÃ - CHỈ DÀNH CHO BỆNH NHÂN */}

        {laBenhNhan && (
          <>
            <View style={styles.shareCard}>
              <View style={styles.cardHeading}>
                <View style={styles.headingIcon}>
                  <Ionicons
                    name="share-social-outline"
                    size={24}
                    color="#168C83"
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>
                    Chia sẻ hồ sơ
                  </Text>

                  <Text style={styles.cardSubtitle}>
                    Mời người thân liên kết hồ sơ bệnh nhân
                  </Text>
                </View>
              </View>

              <View style={styles.shareCodeBox}>
                <Text style={styles.infoLabel}>
                  Mã chia sẻ (HC-)
                </Text>

                <View style={styles.shareCodeRow}>
                  <Text style={styles.shareCodeValue}>
                    {maChiaSe ||
                      benhNhanDangChon?.MA_BENHNHAN ||
                      "Chưa có mã"}
                  </Text>

                  <TouchableOpacity
                    style={styles.copyIconButton}
                    onPress={handleSaoChepMa}
                  >
                    <Ionicons
                      name="copy-outline"
                      size={21}
                      color="#168C83"
                    />
                  </TouchableOpacity>
                </View>

                {!!(
                  benhNhanDangChon?.MA_DANG_NHAP_NHANH ||
                  user?.MA_DANG_NHAP_NHANH
                ) && (
                  <Text
                    style={{
                      marginTop: 8,
                      fontSize: 13,
                      fontWeight: "800",
                      color: "#15803D",
                    }}
                  >
                    Mã đăng nhập nhanh 6 số:{" "}
                    {benhNhanDangChon?.MA_DANG_NHAP_NHANH ||
                      user?.MA_DANG_NHAP_NHANH}
                  </Text>
                )}
              </View>

              <TouchableOpacity
                style={[
                  styles.shareButton,
                  loadingMa && styles.disabledButton,
                ]}
                onPress={handleLayMaChiaSe}
                disabled={loadingMa}
              >
                {loadingMa ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Ionicons
                    name="share-social-outline"
                    size={19}
                    color="#FFFFFF"
                  />
                )}

                <Text style={styles.shareButtonText}>
                  {loadingMa
                    ? "Đang lấy mã..."
                    : "Chia sẻ mã"}
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {/* TÀI KHOẢN */}

        <Text style={styles.sectionTitle}>
          Tài khoản
        </Text>

        <TouchableOpacity
          style={styles.menuCard}
          activeOpacity={0.75}
          onPress={() =>
            router.push("/ChinhSuaThongTin?mode=account" as any)
          }
        >
          <View
            style={[
              styles.menuIcon,
              { backgroundColor: "#E5F5F1" },
            ]}
          >
            <Ionicons
              name="person-circle-outline"
              size={24}
              color="#168C83"
            />
          </View>

          <View style={styles.menuContent}>
            <Text style={styles.menuTitle}>
              Cập nhật thông tin tài khoản
            </Text>

            <Text style={styles.menuSubtitle}>
              Đổi họ tên, email và ảnh đại diện cá nhân
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={22}
            color="#94A3B8"
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.logoutCard}
          activeOpacity={0.75}
          onPress={handleLogout}
        >
          <View style={styles.logoutIcon}>
            <Ionicons
              name="log-out-outline"
              size={24}
              color="#E5484D"
            />
          </View>

          <View style={styles.menuContent}>
            <Text style={styles.logoutTitle}>
              Đăng xuất
            </Text>

            <Text style={styles.menuSubtitle}>
              Thoát khỏi tài khoản hiện tại
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={22}
            color="#E5484D"
          />
        </TouchableOpacity>

        {/* FOOTER */}

        <View style={styles.footer}>
          <Ionicons
            name="heart"
            size={18}
            color="#168C83"
          />

          <Text style={styles.footerText}>
            HappyCare - Đồng hành cùng bạn
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F8F7",
  },

  scrollContent: {
    flexGrow: 1,
    paddingBottom: 30,
  },

  header: {
    paddingTop: 55,
    paddingBottom: 38,
    paddingHorizontal: 24,
    alignItems: "center",
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },

  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 28,
  },

  logoIcon: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },

  headerBrand: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: 2,
  },

  avatarWrapper: {
    marginBottom: 15,
  },

  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 4,
    borderColor: "#FFFFFF",
  },

  name: {
    fontSize: 24,
    fontWeight: "800",
    color: "#FFFFFF",
    marginTop: 3,
    textAlign: "center",
  },

  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
    backgroundColor: "rgba(255,255,255,0.20)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },

  roleText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },

  headerSubtitle: {
    marginTop: 12,
    fontSize: 13,
    color: "#E7FFFA",
    textAlign: "center",
  },

  body: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },

  profileCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    marginBottom: 28,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
  },

  cardHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 18,
  },

  headingIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "#E5F5F1",
    alignItems: "center",
    justifyContent: "center",
  },

  cardTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#183B56",
  },

  cardSubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 4,
  },

  infoRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F4F3",
  },

  infoLabel: {
    color: "#94A3B8",
    fontSize: 12,
    marginBottom: 5,
  },

  infoValue: {
    color: "#183B56",
    fontSize: 15,
    fontWeight: "600",
  },

  roleValue: {
    color: "#168C83",
    fontSize: 15,
    fontWeight: "700",
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#183B56",
    marginBottom: 14,
    marginLeft: 4,
  },

  menuCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 13,
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 5,
  },

  menuIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  menuContent: {
    flex: 1,
  },

  menuTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#183B56",
  },

  menuSubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    marginTop: 5,
    lineHeight: 18,
  },

  shareCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 18,
    marginTop: 12,
    marginBottom: 28,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
  },

  shareCodeBox: {
    backgroundColor: "#F0FAF7",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#D6EEE7",
  },

  shareCodeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },

  shareCodeValue: {
    color: "#168C83",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 6,
    flex: 1,
  },

  copyIconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#E5F5F1",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 10,
  },

  shareButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#168C83",
    padding: 14,
    borderRadius: 12,
    marginTop: 14,
  },

  shareButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  disabledButton: {
    opacity: 0.6,
  },

  logoutCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 15,
  },

  logoutIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#FFF1F2",
    alignItems: "center",
    justifyContent: "center",
  },

  logoutTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#E5484D",
  },

  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginTop: 20,
  },

  footerText: {
    fontSize: 12,
    color: "#168C83",
    fontWeight: "600",
  },
});
