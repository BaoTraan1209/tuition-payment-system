import { useCallback, useEffect, useMemo, useState } from "react";
import "./Tuition.css";

import {
    getTuitionFees,
    getTuitionFeesByMssv,
    getPaymentHistory,
    getErrorMessage
} from "../../lib/api";

/* =====================================================
   HELPERS DÙNG CHUNG (PaymentConfirm, PaymentResult cũng import)
===================================================== */

export const formatMoney = (value) =>
    new Intl.NumberFormat("vi-VN").format(Math.round(Number(value) || 0));

export const formatDate = (value) => {
    if (!value) return "—";
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("vi-VN");
};

export const formatTime = (value) => {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });
};

export const maskEmail = (email = "") => {
    const [name, domain] = email.split("@");
    if (!domain) return email;
    return `${name.slice(0, 2)}${"*".repeat(Math.min(Math.max(name.length - 2, 3), 5))}@${domain}`;
};

// Lưu giao dịch gần nhất để hiển thị biên lai.
export const PENDING_PAYMENT_KEY = "pending_tuition_payment";

export function readPendingPayment() {
    try {
        return JSON.parse(localStorage.getItem(PENDING_PAYMENT_KEY) || "null");
    } catch {
        return null;
    }
}

export function savePendingPayment(value) {
    try {
        if (value) localStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify(value));
        else localStorage.removeItem(PENDING_PAYMENT_KEY);
    } catch {
        /* bỏ qua */
    }
}

export function feeStatus(status) {
    const value = String(status || "").toUpperCase();
    if (value === "PAID" || value === "SUCCESS") return { label: "Đã thanh toán", tone: "tp-paid" };
    if (value === "PENDING") return { label: "Đang xử lý", tone: "tp-processing" };
    if (value === "OVERDUE") return { label: "Quá hạn", tone: "tp-unpaid" };
    if (value === "FAILED") return { label: "Thất bại", tone: "tp-unpaid" };
    return { label: "Chưa thanh toán", tone: "tp-unpaid" };
}

const STEPS = ["Chọn khoản học phí", "Xác nhận & OTP", "Kết quả thanh toán"];

const MENU = [
    ["home", "bx bx-home-alt-2", "Trang chủ"],
    ["tuition", "bx bxs-graduation", "Học phí"],
    ["transaction-history", "bx bx-history", "Lịch sử giao dịch"]
];

/* =====================================================
   KHUNG TRANG DÙNG CHUNG: sidebar + banner + thanh 3 bước
===================================================== */

export function TuitionLayout({ user, step, onNavigate, onLogout, children }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    return (
        <div className="app tuition-page">
            {/* ================= SIDEBAR (giống Trang chủ) ================= */}
            <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
                <div className="brand">
                    <div className="brand-icon">
                        <i className="bx bxs-bank"></i>
                    </div>
                    <div>
                        <h2>iBanking</h2>
                    </div>
                </div>

                <div className="user-card">
                    <div className="avatar">
                        <i className="bx bxs-user"></i>
                    </div>
                    <div className="user-info">
                        <h3>{user?.fullname || "Chưa cập nhật"}</h3>
                        <p>MSSV: {user?.mssv || "Chưa liên kết"}</p>
                    </div>
                </div>

                <nav className="menu">
                    {MENU.map(([key, icon, label]) => (
                        <a
                            key={key}
                            href="#"
                            className={`menu-item ${key === "tuition" ? "active" : ""}`}
                            onClick={(event) => {
                                event.preventDefault();
                                setSidebarOpen(false);
                                onNavigate?.(key);
                            }}
                        >
                            <i className={icon}></i>
                            <span>{label}</span>
                        </a>
                    ))}
                </nav>

                <button className="logout-btn" type="button" onClick={onLogout}>
                    <i className="bx bx-log-out"></i>
                    <span>Đăng xuất</span>
                </button>
            </aside>

            <div
                className={`sidebar-overlay ${sidebarOpen ? "show" : ""}`}
                onClick={() => setSidebarOpen(false)}
            ></div>

            {/* ================= MAIN ================= */}
            <main className="main-content">
                <header className="mobile-topbar">
                    <button className="menu-toggle" type="button" onClick={() => setSidebarOpen(true)}>
                        <i className="bx bx-menu"></i>
                    </button>
                    <strong>iBanking</strong>
                    <span style={{ width: 39 }}></span>
                </header>

                <div className="tp-page-content">
                    {/* ---------- BANNER ---------- */}
                    <section className="tp-tuition-banner">
                        <div className="tp-banner-content">
                            <h1>Thanh toán học phí</h1>
                            <h3>Nhanh chóng - An toàn - Tiện lợi</h3>
                        </div>
                        <div className="tp-banner-image">
                            <div className="tp-book tp-book-one"></div>
                            <div className="tp-book tp-book-two"></div>
                            <div className="tp-graduation-cap">
                                <i className="bx bxs-graduation"></i>
                            </div>
                            <div className="tp-tuition-paper">
                                <strong>HỌC PHÍ</strong>
                                <span></span>
                                <span></span>
                                <span></span>
                                <span></span>
                            </div>
                        </div>
                    </section>

                    {/* ---------- STEPPER ---------- */}
                    <ol className="tp-stepper">
                        {STEPS.map((label, index) => {
                            const number = index + 1;
                            const state = number < step ? "tp-done" : number === step ? "tp-current" : "";
                            return (
                                <li key={label} className={`tp-step ${state}`}>
                                    <span className="tp-step-dot">
                                        {number < step ? <i className="bx bx-check"></i> : number}
                                    </span>
                                    <span className="tp-step-label">{label}</span>
                                </li>
                            );
                        })}
                    </ol>

                    {children}
                </div>
            </main>
        </div>
    );
}

