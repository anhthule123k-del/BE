
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";

import { api } from "../services/api";
import { useAuth } from "../services/auth";

export default function MaBenhNhan() {
  const router = useRouter();
  const { benhNhanDangChon, vaiTro } = useAuth();

  const [maBenhNhan, setMaBenhNhan] = useState(
    benhNhanDangChon?.MA_BENHNHAN || ""
  );
  const [loading, setLoading] = useState(false);

  const thongTinId = benhNhanDangChon?.THONGTIN_ID;

  const taoMa = useCallback(async () => {
    if (vaiTro !== "BENH_NHAN") {
      Alert.alert(
        "Không có quyền",
        "Chỉ bệnh nhân mới được xem mã liên kết."
      );
      return;
    }

    if (!thongTinId) {
      Alert.alert("Thông báo", "Bạn chưa chọn hồ sơ bệnh nhân.");
      return;
    }

    try {
      setLoading(true);

      const result = await api("/nguoi-than/tao-ma", {
        method: "POST",
        body: JSON.stringify({ thongTinId }),
      });

      const ma = result?.data?.maBenhNhan;

      if (!ma) {
        throw new Error("Không nhận được mã bệnh nhân từ máy chủ.");
      }

      setMaBenhNhan(ma);
    } catch (error: any) {
      Alert.alert(
        "Không thể tạo mã",
        error?.message || "Vui lòng thử lại."
      );
    } finally {
      setLoading(false);
    }
  }, [vaiTro, thongTinId]);

  const saoChepMa = async () => {
    if (!maBenhNhan) return;

    try {
      await Clipboard.setStringAsync(maBenhNhan);
      Alert.alert("Thành công", "Đã sao chép mã bệnh nhân.");
    } catch {
      Alert.alert("Lỗi", "Không thể sao chép mã bệnh nhân.");
    }
  };

  useEffect(() => {
    let active = true;

    const load = async () => {
      await Promise.resolve();
      if (active && vaiTro === "BENH_NHAN" && thongTinId) {
        await taoMa();
      }
    };

    load();

    return () => {
      active = false;
    };
  }, [vaiTro, thongTinId, taoMa]);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="#263238" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Mã liên kết bệnh nhân</Text>

        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Ionicons name="people" size={42} color="#168B72" />
        </View>

        <Text style={styles.title}>Mã bệnh nhân của bạn</Text>

        <Text style={styles.description}>
          Gửi mã này cho người thân để họ gửi yêu cầu liên kết và theo dõi
          lịch uống thuốc của bạn sau khi được bạn chấp thuận.
        </Text>

        <View style={styles.codeBox}>
          {loading ? (
            <ActivityIndicator size="large" color="#168B72" />
          ) : (
            <Text style={styles.codeText}>
              {maBenhNhan || "Chưa có mã"}
            </Text>
          )}
        </View>

        <TouchableOpacity
          style={[
            styles.copyButton,
            (!maBenhNhan || loading) && styles.disabledButton,
          ]}
          onPress={saoChepMa}
          disabled={!maBenhNhan || loading}
        >
          <Ionicons name="copy-outline" size={20} color="#FFFFFF" />
          <Text style={styles.copyText}>Sao chép mã</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.refreshButton}
          onPress={taoMa}
          disabled={loading}
        >
          <Ionicons name="refresh" size={18} color="#168B72" />
          <Text style={styles.refreshText}>Tải lại mã</Text>
        </TouchableOpacity>

        <View style={styles.noteBox}>
          <Ionicons
            name="information-circle-outline"
            size={22}
            color="#D18A25"
          />
          <Text style={styles.noteText}>
            Mã liên kết dùng để gửi yêu cầu. Người thân chỉ được xem hồ sơ
            và lịch uống thuốc sau khi bạn chấp thuận.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5FAF8",
  },
  header: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    backgroundColor: "#FFFFFF",
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#263238",
  },
  content: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 55,
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#DDF4EC",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 22,
  },
  title: {
    fontSize: 23,
    fontWeight: "700",
    color: "#263238",
    marginBottom: 12,
  },
  description: {
    fontSize: 14,
    lineHeight: 22,
    color: "#718078",
    textAlign: "center",
    marginBottom: 30,
  },
  codeBox: {
    width: "100%",
    minHeight: 82,
    borderWidth: 1.5,
    borderColor: "#B7E3D5",
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  codeText: {
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: 3,
    color: "#168B72",
  },
  copyButton: {
    width: "100%",
    height: 52,
    borderRadius: 13,
    backgroundColor: "#168B72",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  disabledButton: {
    opacity: 0.45,
  },
  copyText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  refreshButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    padding: 15,
  },
  refreshText: {
    color: "#168B72",
    fontSize: 14,
    fontWeight: "600",
  },
  noteBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 15,
    backgroundColor: "#FFF7E8",
    borderRadius: 12,
    marginTop: 20,
  },
  noteText: {
    flex: 1,
    color: "#806536",
    fontSize: 13,
    lineHeight: 20,
  },
});
