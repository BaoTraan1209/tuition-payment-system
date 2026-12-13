import api from "@/lib/api";
import { mockRequestOtp } from "./mockBackend";
import { USE_MOCK } from "./tuitionService";

const unwrap = (res) => res.data?.data ?? res.data;

/**
 * Gửi (hoặc gửi lại) mã OTP về email người nộp tiền.
 * Trả về: { expiresIn (giây), sentTo, demoCode? }
 */
export async function requestOtp(paymentId) {
    if (USE_MOCK) return mockRequestOtp(paymentId);

    // BE: POST /otps/request { payment_id }
    const data = unwrap(await api.post("/otps/request", { payment_id: paymentId })) || {};
    return {
        expiresIn: data.expires_in ?? 300,
        sentTo: data.email || data.sent_to || ""
    };
}

export default { requestOtp };
