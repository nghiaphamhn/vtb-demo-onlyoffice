# ONLYOFFICE Self-Hosted Demo (Node.js + MinIO + Docker Compose)

Bản demo chỉnh sửa tài liệu Office (`.docx`, `.xlsx`, `.pptx`, ...) trực tiếp trên trình duyệt sử dụng **ONLYOFFICE Document Server** self-hosted, lưu trữ trên **MinIO (S3)** bằng **Presigned URL trực tiếp**, hỗ trợ **JWT**, **Force Save (`Ctrl+S`)** và **cộng tác thời gian thực (Co-editing)**.

## Kiến trúc

```
Trình duyệt ──► App (Express :3000)
  │                ├── Tạo MinIO Presigned URL (http://minio:9000/...)
  │                ├── Ký JWT cho ONLYOFFICE Editor Config
  │                └── Nhận Callback (status 6 Force Save / status 2 Final Save) -> ghi lại lên MinIO
  │
  └──► ONLYOFFICE Document Server (:8080)
           ├── Tải file trực tiếp từ MinIO qua Presigned URL nội bộ
           └── Gửi Callback kèm JWT về http://app:3000/api/onlyoffice/callback
```

## Chạy nhanh (Self-host)

1. Kiểm tra hoặc tùy chỉnh file `.env` (từ `.env.example`):
   - `JWT_SECRET`: đổi sang chuỗi bí mật riêng khi triển khai thật.
   - `ONLYOFFICE_PUBLIC_URL`: để trống để tự động nhận diện theo IP/domain trình duyệt đang truy cập (rất tiện cho mạng LAN), hoặc điền cố định (vd: `https://docs.yourdomain.com`).

2. Khởi chạy toàn bộ stack:
   ```bash
   docker compose up -d --build
   ```

3. Đợi khoảng 30–60 giây cho ONLYOFFICE Document Server khởi động lần đầu, sau đó mở trình duyệt:
   - **Ứng dụng Demo:** `http://localhost:3000`
   - **MinIO Console:** `http://localhost:9001` (`minioadmin` / `minioadmin123`)
   - **ONLYOFFICE Healthcheck:** `http://localhost:8080/healthcheck` (trả về `true` khi sẵn sàng)

## Hướng dẫn test các tính năng chính

- **Sửa trực tiếp & Force Save:** Mở file `Welcome_OnlyOffice_Demo.docx`, gõ nội dung, bấm `Ctrl+S` (nút Save). Quay lại trang chủ bấm **Làm mới** sẽ thấy thời gian cập nhật & kích thước file trên MinIO thay đổi ngay lập tức.
- **Tự động lưu về MinIO (Auto-assembly):** Document Server tự force-save mỗi ~1 phút khi có thay đổi (callback `status=6`), không cần bấm `Ctrl+S` hay đóng editor. Đổi chu kỳ trong [`onlyoffice/local-production-linux.json`](onlyoffice/local-production-linux.json) (`interval`), sau đó chạy `docker compose up -d --build onlyoffice`.
- **Cộng tác nhiều người (Co-editing):**
  1. Chọn `Nguyễn Văn A` + chế độ `Chỉnh sửa`, bấm **Mở trình sửa**.
  2. Quay lại tab danh sách, đổi sang `Trần Thị B`, bấm **Mở trình sửa** cùng file đó ở tab thứ 2.
  3. Gõ nội dung ở 1 tab và thấy con trỏ + thay đổi đồng bộ tức thì sang tab còn lại.
- **Tạo file mới & Upload:** Tạo nhanh file `.docx`, `.xlsx`, `.pptx` hoặc upload file có sẵn từ máy.

## Dừng & dọn dẹp

```bash
docker compose down
# Nếu muốn xóa luôn dữ liệu MinIO & ONLYOFFICE:
docker compose down -v
```
