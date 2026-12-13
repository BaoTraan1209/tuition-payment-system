import api from "@/lib/api";
import { mockLookupTuition, mockGetBalance } from "./mockBackend";

// Mặc định dùng dữ liệu giả lập. Khi BE xong: VITE_USE_MOCK=false trong .env
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== "false";

const unwrap = (res) => res.data?.data ?? res.data;

const isPaid = (t) =>
    t.is_paid === true ||
    String(t.status || "").toUpperCase() === "PAID";

/**
 * Tra cứu học phí theo MSSV.
 * Trả về: { mssv, fullname, faculty, semester, tuitions: [{ tuitionId, title, amount, dueDate, status, processing }] }
 */
export async function lookupTuition(mssv) {
    if (USE_MOCK) return mockLookupTuition(mssv);

    // BE: GET /tuitions/{mssv} -> [{ tuition_id, mssv, fullname, amount, status, ... }]
    const rows = unwrap(await api.get(`/tuitions/${encodeURIComponent(mssv)}`)) || [];
    if (rows.length === 0) {
        const error = new Error("Không tìm thấy học phí của MSSV này.");
        error.response = { status: 404 };
        throw error;
    }

    return {
        mssv: rows[0].mssv,
        fullname: rows[0].fullname,
        faculty: rows[0].faculty || "",
        semester: rows[0].semester || "",
        tuitions: rows.map((t) => ({
            tuitionId: t.tuition_id,
            title: t.title || t.description || `Học phí (mã ${t.tuition_id})`,
            amount: Number(t.amount),
            dueDate: t.due_date || "",
            status: isPaid(t) ? "PAID" : "UNPAID",
            processing: String(t.status || "").toUpperCase() === "PROCESSING"
        }))
    };
}

/** Số dư khả dụng của người nộp tiền */
export async function getBalance() {
    if (USE_MOCK) return mockGetBalance();

    // BE: GET /accounts/me/balance -> { payer_id, balance, status }
    const data = unwrap(await api.get("/accounts/me/balance"));
    return { balance: Number(data.balance), accountNumber: data.account_number || "" };
}

export default { lookupTuition, getBalance, USE_MOCK };
