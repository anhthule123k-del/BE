
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";

import { api } from "../services/api";
import { useAuth, VaiTro } from "../services/auth";

export default function VerifyOTP() {
  const router = useRouter();

  const params = useLocalSearchParams<{
    soDienThoai?: string;
    phone?: string;
    vaiTro?: string;
    devOtp?: string;
    expiresIn?: string;
    resendAfter?: string;
  }>();

  const { signIn } = useAuth();

  const soDienThoai = String(
    params.soDienThoai || params.phone || ""
  ).trim();

  const vaiTroDangKy = String(
    params.vaiTro || ""
  ).trim();

  // =====================================================
  // STATE
  // =====================================================

  const [otp, setOtp] = useState("");

  const [devOtp, setDevOtp] = useState(
    String(params.devOtp || "")
  );

  const [loading, setLoading] = useState(false);
  const [loadingResend, setLoadingResend] = useState(false);

  const [demNguoc, setDemNguoc] = useState(
    Number(params.resendAfter) || 60
  );

  const [thoiGianConLai, setThoiGianConLai] = useState(
    Number(params.expiresIn) || 300
  );

  // =====================================================
  // ĐỊNH DẠNG THỜI GIAN
  // =====================================================

  const dinhDangThoiGian = (seconds: number) => {
    const phut = Math.floor(seconds / 60);
    const giay = seconds % 60;

    return `${String(phut).padStart(2, "0")}:${String(
      giay
    ).padStart(2, "0")}`;
  };

  // =====================================================
  // ĐẾM NGƯỢC GỬI LẠI OTP
  // =====================================================

  useEffect(() => {
    if (demNguoc <= 0) return;

    const timer = setInterval(() => {
      setDemNguoc((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [demNguoc]);

  // =====================================================
  // ĐẾM NGƯỢC HẠN OTP
  // =====================================================

  useEffect(() => {
    if (thoiGianConLai <= 0) return;

    const timer = setInterval(() => {
      setThoiGianConLai((prev) =>
        Math.max(0, prev - 1)
      );
    }, 1000);

    return () => clearInterval(timer);
  }, [thoiGianConLai]);

  // =====================================================
  // KIỂM TRA THÔNG TIN ĐẦU VÀO
  // =====================================================

  useEffect(() => {
    if (!soDienThoai) {
      Alert.alert(
        "Thiếu thông tin",
        "Không tìm thấy số điện thoại. Vui lòng quay lại đăng nhập.",
        [
          {
            text: "Quay lại",
            onPress: () =>
              router.replace("/login" as any),
          },
        ]
      );
    }
  }, [soDienThoai, router]);

  // =====================================================
  // XÁC THỰC OTP
  // =====================================================

  const handleVerify = async () => {
    if (!soDienThoai) {
      Alert.alert(
        "Lỗi",
        "Không tìm thấy số điện thoại."
      );
      return;
    }

    if (!/^\d{6}$/.test(otp)) {
      Alert.alert(
        "Mã OTP không hợp lệ",
        "Vui lòng nhập đủ 6 chữ số."
      );
      return;
    }

    if (thoiGianConLai <= 0) {
      Alert.alert(
        "OTP hết hạn",
        "Mã xác thực đã hết hạn. Vui lòng gửi lại mã mới."
      );
      return;
    }

    try {
      setLoading(true);

      const result = await api(
        "/auth/verify-otp",
        {
          method: "POST",
          body: JSON.stringify({
            soDienThoai,
            otp,
          }),
        }
      );

      console.log(
        "[VERIFY OTP RESULT]",
        JSON.stringify(
          {
            success: result?.success,
            message: result?.message,
            vaiTro: result?.data?.vaiTro,
            user: result?.data?.user,
            totalProfiles:
              result?.data?.benhNhans?.length,
          },
          null,
          2
        )
      );

      if (!result?.success) {
        Alert.alert(
          "Xác thực thất bại",
          result?.message ||
            "Mã OTP không chính xác."
        );
        return;
      }

      const data = result?.data;

      const token = data?.token;
      const user = data?.user;

      const benhNhans = Array.isArray(
        data?.benhNhans
      )
        ? data.benhNhans
        : [];

      const vaiTro = data?.vaiTro as VaiTro;

      if (!token || !user || !vaiTro) {
        Alert.alert(
          "Thiếu dữ liệu",
          "Backend chưa trả về đầy đủ token, tài khoản hoặc vai trò."
        );
        return;
      }

      if (
        vaiTro !== "BENH_NHAN" &&
        vaiTro !== "NGUOI_THAN"
      ) {
        Alert.alert(
          "Vai trò không hợp lệ",
          "Vai trò tài khoản không được Backend xác nhận."
        );
        return;
      }

      await signIn({
        token,
        user,
        benhNhans,
        vaiTro,
      });

      // Điều hướng theo vai trò và danh sách hồ sơ bệnh nhân
      if (data?.canTaoHoSoBenhNhan === true || benhNhans.length !== 1) {
        router.replace("/chon-benh-nhan" as any);
        return;
      }

      router.replace("/(tabs)" as any);
    } catch (error: any) {
      console.log(
        "[VERIFY OTP ERROR]",
        error?.message || error
      );

      Alert.alert(
        "Lỗi xác thực",
        error?.message ||
          "Không thể xác thực OTP. Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // GỬI LẠI OTP
  // =====================================================

  const handleResendOTP = async () => {
    if (
      !soDienThoai ||
      demNguoc > 0 ||
      loadingResend
    ) {
      return;
    }

    try {
      setLoadingResend(true);

      const result = await api(
        "/auth/send-otp",
        {
          method: "POST",
          body: JSON.stringify({
            soDienThoai,
            ...(vaiTroDangKy
              ? { vaiTro: vaiTroDangKy }
              : {}),
          }),
        }
      );

      if (!result?.success) {
        Alert.alert(
          "Không gửi được OTP",
          result?.message ||
            "Vui lòng thử lại sau."
        );
        return;
      }

      const data = result?.data;

      // Nhận mã OTP mới từ Backend (nếu đang bật chế độ demo/console)
      const maMoi = String(data?.devOtp || "");

      setDevOtp(/^\d{6}$/.test(maMoi) ? maMoi : "");
      setOtp("");

      setDemNguoc(
        Number(data?.resendAfter) || 60
      );

      setThoiGianConLai(
        Number(data?.expiresIn) || 300
      );

      Alert.alert(
        "Đã gửi lại OTP",
        /^\d{6}$/.test(maMoi)
          ? `Mã OTP demo của bạn là: ${maMoi}\n\nMã có hiệu lực trong ${Math.ceil(
              (Number(data?.expiresIn) || 300) / 60
            )} phút.`
          : "Mã OTP mới đã được gửi đến số điện thoại của bạn."
      );
    } catch (error: any) {
      console.log(
        "[RESEND OTP ERROR]",
        error?.message || error
      );

      Alert.alert(
        "Lỗi",
        error?.message ||
          "Không thể tạo lại OTP."
      );
    } finally {
      setLoadingResend(false);
    }
  };

  // =====================================================
  // GIAO DIỆN
  // =====================================================

  return (
    <SafeAreaView style={styles.container}>
      <LinearGradient
        colors={[
          "#168C83",
          "#42B8A7",
          "#7DD9C7",
        ]}
        style={styles.background}
      >
        <KeyboardAvoidingView
          style={styles.keyboard}
          behavior={
            Platform.OS === "ios"
              ? "padding"
              : undefined
          }
        >
          <View style={styles.content}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() =>
                router.replace("/login" as any)
              }
              disabled={loading}
            >
              <Ionicons
                name="arrow-back"
                size={23}
                color="#FFFFFF"
              />
            </TouchableOpacity>

            <View style={styles.iconCircle}>
              <Ionicons
                name="shield-checkmark-outline"
                size={42}
                color="#168C83"
              />
            </View>

            <Text style={styles.title}>
              Xác thực OTP
            </Text>

            <Text style={styles.description}>
              Nhập mã xác thực gồm 6 chữ số để đăng nhập HappyCare
            </Text>

            <Text style={styles.phone}>
              {soDienThoai}
            </Text>

            <View style={styles.otpCard}>
              {/* OTP DEMO */}

              <View style={styles.demoBox}>
                <View style={styles.demoHeader}>
                  <Ionicons
                    name="information-circle"
                    size={20}
                    color="#168C83"
                  />

                  <Text style={styles.demoTitle}>
                    MÃ OTP DEMO
                  </Text>
                </View>

                <Text style={styles.demoCode}>
                  {devOtp || "------"}
                </Text>

                <Text style={styles.demoNote}>
                  Mã dùng để thử nghiệm ứng dụng, không gửi SMS thật.
                </Text>
              </View>

              {/* THỜI GIAN */}

              <View style={styles.timeContainer}>
                <View style={styles.timeItem}>
                  <Ionicons
                    name="time-outline"
                    size={18}
                    color="#168C83"
                  />

                  <Text style={styles.timeText}>
                    Hết hạn sau:{" "}
                    <Text style={styles.timeValue}>
                      {dinhDangThoiGian(
                        thoiGianConLai
                      )}
                    </Text>
                  </Text>
                </View>

                {thoiGianConLai <= 0 && (
                  <Text style={styles.expiredText}>
                    OTP đã hết hạn
                  </Text>
                )}
              </View>

              {/* NHẬP OTP */}

              <Text style={styles.label}>
                Nhập mã xác thực
              </Text>

              <TextInput
                style={styles.otpInput}
                value={otp}
                onChangeText={(value) =>
                  setOtp(
                    value
                      .replace(/\D/g, "")
                      .slice(0, 6)
                  )
                }
                keyboardType="number-pad"
                maxLength={6}
                placeholder="000000"
                placeholderTextColor="#B0BEC5"
                textAlign="center"
                autoFocus
                editable={!loading}
              />

              {/* XÁC NHẬN */}

              <TouchableOpacity
                style={[
                  styles.verifyButton,
                  (loading ||
                    thoiGianConLai <= 0) &&
                    styles.disabledButton,
                ]}
                onPress={handleVerify}
                disabled={
                  loading ||
                  thoiGianConLai <= 0
                }
                activeOpacity={0.8}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={21}
                      color="#FFFFFF"
                    />

                    <Text
                      style={styles.verifyButtonText}
                    >
                      Xác nhận
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              {/* GỬI LẠI OTP */}

              <View style={styles.resendContainer}>
                <Text style={styles.resendText}>
                  Chưa nhận được mã?
                </Text>

                <TouchableOpacity
                  onPress={handleResendOTP}
                  disabled={
                    demNguoc > 0 ||
                    loadingResend ||
                    loading
                  }
                >
                  {loadingResend ? (
                    <ActivityIndicator color="#168C83" />
                  ) : (
                    <Text
                      style={[
                        styles.resendButton,
                        demNguoc > 0 &&
                          styles.resendDisabled,
                      ]}
                    >
                      {demNguoc > 0
                        ? `Gửi lại sau ${demNguoc}s`
                        : "Gửi lại OTP"}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.footer}>
              <Ionicons
                name="heart"
                size={17}
                color="#FFFFFF"
              />

              <Text style={styles.footerText}>
                HAPPYCARE - Đồng hành cùng bạn
              </Text>
            </View>
          </View>
        </KeyboardAvoidingView>
      </LinearGradient>
    </SafeAreaView>
  );
}

// =====================================================
// STYLES
// =====================================================

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#168C83",
  },

  background: {
    flex: 1,
  },

  keyboard: {
    flex: 1,
  },

  content: {
    flex: 1,
    paddingHorizontal: 25,
    justifyContent: "center",
    alignItems: "center",
  },

  backButton: {
    position: "absolute",
    top: 20,
    left: 22,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: "center",
    justifyContent: "center",
  },

  iconCircle: {
    width: 86,
    height: 86,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },

  title: {
    color: "#FFFFFF",
    fontSize: 28,
    fontWeight: "800",
  },

  description: {
    color: "#E8FFFA",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
    marginTop: 12,
    paddingHorizontal: 10,
  },

  phone: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "800",
    marginTop: 12,
    letterSpacing: 1,
  },

  otpCard: {
    width: "100%",
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    marginTop: 24,
    elevation: 5,
  },

  demoBox: {
    backgroundColor: "#EAF8F4",
    borderWidth: 1,
    borderColor: "#BCE7DA",
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
  },

  demoHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  demoTitle: {
    color: "#168C83",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
  },

  demoCode: {
    color: "#126E66",
    fontSize: 32,
    fontWeight: "900",
    letterSpacing: 8,
    marginTop: 8,
  },

  demoNote: {
    color: "#64817C",
    fontSize: 11,
    textAlign: "center",
    marginTop: 6,
  },

  timeContainer: {
    alignItems: "center",
    marginVertical: 15,
  },

  timeItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },

  timeText: {
    color: "#64748B",
    fontSize: 13,
  },

  timeValue: {
    color: "#168C83",
    fontWeight: "800",
  },

  expiredText: {
    color: "#DC5656",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 5,
  },

  label: {
    color: "#183B56",
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 12,
  },

  otpInput: {
    height: 62,
    borderWidth: 1.5,
    borderColor: "#CDE9E2",
    borderRadius: 14,
    fontSize: 27,
    fontWeight: "800",
    color: "#168C83",
    letterSpacing: 9,
    backgroundColor: "#F7FCFA",
  },

  verifyButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: "#168C83",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    marginTop: 20,
  },

  verifyButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },

  disabledButton: {
    opacity: 0.5,
  },

  resendContainer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 18,
  },

  resendText: {
    color: "#94A3B8",
    fontSize: 13,
  },

  resendButton: {
    color: "#168C83",
    fontSize: 13,
    fontWeight: "800",
  },

  resendDisabled: {
    color: "#94A3B8",
  },

  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 25,
  },

  footerText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
});
