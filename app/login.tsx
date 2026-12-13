import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HappyCareLogo } from "../components/happycare-logo";
import { api } from "../services/api";
import { useAuth, type VaiTro } from "../services/auth";
import { docVanBan } from "../services/speech";

const PHONE_REGEX = /^0[35789]\d{8}$/;

type StepMode = "role" | "quick-patient" | "phone-otp";

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();

  const [step, setStep] = useState<StepMode>("role");
  const [selectedRole, setSelectedRole] = useState<VaiTro | null>(null);
  const [phone, setPhone] = useState("");
  const [quickCode, setQuickCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // =====================================================
  // PHÁT ÂM HƯỚNG DẪN ĐĂNG NHẬP
  // =====================================================

  const ngheHuongDan = () => {
    if (step === "quick-patient") {
      docVanBan(
        "Bác hãy nhập 6 chữ số mà người thân đã tạo cho bác vào ô lớn ở giữa màn hình, sau đó bấm nút màu xanh lá Vào ứng dụng ngay."
      );
      return;
    }

    if (step === "phone-otp") {
      docVanBan(
        "Vui lòng nhập số điện thoại gồm 10 chữ số rồi bấm nút Gửi mã xác thực OTP."
      );
      return;
    }

    docVanBan(
      "Chào mừng đến với HappyCare. Nếu bác là người bệnh và đã có mã 6 số từ người thân, bác hãy bấm vào thẻ màu xanh lá Bệnh nhân vào nhanh. Nếu bạn là người thân quản lý thuốc cho gia đình, hãy bấm vào thẻ màu xanh dương Người thân."
    );
  };

  // =====================================================
  // ĐĂNG NHẬP NHANH BẰNG MÃ 6 SỐ CHO BỆNH NHÂN LỚN TUỔI
  // =====================================================

  const handleQuickLogin = async () => {
    if (loading) return;

    const cleanCode = quickCode.replace(/\D/g, "").trim();

    if (!/^\d{6}$/.test(cleanCode)) {
      const msg = "Bác vui lòng nhập đủ 6 chữ số do người thân cung cấp.";
      setError(msg);
      docVanBan(msg);
      return;
    }

    Keyboard.dismiss();
    setError("");
    setLoading(true);

    try {
      const res = await api("/auth/quick-login", {
        method: "POST",
        body: JSON.stringify({ maDangNhap: cleanCode }),
      });

      if (!res?.success || !res?.data?.token) {
        const msg =
          res?.message || "Mã 6 số chưa đúng. Bác hãy kiểm tra lại nhé.";
        setError(msg);
        docVanBan(msg);
        return;
      }

      const { token, user, benhNhans, vaiTro } = res.data;

      await signIn({
        token,
        user,
        benhNhans: Array.isArray(benhNhans) ? benhNhans : [],
        vaiTro: vaiTro || "BENH_NHAN",
      });

      docVanBan("Đăng nhập thành công. Chào mừng bác đến với HappyCare.");

      if (!Array.isArray(benhNhans) || benhNhans.length !== 1) {
        router.replace("/chon-benh-nhan" as any);
      } else {
        router.replace("/(tabs)" as any);
      }
    } catch (e) {
      const msg =
        e instanceof Error
          ? e.message
          : "Không thể đăng nhập. Bác hãy nhờ người thân kiểm tra lại mã.";
      setError(msg);
      docVanBan(msg);
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // GỬI OTP (DÀNH CHO NGƯỜI THÂN HOẶC ĐĂNG NHẬP SĐT)
  // =====================================================

  const sendOtp = async () => {
    if (loading) return;

    if (!selectedRole) {
      setError("Vui lòng chọn vai trò của bạn.");
      return;
    }

    const digits = phone.replace(/\D/g, "");

    if (!PHONE_REGEX.test(digits)) {
      setError(
        "Số điện thoại gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09."
      );
      return;
    }

    Keyboard.dismiss();
    setError("");
    setLoading(true);

    try {
      const res = await api("/auth/send-otp", {
        method: "POST",
        body: JSON.stringify({
          soDienThoai: digits,
          vaiTro: selectedRole,
        }),
      });

      if (!res?.success) {
        setError(
          res?.message || "Không thể gửi OTP. Vui lòng thử lại."
        );
        return;
      }

      router.push({
        pathname: "/verify-otp",
        params: {
          phone: digits,
          vaiTro: selectedRole,
          devOtp: res?.data?.devOtp ? String(res.data.devOtp) : "",
          expiresIn: String(res?.data?.expiresIn ?? 300),
          resendAfter: String(res?.data?.resendAfter ?? 60),
        },
      });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Có lỗi xảy ra. Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // GIAO DIỆN
  // =====================================================

  return (
    <LinearGradient
      colors={["#FFFFFF", "#CFE5FF", "#0E6FD8"]}
      locations={[0, 0.45, 1]}
      style={styles.fill}
    >
      <SafeAreaView style={styles.fill}>
        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <TouchableWithoutFeedback
            onPress={Keyboard.dismiss}
            accessible={false}
          >
            <ScrollView
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* NÚT PHÁT ÂM HƯỚNG DẪN */}
              <View style={styles.topBar}>
                <Pressable
                  style={({ pressed }) => [
                    styles.voiceButton,
                    pressed && styles.pressed,
                  ]}
                  onPress={ngheHuongDan}
                >
                  <Ionicons name="volume-high" size={20} color="#0E6FD8" />
                  <Text style={styles.voiceButtonText}>
                    Nghe hướng dẫn
                  </Text>
                </Pressable>
              </View>

              <View style={styles.brand}>
                <HappyCareLogo size={105} />
                <Text style={styles.title}>HAPPYCARE</Text>
                <Text style={styles.tagline}>
                  ĐỒNG HÀNH CHĂM SÓC THUỐC CHO GIA ĐÌNH
                </Text>
              </View>

              <View style={styles.bottom}>
                {step === "role" && (
                  <>
                    <Text style={styles.heading}>CHỌN CÁCH ĐĂNG NHẬP</Text>
                    <Text style={styles.hint}>
                      Người thân tạo tài khoản và cấp mã 6 số để người bệnh lớn tuổi vào nhanh 1 chạm.
                    </Text>

                    {/* BỆNH NHÂN VÀO NHANH BẰNG MÃ 6 SỐ */}
                    <Pressable
                      style={({ pressed }) => [
                        styles.roleCard,
                        styles.patientHighlightCard,
                        pressed && styles.pressed,
                      ]}
                      onPress={() => {
                        setError("");
                        setSelectedRole("BENH_NHAN");
                        setStep("quick-patient");
                        docVanBan(
                          "Bác hãy nhập mã 6 số do người thân cung cấp rồi bấm nút màu xanh lá để vào ứng dụng."
                        );
                      }}
                    >
                      <View style={styles.greenIcon}>
                        <Ionicons name="keypad" size={30} color="#FFFFFF" />
                      </View>

                      <View style={styles.roleContent}>
                        <Text style={styles.roleTitle}>
                          Bệnh nhân vào nhanh (Mã 6 số)
                        </Text>
                        <Text style={styles.roleDescription}>
                          Dành cho ông bà, bố mẹ: chỉ cần nhập mã 6 số do người thân tạo sẵn.
                        </Text>
                      </View>

                      <Ionicons
                        name="chevron-forward-circle"
                        size={26}
                        color="#15803D"
                      />
                    </Pressable>

                    {/* NGƯỜI THÂN */}
                    <Pressable
                      style={({ pressed }) => [
                        styles.roleCard,
                        pressed && styles.pressed,
                      ]}
                      onPress={() => {
                        setError("");
                        setSelectedRole("NGUOI_THAN");
                        setStep("phone-otp");
                      }}
                    >
                      <View style={styles.blueIcon}>
                        <Ionicons name="people" size={30} color="#FFFFFF" />
                      </View>

                      <View style={styles.roleContent}>
                        <Text style={styles.roleTitle}>
                          Người thân (Quản lý & Tạo hồ sơ)
                        </Text>
                        <Text style={styles.roleDescription}>
                          Tạo tài khoản cho người bệnh, nhập đơn thuốc và nhận cảnh báo quên thuốc / khẩn cấp.
                        </Text>
                      </View>

                      <Ionicons
                        name="chevron-forward-circle"
                        size={26}
                        color="#2563EB"
                      />
                    </Pressable>

                    {/* BỆNH NHÂN ĐĂNG NHẬP BẰNG SĐT */}
                    <Pressable
                      style={styles.altLinkButton}
                      onPress={() => {
                        setError("");
                        setSelectedRole("BENH_NHAN");
                        setStep("phone-otp");
                      }}
                    >
                      <Text style={styles.altLinkText}>
                        Bệnh nhân tự đăng nhập bằng Số điện thoại (OTP) →
                      </Text>
                    </Pressable>
                  </>
                )}

                {step === "quick-patient" && (
                  <View style={styles.quickCard}>
                    <Text style={styles.quickTitle}>
                      NHẬP MÃ 6 SỐ CỦA BÁC
                    </Text>
                    <Text style={styles.quickSubtitle}>
                      Mã 6 chữ số này hiện trong ứng dụng của con cháu / người thân.
                    </Text>

                    <TextInput
                      style={styles.quickCodeInput}
                      value={quickCode}
                      onChangeText={(t) => {
                        setQuickCode(t.replace(/\D/g, "").slice(0, 6));
                        if (error) setError("");
                      }}
                      placeholder="000000"
                      placeholderTextColor="#CBD5E1"
                      keyboardType="number-pad"
                      maxLength={6}
                      textAlign="center"
                      autoFocus
                      editable={!loading}
                    />

                    {!!error && <Text style={styles.errorBox}>{error}</Text>}

                    <Pressable
                      style={({ pressed }) => [
                        styles.quickSubmitBtn,
                        pressed && styles.pressed,
                        loading && styles.disabled,
                      ]}
                      onPress={handleQuickLogin}
                      disabled={loading}
                    >
                      {loading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons
                            name="checkmark-circle"
                            size={24}
                            color="#FFFFFF"
                          />
                          <Text style={styles.quickSubmitText}>
                            VÀO ỨNG DỤNG NGAY
                          </Text>
                        </>
                      )}
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setStep("role");
                        setQuickCode("");
                        setError("");
                      }}
                      disabled={loading}
                    >
                      <Text style={styles.backDark}>← Quay lại màn hình trước</Text>
                    </Pressable>
                  </View>
                )}

                {step === "phone-otp" && (
                  <>
                    <Text style={styles.heading}>
                      {selectedRole === "NGUOI_THAN"
                        ? "ĐĂNG NHẬP NGƯỜI THÂN"
                        : "ĐĂNG NHẬP BỆNH NHÂN"}
                    </Text>

                    <Text style={styles.hint}>
                      {selectedRole === "NGUOI_THAN"
                        ? "Nhập số điện thoại của bạn để quản lý và tạo hồ sơ theo dõi người bệnh."
                        : "Nhập số điện thoại 10 chữ số để nhận mã xác thực OTP."}
                    </Text>

                    <View
                      style={[
                        styles.pill,
                        styles.inputRow,
                        !!error && styles.inputError,
                      ]}
                    >
                      <Ionicons
                        name="call-outline"
                        size={22}
                        color="#1B1B24"
                      />

                      <TextInput
                        style={styles.input}
                        value={phone}
                        onChangeText={(t) => {
                          setPhone(t.replace(/\D/g, ""));
                          if (error) setError("");
                        }}
                        placeholder="Số điện thoại (10 số)"
                        placeholderTextColor="#8A8A96"
                        keyboardType="number-pad"
                        maxLength={10}
                        autoFocus
                        returnKeyType="done"
                        onSubmitEditing={sendOtp}
                        editable={!loading}
                      />
                    </View>

                    {!!error && <Text style={styles.error}>{error}</Text>}

                    <Pressable
                      style={({ pressed }) => [
                        styles.pill,
                        styles.sendButton,
                        pressed && styles.pressed,
                        loading && styles.disabled,
                      ]}
                      onPress={sendOtp}
                      disabled={loading}
                    >
                      {loading ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.sendText}>GỬI MÃ XÁC THỰC OTP</Text>
                      )}
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setStep("role");
                        setPhone("");
                        setError("");
                      }}
                      hitSlop={12}
                      disabled={loading}
                    >
                      <Text style={styles.back}>← Quay lại chọn cách đăng nhập</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </ScrollView>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingBottom: 24,
    justifyContent: "space-between",
  },
  topBar: {
    alignItems: "flex-end",
    paddingTop: 8,
  },
  voiceButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#EEF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  voiceButtonText: {
    color: "#0E6FD8",
    fontWeight: "800",
    fontSize: 13,
  },
  brand: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
  },
  title: {
    marginTop: 12,
    fontSize: 36,
    fontWeight: "900",
    letterSpacing: -0.5,
    color: "#1B1B24",
  },
  tagline: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.5,
    color: "#334155",
  },
  bottom: {
    gap: 12,
    alignItems: "stretch",
  },
  heading: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "900",
    textAlign: "center",
  },
  hint: {
    color: "#F8FAFC",
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    paddingHorizontal: 8,
    marginBottom: 2,
  },
  roleCard: {
    minHeight: 92,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 2,
    borderColor: "transparent",
  },
  patientHighlightCard: {
    borderColor: "#22C55E",
    backgroundColor: "#F0FDF4",
  },
  blueIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
  },
  greenIcon: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: "#16A34A",
    alignItems: "center",
    justifyContent: "center",
  },
  roleContent: {
    flex: 1,
    gap: 4,
  },
  roleTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  roleDescription: {
    fontSize: 12,
    lineHeight: 17,
    color: "#475569",
  },
  altLinkButton: {
    paddingVertical: 8,
    alignItems: "center",
  },
  altLinkText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  quickCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
    gap: 12,
  },
  quickTitle: {
    fontSize: 21,
    fontWeight: "900",
    color: "#14532D",
    textAlign: "center",
  },
  quickSubtitle: {
    fontSize: 14,
    color: "#475569",
    textAlign: "center",
    lineHeight: 20,
  },
  quickCodeInput: {
    height: 70,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: "#16A34A",
    backgroundColor: "#F0FDF4",
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: 10,
    color: "#14532D",
  },
  errorBox: {
    color: "#B91C1C",
    backgroundColor: "#FEF2F2",
    padding: 10,
    borderRadius: 12,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  quickSubmitBtn: {
    height: 58,
    borderRadius: 16,
    backgroundColor: "#16A34A",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  quickSubmitText: {
    color: "#FFFFFF",
    fontSize: 18,
    fontWeight: "900",
  },
  backDark: {
    color: "#475569",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
    paddingVertical: 6,
  },
  pill: {
    height: 56,
    borderRadius: 28,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.65,
  },
  inputRow: {
    flexDirection: "row",
    justifyContent: "flex-start",
    paddingHorizontal: 20,
    gap: 10,
    borderWidth: 2,
    borderColor: "transparent",
  },
  inputError: {
    borderColor: "#FF6B6B",
  },
  input: {
    flex: 1,
    fontSize: 18,
    letterSpacing: 1,
    color: "#1B1B24",
    height: "100%",
  },
  error: {
    color: "#FFFFFF",
    backgroundColor: "rgba(200, 40, 40, 0.82)",
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    fontSize: 13,
    textAlign: "center",
    overflow: "hidden",
  },
  sendButton: {
    backgroundColor: "#0F172A",
  },
  sendText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
  back: {
    color: "#FFFFFF",
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
    paddingVertical: 6,
  },
});
