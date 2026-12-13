
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";

import { useAuth } from "../../services/auth";
import { api } from "../../services/api";

// =====================================================
// KIỂU DỮ LIỆU
// =====================================================

type LinkRequest = {
  YEUCAU_ID: number;
  TAIKHOAN_ID: number;
  SODIENTHOAI: string;
  THONGTIN_ID: number;
  TRANGTHAI: string;
  NGAY_GUI: string;
  HOTEN: string | null;
  QUANHE: string | null;
  EMAIL: string | null;
  ANHDAIDIEN_URL: string | null;
};

type LinkedRelative = {
  TAIKHOAN_ID: number;
  SODIENTHOAI: string;
  HOTEN: string | null;
  QUANHE: string | null;
  EMAIL: string | null;
  ANHDAIDIEN_URL: string | null;
  NGAY_LIEN_KET: string;
};

// =====================================================
// HÀM HỖ TRỢ
// =====================================================

const anhMacDinh = require("../../assets/images/anh-dai-dien-facebook-6.jpg");

function dinhDangNgay(value?: string | null) {
  if (!value) return "Chưa xác định";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// =====================================================
// MÀN HÌNH NGƯỜI THÂN
// =====================================================

export default function NguoiThan() {
  const { benhNhanDangChon, vaiTro } = useAuth();

  const [yeuCaus, setYeuCaus] = useState<LinkRequest[]>([]);
  const [nguoiThans, setNguoiThans] = useState<LinkedRelative[]>([]);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [loadingRequestId, setLoadingRequestId] = useState<number | null>(
    null
  );

  const [loadingRelativeId, setLoadingRelativeId] = useState<number | null>(
    null
  );

  const thongTinId = benhNhanDangChon?.THONGTIN_ID;
  const laBenhNhan = vaiTro === "BENH_NHAN";

  // =====================================================
  // 1. TẢI YÊU CẦU LIÊN KẾT VÀ DANH SÁCH NGƯỜI THÂN
  // =====================================================

  const taiDanhSachLienKet = useCallback(async () => {
    if (!thongTinId || !laBenhNhan) {
      setYeuCaus([]);
      setNguoiThans([]);
      return;
    }

    try {
      const [requestRes, relativeRes] = await Promise.all([
        api(`/nguoi-than/yeu-cau/${thongTinId}`),
        api(`/nguoi-than/${thongTinId}`),
      ]);

      if (!requestRes?.success) {
        throw new Error(
          requestRes?.message || "Không thể tải yêu cầu liên kết."
        );
      }

      if (!relativeRes?.success) {
        throw new Error(
          relativeRes?.message || "Không thể tải danh sách người thân."
        );
      }

      setYeuCaus(requestRes?.data?.yeuCaus || []);

      setNguoiThans(
        Array.isArray(relativeRes?.data) ? relativeRes.data : []
      );
    } catch (error: any) {
      console.log("Lỗi tải danh sách liên kết:", error?.message);

      setYeuCaus([]);
      setNguoiThans([]);

      Alert.alert(
        "Thông báo",
        error?.message || "Không thể tải dữ liệu liên kết."
      );
    }
  }, [thongTinId, laBenhNhan]);

  // =====================================================
  // 2. TẢI TOÀN BỘ DỮ LIỆU
  // =====================================================

  const taiDuLieu = useCallback(async () => {
    try {
      setLoading(true);
      await taiDanhSachLienKet();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [taiDanhSachLienKet]);

  useFocusEffect(
    useCallback(() => {
      taiDuLieu();
    }, [taiDuLieu])
  );

  const lamMoi = () => {
    setRefreshing(true);
    taiDuLieu();
  };

  // =====================================================
  // 3. ĐỒNG Ý YÊU CẦU LIÊN KẾT
  // =====================================================

  const dongYeuCau = (yeuCau: LinkRequest) => {
    Alert.alert(
      "Xác nhận liên kết",
      `Bạn có chắc chắn muốn đồng ý cho tài khoản ${yeuCau.SODIENTHOAI} liên kết với hồ sơ bệnh nhân này không?`,
      [
        {
          text: "Hủy",
          style: "cancel",
        },
        {
          text: "Đồng ý",
          onPress: async () => {
            try {
              setLoadingRequestId(yeuCau.YEUCAU_ID);

              const res = await api(
                `/nguoi-than/yeu-cau/${yeuCau.YEUCAU_ID}/duyet`,
                {
                  method: "POST",
                }
              );

              if (!res?.success) {
                throw new Error(
                  res?.message || "Không thể duyệt yêu cầu."
                );
              }

              Alert.alert(
                "Thành công",
                res?.message || "Đã chấp nhận yêu cầu liên kết."
              );

              await taiDanhSachLienKet();
            } catch (error: any) {
              Alert.alert(
                "Lỗi",
                error?.message || "Không thể duyệt yêu cầu."
              );
            } finally {
              setLoadingRequestId(null);
            }
          },
        },
      ]
    );
  };

  // =====================================================
  // 4. TỪ CHỐI YÊU CẦU LIÊN KẾT
  // =====================================================

  const tuChoiYeuCau = (yeuCau: LinkRequest) => {
    Alert.alert(
      "Từ chối yêu cầu",
      `Bạn có chắc chắn muốn từ chối yêu cầu từ số điện thoại ${yeuCau.SODIENTHOAI} không?`,
      [
        {
          text: "Không",
          style: "cancel",
        },
        {
          text: "Từ chối",
          style: "destructive",
          onPress: async () => {
            try {
              setLoadingRequestId(yeuCau.YEUCAU_ID);

              const res = await api(
                `/nguoi-than/yeu-cau/${yeuCau.YEUCAU_ID}/tu-choi`,
                {
                  method: "POST",
                }
              );

              if (!res?.success) {
                throw new Error(
                  res?.message || "Không thể từ chối yêu cầu."
                );
              }

              Alert.alert(
                "Đã từ chối",
                res?.message || "Yêu cầu liên kết đã bị từ chối."
              );

              await taiDanhSachLienKet();
            } catch (error: any) {
              Alert.alert(
                "Lỗi",
                error?.message || "Không thể từ chối yêu cầu."
              );
            } finally {
              setLoadingRequestId(null);
            }
          },
        },
      ]
    );
  };

  // =====================================================
  // 5. HỦY LIÊN KẾT NGƯỜI THÂN
  // =====================================================

  const huyLienKet = (relative: LinkedRelative) => {
    if (!thongTinId) {
      Alert.alert("Thông báo", "Không tìm thấy hồ sơ bệnh nhân.");
      return;
    }

    Alert.alert(
      "Hủy liên kết",
      `Bạn có chắc chắn muốn hủy liên kết với ${
        relative.HOTEN || relative.SODIENTHOAI
      } không?\n\nSau khi hủy, tài khoản này sẽ không còn quyền truy cập hồ sơ bệnh nhân.`,
      [
        {
          text: "Không",
          style: "cancel",
        },
        {
          text: "Hủy liên kết",
          style: "destructive",
          onPress: async () => {
            try {
              setLoadingRelativeId(relative.TAIKHOAN_ID);

              const res = await api(
                `/nguoi-than/${thongTinId}/${relative.TAIKHOAN_ID}`,
                {
                  method: "DELETE",
                }
              );

              if (!res?.success) {
                throw new Error(
                  res?.message || "Không thể hủy liên kết."
                );
              }

              Alert.alert(
                "Thành công",
                res?.message || "Đã hủy liên kết người thân."
              );

              await taiDanhSachLienKet();
            } catch (error: any) {
              Alert.alert(
                "Lỗi",
                error?.message || "Không thể hủy liên kết."
              );
            } finally {
              setLoadingRelativeId(null);
            }
          },
        },
      ]
    );
  };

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
            <Ionicons name="heart" size={22} color="#168C83" />
          </View>

          <Text style={styles.headerBrand}>HAPPYCARE</Text>
        </View>

        <Text style={styles.headerTitle}>Quản lý người thân</Text>

        <Text style={styles.headerSubtitle}>
          Chăm sóc và kết nối cùng những người thân yêu
        </Text>
      </LinearGradient>

      <View style={styles.body}>
        {/* KHÔNG PHẢI CHỦ SỞ HỮU HỒ SƠ */}

        {!laBenhNhan ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Ionicons
                name="people-outline"
                size={30}
                color="#94A3B8"
              />
            </View>

            <Text style={styles.emptyTitle}>
              Chức năng dành cho chủ sở hữu hồ sơ
            </Text>

            <Text style={styles.emptyText}>
              Bạn cần chọn hồ sơ bệnh nhân mà mình sở hữu để quản lý
              yêu cầu và danh sách người thân liên kết.
            </Text>
          </View>
        ) : (
          <>
            {/* =================================================
                YÊU CẦU LIÊN KẾT MỚI
            ================================================= */}

            <View style={styles.linkSection}>
              <View style={styles.sectionHeadingRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>
                    Yêu cầu liên kết mới
                  </Text>

                  <Text style={styles.sectionDescription}>
                    Những người muốn liên kết với hồ sơ của bạn
                  </Text>
                </View>

                {yeuCaus.length > 0 && (
                  <View style={styles.countBadge}>
                    <Text style={styles.countText}>
                      {yeuCaus.length}
                    </Text>
                  </View>
                )}
              </View>

              {loading && yeuCaus.length === 0 ? (
                <View style={styles.emptyCard}>
                  <ActivityIndicator color="#168C83" />
                  <Text style={styles.emptyText}>
                    Đang tải yêu cầu...
                  </Text>
                </View>
              ) : yeuCaus.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIcon}>
                    <Ionicons
                      name="mail-open-outline"
                      size={30}
                      color="#94A3B8"
                    />
                  </View>

                  <Text style={styles.emptyTitle}>
                    Chưa có yêu cầu liên kết
                  </Text>

                  <Text style={styles.emptyText}>
                    Khi có người thân gửi yêu cầu, thông tin sẽ hiển
                    thị ở đây.
                  </Text>
                </View>
              ) : (
                yeuCaus.map((item) => {
                  const dangXuLy =
                    loadingRequestId === item.YEUCAU_ID;

                  const tenNguoiGui =
                    item.HOTEN?.trim() || "Người thân";

                  const avatarNguoiGui = item.ANHDAIDIEN_URL
                    ? { uri: item.ANHDAIDIEN_URL }
                    : anhMacDinh;

                  return (
                    <View
                      key={item.YEUCAU_ID}
                      style={styles.requestCard}
                    >
                      <View style={styles.relativeHeader}>
                        <Image
                          source={avatarNguoiGui}
                          style={styles.relativeAvatar}
                        />

                        <View style={styles.relativeInfo}>
                          <Text style={styles.relativeName}>
                            {tenNguoiGui}
                          </Text>

                          <View style={styles.detailRow}>
                            <Ionicons
                              name="call-outline"
                              size={14}
                              color="#168C83"
                            />
                            <Text style={styles.relativePhone}>
                              {item.SODIENTHOAI}
                            </Text>
                          </View>

                          {item.QUANHE ? (
                            <View style={styles.detailRow}>
                              <Ionicons
                                name="people-outline"
                                size={14}
                                color="#64748B"
                              />
                              <Text style={styles.relativeDetail}>
                                Quan hệ: {item.QUANHE}
                              </Text>
                            </View>
                          ) : null}

                          {item.EMAIL ? (
                            <View style={styles.detailRow}>
                              <Ionicons
                                name="mail-outline"
                                size={14}
                                color="#64748B"
                              />
                              <Text style={styles.relativeDetail}>
                                {item.EMAIL}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <View style={styles.pendingBadge}>
                          <Text style={styles.pendingText}>
                            Chờ duyệt
                          </Text>
                        </View>
                      </View>

                      <View style={styles.requestDate}>
                        <Ionicons
                          name="time-outline"
                          size={15}
                          color="#94A3B8"
                        />

                        <Text style={styles.requestDateText}>
                          Gửi lúc: {dinhDangNgay(item.NGAY_GUI)}
                        </Text>
                      </View>

                      <View style={styles.requestActions}>
                        <TouchableOpacity
                          style={[
                            styles.rejectButton,
                            dangXuLy && styles.disabledButton,
                          ]}
                          disabled={dangXuLy}
                          onPress={() => tuChoiYeuCau(item)}
                        >
                          {dangXuLy ? (
                            <ActivityIndicator color="#E5484D" />
                          ) : (
                            <>
                              <Ionicons
                                name="close-circle-outline"
                                size={19}
                                color="#E5484D"
                              />

                              <Text style={styles.rejectText}>
                                Từ chối
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[
                            styles.acceptButton,
                            dangXuLy && styles.disabledButton,
                          ]}
                          disabled={dangXuLy}
                          onPress={() => dongYeuCau(item)}
                        >
                          {dangXuLy ? (
                            <ActivityIndicator color="#FFFFFF" />
                          ) : (
                            <>
                              <Ionicons
                                name="checkmark-circle-outline"
                                size={19}
                                color="#FFFFFF"
                              />

                              <Text style={styles.acceptText}>
                                Đồng ý
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </View>

            {/* =================================================
                DANH SÁCH NGƯỜI THÂN ĐÃ LIÊN KẾT
            ================================================= */}

            <View style={styles.linkSection}>
              <View style={styles.sectionHeadingRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>
                    Người thân đã liên kết
                  </Text>

                  <Text style={styles.sectionDescription}>
                    Những tài khoản đang có quyền truy cập hồ sơ
                  </Text>
                </View>

                <View style={styles.linkedCountBadge}>
                  <Text style={styles.linkedCountText}>
                    {nguoiThans.length}
                  </Text>
                </View>
              </View>

              {loading && nguoiThans.length === 0 ? (
                <View style={styles.emptyCard}>
                  <ActivityIndicator color="#168C83" />
                  <Text style={styles.emptyText}>
                    Đang tải danh sách...
                  </Text>
                </View>
              ) : nguoiThans.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIcon}>
                    <Ionicons
                      name="people-outline"
                      size={30}
                      color="#94A3B8"
                    />
                  </View>

                  <Text style={styles.emptyTitle}>
                    Chưa có người thân liên kết
                  </Text>

                  <Text style={styles.emptyText}>
                    Người thân sẽ xuất hiện ở đây sau khi bạn đồng ý
                    yêu cầu liên kết.
                  </Text>
                </View>
              ) : (
                nguoiThans.map((item) => {
                  const dangHuy =
                    loadingRelativeId === item.TAIKHOAN_ID;

                  const tenNguoiThan =
                    item.HOTEN?.trim() || "Người thân";

                  const avatarNguoiThan = item.ANHDAIDIEN_URL
                    ? { uri: item.ANHDAIDIEN_URL }
                    : anhMacDinh;

                  return (
                    <View
                      key={item.TAIKHOAN_ID}
                      style={styles.relativeCard}
                    >
                      <View style={styles.relativeHeader}>
                        <Image
                          source={avatarNguoiThan}
                          style={styles.relativeAvatar}
                        />

                        <View style={styles.relativeInfo}>
                          <Text style={styles.relativeName}>
                            {tenNguoiThan}
                          </Text>

                          <View style={styles.detailRow}>
                            <Ionicons
                              name="call-outline"
                              size={14}
                              color="#168C83"
                            />
                            <Text style={styles.relativePhone}>
                              {item.SODIENTHOAI}
                            </Text>
                          </View>

                          {item.QUANHE ? (
                            <View style={styles.detailRow}>
                              <Ionicons
                                name="people-outline"
                                size={14}
                                color="#64748B"
                              />
                              <Text style={styles.relativeDetail}>
                                Quan hệ: {item.QUANHE}
                              </Text>
                            </View>
                          ) : null}

                          {item.EMAIL ? (
                            <View style={styles.detailRow}>
                              <Ionicons
                                name="mail-outline"
                                size={14}
                                color="#64748B"
                              />
                              <Text style={styles.relativeDetail}>
                                {item.EMAIL}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <View style={styles.linkedBadge}>
                          <Ionicons
                            name="checkmark-circle"
                            size={13}
                            color="#168C83"
                          />

                          <Text style={styles.linkedBadgeText}>
                            Đã liên kết
                          </Text>
                        </View>
                      </View>

                      <View style={styles.requestDate}>
                        <Ionicons
                          name="calendar-outline"
                          size={15}
                          color="#94A3B8"
                        />

                        <Text style={styles.requestDateText}>
                          Liên kết từ:{" "}
                          {dinhDangNgay(item.NGAY_LIEN_KET)}
                        </Text>
                      </View>

                      <TouchableOpacity
                        style={[
                          styles.removeButton,
                          dangHuy && styles.disabledButton,
                        ]}
                        disabled={dangHuy}
                        onPress={() => huyLienKet(item)}
                      >
                        {dangHuy ? (
                          <ActivityIndicator color="#E5484D" />
                        ) : (
                          <>
                            <Ionicons
                              name="link-outline"
                              size={18}
                              color="#E5484D"
                            />

                            <Text style={styles.removeButtonText}>
                              Hủy liên kết
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}

        {/* FOOTER */}

        <View style={styles.footer}>
          <Ionicons name="heart" size={18} color="#168C83" />

          <Text style={styles.footerText}>
            HappyCare - Đồng hành cùng sức khỏe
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

  // HEADER

  header: {
    paddingTop: 55,
    paddingBottom: 35,
    paddingHorizontal: 24,
    alignItems: "center",
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },

  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 22,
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

  headerTitle: {
    color: "#FFFFFF",
    fontSize: 23,
    fontWeight: "800",
    marginTop: 3,
  },

  headerSubtitle: {
    marginTop: 10,
    fontSize: 13,
    color: "#E7FFFA",
    textAlign: "center",
  },

  // BODY

  body: {
    paddingHorizontal: 20,
    paddingTop: 25,
  },

  // SECTION

  sectionTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#183B56",
  },

  sectionHeadingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 14,
  },

  sectionDescription: {
    color: "#94A3B8",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },

  linkSection: {
    marginBottom: 25,
  },

  countBadge: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: "#FFF0E5",
    alignItems: "center",
    justifyContent: "center",
  },

  countText: {
    color: "#D97706",
    fontWeight: "800",
    fontSize: 13,
  },

  linkedCountBadge: {
    minWidth: 28,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: "#E5F5F1",
    alignItems: "center",
    justifyContent: "center",
  },

  linkedCountText: {
    color: "#168C83",
    fontWeight: "800",
    fontSize: 13,
  },

  // EMPTY

  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 22,
    alignItems: "center",
    marginBottom: 12,
  },

  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },

  emptyTitle: {
    color: "#183B56",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center",
  },

  emptyText: {
    color: "#94A3B8",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 7,
  },

  // REQUEST CARD

  requestCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#FDE7D5",
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 5,
  },

  // LINKED RELATIVE CARD

  relativeCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: "#E2F1ED",
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 5,
  },

  relativeHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },

  relativeAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: "#E5F5F1",
  },

  relativeInfo: {
    flex: 1,
  },

  relativeName: {
    fontSize: 15,
    fontWeight: "800",
    color: "#183B56",
    marginBottom: 5,
  },

  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 5,
  },

  relativePhone: {
    fontSize: 13,
    fontWeight: "700",
    color: "#168C83",
    flexShrink: 1,
  },

  relativeDetail: {
    fontSize: 12,
    color: "#64748B",
    flexShrink: 1,
  },

  // BADGES

  pendingBadge: {
    backgroundColor: "#FFF4E5",
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },

  pendingText: {
    color: "#D97706",
    fontSize: 10,
    fontWeight: "800",
  },

  linkedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#E5F5F1",
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 6,
  },

  linkedBadgeText: {
    color: "#168C83",
    fontSize: 10,
    fontWeight: "800",
  },

  // DATE

  requestDate: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 15,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },

  requestDateText: {
    color: "#94A3B8",
    fontSize: 11,
    flex: 1,
  },

  // REQUEST BUTTONS

  requestActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 15,
  },

  rejectButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FFF5F5",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },

  rejectText: {
    color: "#E5484D",
    fontSize: 13,
    fontWeight: "800",
  },

  acceptButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    backgroundColor: "#168C83",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },

  acceptText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
  },

  // REMOVE LINK

  removeButton: {
    minHeight: 43,
    marginTop: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
    backgroundColor: "#FFF5F5",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },

  removeButtonText: {
    color: "#E5484D",
    fontSize: 13,
    fontWeight: "800",
  },

  disabledButton: {
    opacity: 0.55,
  },

  // FOOTER

  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
    marginBottom: 15,
  },

  footerText: {
    fontSize: 12,
    color: "#168C83",
    fontWeight: "600",
  },
});
