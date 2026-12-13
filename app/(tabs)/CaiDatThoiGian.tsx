
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";

import {
  ThoiGianUong,
  THOI_GIAN_MAC_DINH,
  layThoiGianUong,
  luuThoiGianUong,
  khoiPhucThoiGianMacDinh,
} from "../../services/thoiGianUong";

type Buoi = "sang" | "trua" | "chieu" | "toi";

const CAC_BUOI: {
  key: Buoi;
  ten: string;
  icon: string;
  moTa: string;
  mau: string;
  nen: string;
}[] = [
  {
    key: "sang",
    ten: "Buổi sáng",
    icon: "☀️",
    moTa: "Khung giờ uống thuốc buổi sáng",
    mau: "#E5A100",
    nen: "#FFF8E6",
  },
  {
    key: "trua",
    ten: "Buổi trưa",
    icon: "🌤️",
    moTa: "Khung giờ uống thuốc buổi trưa",
    mau: "#E58B35",
    nen: "#FFF1E5",
  },
  {
    key: "chieu",
    ten: "Buổi chiều",
    icon: "🌇",
    moTa: "Khung giờ uống thuốc buổi chiều",
    mau: "#E07855",
    nen: "#FFF0EA",
  },
  {
    key: "toi",
    ten: "Buổi tối",
    icon: "🌙",
    moTa: "Khung giờ uống thuốc buổi tối",
    mau: "#7274C9",
    nen: "#F0F0FF",
  },
];

function chuyenThanhDate(gio: string): Date {
  const [hour, minute] = gio.split(":").map(Number);

  const date = new Date();
  date.setHours(hour || 0, minute || 0, 0, 0);

  return date;
}

function dinhDangGio(date: Date): string {
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");

  return `${hour}:${minute}`;
}

