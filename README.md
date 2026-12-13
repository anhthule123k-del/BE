<<<<<<< HEAD
# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
=======
# Medication App Backend

Backend Node.js + Express + MySQL cho ứng dụng React Native Expo nhắc uống thuốc.

## 1. Chuẩn bị

- Node.js 20 trở lên
- MySQL 8.0.16 trở lên
- Postman

## 2. Tạo database

Mở MySQL Workbench hoặc terminal MySQL, chạy toàn bộ file:

```text
sql/schema.sql
```

Database được tạo tên `medication_app` với 3 bảng:

- `THONGTIN`: hồ sơ người dùng
- `DANHSACHTHUOC`: danh sách thuốc hiện tại
- `DSBAOCAO`: bản ghi lịch sử theo ngày và trạng thái

`DSBAOCAO` lưu bản chụp tên/số lượng/màu/giờ uống. Vì vậy báo cáo cũ vẫn giữ đúng nội dung ngay cả khi thuốc bị sửa hoặc xóa.

## 3. Cài và chạy backend

```bash
npm install
cp .env.example .env
```

Sửa mật khẩu MySQL trong `.env`, sau đó:

```bash
npm run dev
```

Kiểm tra:

```text
GET http://localhost:3000/api/health
```

## 4. API

### Thông tin cá nhân

**POST `/api/thong-tin`**

```json
{
  "hoTen": "Anh Thư",
  "email": "example@gmail.com",
  "soDienThoai": "0123456789",
  "anhDaiDienUrl": "https://example.com/avatar.jpg"
}
```

**GET `/api/thong-tin/1`**

**PUT `/api/thong-tin/1`** dùng body giống POST.

### Danh sách thuốc

**POST `/api/thuoc`**

```json
{
  "thongTinId": 1,
  "tenThuoc": "Aspirin",
  "soLuong": 1,
  "mauThuoc": "Trắng",
  "gioUong": "08:00"
}
```

**GET `/api/thuoc?thongTinId=1`**

**GET `/api/thuoc/1`**

**PUT `/api/thuoc/1`** dùng body giống POST.

**DELETE `/api/thuoc/1`**

### Báo cáo

Tạo một dòng báo cáo cho một thuốc:

**POST `/api/bao-cao`**

```json
{
  "thongTinId": 1,
  "thuocId": 1,
  "ngayUong": "2026-08-04"
}
```

Tạo báo cáo của toàn bộ thuốc đang hoạt động trong một ngày:

**POST `/api/bao-cao/tao-theo-ngay`**

```json
{
  "thongTinId": 1,
  "ngayUong": "2026-08-04"
}
```

Lấy báo cáo:

```text
GET /api/bao-cao?thongTinId=1
GET /api/bao-cao?thongTinId=1&tuNgay=2026-08-01&denNgay=2026-08-31
```

Cập nhật trạng thái:

**PATCH `/api/bao-cao/1/trang-thai`**

```json
{
  "trangThai": "DA_UONG"
}
```

Giá trị hợp lệ:

- `CHUA_UONG`
- `DA_UONG`
- `UONG_TRE`

## 5. Kết nối từ Expo

Không dùng `localhost` trên điện thoại thật. Dùng IP LAN của máy chạy backend, ví dụ:

```ts
const API_BASE_URL = 'http://192.168.1.10:3000/api';
```

Android Emulator thường dùng:

```ts
const API_BASE_URL = 'http://10.0.2.2:3000/api';
```

Ví dụ thêm thuốc:

```ts
await fetch(`${API_BASE_URL}/thuoc`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    thongTinId: 1,
    tenThuoc,
    soLuong: Number(soLuong),
    mauThuoc: mauSac,
    gioUong: gioUong.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }),
  }),
});
```

## 6. Lưu ý kỹ thuật

- Số điện thoại dùng `VARCHAR(10)`, không dùng kiểu số, để không mất số `0` đầu.
- Giờ uống dùng `TIME`, không lưu chuỗi tùy ý.
- URL ảnh chỉ là đường dẫn. Upload file ảnh cần một dịch vụ lưu file riêng.
- Backend hiện chưa có đăng nhập/JWT. Chỉ nên dùng cho prototype hoặc mạng nội bộ trước khi bổ sung xác thực.
>>>>>>> 766cdf5d4e55186b0368e782da059fd3d8a35267
