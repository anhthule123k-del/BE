
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api, SESSION_KEY } from "./api";

export type VaiTro = "NGUOI_THAN" | "BENH_NHAN";

export type User = {
  ID: number;
  TAIKHOAN_ID?: number;
  SODIENTHOAI: string;
  MA_DANG_NHAP_NHANH?: string | null;
  HOTEN?: string | null;
  EMAIL?: string | null;
  ANHDAIDIEN_URL?: string | null;
  VAI_TRO?: VaiTro | null;
  soDienThoai?: string;
  phone?: string;
  TRANGTHAI?: string;
};

export type BenhNhan = {
  THONGTIN_ID: number;
  MA_BENHNHAN?: string;
  MA_DANG_NHAP_NHANH?: string | null;
  HOTEN?: string | null;
  EMAIL?: string | null;
  SODIENTHOAI?: string | null;
  ANHDAIDIEN_URL?: string | null;
  NGAY_LIEN_KET?: string | null;
  VAI_TRO?: VaiTro;
};

type AuthContextValue = {
  token: string | null;
  user: User | null;
  benhNhans: BenhNhan[];
  benhNhanDangChon: BenhNhan | null;
  vaiTro: VaiTro | null;
  loading: boolean;

  signIn: (data: {
    token: string;
    user: User;
    benhNhans: BenhNhan[];
    vaiTro: VaiTro;
  }) => Promise<void>;

  chonVaiTro: (role: VaiTro) => Promise<void>;
  chonBenhNhan: (benhNhan: BenhNhan) => Promise<void>;
  taiDanhSachBenhNhan: () => Promise<BenhNhan[]>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function laVaiTroHopLe(value: any): value is VaiTro {
  return value === "BENH_NHAN" || value === "NGUOI_THAN";
}

// =====================================================
// CHUẨN HÓA TÀI KHOẢN
// =====================================================

function chuanHoaUser(rawUser: any): User | null {
  if (!rawUser || typeof rawUser !== "object") {
    return null;
  }

  const soDienThoai = String(
    rawUser.SODIENTHOAI ??
      rawUser.soDienThoai ??
      rawUser.phone ??
      ""
  ).trim();

  const id = Number(
    rawUser.ID ?? rawUser.TAIKHOAN_ID ?? 0
  );

  if (!Number.isSafeInteger(id) || id <= 0) {
    return null;
  }

  return {
    ...rawUser,
    ID: id,
    TAIKHOAN_ID: id,
    SODIENTHOAI: soDienThoai,
    soDienThoai,
    phone: soDienThoai,
    HOTEN: rawUser.HOTEN ?? null,
    EMAIL: rawUser.EMAIL ?? null,
    ANHDAIDIEN_URL: rawUser.ANHDAIDIEN_URL ?? null,
    VAI_TRO: laVaiTroHopLe(rawUser.VAI_TRO)
      ? rawUser.VAI_TRO
      : null,
  };
}

// =====================================================
// CHUẨN HÓA DANH SÁCH BỆNH NHÂN
// =====================================================

function chuanHoaDanhSach(patients: any[]): BenhNhan[] {
  return patients
    .filter(
      (item) =>
        item &&
        Number.isSafeInteger(Number(item.THONGTIN_ID)) &&
        Number(item.THONGTIN_ID) > 0
    )
    .map((item) => ({
      ...item,
      THONGTIN_ID: Number(item.THONGTIN_ID),
      HOTEN: item.HOTEN ?? null,
      EMAIL: item.EMAIL ?? null,
      SODIENTHOAI: item.SODIENTHOAI ?? null,
      ANHDAIDIEN_URL: item.ANHDAIDIEN_URL ?? null,
      VAI_TRO: laVaiTroHopLe(item.VAI_TRO)
        ? item.VAI_TRO
        : undefined,
    }));
}

// =====================================================
// ĐỌC DANH SÁCH TỪ API
// =====================================================

function docDanhSachBenhNhan(result: any): BenhNhan[] {
  const candidates = [
    result?.benhNhans,
    result?.data?.benhNhans,
    result?.data,
    result,
  ];

  const danhSach = candidates.find(
    (item) => Array.isArray(item)
  );

  return chuanHoaDanhSach(danhSach || []);
}

// =====================================================
// CHỌN HỒ SƠ
// =====================================================

function chonHoSoPhuHop(
  patients: BenhNhan[],
  selectedId?: number | null
): BenhNhan | null {
  if (!patients.length) return null;

  const selected = patients.find(
    (item) => item.THONGTIN_ID === Number(selectedId)
  );

  return selected || patients[0];
}

// =====================================================
// AUTH PROVIDER
// =====================================================

export function AuthProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [benhNhans, setBenhNhans] = useState<BenhNhan[]>([]);
  const [benhNhanDangChon, setBenhNhanDangChon] =
    useState<BenhNhan | null>(null);
  const [vaiTro, setVaiTro] = useState<VaiTro | null>(null);
  const [loading, setLoading] = useState(true);

  // ===================================================
  // LƯU SESSION
  // ===================================================

  const luuSession = useCallback(
    async (
      patients: BenhNhan[],
      selected: BenhNhan | null,
      role: VaiTro,
      currentToken: string,
      currentUser: User
    ) => {
      if (!laVaiTroHopLe(role)) {
        throw new Error("Vai trò tài khoản không hợp lệ.");
      }

      const tokenChuanHoa = String(currentToken || "").trim();
      const userChuanHoa = chuanHoaUser(currentUser);

      if (!tokenChuanHoa || !userChuanHoa) {
        throw new Error("Thông tin đăng nhập không hợp lệ.");
      }

      const danhSach = chuanHoaDanhSach(patients);

      const hoSo = selected
        ? danhSach.find(
            (item) =>
              item.THONGTIN_ID === selected.THONGTIN_ID
          ) || null
        : null;

      const userCoVaiTro: User = {
        ...userChuanHoa,
        VAI_TRO: role,
      };

      const session = {
        token: tokenChuanHoa,
        user: userCoVaiTro,
        benhNhans: danhSach,
        benhNhanDangChon: hoSo,
        vaiTro: role,
      };

      await AsyncStorage.setItem(
        SESSION_KEY,
        JSON.stringify(session)
      );

      setToken(tokenChuanHoa);
      setUser(userCoVaiTro);
      setBenhNhans(danhSach);
      setBenhNhanDangChon(hoSo);
      setVaiTro(role);
    },
    []
  );

  // ===================================================
  // KHÔI PHỤC SESSION
  // ===================================================

  useEffect(() => {
    let mounted = true;

    const restoreSession = async () => {
      try {
        const raw = await AsyncStorage.getItem(SESSION_KEY);

        if (!raw) return;

        const saved = JSON.parse(raw);

        const savedToken = String(saved?.token || "").trim();
        const savedUser = chuanHoaUser(saved?.user);

        if (!savedToken || !savedUser) {
          await AsyncStorage.removeItem(SESSION_KEY);
          return;
        }

        const savedRole: VaiTro | null = laVaiTroHopLe(
          saved?.vaiTro
        )
          ? saved.vaiTro
          : laVaiTroHopLe(savedUser.VAI_TRO)
          ? savedUser.VAI_TRO
          : null;

        if (!savedRole) {
          await AsyncStorage.removeItem(SESSION_KEY);
          return;
        }

        const patients = chuanHoaDanhSach(
          Array.isArray(saved.benhNhans)
            ? saved.benhNhans
            : []
        );

        const selected = chonHoSoPhuHop(
          patients,
          saved.benhNhanDangChon?.THONGTIN_ID
        );

        const userCoVaiTro = {
          ...savedUser,
          VAI_TRO: savedRole,
        };

        if (!mounted) return;

        setToken(savedToken);
        setUser(userCoVaiTro);
        setBenhNhans(patients);
        setBenhNhanDangChon(selected);
        setVaiTro(savedRole);

        await AsyncStorage.setItem(
          SESSION_KEY,
          JSON.stringify({
            token: savedToken,
            user: userCoVaiTro,
            benhNhans: patients,
            benhNhanDangChon: selected,
            vaiTro: savedRole,
          })
        );
      } catch (error) {
        console.error("[AUTH RESTORE ERROR]", error);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      mounted = false;
    };
  }, []);

  // ===================================================
  // ĐĂNG NHẬP
  // ===================================================

  const signIn = useCallback(
    async (data: {
      token: string;
      user: User;
      benhNhans: BenhNhan[];
      vaiTro: VaiTro;
    }) => {
      const userChuanHoa = chuanHoaUser(data?.user);

      if (!userChuanHoa?.ID || !userChuanHoa.SODIENTHOAI) {
        throw new Error("Thông tin tài khoản không hợp lệ.");
      }

      if (!laVaiTroHopLe(data?.vaiTro)) {
        throw new Error("Backend chưa trả về vai trò hợp lệ.");
      }

      if (
        userChuanHoa.VAI_TRO &&
        userChuanHoa.VAI_TRO !== data.vaiTro
      ) {
        throw new Error("Vai trò tài khoản không khớp Backend.");
      }

      const patients = chuanHoaDanhSach(
        Array.isArray(data.benhNhans) ? data.benhNhans : []
      );

      // Nếu chỉ có đúng 1 hồ sơ bệnh nhân, tự động chọn để vào thẳng ứng dụng
      const selected = patients.length === 1 ? patients[0] : null;

      await luuSession(
        patients,
        selected,
        data.vaiTro,
        data.token,
        userChuanHoa
      );
    },
    [luuSession]
  );

  // ===================================================
  // KHÔNG CHO ĐỔI VAI TRÒ
  // ===================================================

  const chonVaiTro = useCallback(
    async (role: VaiTro) => {
      if (role !== vaiTro) {
        throw new Error(
          "Vai trò tài khoản đã được cố định, không thể tự đổi."
        );
      }
    },
    [vaiTro]
  );

  // ===================================================
  // CHỌN HỒ SƠ BỆNH NHÂN
  // ===================================================

  const chonBenhNhan = useCallback(
    async (benhNhan: BenhNhan) => {
      if (vaiTro !== "NGUOI_THAN" && vaiTro !== "BENH_NHAN") {
        throw new Error("Phiên đăng nhập không hợp lệ.");
      }

      const exists = benhNhans.find(
        (item) =>
          item.THONGTIN_ID === Number(benhNhan.THONGTIN_ID)
      );

      if (!exists) {
        throw new Error(
          "Hồ sơ này không thuộc quyền truy cập của tài khoản."
        );
      }

      if (!token || !user) {
        throw new Error("Vui lòng đăng nhập lại.");
      }

      await luuSession(
        benhNhans,
        exists,
        vaiTro,
        token,
        user
      );
    },
    [benhNhans, vaiTro, token, user, luuSession]
  );

  // ===================================================
  // TẢI DANH SÁCH BỆNH NHÂN
  // ===================================================

  const taiDanhSachBenhNhan = useCallback(async () => {
    if (!token || !user || !vaiTro) {
      throw new Error("Phiên đăng nhập không hợp lệ.");
    }

    const result = await api(
      "/nguoi-than/benh-nhan-cua-toi"
    );

    if (result?.success === false) {
      throw new Error(
        result?.message || "Không thể tải danh sách hồ sơ."
      );
    }

    const patients = docDanhSachBenhNhan(result);

    const selected = chonHoSoPhuHop(
      patients,
      benhNhanDangChon?.THONGTIN_ID
    );

    await luuSession(
      patients,
      selected,
      vaiTro,
      token,
      user
    );

    return patients;
  }, [
    token,
    user,
    vaiTro,
    benhNhanDangChon,
    luuSession,
  ]);

  // ===================================================
  // ĐĂNG XUẤT
  // ===================================================

  const signOut = useCallback(async () => {
    await AsyncStorage.removeItem(SESSION_KEY);

    setToken(null);
    setUser(null);
    setBenhNhans([]);
    setBenhNhanDangChon(null);
    setVaiTro(null);
  }, []);

  // ===================================================
  // CONTEXT VALUE
  // ===================================================

  const value = useMemo(
    () => ({
      token,
      user,
      benhNhans,
      benhNhanDangChon,
      vaiTro,
      loading,
      signIn,
      chonVaiTro,
      chonBenhNhan,
      taiDanhSachBenhNhan,
      signOut,
    }),
    [
      token,
      user,
      benhNhans,
      benhNhanDangChon,
      vaiTro,
      loading,
      signIn,
      chonVaiTro,
      chonBenhNhan,
      taiDanhSachBenhNhan,
      signOut,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

// =====================================================
// CUSTOM HOOK
// =====================================================

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth phải được sử dụng bên trong AuthProvider."
    );
  }

  return context;
}