export default function CaiDatThoiGian() {
  const [thoiGian, setThoiGian] =
    useState<ThoiGianUong>(THOI_GIAN_MAC_DINH);

  const [dangTai, setDangTai] = useState(true);
  const [buoiDangChon, setBuoiDangChon] =
    useState<Buoi | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const data = await layThoiGianUong();
        if (active) {
          setThoiGian(data);
        }
      } catch {
        if (active) {
          Alert.alert("Lỗi", "Không thể tải thiết lập giờ uống.");
        }
      } finally {
        if (active) {
          setDangTai(false);
        }
      }
    };

    load();

    return () => {
      active = false;
    };
  }, []);

  function moChonGio(buoi: Buoi) {
    setBuoiDangChon(buoi);
  }

  function capNhatGio(date?: Date) {
    if (!date || !buoiDangChon) {
      setBuoiDangChon(null);
      return;
    }

    setThoiGian((prev) => ({
      ...prev,
      [buoiDangChon]: dinhDangGio(date),
    }));

    setBuoiDangChon(null);
  }

  async function handleLuu() {
    try {
      await luuThoiGianUong(thoiGian);

      Alert.alert(
        "Đã lưu thành công 💚",
        "Thiết lập giờ uống thuốc của bạn đã được cập nhật."
      );
    } catch {
      Alert.alert("Lỗi", "Không thể lưu thiết lập.");
    }
  }

  async function handleKhoiPhuc() {
    Alert.alert(
      "Khôi phục mặc định",
      "Bạn có muốn khôi phục giờ uống mặc định không?",
      [
        {
          text: "Hủy",
          style: "cancel",
        },
        {
          text: "Khôi phục",
          onPress: async () => {
            try {
              await khoiPhucThoiGianMacDinh();
              setThoiGian(THOI_GIAN_MAC_DINH);

              Alert.alert(
                "Đã khôi phục",
                "Các khung giờ đã trở về mặc định."
              );
            } catch {
              Alert.alert(
                "Lỗi",
                "Không thể khôi phục giờ mặc định."
              );
            }
          },
        },
      ]
    );
  }

  if (dangTai) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingText}>
          Đang tải thiết lập...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.form}>
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.headerIcon}>
            <Text style={{ fontSize: 34 }}>⏰</Text>
          </View>

          <Text style={styles.title}>
            Lịch uống thuốc
          </Text>

          <Text style={styles.moTa}>
            Chủ động thiết lập thời gian uống thuốc
            {"\n"}phù hợp với thói quen sinh hoạt của bạn.
          </Text>
        </View>

        {/* THẺ THÔNG TIN */}
        <View style={styles.banner}>
          <Text style={styles.bannerIcon}>💚</Text>

          <View style={styles.bannerContent}>
            <Text style={styles.bannerTitle}>
              Thói quen uống thuốc
            </Text>

            <Text style={styles.bannerText}>
              Điều chỉnh giờ gợi ý để HappyCare hỗ trợ
              bạn quản lý lịch uống thuốc dễ dàng hơn.
            </Text>
          </View>
        </View>

        {/* DANH SÁCH KHUNG GIỜ */}
        <Text style={styles.sectionTitle}>
          Các khung giờ trong ngày
        </Text>

        {CAC_BUOI.map((buoi) => (
          <View
            key={buoi.key}
            style={styles.card}
          >
            <View style={styles.cardHeader}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: buoi.nen },
                ]}
              >
                <Text style={styles.icon}>
                  {buoi.icon}
                </Text>
              </View>

              <View style={styles.info}>
                <Text style={styles.tenBuoi}>
                  {buoi.ten}
                </Text>

                <Text style={styles.moTaBuoi}>
                  {buoi.moTa}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.nutChonGio,
                { backgroundColor: buoi.nen },
              ]}
              onPress={() => moChonGio(buoi.key)}
            >
              <View>
                <Text style={styles.labelGio}>
                  GIỜ GỢI Ý
                </Text>

                <Text
                  style={[
                    styles.gio,
                    { color: buoi.mau },
                  ]}
                >
                  {thoiGian[buoi.key]}
                </Text>
              </View>

              <View
                style={[
                  styles.nutChinh,
                  { backgroundColor: buoi.mau },
                ]}
              >
                <Text style={styles.textChinh}>
                  ✎  Chỉnh giờ
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        ))}

        {/* PICKER */}
        {buoiDangChon !== null && (
          <View style={styles.pickerContainer}>
            <Text style={styles.pickerTitle}>
              Chọn thời gian
            </Text>

            <DateTimePicker
              value={chuyenThanhDate(
                thoiGian[buoiDangChon]
              )}
              mode="time"
              display="spinner"
              is24Hour={true}
              onChange={(event, selectedDate) => {
                if (
                  event.type === "set" &&
                  selectedDate
                ) {
                  capNhatGio(selectedDate);
                } else {
                  setBuoiDangChon(null);
                }
              }}
            />
          </View>
        )}

        {/* LƯU */}
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.nutLuu}
          onPress={handleLuu}
        >
          <Text style={styles.textNut}>
            💾  Lưu thiết lập
          </Text>
        </TouchableOpacity>

        {/* KHÔI PHỤC */}
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.nutKhoiPhuc}
          onPress={handleKhoiPhuc}
        >
          <Text style={styles.textKhoiPhuc}>
            ↻  Khôi phục mặc định
          </Text>
        </TouchableOpacity>

        {/* LƯU Ý */}
        <View style={styles.luuYBox}>
          <Text style={styles.luuYIcon}>ℹ️</Text>

          <Text style={styles.luuY}>
            Đây là thời gian gợi ý cho các buổi uống
            thuốc. Hãy ưu tiên thực hiện theo hướng dẫn
            của bác sĩ hoặc đơn thuốc.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4FBF7",
  },

  form: {
    padding: 20,
    paddingBottom: 40,
  },

  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4FBF7",
  },

  loadingText: {
    color: "#39765A",
    fontSize: 16,
  },

  header: {
    alignItems: "center",
    paddingTop: 12,
    paddingBottom: 24,
  },

  headerIcon: {
    width: 75,
    height: 75,
    borderRadius: 25,
    backgroundColor: "#DDF5E8",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 15,
  },

  title: {
    fontSize: 25,
    fontWeight: "800",
    color: "#225C43",
    textAlign: "center",
  },

  moTa: {
    textAlign: "center",
    color: "#7B9185",
    fontSize: 14,
    lineHeight: 22,
    marginTop: 10,
  },

  banner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E4F5EC",
    borderRadius: 20,
    padding: 17,
    marginBottom: 25,
  },

  bannerIcon: {
    fontSize: 30,
    marginRight: 14,
  },

  bannerContent: {
    flex: 1,
  },

  bannerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#347255",
    marginBottom: 5,
  },

  bannerText: {
    color: "#668574",
    fontSize: 13,
    lineHeight: 20,
  },

  sectionTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#315E48",
    marginBottom: 15,
  },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    padding: 17,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E7F0EA",
    shadowColor: "#426B52",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },

  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },

  iconBox: {
    width: 55,
    height: 55,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },

  icon: {
    fontSize: 28,
  },

  info: {
    flex: 1,
  },

  tenBuoi: {
    fontSize: 17,
    fontWeight: "800",
    color: "#304F3D",
  },

  moTaBuoi: {
    color: "#92A398",
    fontSize: 12,
    marginTop: 5,
  },

  nutChonGio: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderRadius: 17,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },

  labelGio: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
    color: "#83968A",
    marginBottom: 4,
  },

  gio: {
    fontSize: 30,
    fontWeight: "800",
  },

  nutChinh: {
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 12,
  },

  textChinh: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
  },

  pickerContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 15,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#DDEEE4",
  },

  pickerTitle: {
    color: "#39765A",
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
  },

  nutLuu: {
    backgroundColor: "#36966A",
    paddingVertical: 17,
    borderRadius: 18,
    alignItems: "center",
    marginTop: 8,
    shadowColor: "#36966A",
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },

  textNut: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 17,
  },

  nutKhoiPhuc: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 16,
    borderRadius: 18,
    alignItems: "center",
    marginTop: 13,
    borderWidth: 1,
    borderColor: "#DCE9E0",
  },

  textKhoiPhuc: {
    color: "#64816F",
    fontWeight: "700",
    fontSize: 15,
  },

  luuYBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFF9E9",
    borderRadius: 16,
    padding: 15,
    marginTop: 22,
  },

  luuYIcon: {
    fontSize: 18,
    marginRight: 10,
  },

  luuY: {
    flex: 1,
    color: "#8C7850",
    fontSize: 12,
    lineHeight: 20,
  },
});
