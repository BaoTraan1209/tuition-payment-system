import api from "@/lib/api";
import { mockCreatePayment, mockConfirmPayment, mockCancelPayment } from "./mockBackend";
import { USE_MOCK } from "./tuitionService";

const unwrap = (res) => res.data?.data ?? res.data;

/**
 * Tạo giao dịch thanh toán cho TOÀN BỘ khoản chưa đóng.
 * Trả về: { paymentId, amount }
 */
export async function createPayment({ mssv, tuitionIds, payerEmail }) {
    if (USE_MOCK) return mockCreatePayment(mssv, tuitionIds, payerEmail);

    // BE hiện tại: POST /payments { tuition_id } -> mỗi lần 1 khoản
    if (tuitionIds.length !== 1) {
        throw new Error("BE hiện chỉ nhận 1 tuition_id cho mỗi giao dịch.");
    }
    const data = unwrap(await api.post("/payments", { tuition_id: tuitionIds[0] }));
    return { paymentId: data.payment_id, amount: Number(data.amount) };
}

/**
 * Xác nhận giao dịch bằng OTP.
 * Trả về: { transactionCode, paidAt, amount, balanceAfter }
 */
export async function confirmPayment(paymentId, otp) {
    if (USE_MOCK) return mockConfirmPayment(paymentId, otp);

    // BE: POST /payments/confirm { payment_id, otp }
    const data = unwrap(await api.post("/payments/confirm", { payment_id: paymentId, otp }));
    return {
        transactionCode: data.transaction_code || data.transaction_id || `#${paymentId}`,
        paidAt: data.paid_at ? new Date(data.paid_at).getTime() : Date.now(),
        amount: Number(data.amount),
        balanceAfter: data.balance_after != null ? Number(data.balance_after) : null
    };
}

/** Huỷ giao dịch đang chờ (người dùng đóng hộp OTP) */
export async function cancelPayment(paymentId) {
    if (USE_MOCK) return mockCancelPayment(paymentId);
    // BE chưa có API huỷ -> giao dịch PENDING sẽ tự hết hạn phía BE
}

export default { createPayment, confirmPayment, cancelPayment };
