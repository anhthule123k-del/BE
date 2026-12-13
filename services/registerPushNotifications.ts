
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { api } from "./api";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function dangKyPushToken(thongTinId: number) {
  try {
    if (Platform.OS === "web") {
      return null;
    }
    // 1. Kiểm tra thiết bị thật
    if (!Device.isDevice) {
      console.log("Push Notification cần thiết bị thật.");
      return null;
    }

    // 2. Kiểm tra ID tài khoản
    if (!thongTinId || thongTinId <= 0) {
      console.log("ID tài khoản không hợp lệ.");
      return null;
    }

    // 3. Xin quyền thông báo
    const permission = await Notifications.getPermissionsAsync();
    let finalStatus = permission.status;

    if (finalStatus !== "granted") {
      const requested =
        await Notifications.requestPermissionsAsync();

      finalStatus = requested.status;
    }

    if (finalStatus !== "granted") {
      console.log("Người dùng chưa cấp quyền thông báo.");
      return null;
    }

    // 4. Lấy EAS Project ID
    const projectId =
      Constants.easConfig?.projectId ??
      Constants.expoConfig?.extra?.eas?.projectId;

    if (!projectId) {
      console.error("Không tìm thấy EAS projectId.");
      return null;
    }

    // 5. Lấy Expo Push Token
    const tokenResponse =
      await Notifications.getExpoPushTokenAsync({
        projectId,
      });

    const expoPushToken = tokenResponse.data;

    console.log("Expo Push Token:", expoPushToken);

    // 6. Lưu Token về Backend
    await api("/nguoi-than/push-token", {
      method: "POST",
      body: JSON.stringify({
        thongTinId,
        expoPushToken,
        deviceType: Platform.OS,
      }),
    });

    console.log("Đăng ký Push Token thành công.");

    return expoPushToken;
  } catch (error) {
    console.error(
      "Lỗi đăng ký Push Token:",
      error instanceof Error
        ? error.message
        : error
    );

    return null;
  }
}
