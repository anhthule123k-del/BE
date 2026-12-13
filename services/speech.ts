import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Speech from "expo-speech";
import { Platform } from "react-native";

const VOICE_SETTING_KEY = "happycare.voice_enabled";

export async function layTrangThaiPhatAm(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(VOICE_SETTING_KEY);
    if (raw === null) return true;
    return raw === "true";
  } catch {
    return true;
  }
}

export async function luuTrangThaiPhatAm(bat: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(VOICE_SETTING_KEY, bat ? "true" : "false");
    if (!bat) {
      dungPhatAm();
    }
  } catch (error) {
    console.log("Lỗi lưu cài đặt phát âm:", error);
  }
}

/**
 * Đọc to văn bản tiếng Việt rõ ràng, tốc độ vừa phải cho người lớn tuổi.
 */
export function docVanBan(noiDung: string) {
  const clean = String(noiDung || "").trim();
  if (!clean) return;

  try {
    Speech.stop();
    Speech.speak(clean, {
      language: "vi-VN",
      pitch: 1.0,
      rate: Platform.OS === "ios" ? 0.48 : 0.9,
    });
  } catch (error) {
    console.log("Lỗi phát âm hướng dẫn:", error);
  }
}

/**
 * Tự động phát âm hướng dẫn nếu người dùng đang bật chế độ giọng nói.
 */
export async function docTuDongNeuBat(noiDung: string) {
  const dangBat = await layTrangThaiPhatAm();
  if (dangBat) {
    docVanBan(noiDung);
  }
}

export function dungPhatAm() {
  try {
    Speech.stop();
  } catch {
    // Bỏ qua nếu thiết bị chưa phát âm
  }
}