/* Thẻ "Người nộp tiền" - lấy từ tài khoản đăng nhập, không sửa được */
export function PayerCard({ user, compact = false }) {
    const fields = [
        ["Họ và tên", user?.fullname],
        ["Số điện thoại", user?.phone],
        ["Email", user?.email]
    ];

    return (
        <section className={`tp-card ${compact ? "tp-compact" : ""}`}>
            <div className="tp-section-title">
                <div className="tp-title-icon">
                    <i className="bx bx-user"></i>
                </div>
                <div>
                    <h2>Người nộp tiền</h2>
                </div>
                <span className="tp-lock-tag">
                    <i className="bx bx-lock-alt"></i> Không chỉnh sửa
                </span>
            </div>

            <div className="tp-readonly-fields">
                {fields.map(([label, value]) => (
                    <div className="tp-form-group" key={label}>
                        <label>{label}</label>
                        <input value={value || "Chưa cập nhật"} readOnly disabled />
                    </div>
                ))}
            </div>
        </section>
    );
}

/* =====================================================
   BƯỚC 1: CHỌN KHOẢN HỌC PHÍ
===================================================== */

const MSSV_PATTERN = /^[0-9A-Za-z]{8}$/;

export default function Tuition({ user, data, onNavigate, onLogout }) {
    const myMssv = (user?.mssv || "").toUpperCase();

    // Ô tra cứu chỉ dùng khi nộp cho sinh viên khác
    const [mssv, setMssv] = useState(data?.mssv && data.mssv !== myMssv ? data.mssv : "");
    const [student, setStudent] = useState(null); // { fullname, mssv, isOwn }
    const [fees, setFees] = useState([]);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const unpaid = useMemo(() => fees.filter((f) => String(f.status).toUpperCase() === "UNPAID"), [fees]);
    const totalDue = unpaid.reduce((sum, f) => sum + (Number(f.amount) || 0), 0);

    /* ---------- Học phí của chính mình ---------- */
    const loadMine = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const list = await getTuitionFees();
            setStudent({ fullname: user?.fullname, mssv: user?.mssv, isOwn: true });
            setFees(Array.isArray(list) ? list : []);
        } catch (err) {
            setStudent(null);
            setFees([]);
            setError(getErrorMessage(err, "Không tải được học phí."));
        } finally {
            setLoading(false);
        }
    }, [user?.fullname, user?.mssv]);

    /* ---------- Học phí của sinh viên khác ---------- */
    const loadByMssv = useCallback(async (value) => {
        const query = value.trim().toUpperCase();

        if (!query || query === myMssv) {
            setMssv("");
            loadMine();
            return;
        }

        if (!MSSV_PATTERN.test(query)) {
            setError("MSSV gồm 8 ký tự chữ và số, ví dụ 522H0113.");
            return;
        }

        setLoading(true);
        setError("");
        try {
            const result = await getTuitionFeesByMssv(query);
            setStudent({ ...result.student, isOwn: false });
            setFees(Array.isArray(result.fees) ? result.fees : []);
        } catch (err) {
            setError(
                err?.response?.status === 404
                    ? (query !== myMssv ? "Backend hiện chỉ cho phép xem học phí của tài khoản đang đăng nhập." : "Không tìm thấy học phí cho MSSV này.")
                    : getErrorMessage(err, "Không tra cứu được học phí.")
            );
        } finally {
            setLoading(false);
        }
    }, [myMssv, loadMine]);

    // Vào trang: hiện học phí của mình (hoặc SV đang xem khi bấm "Quay lại")
    useEffect(() => {
        if (data?.mssv && data.mssv !== myMssv) loadByMssv(data.mssv);
        else loadMine();

        getPaymentHistory()
            .then((list) => setHistory(Array.isArray(list) ? list.slice(0, 5) : []))
            .catch(() => setHistory([]));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function handleSearch(event) {
        event.preventDefault();
        loadByMssv(mssv);
    }

    function payFee(fee) {
        onNavigate?.("payment-confirm", { fee, student });
    }

    return (
        <TuitionLayout user={user} step={1} onNavigate={onNavigate} onLogout={onLogout}>
            <div className="tp-grid-2">
                <PayerCard user={user} />

                {/* TRA CỨU MSSV */}
                <section className="tp-card">
                    <div className="tp-section-title">
                        <div className="tp-title-icon">
                            <i className="bx bx-search-alt"></i>
                        </div>
                        <div>
                            <h2>Thông tin học phí</h2>
                            <p>Tra cứu các khoản học phí của tài khoản đang đăng nhập</p>
                        </div>
                    </div>

                    <form className="tp-search-row" onSubmit={handleSearch}>
                        <div className="tp-form-group">
                            <label htmlFor="mssv">Mã số sinh viên</label>
                            <input
                                id="mssv"
                                value={mssv}
                                maxLength={8}
                                placeholder="Nhập MSSV của bạn để tra cứu học phí"
                                autoComplete="off"
                                onChange={(e) => {
                                    setMssv(e.target.value.toUpperCase());
                                    setError("");
                                }}
                            />
                        </div>

                        <button className="tp-btn tp-btn-primary" type="submit" disabled={loading}>
                            <i className={`bx ${loading ? "bx-loader-alt bx-spin" : "bx-search"}`}></i>
                            <span>{loading ? "Đang tra cứu..." : "Tra cứu"}</span>
                        </button>
                    </form>

                    {error && (
                        <div className="tp-alert tp-alert-error">
                            <i className="bx bx-error-circle"></i>
                            <span>{error}</span>
                        </div>
                    )}


                    {student && !student.isOwn && (
                        <button
                            className="tp-link-btn tp-link-left"
                            type="button"
                            onClick={() => {
                                setMssv("");
                                loadMine();
                            }}
                        >
                            <i className="bx bx-arrow-back"></i> Xem học phí của tôi
                        </button>
                    )}
                </section>
            </div>

            {/* DANH SÁCH KHOẢN HỌC PHÍ */}
            <section className={`tp-card ${loading ? "tp-is-loading" : ""}`}>
                <div className="tp-card-head">
                    <div>
                        <h2>Khoản cần thanh toán</h2>
                    </div>
                </div>

                {loading && !student ? (
                    <div>
                        <div className="tp-skeleton" />
                        <div className="tp-skeleton" />
                        <div className="tp-skeleton tp-short" />
                    </div>
                ) : (
                    <div className="tp-table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    <th>STT</th>
                                    <th>Nội dung thu</th>
                                    <th>Hạn nộp</th>
                                    <th className="tp-num">Số tiền (VND)</th>
                                    <th className="tp-center">Trạng thái</th>
                                    <th className="tp-center">Thao tác</th>
                                </tr>
                            </thead>
                            <tbody>
                                {fees.map((fee, i) => {
                                    const info = feeStatus(fee.status);
                                    const canPay = String(fee.status).toUpperCase() === "UNPAID";
                                    return (
                                        <tr key={fee.id} className={canPay ? "" : "tp-row-paid"}>
                                            <td>{i + 1}</td>
                                            <td>
                                                <div className="tp-fee-name">{fee.title}</div>
                                                {fee.description && <small className="tp-fee-desc">{fee.description}</small>}
                                            </td>
                                            <td>{formatDate(fee.due_date)}</td>
                                            <td className="tp-num">{formatMoney(fee.amount)}</td>
                                            <td className="tp-center">
                                                <span className={`tp-status ${info.tone}`}>{info.label}</span>
                                            </td>
                                            <td className="tp-center">
                                                {canPay ? (
                                                    <button
                                                        className="tp-btn tp-btn-primary tp-btn-sm"
                                                        type="button"
                                                        onClick={() => payFee(fee)}
                                                    >
                                                        <span>Thanh toán</span>
                                                        <i className="bx bx-chevron-right"></i>
                                                    </button>
                                                ) : (
                                                    <span className="tp-muted">—</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}

                                {fees.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="tp-empty">
                                            <i className="bx bx-receipt"></i>
                                            Chưa có khoản học phí nào.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {/* LỊCH SỬ GẦN ĐÂY */}
            {history.length > 0 && (
                <section className="tp-card">
                    <div className="tp-card-head">
                        <div>
                            <h2>Thanh toán gần đây</h2>
                            <p>5 giao dịch học phí mới nhất của bạn</p>
                        </div>
                    </div>

                    <div className="tp-table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    <th>Mã đơn</th>
                                    <th>Thời gian</th>
                                    <th className="tp-num">Số tiền (VND)</th>
                                    <th className="tp-center">Trạng thái</th>
                                </tr>
                            </thead>
                            <tbody>
                                {history.map((item, index) => {
                                    const info = feeStatus(item.status);
                                    return (
                                        <tr key={item.order_id || index}>
                                            <td className="tp-code">{item.order_id}</td>
                                            <td>{formatTime(item.created_at)}</td>
                                            <td className="tp-num">{formatMoney(item.amount)}</td>
                                            <td className="tp-center">
                                                <span className={`tp-status ${info.tone}`}>{info.label}</span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </TuitionLayout>
    );
}
