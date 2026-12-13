import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { useFocusEffect, useRouter } from "expo-router";

import { api } from "../services/api";
import { useAuth } from "../services/auth";

type PatientDetail = {
  THONGTIN_ID: number;
  CHU_SO_HUU_ID?: number | null;
  MA_BENHNHAN?: string | null;
  HOTEN?: string | null;
  EMAIL?: string | null;
  SODIENTHOAI?: string | null;
  ANHDAIDIEN_URL?: string | null;
  CREATED_AT?: string | null;
  UPDATED_AT?: string | null;
};

const anhMacDinh = require("../assets/images/anh-dai-dien-facebook-6.jpg");

function dinhDangNgay(value?: string | null) {
  if (!value) return "Chưa cập nhật";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ThongTinChiTiet() {
  const router = useRouter();
  const { benhNhanDangChon, vaiTro } = useAuth();

  const [detail, setDetail] = useState<PatientDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const thongTinId = benhNhanDangChon?.THONGTIN_ID;
  const laBenhNhan = vaiTro === "BENH_NHAN";

  const taiChiTiet = useCallback(async () => {
    if (!thongTinId) {
      setDetail(null);
      return;
    }

    try {
      setLoading(true);
      const result = await api(`/thong-tin/${thongTinId}`);
      const benhNhan = result?.data?.benhNhan ?? result?.data ?? null;
      setDetail(benhNhan);
    } catch (error: any) {
      Alert.alert(
        "Lỗi",
        error?.message || "Không thể tải thông tin chi tiết hồ sơ."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [thongTinId]);

  useFocusEffect(
    useCallback(() => {
      taiChiTiet();
    }, [taiChiTiet])
  );

  const saoChepMa = async () => {
    const code = detail?.MA_BENHNHAN || benhNhanDangChon?.MA_BENHNHAN;
    if (!code) return;

    try {
      await Clipboard.setStringAsync(code);
      Alert.alert("Đã sao chép", `Đã sao chép mã bệnh nhân ${code}.`);
    } catch {
      Alert.alert("Lỗi", "Không thể sao chép mã bệnh nhân.");
    }
  };

  const avatarSource = detail?.ANHDAIDIEN_URL
    ? { uri: detail.ANHDAIDIEN_URL }
    : anhMacDinh;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="#183B56" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Thông tin chi tiết</Text>

        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              taiChiTiet();
            }}
            colors={["#168C83"]}
          />
        }
      >
        {!thongTinId ? (
          <View style={styles.emptyCard}>
            <Ionicons name="person-outline" size={44} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Chưa chọn hồ sơ bệnh nhân</Text>
            <Text style={styles.emptyText}>
              Vui lòng tạo hoặc chọn một hồ sơ bệnh nhân trước khi xem chi tiết.
            </Text>
            <TouchableOpacity
              style={styles.primaryButton}
              onPress={() => router.replace("/chon-benh-nhan" as any)}
            >
              <Text style={styles.primaryButtonText}>Đi tới quản lý hồ sơ</Text>
            </TouchableOpacity>
          </View>
        ) : loading && !detail ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#168C83" />
            <Text style={styles.loadingText}>Đang tải thông tin hồ sơ...</Text>
          </View>
        ) : (
          <>
            <View style={styles.profileHeaderCard}>
              <Image source={avatarSource} style={styles.avatar} />
              <Text style={styles.patientName}>
                {detail?.HOTEN?.trim() ||
                  benhNhanDangChon?.HOTEN?.trim() ||
                  `Hồ sơ #${thongTinId}`}
              </Text>

              <TouchableOpacity
                style={styles.codeBadge}
                onPress={saoChepMa}
                activeOpacity={0.75}
              >
                <Text style={styles.codeBadgeText}>
                  {detail?.MA_BENHNHAN ||
                    benhNhanDangChon?.MA_BENHNHAN ||
                    "Chưa có mã"}
                </Text>
                <Ionicons name="copy-outline" size={16} color="#168C83" />
              </TouchableOpacity>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Thông tin hồ sơ bệnh nhân</Text>

              <View style={styles.row}>
                <Text style={styles.label}>Họ và tên</Text>
                <Text style={styles.value}>
                  {detail?.HOTEN?.trim() || "Chưa cập nhật"}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Mã bệnh nhân</Text>
                <Text style={styles.value}>
                  {detail?.MA_BENHNHAN || "Chưa có mã"}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Số điện thoại</Text>
                <Text style={styles.value}>
                  {detail?.SODIENTHOAI || "Chưa cập nhật"}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Email</Text>
                <Text style={styles.value}>
                  {detail?.EMAIL || "Chưa cập nhật"}
                </Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Ngày tạo hồ sơ</Text>
                <Text style={styles.value}>
                  {dinhDangNgay(detail?.CREATED_AT)}
                </Text>
              </View>

              <View style={[styles.row, { borderBottomWidth: 0 }]}>
                <Text style={styles.label}>Cập nhật gần nhất</Text>
                <Text style={styles.value}>
                  {dinhDangNgay(detail?.UPDATED_AT)}
                </Text>
              </View>
            </View>

            {laBenhNhan && (
              <TouchableOpacity
                style={styles.primaryButton}
                onPress={() => router.push("/ChinhSuaThongTin" as any)}
              >
                <Ionicons name="create-outline" size={20} color="#FFFFFF" />
                <Text style={styles.primaryButtonText}>
                  Chỉnh sửa hồ sơ bệnh nhân
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </ScrollView>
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
    fontSize: 18,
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
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#183B56",
  },
  emptyText: {
    fontSize: 14,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },
  profileHeaderCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 24,
    alignItems: "center",
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E4F0EE",
  },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 3,
    borderColor: "#168C83",
    marginBottom: 12,
  },
  patientName: {
    fontSize: 22,
    fontWeight: "800",
    color: "#183B56",
    textAlign: "center",
  },
  codeBadge: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#E6F6F2",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  codeBadgeText: {
    color: "#168C83",
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 1,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#E4F0EE",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#183B56",
    marginBottom: 12,
  },
  row: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF4F4",
  },
  label: {
    fontSize: 12,
    color: "#64748B",
    marginBottom: 4,
  },
  value: {
    fontSize: 15,
    fontWeight: "700",
    color: "#183B56",
  },
  primaryButton: {
    backgroundColor: "#168C83",
    height: 52,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "800",
  },
});
