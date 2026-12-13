import { useCallback, useEffect, useState } from "react";
import "./AdminTuitionFee.css";
import {
    createTuitionFee,
    getAdminTuitionFees,
    getErrorMessage
} from "../../lib/api";

const formatMoney = (value) =>
    new Intl.NumberFormat("vi-VN").format(Number(value) || 0) + " đ";

const emptyForm = {
    mssv: "",
    title: "",
    amount: "",
    due_date: "",
    description: ""
};

export default function AdminTuitionFee({ user, onLogout }) {
    const [form, setForm] = useState(emptyForm);
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [loadingFees, setLoadingFees] = useState(false);
    const [message, setMessage] = useState(null);
    const [fees, setFees] = useState([]);

    const loadFees = useCallback(async () => {
        setLoadingFees(true);

        try {
            const list = await getAdminTuitionFees();
            setFees(Array.isArray(list) ? list : []);
        } catch (err) {
            setMessage({
                type: "error",
                text: getErrorMessage(err, "Không tải được danh sách học phí.")
            });
        } finally {
            setLoadingFees(false);
        }
    }, []);

    useEffect(() => {
        loadFees();
    }, [loadFees]);

    function update(field, value) {
        setForm((current) => ({ ...current, [field]: value }));
        setErrors((current) => ({ ...current, [field]: undefined }));
    }

    function validate() {
        const nextErrors = {};

        if (!form.mssv.trim()) {
            nextErrors.mssv = "Vui lòng nhập MSSV của sinh viên.";
        }

        if (!form.title.trim()) {
            nextErrors.title = "Nhập tiêu đề khoản học phí.";
        } else if (form.title.trim().length > 255) {
            nextErrors.title = "Tiêu đề tối đa 255 ký tự.";
        }

        const amount = Number(form.amount);
        if (!Number.isInteger(amount) || amount <= 0) {
            nextErrors.amount = "Số tiền phải là số nguyên dương (VND).";
        }

        if (!form.due_date) {
            nextErrors.due_date = "Chọn hạn nộp.";
        }

        setErrors(nextErrors);
        return Object.keys(nextErrors).length === 0;
    }

    async function handleSubmit(event) {
        event.preventDefault();
        setMessage(null);

        if (!validate()) return;

        setSubmitting(true);

        try {
            const created = await createTuitionFee({
                mssv: form.mssv.trim().toUpperCase(),
                title: form.title.trim(),
                amount: Number(form.amount),
                due_date: form.due_date,
                description: form.description.trim()
            });

            // Tải lại từ database để danh sách admin luôn dùng trạng thái mới nhất.
            await loadFees();

            setMessage({
                type: "ok",
                text: `Đã tạo khoản học phí #${created.id} – ${created.title}.`
            });

            // Giữ MSSV để admin có thể tạo thêm khoản cho cùng sinh viên.
            setForm({
                ...emptyForm,
                mssv: form.mssv
            });
        } catch (err) {
            const status = err?.response?.status;
            let text = getErrorMessage(err, "Tạo học phí thất bại.");

            if (status === 403) text = "Tài khoản không có quyền admin.";
            if (status === 422) {
                text = "Dữ liệu không hợp lệ: " + formatValidation(err);
            }
            if (status === 404) {
                text = "Không tìm thấy sinh viên đang hoạt động với MSSV đã nhập.";
            }
            if (status === 500) {
                text = "Lỗi máy chủ khi tạo khoản học phí.";
            }

            setMessage({ type: "error", text });
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="pf">
            <header className="pf-topbar">
                <div className="pf-brand">
                    <img src="/Logo.png" alt="" />
                    iBanking
                </div>

                <div className="pf-topbar-right">
                    <span>
                        <i className="bx bxs-user-circle"></i>{" "}
                        {user?.username || "admin"}
                    </span>

                    <button
                        className="pf-btn pf-btn-ghost pf-btn-sm"
                        type="button"
                        onClick={onLogout}
                    >
                        <i className="bx bx-log-out"></i> Đăng xuất
                    </button>
                </div>
            </header>

            <main className="pf-main">
                <div className="pf-grid">
                    {/* Form tạo học phí */}
                    <section className="pf-card">
                        <h2>Tạo học phí</h2>
                        <p className="pf-sub">
                            Tạo khoản học phí cho sinh viên. Sinh viên đăng nhập
                            sẽ thấy và thanh toán qua VNPay.
                        </p>

                        {message && (
                            <div
                                className={`pf-alert ${
                                    message.type === "ok"
                                        ? "pf-alert-ok"
                                        : "pf-alert-error"
                                }`}
                                role="alert"
                            >
                                {message.text}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} noValidate>
                            <div className="pf-field">
                                <label htmlFor="mssv">Mã số sinh viên (MSSV)</label>
                                <input
                                    id="mssv"
                                    className="pf-mono"
                                    placeholder="Ví dụ: 522H0113"
                                    value={form.mssv}
                                    onChange={(event) =>
                                        update("mssv", event.target.value)
                                    }
                                />
                                {errors.mssv && (
                                    <span className="pf-field-error">
                                        {errors.mssv}
                                    </span>
                                )}
                            </div>

                            <div className="pf-field">
                                <label htmlFor="title">Tiêu đề</label>
                                <input
                                    id="title"
                                    placeholder="Nhập tên khoản học phí"
                                    value={form.title}
                                    onChange={(event) =>
                                        update("title", event.target.value)
                                    }
                                />
                                {errors.title && (
                                    <span className="pf-field-error">
                                        {errors.title}
                                    </span>
                                )}
                            </div>

                            <div className="pf-field">
                                <label htmlFor="amount">Số tiền (VND)</label>
                                <input
                                    id="amount"
                                    type="text"
                                    inputMode="numeric"
                                    placeholder="Ví dụ: 5.000.000"
                                    value={
                                        form.amount
                                            ? new Intl.NumberFormat("vi-VN").format(
                                                  Number(form.amount)
                                              )
                                            : ""
                                    }
                                    onChange={(event) =>
                                        update(
                                            "amount",
                                            event.target.value
                                                .replace(/\D/g, "")
                                                .replace(/^0+/, "")
                                        )
                                    }
                                />

                                {errors.amount ? (
                                    <span className="pf-field-error">
                                        {errors.amount}
                                    </span>
                                ) : (
                                    form.amount && (
                                        <span className="pf-hint">
                                            {formatMoney(form.amount)}
                                            {Number(form.amount) < 5000 &&
                                                " – Yêu cầu tối thiểu 5.000 đ"}
                                        </span>
                                    )
                                )}
                            </div>

                            <div className="pf-field">
                                <label htmlFor="due_date">Hạn nộp</label>
                                <input
                                    id="due_date"
                                    type="date"
                                    value={form.due_date}
                                    onChange={(event) =>
                                        update("due_date", event.target.value)
                                    }
                                />
                                {errors.due_date && (
                                    <span className="pf-field-error">
                                        {errors.due_date}
                                    </span>
                                )}
                            </div>

                            <div className="pf-field">
                                <label htmlFor="description">
                                    Mô tả (không bắt buộc)
                                </label>
                                <textarea
                                    id="description"
                                    placeholder="Nhập mô tả nếu cần"
                                    value={form.description}
                                    onChange={(event) =>
                                        update("description", event.target.value)
                                    }
                                />
                            </div>

                            <button
                                className="pf-btn pf-btn-primary pf-btn-block"
                                type="submit"
                                disabled={submitting}
                            >
                                {submitting ? "Đang tạo..." : "Tạo học phí"}
                            </button>
                        </form>
                    </section>

                    {/* Danh sách học phí lấy trực tiếp từ backend */}
                    <section className="pf-card pf-recent-card">
                        <div className="pf-card-head">
                            <div>
                                <h2>Danh sách học phí</h2>
                                <p className="pf-sub">
                                    Trạng thái được tải từ dữ liệu trên máy chủ.
                                </p>
                            </div>

                            <button
                                className="pf-btn pf-btn-ghost pf-btn-sm"
                                type="button"
                                onClick={loadFees}
                                disabled={loadingFees}
                            >
                                {loadingFees ? "Đang tải..." : "Làm mới"}
                            </button>
                        </div>

                        {loadingFees && fees.length === 0 ? (
                            <div className="pf-empty">
                                Đang tải danh sách học phí...
                            </div>
                        ) : fees.length === 0 ? (
                            <div className="pf-empty">
                                Chưa có khoản học phí nào.
                            </div>
                        ) : (
                            <div className="pf-table-wrap">
                                <table className="pf-table">
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Khoản học phí</th>
                                            <th>Số tiền</th>
                                            <th>MSSV</th>
                                            <th>Hạn nộp</th>
                                            <th>Trạng thái</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {fees.map((fee) => (
                                            <tr key={fee.id}>
                                                <td>{fee.id}</td>
                                                <td>
                                                    <div>{fee.title}</div>
                                                    {fee.fullname && (
                                                        <small>{fee.fullname}</small>
                                                    )}
                                                </td>
                                                <td className="pf-num">
                                                    {formatMoney(fee.amount)}
                                                </td>
                                                <td className="pf-mono">
                                                    {fee.mssv || "—"}
                                                </td>
                                                <td>{formatDate(fee.due_date)}</td>
                                                <td>
                                                    <span
                                                        className={`pf-badge pf-badge-${String(
                                                            fee.status || ""
                                                        ).toUpperCase()}`}
                                                    >
                                                        {fee.status || "—"}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
            </main>
        </div>
    );
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(
        /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value
    );

    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleDateString("vi-VN");
}

function formatValidation(err) {
    const data = err?.response?.data;
    const list = Array.isArray(data?.detail)
        ? data.detail
        : Array.isArray(data?.msg)
          ? data.msg
          : null;

    if (!list) return getErrorMessage(err);

    return list
        .map((item) => `${(item.loc || []).slice(-1)[0]}: ${item.msg}`)
        .join("; ");
}