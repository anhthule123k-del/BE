import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import axios from "axios";
import {
  useFocusEffect,
  useLocalSearchParams,
  useRouter,
} from "expo-router";

import {
  api,
  capNhatThongTinTaiKhoan,
  layThongTinTaiKhoan,
} from "../services/api";
import { useAuth } from "../services/auth";

const CLOUDINARY_URL =
  "https://api.cloudinary.com/v1_1/yszpdxwd/image/upload";
const UPLOAD_PRESET = "rswv9uqe";
const anhMacDinh = require("../assets/images/anh-dai-dien-facebook-6.jpg");

export default function ChinhSuaThongTin() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { benhNhanDangChon, vaiTro, taiDanhSachBenhNhan } = useAuth();

  const isAccountMode = params.mode === "account";
  const thongTinId = benhNhanDangChon?.THONGTIN_ID;

  const [hoTen, setHoTen] = useState("");
  const [email, setEmail] = useState("");
  const [anhDaiDienUrl, setAnhDaiDienUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const taiDuLieu = useCallback(async () => {
    try {
      setLoading(true);

      if (isAccountMode) {
        const result = await layThongTinTaiKhoan();
        const userData = result?.data?.user ?? result?.data;
        if (userData) {
          setHoTen(userData.HOTEN || "");
          setEmail(userData.EMAIL || "");
          setAnhDaiDienUrl(userData.ANHDAIDIEN_URL || "");
        }
      } else if (thongTinId) {
        const result = await api(`/thong-tin/${thongTinId}`);
        const benhNhan = result?.data?.benhNhan ?? result?.data;
        if (benhNhan) {
          setHoTen(benhNhan.HOTEN || "");
          setEmail(benhNhan.EMAIL || "");
          setAnhDaiDienUrl(benhNhan.ANHDAIDIEN_URL || "");
        }
      }
    } catch (error: any) {
      Alert.alert(
        "Lỗi",
        error?.message || "Không thể tải thông tin hiện tại."
      );
    } finally {
      setLoading(false);
    }
  }, [isAccountMode, thongTinId]);

  useFocusEffect(
    useCallback(() => {
      taiDuLieu();
    }, [taiDuLieu])
  );

  const chonAnhDaiDien = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.[0]?.uri) {
        return;
      }

      setUploading(true);

      const formData = new FormData();
      if (Platform.OS === "web") {
        const fileRes = await fetch(result.assets[0].uri);
        const blob = await fileRes.blob();
        formData.append("file", blob, "avatar.jpg");
      } else {
        formData.append("file", {
          uri: result.assets[0].uri,
          type: result.assets[0].mimeType || "image/jpeg",
          name: "avatar.jpg",
        } as any);
      }
      formData.append("upload_preset", UPLOAD_PRESET);

      const cloudRes = await axios.post(CLOUDINARY_URL, formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      if (cloudRes?.data?.secure_url) {
        setAnhDaiDienUrl(cloudRes.data.secure_url);
      }
    } catch (error: any) {
      Alert.alert(
        "Lỗi tải ảnh",
        error?.message || "Không thể tải ảnh đại diện lên."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    const cleanName = hoTen.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      Alert.alert("Thiếu thông tin", "Vui lòng nhập họ và tên.");
      return;
    }

    if (!isAccountMode) {
      if (vaiTro !== "BENH_NHAN") {
        Alert.alert(
          "Không có quyền",
          "Chỉ chủ sở hữu hồ sơ bệnh nhân mới được chỉnh sửa."
        );
        return;
      }

      if (!thongTinId) {
        Alert.alert("Thông báo", "Chưa chọn hồ sơ bệnh nhân.");
        return;
      }

      if (cleanEmail && !/^[A-Z0-9._%+-]+@gmail\.com$/i.test(cleanEmail)) {
        Alert.alert(
          "Email không hợp lệ",
          "Email hồ sơ bệnh nhân phải là địa chỉ @gmail.com."
        );
        return;
      }
    } else if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      Alert.alert("Email không hợp lệ", "Vui lòng nhập đúng định dạng email.");
      return;
    }

    try {
      setSaving(true);

      if (isAccountMode) {
        await capNhatThongTinTaiKhoan({
          hoTen: cleanName,
          email: cleanEmail || undefined,
          anhDaiDienUrl: anhDaiDienUrl.trim() || undefined,
        });
      } else {
        await api(`/thong-tin/${thongTinId}`, {
          method: "PUT",
          body: JSON.stringify({
            hoTen: cleanName,
            email: cleanEmail || null,
            anhDaiDienUrl: anhDaiDienUrl.trim() || null,
          }),
        });

        await taiDanhSachBenhNhan();
      }

      Alert.alert("Thành công", "Đã cập nhật thông tin thành công.", [
        {
          text: "Đóng",
          onPress: () => router.back(),
        },
      ]);
    } catch (error: any) {
      Alert.alert(
        "Lỗi cập nhật",
        error?.message || "Không thể lưu thông tin. Vui lòng thử lại."
      );
    } finally {
      setSaving(false);
    }
  };

  const avatarSource = anhDaiDienUrl
    ? { uri: anhDaiDienUrl }
    : anhMacDinh;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          disabled={saving}
        >
          <Ionicons name="arrow-back" size={24} color="#183B56" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          {isAccountMode
            ? "Chỉnh sửa tài khoản"
            : "Chỉnh sửa hồ sơ bệnh nhân"}
        </Text>

        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.content}>
          {loading ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color="#168C83" />
              <Text style={styles.loadingText}>Đang tải thông tin...</Text>
            </View>
          ) : (
            <View style={styles.card}>
              <View style={styles.avatarSection}>
                <Image source={avatarSource} style={styles.avatar} />

                <TouchableOpacity
                  style={styles.photoButton}
                  onPress={chonAnhDaiDien}
                  disabled={uploading || saving}
                >
                  {uploading ? (
                    <ActivityIndicator size="small" color="#168C83" />
                  ) : (
                    <>
                      <Ionicons
                        name="camera-outline"
                        size={18}
                        color="#168C83"
                      />
                      <Text style={styles.photoButtonText}>
                        Đổi ảnh đại diện
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Họ và tên *</Text>
              <TextInput
                style={styles.input}
                value={hoTen}
                onChangeText={setHoTen}
                placeholder="Nhập họ và tên"
                placeholderTextColor="#94A3B8"
                maxLength={100}
                editable={!saving}
              />

              <Text style={styles.label}>
                {isAccountMode
                  ? "Email (không bắt buộc)"
                  : "Email Gmail (không bắt buộc)"}
              </Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder={
                  isAccountMode ? "example@email.com" : "example@gmail.com"
                }
                placeholderTextColor="#94A3B8"
                keyboardType="email-address"
                autoCapitalize="none"
                editable={!saving}
              />

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  (saving || uploading) && styles.disabledButton,
                ]}
                onPress={handleSave}
                disabled={saving || uploading}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={20}
                      color="#FFFFFF"
                    />
                    <Text style={styles.saveButtonText}>Lưu thay đổi</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F3F8F7",
  },
  header: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E6EFEF",
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#183B56",
  },
  content: {
    padding: 20,
    paddingBottom: 36,
  },
  loadingBox: {
    paddingVertical: 60,
    alignItems: "center",
    gap: 12,
  },
  loadingText: {
    color: "#64748B",
    fontSize: 14,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: "#E4F0EE",
  },
  avatarSection: {
    alignItems: "center",
    marginBottom: 20,
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: "#168C83",
    marginBottom: 12,
  },
  photoButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#E6F6F2",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  photoButtonText: {
    color: "#168C83",
    fontSize: 13,
    fontWeight: "700",
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#183B56",
    marginBottom: 8,
    marginTop: 8,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: "#D6E6E3",
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 15,
    color: "#183B56",
    backgroundColor: "#FAFCFC",
    marginBottom: 10,
  },
  saveButton: {
    marginTop: 18,
    height: 52,
    borderRadius: 14,
    backgroundColor: "#168C83",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  disabledButton: {
    opacity: 0.6,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "800",
  },
});
