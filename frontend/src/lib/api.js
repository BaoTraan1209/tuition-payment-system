import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const ACCESS_KEY = "access_token";
const ROLE_KEY = "auth_role";
const USER_KEY = "auth_user";

export const tokenStorage = {
    getAccess: () => localStorage.getItem(ACCESS_KEY),
    set({ access_token }) {
        if (access_token) localStorage.setItem(ACCESS_KEY, access_token);
    },
    clear() { localStorage.removeItem(ACCESS_KEY); }
};

export const AUTH_LOGOUT_EVENT = "auth:logout";

function forceLogout(reason) {
    tokenStorage.clear();
    window.dispatchEvent(new CustomEvent(AUTH_LOGOUT_EVENT, { detail: { reason } }));
}

const api = axios.create({
    baseURL: API_URL,
    withCredentials: true,
    headers: { "Content-Type": "application/json" }
});
const refreshClient = axios.create({
    baseURL: API_URL,
    withCredentials: true,
    headers: { "Content-Type": "application/json" }
});
const NO_REFRESH_URLS = ["/api/auth/login", "/api/auth/refresh"];

api.interceptors.request.use((config) => {
    const token = tokenStorage.getAccess();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

let refreshPromise = null;
async function refreshAccessToken() {
    // Backend giữ refresh token trong HttpOnly cookie; JavaScript không đọc cookie này.
    const response = await refreshClient.post("/api/auth/refresh");
    const data = response.data?.data ?? response.data;
    if (!data?.access_token) throw new Error("Backend không trả về access token mới.");
    tokenStorage.set(data);
    return data.access_token;
}

function getFreshAccessToken() {
    if (!refreshPromise) refreshPromise = refreshAccessToken().finally(() => { refreshPromise = null; });
    return refreshPromise;
}

api.interceptors.response.use((response) => response, async (error) => {
    const original = error.config;
    const url = original?.url || "";
    if (error.response?.status !== 401 || !original || original._retry || NO_REFRESH_URLS.some((item) => url.includes(item))) {
        return Promise.reject(error);
    }
    original._retry = true;
    try {
        original.headers.Authorization = `Bearer ${await getFreshAccessToken()}`;
        return api(original);
    } catch (refreshError) {
        forceLogout("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        return Promise.reject(refreshError);
    }
});

const unwrap = (response) => response.data?.data ?? response.data;

export function getErrorMessage(error, fallback = "Có lỗi xảy ra") {
    if (error?.isAxiosError && !error.response) {
        return "Không nhận được phản hồi từ backend. Kiểm tra API Gateway và các service đang chạy.";
    }
    const value = error?.response?.data?.msg ?? error?.response?.data?.detail;
    if (Array.isArray(value)) return value.map((item) => `${(item.loc || []).slice(-1)[0] ?? ""}: ${item.msg}`).join("; ");
    return (typeof value === "string" && value) || error?.message || fallback;
}

export default api;

export async function login(username, password) {
    const data = unwrap(await api.post("/api/auth/login", { username, password }));
    if (!data?.access_token) throw new Error("Đăng nhập không trả về access token.");
    tokenStorage.set(data);
    localStorage.setItem(ROLE_KEY, data.role || "student");
    localStorage.setItem(USER_KEY, JSON.stringify(data.user || {}));
    return { ...data, role: data.role || "student" };
}
export async function getProfile() { return unwrap(await api.get("/api/auth/me")); }
export const getRole = () => localStorage.getItem(ROLE_KEY);
export function getStoredUser() {
    try { return JSON.parse(localStorage.getItem(USER_KEY) || "null"); } catch { return null; }
}
export function logout() {
    tokenStorage.clear();
    localStorage.removeItem(ROLE_KEY);
    localStorage.removeItem(USER_KEY);
}
export const hasSession = () => Boolean(tokenStorage.getAccess());

export async function getAdminStudents() {
    return unwrap(await api.get("/api/user/students", { params: { limit: 500 } }));
}
export async function createTuitionFee({ mssv, title, amount, due_date, description }) {
    const normalizedMssv = mssv.trim().toUpperCase();
    const students = await getAdminStudents();
    const student = students.find((item) => String(item.mssv || "").trim().toUpperCase() === normalizedMssv);
    if (!student) throw new Error("Không tìm thấy sinh viên đang hoạt động với MSSV này.");
    return unwrap(await api.post("/api/tuition-fees/create", {
        user_id: student.id,
        title: title.trim(),
        amount: Number(amount),
        due_date,
        description: description || null
    }));
}
export async function getAdminTuitionFees() {
    return unwrap(await api.get("/api/tuition-fees/admin/all", { params: { limit: 500 } }));
}
export async function getTuitionFees() { return unwrap(await api.get("/api/tuition-fees/me")); }
export async function getTuitionFee(id) { return unwrap(await api.get(`/api/tuition-fees/${encodeURIComponent(id)}`)); }
export async function createPayment(tuition_fee_id, otp, idempotency_key) {
    return unwrap(await api.post("/api/payment/create", {
        tuition_fee_id: Number(tuition_fee_id),
        otp,
        idempotency_key
    }));
}
export async function getPaymentHistory() {
    return unwrap(await api.get("/api/payment/history"));
}
export async function getTransactionHistory() {
    return unwrap(await api.get("/transactions/me"));
}
export async function getPaymentStatus(payment_id) {
    return unwrap(await api.get(`/api/payment/status/${encodeURIComponent(payment_id)}`));
}
export async function getBalance() { return unwrap(await api.get("/api/accounts/me/balance")); }
export async function getTuitionFeesByMssv(mssv) {
    return unwrap(await api.get(`/api/tuition-fees/student/${encodeURIComponent(mssv)}`));
}
export async function sendPaymentOtp(tuition_fee_id) {
    return unwrap(await api.post("/api/payment/otp/send", null, {
        params: { tuition_fee_id: Number(tuition_fee_id) }
    }));
}

const ERROR_VI = {
    "Invalid OTP": "Mã OTP không đúng.",
    "OTP not found or expired": "Mã OTP đã hết hạn hoặc không tồn tại. Vui lòng gửi mã mới.",
    "Maximum OTP attempts exceeded": "Đã nhập sai OTP quá số lần cho phép. Vui lòng gửi mã mới.",
    "Please wait before requesting another OTP": "Vui lòng đợi trước khi gửi lại mã OTP.",
    "Failed to send OTP email": "Không gửi được email OTP. Vui lòng thử lại.",
    "Notification delivery failed": "Không gửi được thông báo. Vui lòng thử lại.",
    "User email not found.": "Tài khoản chưa có email để nhận mã OTP.",
    "This tuition fee has already been paid": "Khoản học phí này đã được thanh toán.",
    "Tuition fee not found": "Không tìm thấy khoản học phí.",
    "Payment not found": "Không tìm thấy giao dịch."
};
export function getPaymentErrorMessage(error, fallback = "Thanh toán thất bại.") {
    const message = getErrorMessage(error, fallback);
    return ERROR_VI[message] || message;
}
