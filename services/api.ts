
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Platform } from "react-native";

// =====================================================
// CẤU HÌNH API (TỰ ĐỘNG NHẬN DIỆN IP WIFI CỦA MÁY CHẠY EXPO)
// =====================================================

function resolveApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim()) {
    return envUrl.trim().replace(/\/+$/, "");
  }

  if (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    window.location?.hostname
  ) {
    return `http://${window.location.hostname}:3000/api`;
  }

  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost;

  if (hostUri) {
    let host = String(hostUri).split(":")[0]?.trim();
    if (host) {
      if (
        Platform.OS === "android" &&
        (host === "localhost" || host === "127.0.0.1")
      ) {
        host = "10.0.2.2";
      }
      return `http://${host}:3000/api`;
    }
  }

  return "http://192.168.1.33:3000/api";
}

export const API_BASE_URL = resolveApiBaseUrl();

// Không sử dụng ID cố định để xác định bệnh nhân.
// Lấy THONGTIN_ID từ benhNhanDangChon trong AuthContext.
export const THONG_TIN_ID = 1;

export const SESSION_KEY = "happycare.user";

// =====================================================
// HÀM GỌI API
// =====================================================

export async function api(
  path: string,
  options: RequestInit = {}
) {
  const headers = new Headers(options.headers || {});
  const body = options.body;

  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    const session = raw ? JSON.parse(raw) : null;

    const token = String(session?.token || "").trim();

    console.log("[API AUTH]", path, {
      hasSession: !!raw,
      hasToken: !!token,
      tokenLength: token.length,
      userPhone: session?.user?.SODIENTHOAI || null,
      vaiTro: session?.vaiTro || session?.user?.VAI_TRO || null,
    });

    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    } else {
      headers.delete("Authorization");
    }
  } catch (error) {
    console.error("[API AUTH ERROR]", error);
    throw new Error("Không thể đọc thông tin đăng nhập.");
  }

  if (body instanceof FormData) {
    headers.delete("Content-Type");
  } else if (body !== undefined && body !== null) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (response.status === 204) {
    return null;
  }

  const rawText = await response.text();
  let data: any = null;

  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: Máy chủ trả về phản hồi không hợp lệ.`);
      }
      return rawText;
    }
  }

  if (!response.ok) {
    console.error("[API ERROR]", path, response.status, data);
    throw new Error(data?.message || `HTTP ${response.status}`);
  }

  return data;
}

// =====================================================
// THÔNG TIN TÀI KHOẢN ĐĂNG NHẬP
// =====================================================

// Lấy thông tin tài khoản hiện tại từ TAIKHOAN
export async function layThongTinTaiKhoan() {
  return api("/thong-tin/me", {
    method: "GET",
  });
}

// Cập nhật thông tin tài khoản hiện tại trong TAIKHOAN
export async function capNhatThongTinTaiKhoan(data: {
  hoTen: string;
  email?: string;
  anhDaiDienUrl?: string;
}) {
  return api("/thong-tin/me", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}
