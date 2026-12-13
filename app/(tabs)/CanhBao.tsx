import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";

import { api } from "../../services/api";
import { docVanBan } from "../../services/speech";

export type ThongBaoHeThong = {
  ID: number;
  THONGTIN_ID: number | null;
  BAOCAO_ID: number | null;
  LOAI:
    | "LIEN_KET"
    | "QUEN_THUOC"
    | "DAU_HIEU_BAT_THUONG"
    | "KHAN_CAP"
    | "CAP_NHAT_THUOC";
  TIEU_DE: string;
  NOI_DUNG: string;
  MUC_DO: "THONG_TIN" | "CANH_BAO" | "KHAN_CAP";
  DA_DOC: number;
  CREATED_AT: string;
  TEN_BENH_NHAN?: string | null;
  SDT_BENH_NHAN?: string | null;
  TEN_NGUOI_GUI?: string | null;
  SDT_NGUOI_GUI?: string | null;
};

type BoLoc = "TAT_CA" | "KHAN_CAP" | "QUEN_THUOC" | "LIEN_KET";

function dinhDangThoiGian(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export default function CanhBaoScreen() {
  const router = useRouter();

  const [danhSach, setDanhSach] = useState<ThongBaoHeThong[]>([]);
  const [soChuaDoc, setSoChuaDoc] = useState(0);
  const [boLoc, setBoLoc] = useState<BoLoc>("TAT_CA");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const taiThongBao = useCallback(async () => {
    try {
      const res = await api("/canh-bao");
      if (res?.success && res?.data) {
        setDanhSach(
          Array.isArray(res.data.thongBaos) ? res.data.thongBaos : []
        );
        setSoChuaDoc(Number(res.data.soChuaDoc || 0));
      }
    } catch (error: any) {
      Alert.alert(
        "Lỗi",
        error?.message || "Không thể tải danh sách thông báo."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      taiThongBao();
    }, [taiThongBao])
  );

  const danhDauDaDoc = async (item: ThongBaoHeThong) => {
    if (item.DA_DOC === 1) return;
    try {
      await api(`/canh-bao/${item.ID}/da-doc`, { method: "PATCH" });
      setDanhSach((prev) =>
        prev.map((tb) => (tb.ID === item.ID ? { ...tb, DA_DOC: 1 } : tb))
      );
      setSoChuaDoc((prev) => Math.max(0, prev - 1));
    } catch {
      // ignore
    }
  };

  const danhDauDocTatCa = async () => {
    try {
      await api("/canh-bao/doc-tat-ca", { method: "PATCH" });
      setDanhSach((prev) => prev.map((tb) => ({ ...tb, DA_DOC: 1 })));
      setSoChuaDoc(0);
    } catch (error: any) {
      Alert.alert("Lỗi", error?.message || "Không thể cập nhật thông báo.");
    }
  };

  const goiDienThoai = (sdt?: string | null) => {
    if (!sdt) return;
    Linking.openURL(`tel:${sdt}`).catch(() => {
      Alert.alert("Thông báo", `Số điện thoại: ${sdt}`);
    });
  };

  const danhSachLoc = danhSach.filter((item) => {
    if (boLoc === "TAT_CA") return true;
    if (boLoc === "KHAN_CAP") {
      return (
        item.LOAI === "KHAN_CAP" || item.LOAI === "DAU_HIEU_BAT_THUONG"
      );
    }
    if (boLoc === "QUEN_THUOC") return item.LOAI === "QUEN_THUOC";
    if (boLoc === "LIEN_KET") {
      return item.LOAI === "LIEN_KET" || item.LOAI === "CAP_NHAT_THUOC";
    }
    return true;
  });

  const mauTheoLoai = (item: ThongBaoHeThong) => {
    if (item.LOAI === "KHAN_CAP" || item.MUC_DO === "KHAN_CAP") {
      return {
        bg: "#FEF2F2",
        border: "#EF4444",
        badgeBg: "#DC2626",
        icon: "warning" as const,
        iconColor: "#DC2626",
        label:
          item.LOAI === "KHAN_CAP" ? "KHẨN CẤP SOS" : "DẤU HIỆU BẤT THƯỜNG",
      };
    }
    if (item.LOAI === "QUEN_THUOC") {
      return {
        bg: "#FFFBEB",
        border: "#F59E0B",
        badgeBg: "#D97706",
        icon: "alarm" as const,
        iconColor: "#D97706",
        label: "QUÊN UỐNG THUỐC",
      };
    }
    return {
      bg: "#EFF6FF",
      border: "#3B82F6",
      badgeBg: "#2563EB",
      icon: "notifications" as const,
      iconColor: "#2563EB",
      label:
        item.LOAI === "LIEN_KET" ? "THÔNG BÁO LIÊN KẾT" : "CẬP NHẬT THUỐC",
    };
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
        >
          <Ionicons name="arrow-back" size={24} color="#0F172A" />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Cảnh báo & Thông báo</Text>
          <Text style={styles.headerSub}>
            {soChuaDoc > 0
              ? `Có ${soChuaDoc} thông báo chưa đọc`
              : "Đã xem tất cả thông báo"}
          </Text>
        </View>

        {soChuaDoc > 0 && (
          <TouchableOpacity
            style={styles.markAllBtn}
            onPress={danhDauDocTatCa}
          >
            <Text style={styles.markAllText}>Đọc hết</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* BỘ LỌC */}
      <View style={styles.filterBar}>
        {(
          [
            { key: "TAT_CA", label: "Tất cả" },
            { key: "KHAN_CAP", label: "Khẩn cấp" },
            { key: "QUEN_THUOC", label: "Quên thuốc" },
            { key: "LIEN_KET", label: "Liên kết" },
          ] as { key: BoLoc; label: string }[]
        ).map((tab) => {
          const active = boLoc === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setBoLoc(tab.key)}
            >
              <Text
                style={[styles.filterText, active && styles.filterTextActive]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#168C83" />
          <Text style={styles.emptyText}>Đang tải thông báo...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                taiThongBao();
              }}
              colors={["#168C83"]}
            />
          }
        >
          {danhSachLoc.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="shield-checkmark-outline"
                size={46}
                color="#168C83"
              />
              <Text style={styles.emptyTitle}>Chưa có cảnh báo nào</Text>
              <Text style={styles.emptyText}>
                Các thông báo liên kết, nhắc quên uống thuốc và tín hiệu khẩn cấp của bệnh nhân sẽ hiển thị tại đây.
              </Text>
            </View>
          ) : (
            danhSachLoc.map((item) => {
              const theme = mauTheoLoai(item);
              const sdtGoi = item.SDT_BENH_NHAN || item.SDT_NGUOI_GUI;

              return (
                <TouchableOpacity
                  key={item.ID}
                  activeOpacity={0.88}
                  onPress={() => danhDauDaDoc(item)}
                  style={[
                    styles.card,
                    {
                      backgroundColor:
                        item.DA_DOC === 0 ? theme.bg : "#FFFFFF",
                      borderColor:
                        item.DA_DOC === 0 ? theme.border : "#E2E8F0",
                    },
                  ]}
                >
                  <View style={styles.cardTop}>
                    <View
                      style={[
                        styles.typeBadge,
                        { backgroundColor: theme.badgeBg },
                      ]}
                    >
                      <Ionicons
                        name={theme.icon}
                        size={13}
                        color="#FFFFFF"
                      />
                      <Text style={styles.typeBadgeText}>{theme.label}</Text>
                    </View>

                    {item.DA_DOC === 0 && (
                      <View style={styles.unreadDot}>
                        <Text style={styles.unreadText}>MỚI</Text>
                      </View>
                    )}
                  </View>

                  <Text style={styles.cardTitle}>{item.TIEU_DE}</Text>
                  <Text style={styles.cardBody}>{item.NOI_DUNG}</Text>

                  <View style={styles.cardFooter}>
                    <Text style={styles.timeText}>
                      {dinhDangThoiGian(item.CREATED_AT)}
                    </Text>

                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={styles.speakBtn}
                        onPress={() =>
                          docVanBan(`${item.TIEU_DE}. ${item.NOI_DUNG}`)
                        }
                      >
                        <Ionicons
                          name="volume-high"
                          size={16}
                          color="#0E6FD8"
                        />
                        <Text style={styles.speakBtnText}>Nghe</Text>
                      </TouchableOpacity>

                      {!!sdtGoi &&
                        (item.LOAI === "KHAN_CAP" ||
                          item.LOAI === "DAU_HIEU_BAT_THUONG" ||
                          item.LOAI === "QUEN_THUOC") && (
                          <TouchableOpacity
                            style={styles.callBtn}
                            onPress={() => goiDienThoai(sdtGoi)}
                          >
                            <Ionicons name="call" size={15} color="#FFFFFF" />
                            <Text style={styles.callBtnText}>Gọi ngay</Text>
                          </TouchableOpacity>
                        )}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F8F9",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    gap: 10,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "900",
    color: "#0F172A",
  },
  headerSub: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  markAllBtn: {
    backgroundColor: "#E6F6F2",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  markAllText: {
    color: "#168C83",
    fontWeight: "800",
    fontSize: 12,
  },
  filterBar: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: "#FFFFFF",
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#F1F5F9",
  },
  filterChipActive: {
    backgroundColor: "#168C83",
  },
  filterText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  centerBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  listContent: {
    padding: 16,
    paddingBottom: 36,
    gap: 12,
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    gap: 10,
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#0F172A",
  },
  emptyText: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 20,
  },
  card: {
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    gap: 8,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  typeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  typeBadgeText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
  },
  unreadDot: {
    backgroundColor: "#DC2626",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  unreadText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "900",
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#0F172A",
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
    color: "#334155",
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  timeText: {
    fontSize: 12,
    color: "#64748B",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  speakBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  speakBtnText: {
    color: "#0E6FD8",
    fontSize: 12,
    fontWeight: "800",
  },
  callBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#DC2626",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  callBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "800",
  },
});
