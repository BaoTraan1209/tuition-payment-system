# iBanking — Hệ thống thanh toán học phí

---
| MSSV | Họ tên |
|---|---|---|
| 524H0036 | `Lê Ngọc Bảo Trân` |
| 524H0113 | `Phan Thụy Mỹ Ngọc` |
| 524H0076 | `Hoàng Thái An` |



## Mục lục

1. [Tổng quan](#tổng-quan)
2. [Kiến trúc](#kiến-trúc)
3. [Yêu cầu hệ thống](#yêu-cầu-hệ-thống)
4. [Cài đặt nhanh](#cài-đặt-nhanh)
5. [Cấu hình](#cấu-hình)
6. [Khởi tạo dữ liệu](#khởi-tạo-dữ-liệu)
7. [Nạp tiền từ terminal](#nạp-tiền-từ-terminal)
8. [Quy trình thanh toán](#quy-trình-thanh-toán)
9. [Vận hành](#vận-hành)
10. [Kiểm tra hệ thống](#kiểm-tra-hệ-thống)
11. [Phát triển](#phát-triển)
12. [Xử lý sự cố](#xử-lý-sự-cố)

---

## Tổng quan

Hệ thống gồm **giao diện React**, **API Gateway** và **7 microservice Python/FastAPI**. Toàn bộ thành phần được đóng gói và chạy bằng **Docker Compose** trên Windows.


## Kiến trúc

```text
Trình duyệt
    |
    | http://localhost:5173
    v
Frontend React + Nginx
    |
    | http://localhost:8000
    v
API Gateway
    |
    +--> Auth + User Service   :8001
    +--> Tuition Service       :8002
    +--> Payment Service       :8003
    +--> Account Service       :8004
    +--> Transaction Service   :8005
    +--> Notification Service  :8006
    +--> OTP Service           :8007

MySQL 8.4 <--- các service có dữ liệu
Redis 7   <--- OTP
```

Chỉ **API Gateway** và **Frontend** được mở ra máy chủ; các microservice và cơ sở dữ liệu chạy trong mạng Docker riêng.

| Thành phần | Địa chỉ / Cổng | Truy cập |
|---|---|---|
| Frontend | `http://localhost:5173` | Công khai |
| API Gateway (Swagger) | `http://localhost:8000/docs` | Công khai |
| Gateway health | `http://localhost:8000/health` | Công khai |
| Auth + User | `8001` | Nội bộ |
| Tuition | `8002` | Nội bộ |
| Payment | `8003` | Nội bộ |
| Account | `8004` | Nội bộ |
| Transaction | `8005` | Nội bộ |
| Notification | `8006` | Nội bộ |
| OTP | `8007` | Nội bộ |

## Yêu cầu hệ thống

- Windows 10/11
- Docker Desktop (đã tích hợp Docker Compose), chạy ở chế độ **Linux containers**
- PowerShell
- Git (nếu tải mã nguồn bằng Git)

Kiểm tra công cụ:

```powershell
docker --version
docker compose version
docker info
```

## Cài đặt nhanh

### Bước 1 — Tải mã nguồn

```powershell
cd D:\SOA\midterm
git clone <ĐƯỜNG_DẪN_REPOSITORY> tuition-payment-system-2026
cd .\tuition-payment-system-2026\tuition-payment-microservices
```

> [!IMPORTANT]
> Luôn chạy lệnh `docker compose` từ thư mục `tuition-payment-system\`, nơi chứa file `docker-compose.yml`. Không chạy từ thư mục cha.

### Bước 2 — Tạo file `.env`

```powershell
Copy-Item .env.example .env
notepad .env
```

Xem chi tiết các biến tại mục [Cấu hình](#cấu-hình).

### Bước 3 — Khởi động toàn bộ hệ thống

**Cách 1: Docker Compose**

```powershell
docker compose up --build -d
docker compose ps
docker compose logs --tail=100
```

Lệnh `up --build -d` sẽ build image, tạo MySQL/Redis và khởi động 11 container:
Frontend, API Gateway, 7 microservice và 2 cơ sở hạ tầng.

**Cách 2: Script PowerShell**

```powershell
.\setup.ps1
```

Lần chạy đầu tiên script sẽ tạo `.env` rồi tự dừng. Sau khi cấu hình xong `.env`, chạy lại `.\setup.ps1`.

Chờ đến khi mọi service có trạng thái `running` hoặc `healthy`.

### Bước 4 — Kiểm tra

| Mục | Liên kết |
|---|---|
| Giao diện | http://localhost:5173 |
| Swagger | http://localhost:8000/docs |
| Health Gateway | http://localhost:8000/health |

Kiểm tra nhanh tất cả container:

```powershell
docker compose ps
```

Tất cả container cần có trạng thái `running` hoặc `healthy`. Nếu một container
không khởi động, xem log bằng:

```powershell
docker compose logs --tail=200 <tên-service>
```

## Cấu hình

### Biến môi trường chính

```dotenv
# Bảo mật
MYSQL_ROOT_PASSWORD=mat-khau-mysql-doi-moi
JWT_SECRET=chuoi-bi-mat-jwt-it-nhat-32-ky-tu
INTERNAL_SERVICE_TOKEN=token-noi-bo-random

# Tài khoản quản trị
USERNAME_ADMIN=admin
PASSWORD_ADMIN=mat-khau-admin-cua-ban

# Email (SMTP)
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=dia-chi-email-cua-ban
MAIL_PASSWORD=app-password-cua-nha-cung-cap-mail
MAIL_FROM_ADDRESS=dia-chi-email-cua-ban
MAIL_FROM_NAME=iBanking
MAIL_TLS=true

# Redis
REDIS_PASSWORD=
```

### Tên cơ sở dữ liệu mặc định

```dotenv
AUTH_DB_NAME=tuition_auth
TUITION_DB_NAME=tuition_fees
PAYMENT_DB_NAME=tuition_payments
ACCOUNT_DB_NAME=tuition_accounts
TRANSACTION_DB_NAME=tuition_transactions
NOTIFICATION_DB_NAME=tuition_notifications
AUTO_CREATE_SCHEMA=true
```

> [!TIP]
> `AUTO_CREATE_SCHEMA=true` tự động tạo bảng ở lần chạy đầu. Khi triển khai thực tế, hãy dùng migration và đặt giá trị này thành `false`.

Khi bật tùy chọn này, Account Service tự tạo thêm bảng `account_credits` để
lưu lịch sử nạp tiền.

> [!WARNING]
> Không commit file `.env`. Không dùng lại các mật khẩu mẫu trong môi trường công khai hoặc môi trường thật.

### Cấu hình email (SMTP)

SMTP cần thiết để gửi **OTP** và **email xác nhận thanh toán**. Với Gmail, hãy tạo **App Password** thay vì dùng mật khẩu tài khoản Google, rồi điền vào các biến `MAIL_*` ở trên.

Nếu chưa cấu hình SMTP, hệ thống vẫn khởi động được nhưng chức năng gửi email có thể không hoạt động.

## Khởi tạo dữ liệu

### Đăng nhập quản trị

Dùng `USERNAME_ADMIN` và `PASSWORD_ADMIN` trong `.env` để đăng nhập giao diện và thêm học phí cho sinh viên.

### Tạo tài khoản sinh viên

Lệnh sẽ hỏi tương tác từng thông tin:

```powershell
docker compose exec auth-user-service python -m Console.Commands.init_user
```

| Trường | Ghi chú |
|---|---|
| Username / Password / Confirm password | Thông tin đăng nhập |
| Full name | Họ và tên |
| MSSV | Đúng 8 ký tự/chữ số |
| Phone, Email | Email dùng để nhận OTP |

Sau khi tạo thành công, terminal in ra `User ID`. **Hãy lưu lại** để tạo tài khoản thanh toán.

### Tạo tài khoản thanh toán

Thay `<USER_ID>` bằng ID vừa nhận và nhập số dư demo (đơn vị VND, ≥ `0`):

```powershell
docker compose exec account-service python -m Console.Commands.init_bank_account --user-id <USER_ID> --opening-balance 10000000
```

Ví dụ:

```powershell
docker compose exec account-service python -m Console.Commands.init_bank_account --user-id 123 --opening-balance 10000000
```

`init_bank_account` chỉ dùng khi tài khoản thanh toán chưa tồn tại. Nếu tài
khoản đã tồn tại, hãy dùng lệnh nạp thêm ở mục tiếp theo.

## Nạp tiền từ terminal

### Nạp thêm vào tài khoản hiện có

```powershell
docker compose exec account-service python -m Console.Commands.top_up_bank_account `
  --user-id <USER_ID> `
  --amount <SO_TIEN> `
  --reference-id <MA_THAM_CHIEU>
```

Ví dụ:

```powershell
docker compose exec account-service python -m Console.Commands.top_up_bank_account `
  --user-id 123 `
  --amount 500000 `
  --reference-id topup-20261213-001
```

- `--user-id`: ID của sinh viên đã có tài khoản thanh toán.
- `--amount`: số tiền nạp, đơn vị VND, phải lớn hơn `0`.
- `--reference-id`: mã tham chiếu duy nhất; tùy chọn nhưng nên truyền để có thể
  chạy lại lệnh an toàn.

Nếu bỏ `--reference-id`, lệnh sẽ tự tạo UUID. Khi chạy lại đúng cùng
`--reference-id`, `--user-id` và `--amount`, hệ thống không cộng tiền lần hai
và báo giao dịch đã được xử lý trước đó.

### Kiểm tra số dư sau khi nạp

Đăng nhập bằng tài khoản sinh viên trên giao diện hoặc gọi API:

```powershell
curl.exe -H "Authorization: Bearer <ACCESS_TOKEN>" http://localhost:8000/api/accounts/me/balance
```

## Quy trình thanh toán

1. Quản trị đăng nhập và tạo học phí cho sinh viên.
2. Sinh viên đăng nhập, xem danh sách và chi tiết học phí.
3. Hệ thống tạo phiên thanh toán.
4. OTP được tạo và lưu tạm trong Redis, đồng thời gửi tới sinh viên qua email.
5. Sinh viên nhập OTP.
6. Payment Service kiểm tra số dư, trừ tiền và ghi giao dịch.
7. Hệ thống khóa học phí đã thanh toán và gửi email xác nhận.

## Kiểm tra hệ thống

### Kiểm tra health

```powershell
curl.exe http://localhost:8000/health
```

Kết quả mong đợi:

```json
{"success":true,"service":"api-gateway"}
```

### Chạy test backend

Từ thư mục `tuition-payment-microservices`:

```powershell
python -m unittest discover -s services\payment-service\tests -v
python -m unittest discover -s services\account-service\tests -v
python -m unittest discover -s services\transaction-service\tests -v
```

### Build frontend

```powershell
npm --prefix frontend run build
```

## Vận hành

| Mục đích | Lệnh |
|---|---|
| Xem trạng thái | `docker compose ps` |
| Xem log toàn bộ | `docker compose logs -f` |
| Xem log một service | `docker compose logs -f payment-service` |
| Build lại | `docker compose build` |
| Khởi động lại tất cả | `docker compose restart` |
| Dừng (giữ dữ liệu) | `docker compose down` |
| Khởi động lại sau khi dừng | `docker compose up -d` |
| Áp dụng thay đổi cho một service | `docker compose up --build -d auth-user-service` |
| Xem help lệnh nạp tiền | `docker compose exec account-service python -m Console.Commands.top_up_bank_account --help` |

### Xóa dữ liệu và chạy lại từ đầu

> [!CAUTION]
> Lệnh dưới đây **xóa toàn bộ dữ liệu** trong MySQL volume.

```powershell
docker compose down -v
docker compose up --build -d
```

Sau đó tạo lại tài khoản sinh viên và tài khoản thanh toán.

## Phát triển

### Chạy Frontend riêng

Dành cho phát triển giao diện; backend Docker vẫn phải đang chạy.

```powershell
cd frontend
Copy-Item .env.example .env
npm ci
npm run dev
```

Frontend mở tại `http://localhost:5173`, hoặc cổng Vite kế tiếp nếu Docker đã chiếm cổng này.

### Chạy từ mã nguồn, không dùng Docker

Cần MySQL và Redis đang hoạt động, đồng thời cấu hình URL nội bộ, token và biến cơ sở dữ liệu cho từng service. Đây **không phải** luồng khuyến nghị; Docker Compose vẫn là cách ổn định nhất.

### Cấu trúc thư mục

```text
tuition-payment-microservices/
├── api-gateway/                 # API Gateway
├── docker/                      # Dockerfile và cấu hình Nginx
├── frontend/                    # Giao diện React/Vite
├── services/
│   ├── auth-user-service/
│   ├── tuition-service/
│   ├── payment-service/
│   ├── account-service/
│   ├── transaction-service/
│   ├── notification-service/
│   └── otp-service/
├── docker-compose.yml
├── setup.ps1
└── .env.example
```

## Xử lý sự cố

<details>
<summary><b>Docker Desktop chưa chạy</b></summary>

```text
Cannot connect to the Docker daemon
```

Mở Docker Desktop, chờ Docker Engine ở trạng thái đang chạy rồi thử lại.
</details>

<details>
<summary><b>Thiếu file <code>.env</code></b></summary>

```text
Set MYSQL_ROOT_PASSWORD in .env
```

```powershell
Copy-Item .env.example .env
notepad .env
docker compose up --build -d
```
</details>

<details>
<summary><b>Cổng đã được sử dụng</b></summary>

```powershell
netstat -ano | findstr ":5173"
netstat -ano | findstr ":8000"
```

Dừng tiến trình đang chiếm cổng, hoặc đổi mapping cổng trong `docker-compose.yml`.
</details>

<details>
<summary><b>Service không khởi động</b></summary>

```powershell
docker compose ps
docker compose logs --tail=200 <tên-service>
```

Sau khi sửa `.env` hoặc mã nguồn:

```powershell
docker compose up --build -d
```
</details>

<details>
<summary><b>Không nhận được OTP qua email</b></summary>

1. Kiểm tra các biến `MAIL_*` trong `.env`.
2. Kiểm tra App Password và nhà cung cấp SMTP.
3. Xem log:

```powershell
docker compose logs --tail=200 notification-service
docker compose logs --tail=200 otp-service
```
</details>

<details>
<summary><b>Xem log để chẩn đoán lỗi chung</b></summary>

```powershell
docker compose logs --tail=100 api-gateway
docker compose logs --tail=100 payment-service
docker compose logs --tail=200
```
</details>
