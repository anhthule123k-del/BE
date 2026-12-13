
import { Redirect } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { useAuth } from "../services/auth";

export default function IndexScreen() {
  const {
    user,
    loading,
    benhNhanDangChon,
  } = useAuth();

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ActivityIndicator size="large" color="#1677E8" />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  if (!benhNhanDangChon) {
    return <Redirect href="/chon-benh-nhan" />;
  }

  return <Redirect href="/(tabs)" />;
}
