import { useCallback, useEffect, useRef, useState } from "react";

import { getPaymentStatus, getPaymentErrorMessage } from "../../lib/api";
import {
    TuitionLayout,
    formatMoney,
    formatTime,
    maskEmail,
    readPendingPayment,
    savePendingPayment
} from "./Tuition";

const POLL_EVERY_MS = 3000;
const MAX_POLLS = 20; // poll backend state for up to 60 seconds

/* =====================================================
   BƯỚC 3: KẾT QUẢ THANH TOÁN
   Vào trang sau khi Payment Service hoàn tất xử lý.
===================================================== */

export default function PaymentResult({ user, data, onNavigate, onLogout }) {
    const [pending] = useState(readPendingPayment);
    const orderId = String(data?.orderId || pending?.orderId || "");


    const [result, setResult] = useState(data?.payment || null); // PaymentResponse from backend
    const [checking, setChecking] = useState(false);
    const [error, setError] = useState("");
    const polls = useRef(0);

    const status = String(
        result?.status || ""
    ).toUpperCase();

    const isSuccess = status === "SUCCESS";

    const isFailed = status === "FAILED";

    const isCancelled = false;

    const isPending =
        !isSuccess &&
        !isFailed &&
        !isCancelled;
    
    // Không có đơn nào -> về bước 1
    useEffect(() => {
        if (!orderId) onNavigate?.("tuition");
    }, [orderId, onNavigate]);

    // Keep the result page URL free of transient query parameters.
    useEffect(() => {
        if (window.location.search) window.history.replaceState({}, "", window.location.pathname);
    }, []);

    const check = useCallback(async () => {
        if (!orderId) return;
        setChecking(true);
        setError("");
        try {
            setResult(await getPaymentStatus(orderId));
        } catch (err) {
            setError(getPaymentErrorMessage(err, "Không kiểm tra được trạng thái thanh toán."));
        } finally {
            setChecking(false);
        }
    }, [orderId]);

    useEffect(() => {
        check();
    }, [check]);

    // Retry briefly if the service reports a pending state.
    useEffect(() => {
        if (!result || !isPending || polls.current >= MAX_POLLS) return;
        const timer = setTimeout(() => {
            polls.current += 1;
            check();
        }, POLL_EVERY_MS);
        return () => clearTimeout(timer);
    }, [result, isPending, check]);

    // Đã có kết quả cuối cùng -> xoá đơn chờ
    useEffect(() => {
        if (isSuccess || isFailed || isCancelled) savePendingPayment(null);
    }, [isSuccess, isFailed, isCancelled, result]);

    if (!orderId) return null;

    const amount = result?.amount ?? pending?.amount;
    const rows = [
        ["Mã đơn hàng", orderId],
        ["Mã giao dịch", result?.id || orderId],
        ["Thời gian", formatTime(pending?.createdAt)],
        ["Người nộp tiền", pending?.payerName || user?.fullname || "—"],
        ["Sinh viên", pending?.student?.fullname || "—"],
        ["Mã sinh viên", pending?.student?.mssv || "—"],
        ["Nội dung", pending?.fee?.title || "Thanh toán học phí"]
    ];

    const head = isSuccess
        ? { icon: "bx-check", tone: "", title: "Thanh toán học phí thành công!", text: <>Giao dịch đã được ghi nhận. Email xác nhận đã gửi tới <b>{maskEmail(pending?.payerEmail || user?.email || "")}</b>.</> }
        : isFailed || isCancelled
            ? { icon: "bx-x", tone: "tp-result-failed", title: "Thanh toán không thành công", 
                text:
                    result?.failure_reason || "Giao dịch không thành công. Học phí chưa được thanh toán."
            }   
            : { icon: "bx-time-five", tone: "tp-result-pending", title: "Đang xử lý thanh toán", text: "Backend đang xử lý giao dịch. Trang sẽ tự cập nhật, bạn có thể bấm kiểm tra lại." };

    return (
        <TuitionLayout user={user} step={3} onNavigate={onNavigate} onLogout={onLogout}>
            <section className={`tp-card tp-result-card ${head.tone}`}>
                <div className="tp-result-head">
                    <div className="tp-result-icon">
                        <i className={`bx ${checking && !result ? "bx-loader-alt bx-spin" : head.icon}`}></i>
                    </div>
                    <h1>{(result || isCancelled)? head.title : "Đang kiểm tra giao dịch..."}</h1>
                    {(result || isCancelled) && <p>{head.text}</p>}
                </div>

                {error && (
                    <div className="tp-alert tp-alert-error" style={{ margin: "16px 28px 0" }}>
                        <i className="bx bx-error-circle"></i>
                        <span>{error}</span>
                    </div>
                )}

                <div className="tp-receipt">
                    <span className="tp-eyebrow">Chi tiết giao dịch</span>
                    <dl>
                        {rows.map(([k, v]) => (
                            <div key={k}>
                                <dt>{k}</dt>
                                <dd>{v}</dd>
                            </div>
                        ))}
                        <div>
                            <dt>Số tiền</dt>
                            <dd className="tp-amount">{formatMoney(amount)} VND</dd>
                        </div>
                    </dl>
                </div>

                <div className="tp-result-actions">
                    {isPending ? (
                        <button className="tp-btn tp-btn-outline" type="button" onClick={check} disabled={checking}>
                            <i className={`bx ${checking ? "bx-loader-alt bx-spin" : "bx-refresh"}`}></i>
                            <span>{checking ? "Đang kiểm tra..." : "Kiểm tra lại"}</span>
                        </button>
                    ) : (
                        <button className="tp-btn tp-btn-outline" type="button" onClick={() => window.print()}>
                            <i className="bx bx-download"></i>
                            <span>Lưu biên lai</span>
                        </button>
                    )}
                    <button className="tp-btn tp-btn-primary" type="button" onClick={() => onNavigate?.("home")}>
                        <span>Về trang chủ</span>
                    </button>
                </div>

                <button className="tp-link-btn" type="button" onClick={() => onNavigate?.("tuition")}>
                    {isFailed ? "Quay lại trang học phí để thử lại" : "Thanh toán khoản học phí khác"}
                </button>
            </section>
        </TuitionLayout>
    );
}
