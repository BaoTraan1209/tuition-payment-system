import { useEffect, useRef, useState } from "react";

import {
    sendPaymentOtp,
    createPayment,
    getPaymentErrorMessage
} from "../../lib/api";
import {
    TuitionLayout,
    PayerCard,
    formatMoney,
    formatDate,
    maskEmail,
    savePendingPayment
} from "./Tuition";

const OTP_LENGTH = 6;
const RESEND_AFTER = 60; // giây - đúng với PAYMENT_OTP_RESEND_COOLDOWN của BE

/* =====================================================
   BƯỚC 2: XÁC NHẬN + OTP -> PAYMENT SERVICE XỬ LÝ
   Nhận từ Tuition: data = { fee, student }
===================================================== */

export default function PaymentConfirm({ user, data, onNavigate, onLogout }) {
    const fee = data?.fee;
    const student = data?.student;
    const payerEmail = user?.email || "";

    const [agreeTerms, setAgreeTerms] = useState(false);
    const [agreeInfo, setAgreeInfo] = useState(false);
    const [sending, setSending] = useState(false);
    const [payError, setPayError] = useState("");

    // ---------------- OTP ----------------
    const [otpOpen, setOtpOpen] = useState(false);
    const [otpInfo, setOtpInfo] = useState(null); // { expiresAt, sentAt }
    const [otpDigits, setOtpDigits] = useState(Array(OTP_LENGTH).fill(""));
    const [otpError, setOtpError] = useState("");
    const [verifying, setVerifying] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [resending, setResending] = useState(false);
    const [now, setNow] = useState(Date.now());
    const otpRefs = useRef([]);
    const idempotencyKey = useRef(crypto.randomUUID());

    const canSend = Boolean(fee) && agreeTerms && agreeInfo && Boolean(payerEmail) && !sending;

    // Vào thẳng trang này (F5, chưa chọn khoản) -> quay về bước 1
    useEffect(() => {
        if (!fee) onNavigate?.("tuition");
    }, [fee, onNavigate]);

    /* -------------------- GỬI OTP -------------------- */

    async function requestOtp() {
        idempotencyKey.current = crypto.randomUUID();
        const result = await sendPaymentOtp(fee.id);
        const sentAt = Date.now();
        setNow(sentAt);
        setOtpInfo({
            expiresAt: sentAt + (result?.expires_in ?? 300) * 1000,
            sentAt
        });
        setOtpDigits(Array(OTP_LENGTH).fill(""));
        setOtpError("");
        setTimeout(() => otpRefs.current[0]?.focus(), 50);
    }

    async function handleSendOtp() {
        if (!canSend) return;
        setSending(true);
        setPayError("");
        try {
            await requestOtp();
            setOtpOpen(true);
        } catch (error) {
            setPayError(getPaymentErrorMessage(error, "Không gửi được mã OTP."));
        } finally {
            setSending(false);
        }
    }

    async function handleResend() {
        setResending(true);
        try {
            await requestOtp();
        } catch (error) {
            setOtpError(getPaymentErrorMessage(error, "Không gửi lại được mã OTP."));
        } finally {
            setResending(false);
        }
    }

    /* -------------------- ĐỒNG HỒ OTP -------------------- */

    useEffect(() => {
        if (!otpOpen) return;
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [otpOpen]);

    const secondsLeft = otpInfo ? Math.max(0, Math.ceil((otpInfo.expiresAt - now) / 1000)) : 0;
    const resendIn = otpInfo ? Math.max(0, RESEND_AFTER - Math.floor((now - otpInfo.sentAt) / 1000)) : 0;
    const otpValue = otpDigits.join("");
    const otpExpired = otpInfo && secondsLeft === 0;
    const busy = verifying || processing;

    function handleOtpChange(index, value) {
        const digits = value.replace(/\D/g, "");
        const next = [...otpDigits];

        if (!digits) {
            next[index] = "";
            setOtpDigits(next);
            return;
        }

        // Hỗ trợ dán cả mã 6 số
        digits.split("").slice(0, OTP_LENGTH - index).forEach((d, i) => {
            next[index + i] = d;
        });
        setOtpDigits(next);
        setOtpError("");
        otpRefs.current[Math.min(index + digits.length, OTP_LENGTH - 1)]?.focus();
    }

    function handleOtpKeyDown(index, event) {
        if (event.key === "Backspace" && !otpDigits[index] && index > 0) {
            otpRefs.current[index - 1]?.focus();
        }
        if (event.key === "Enter") handleVerify();
    }

    /* -------------------- XÁC THỰC OTP VÀ XỬ LÝ THANH TOÁN -------------------- */

    async function handleVerify() {
        if (otpValue.length !== OTP_LENGTH || busy || otpExpired) return;
        setVerifying(true);
        setOtpError("");

        try {
            // Backend xác thực OTP và thực hiện thanh toán trong cùng request.
            setProcessing(true);
            const result = await createPayment(fee.id, otpValue, idempotencyKey.current);
            const orderId = String(result.order_id);
            const pendingPayment = {
                orderId,
                paymentId: result.id,
                amount: result.amount ?? fee.amount,
                fee: { id: fee.id, title: fee.title, due_date: fee.due_date },
                student,
                payerName: user?.fullname || "",
                payerEmail,
                createdAt: result.created_at || new Date().toISOString()
            };
            savePendingPayment(pendingPayment);
            onNavigate?.("payment-result", { orderId, paymentId: result.id, payment: result });
        } catch (error) {
            setProcessing(false);
            setOtpError(getPaymentErrorMessage(error, "Xác thực OTP thất bại."));
            setOtpDigits(Array(OTP_LENGTH).fill(""));
            otpRefs.current[0]?.focus();
        } finally {
            setVerifying(false);
        }
    }

    if (!fee) return null;

    /* =====================================================
       RENDER
    ===================================================== */

    return (
        <>
            <TuitionLayout user={user} step={2} onNavigate={onNavigate} onLogout={onLogout}>
                <div className="tp-page-heading">
                    <h1>Xác nhận thanh toán</h1>
                    <p>Vui lòng kiểm tra kỹ thông tin trước khi thực hiện giao dịch.</p>
                </div>

                {/* THÔNG TIN SINH VIÊN */}
                <section className="tp-card tp-student-card">
                    <div className="tp-student-card-head">
                        <div className="tp-avatar-soft tp-lg">
                            <i className="bx bxs-graduation"></i>
                        </div>
                        <div>
                            <span className="tp-eyebrow">Thông tin sinh viên</span>
                            <h2>{student?.fullname || "—"}</h2>
                        </div>
                        <span className="tp-badge tp-badge-ok">
                            <i className="bx bx-check-circle"></i> {student?.isOwn ? "Học phí của bạn" : "Nộp hộ"}
                        </span>
                    </div>
                    <div className="tp-info-grid">
                        <InfoItem icon="bx bx-id-card" label="Mã sinh viên" value={student?.mssv || "—"} />
                        <InfoItem icon="bx bx-calendar" label="Hạn nộp" value={formatDate(fee.due_date)} />
                    </div>
                </section>

                <div className="tp-grid-confirm">
                    <div className="tp-col">
                        <PayerCard user={user} compact />

                        {/* CHI TIẾT THANH TOÁN */}
                        <section className="tp-card">
                            <div className="tp-section-title">
                                <div className="tp-title-icon">
                                    <i className="bx bx-receipt"></i>
                                </div>
                                <h2>Chi tiết thanh toán</h2>
                            </div>

                            <ul className="tp-line-items">
                                <li>
                                    <div>
                                        <strong>{fee.title}</strong>
                                        {fee.description && <small>{fee.description}</small>}
                                    </div>
                                    <span>{formatMoney(fee.amount)} VND</span>
                                </li>
                            </ul>

                            <div className="tp-grand-total">
                                <span>Tổng thanh toán</span>
                                <strong>{formatMoney(fee.amount)} VND</strong>
                            </div>
                        </section>
                    </div>

                    <div className="tp-col">
                        {/* PHƯƠNG THỨC THANH TOÁN */}
                        <section className="tp-card">
                            <div className="tp-section-title">
                                <div className="tp-title-icon">
                                    <i className="bx bx-credit-card"></i>
                                </div>
                                <h2>Phương thức thanh toán</h2>
                            </div>

                            <div className="tp-account-box">
                                <i className="bx bxs-bank"></i>
                                <div>
                                    <small>Phương thức</small>
                                    <strong>Tài khoản thanh toán iBanking</strong>
                                </div>
                            </div>

                            <dl className="tp-money-list">
                                <div>
                                    <dt>1. Xác thực</dt>
                                    <dd>OTP gửi tới {maskEmail(payerEmail) || "email"}</dd>
                                </div>
                                <div>
                                    <dt>2. Thanh toán</dt>
                                    <dd>Trừ từ số dư tài khoản iBanking</dd>
                                </div>
                                <div className="tp-divider">
                                    <dt>Số tiền</dt>
                                    <dd className="tp-accent">{formatMoney(fee.amount)} VND</dd>
                                </div>
                            </dl>
                        </section>

                        {/* THỎA THUẬN */}
                        <section className="tp-card">
                            <div className="tp-section-title">
                                <div className="tp-title-icon">
                                    <i className="bx bx-shield-quarter"></i>
                                </div>
                                <h2>Thỏa thuận thanh toán</h2>
                            </div>

                            <div className="tp-terms-box">
                                <p>1. Mã OTP có hiệu lực trong thời gian được thông báo và chỉ sử dụng một lần.</p>
                                <p>2. Sau khi xác thực OTP, hệ thống sẽ trừ số dư tài khoản của bạn.</p>
                                <p>3. Học phí được ghi nhận khi giao dịch xử lý thành công.</p>
                            </div>

                            <label className="tp-check">
                                <input
                                    type="checkbox"
                                    checked={agreeInfo}
                                    onChange={(e) => setAgreeInfo(e.target.checked)}
                                />
                                <span>
                                    Tôi đã kiểm tra thông tin sinh viên <b>{student?.fullname}</b> và số tiền{" "}
                                    <b>{formatMoney(fee.amount)} VND</b> là chính xác.
                                </span>
                            </label>

                            <label className="tp-check">
                                <input
                                    type="checkbox"
                                    checked={agreeTerms}
                                    onChange={(e) => setAgreeTerms(e.target.checked)}
                                />
                                <span>
                                    Tôi đồng ý với <b>điều khoản thanh toán</b> của hệ thống.
                                </span>
                            </label>
                        </section>
                    </div>
                </div>

                {payError && (
                    <div className="tp-alert tp-alert-error">
                        <i className="bx bx-error-circle"></i>
                        <span>{payError}</span>
                    </div>
                )}

                {!payerEmail && (
                    <div className="tp-alert tp-alert-warn">
                        <i className="bx bx-envelope"></i>
                        <span>Tài khoản chưa có email nên không thể nhận mã OTP.</span>
                    </div>
                )}

                <div className="tp-action-bar">
                    <button
                        className="tp-btn tp-btn-ghost"
                        type="button"
                        onClick={() => onNavigate?.("tuition", { mssv: student?.mssv })}
                    >
                        <i className="bx bx-chevron-left"></i>
                        <span>Quay lại</span>
                    </button>

                    <button
                        className="tp-btn tp-btn-primary tp-btn-lg"
                        type="button"
                        disabled={!canSend}
                        onClick={handleSendOtp}
                        title={!canSend ? "Cần đồng ý các điều khoản" : ""}
                    >
                        <i className={`bx ${sending ? "bx-loader-alt bx-spin" : "bx-lock-alt"}`}></i>
                        <span>{sending ? "Đang gửi OTP..." : "Xác nhận giao dịch"}</span>
                    </button>
                </div>
            </TuitionLayout>

            {otpOpen && renderOtpModal()}
        </>
    );

    /* =====================================================
       OTP MODAL
    ===================================================== */

    function renderOtpModal() {
        const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
        const ss = String(secondsLeft % 60).padStart(2, "0");

        return (
            <div className="tuition-page">
                <div className="tp-modal" role="dialog" aria-modal="true">
                    <div className="tp-modal-content">
                        <button
                            className="tp-close-modal"
                            type="button"
                            onClick={() => setOtpOpen(false)}
                            aria-label="Đóng"
                            disabled={processing}
                        >
                            <i className="bx bx-x"></i>
                        </button>

                        <div className="tp-modal-icon">
                            <i className="bx bx-envelope"></i>
                        </div>

                        <h2>Xác thực OTP</h2>
                        <p>
                            Mã OTP gồm 6 chữ số đã được gửi tới email <b>{maskEmail(payerEmail)}</b>
                        </p>

                        <div className="tp-modal-amount">{formatMoney(fee.amount)} VND</div>

                        <div className="tp-otp-inputs">
                            {otpDigits.map((digit, i) => (
                                <input
                                    key={i}
                                    ref={(el) => (otpRefs.current[i] = el)}
                                    value={digit}
                                    inputMode="numeric"
                                    maxLength={OTP_LENGTH}
                                    aria-label={`Số OTP thứ ${i + 1}`}
                                    onChange={(e) => handleOtpChange(i, e.target.value)}
                                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                                    disabled={busy || otpExpired}
                                />
                            ))}
                        </div>

                        <p className={`tp-otp-timer ${secondsLeft <= 30 ? "tp-warn" : ""}`}>
                            {processing
                                ? "Payment Service đang xử lý thanh toán..."
                                : otpExpired
                                    ? "Mã OTP đã hết hạn."
                                    : <>Mã hết hạn sau <b>{mm}:{ss}</b></>}
                        </p>

                        {otpError && (
                            <div className="tp-alert tp-alert-error">
                                <i className="bx bx-error-circle"></i>
                                <span>{otpError}</span>
                            </div>
                        )}

                        <div className="tp-modal-buttons">
                            <button
                                className="tp-cancel-btn"
                                type="button"
                                onClick={() => setOtpOpen(false)}
                                disabled={processing}
                            >
                                Hủy
                            </button>
                            <button
                                className="tp-confirm-btn"
                                type="button"
                                onClick={handleVerify}
                                disabled={otpValue.length !== OTP_LENGTH || busy || otpExpired}
                            >
                                {processing ? "Đang thanh toán..." : verifying ? "Đang xác thực..." : "Xác nhận & thanh toán"}
                            </button>
                        </div>

                        <button
                            className="tp-link-btn"
                            type="button"
                            onClick={handleResend}
                            disabled={resendIn > 0 || resending || busy}
                        >
                            {resending
                                ? "Đang gửi lại..."
                                : resendIn > 0
                                    ? `Gửi lại mã sau ${resendIn}s`
                                    : "Gửi lại mã OTP"}
                        </button>
                    </div>
                </div>
            </div>
        );
    }
}

function InfoItem({ icon, label, value }) {
    return (
        <div className="tp-info-item">
            <i className={icon}></i>
            <div>
                <small>{label}</small>
                <strong>{value}</strong>
            </div>
        </div>
    );
}
