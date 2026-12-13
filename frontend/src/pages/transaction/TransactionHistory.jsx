import { useCallback, useEffect, useMemo, useState } from "react";
import { getTransactionHistory } from "../../lib/api";
import "./TransactionHistory.css";

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);

    return date.toLocaleString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function formatMoney(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "0";
    return new Intl.NumberFormat("vi-VN").format(Math.abs(amount));
}

function normalizeStatus(status) {
    const value = String(status || "").toUpperCase();

    if (["SUCCESS", "PAID", "COMPLETED"].includes(value)) {
        return { label: "Thành công", className: "success" };
    }

    if (["PENDING", "PROCESSING", "WAITING"].includes(value)) {
        return { label: "Đang xử lý", className: "pending" };
    }

    if (["FAILED", "CANCELLED", "CANCELED", "ERROR"].includes(value)) {
        return { label: "Thất bại", className: "failed" };
    }

    return { label: status || "Không xác định", className: "" };
}

function normalizePayment(payment, index) {
    const amount = Number(payment?.amount ?? 0);

    return {
        id: payment?.id || `payment-${index}`,
        dateValue: payment?.created_at || null,
        date: formatDate(payment?.created_at),
        type: "tuition",
        typeName: "Thanh toán học phí",
        amount: Number.isFinite(amount) ? amount : 0,
        status: normalizeStatus(payment?.status),
        code: payment?.id ? `#${payment.id}` : "—",
        transactionNo: payment?.id ? String(payment.id) : "—",
        responseCode: payment?.failure_reason || "—",
    };
}

function TransactionHistory({ user, onNavigate, onLogout }) {
    const fullname = user?.fullname || user?.full_name || "Chưa cập nhật";
    const mssv = user?.mssv || "Chưa liên kết";

    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [allData, setAllData] = useState([]);
    const [currentData, setCurrentData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMessage, setErrorMessage] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [toastMessage, setToastMessage] = useState("");
    const [showToast, setShowToast] = useState(false);

    const pageSize = 5;

    const showToastMessage = useCallback((message) => {
        setToastMessage(message);
        setShowToast(true);
        window.setTimeout(() => setShowToast(false), 2500);
    }, []);

    const fetchPaymentHistory = useCallback(async () => {
        try {
            setLoading(true);
            setErrorMessage("");

            const response = await getTransactionHistory();

            // api.js đã unwrap response.data.data. Các nhánh dự phòng giúp
            // component tương thích nếu response được trả về ở dạng bọc khác.
            const payments = Array.isArray(response)
                ? response
                : Array.isArray(response?.data)
                    ? response.data
                    : Array.isArray(response?.items)
                        ? response.items
                        : [];

            const formatted = payments
                .map(normalizePayment)
                .sort((a, b) => {
                    const dateA = a.dateValue ? new Date(a.dateValue).getTime() : 0;
                    const dateB = b.dateValue ? new Date(b.dateValue).getTime() : 0;
                    return dateB - dateA;
                });

            setAllData(formatted);
            setCurrentData(formatted);
            setCurrentPage(1);
        } catch (error) {
            console.error("Cannot load payment history:", error);
            setAllData([]);
            setCurrentData([]);
            setErrorMessage(
                error?.response?.data?.msg ||
                error?.response?.data?.detail ||
                "Không thể tải lịch sử thanh toán. Vui lòng thử lại."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchPaymentHistory();
    }, [fetchPaymentHistory]);

    const handleSearch = () => {
        if (fromDate && toDate && fromDate > toDate) {
            showToastMessage("Ngày bắt đầu không được lớn hơn ngày kết thúc.");
            return;
        }

        const filtered = allData.filter((item) => {
            if (!item.dateValue) return !fromDate && !toDate;

            const itemDate = new Date(item.dateValue);
            if (Number.isNaN(itemDate.getTime())) return false;

            // So sánh theo ngày địa phương để lọc đúng khoảng ngày người dùng chọn.
            const year = itemDate.getFullYear();
            const month = String(itemDate.getMonth() + 1).padStart(2, "0");
            const day = String(itemDate.getDate()).padStart(2, "0");
            const dateKey = `${year}-${month}-${day}`;

            return (!fromDate || dateKey >= fromDate) && (!toDate || dateKey <= toDate);
        });

        setCurrentData(filtered);
        setCurrentPage(1);
        showToastMessage(`Tìm thấy ${filtered.length} giao dịch thanh toán học phí.`);
    };

    const handleReset = () => {
        setFromDate("");
        setToDate("");
        setCurrentData(allData);
        setCurrentPage(1);
    };

    const totalPages = Math.ceil(currentData.length / pageSize);
    const start = (currentPage - 1) * pageSize;
    const pageData = useMemo(
        () => currentData.slice(start, start + pageSize),
        [currentData, start]
    );

    const handlePrevious = () => setCurrentPage((page) => Math.max(1, page - 1));
    const handleNext = () => setCurrentPage((page) => Math.min(totalPages, page + 1));

    return (
        <div className="app">
            <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
                <div className="brand">
                    <div className="brand-icon"><i className="bx bxs-bank"></i></div>
                    <h2>iBanking</h2>
                </div>

                <div className="user-card">
                    <div className="avatar"><i className="bx bxs-user"></i></div>
                    <div className="user-info">
                        <h3>{fullname}</h3>
                        <p>MSSV: {mssv}</p>
                    </div>
                </div>

                <nav className="menu">
                    <a href="#" className="menu-item" onClick={(event) => { event.preventDefault(); onNavigate?.("home"); }}>
                        <i className="bx bx-home-alt-2"></i><span>Trang chủ</span>
                    </a>
                    <a href="#" className="menu-item" onClick={(event) => { event.preventDefault(); onNavigate?.("tuition"); }}>
                        <i className="bx bxs-graduation"></i><span>Học phí</span>
                    </a>
                    <a href="#" className="menu-item active" onClick={(event) => { event.preventDefault(); onNavigate?.("transaction-history"); }}>
                        <i className="bx bx-history"></i><span>Lịch sử giao dịch</span>
                    </a>
                </nav>

                <button className="logout-btn" onClick={onLogout} type="button">
                    <i className="bx bx-log-out"></i><span>Đăng xuất</span>
                </button>
            </aside>

            <div
                className={`sidebar-overlay ${sidebarOpen ? "show" : ""}`}
                onClick={() => setSidebarOpen(false)}
            ></div>

            <main className="main-content">
                <header className="mobile-topbar">
                    <button type="button" onClick={() => setSidebarOpen(true)} aria-label="Mở menu">
                        <i className="bx bx-menu"></i>
                    </button>
                    <strong>iBanking</strong>
                    <button type="button" aria-label="Thông báo">
                        <i className="bx bx-bell"></i>
                    </button>
                </header>

                <section className="page">
                    <div className="page-header">
                        <div><h1>Lịch sử giao dịch</h1></div>
                    </div>

                    <section className="filter-card">
                        <div className="filter-group">
                            <label htmlFor="fromDate">Từ ngày</label>
                            <input
                                type="date"
                                id="fromDate"
                                value={fromDate}
                                max={toDate || undefined}
                                onChange={(event) => setFromDate(event.target.value)}
                            />
                        </div>

                        <div className="filter-group">
                            <label htmlFor="toDate">Đến ngày</label>
                            <input
                                type="date"
                                id="toDate"
                                value={toDate}
                                min={fromDate || undefined}
                                onChange={(event) => setToDate(event.target.value)}
                            />
                        </div>

                        <div className="filter-group">
                            <label htmlFor="transactionType">Loại giao dịch</label>
                            <select id="transactionType" value="tuition" disabled>
                                <option value="tuition">Thanh toán học phí</option>
                            </select>
                        </div>

                        <button className="search-btn" type="button" onClick={handleSearch} disabled={loading}>
                            <i className="bx bx-search"></i><span>Tìm kiếm</span>
                        </button>
                        <button className="search-btn" type="button" onClick={handleReset} disabled={loading}>
                            <i className="bx bx-refresh"></i><span>Đặt lại</span>
                        </button>
                    </section>

                    <section className="history-card">
                        <div className="history-header">
                            <h2>Danh sách thanh toán học phí</h2>
                            <span>Tổng số: {currentData.length} giao dịch</span>
                        </div>

                        <div className="table-wrapper">
                            <table>
                                <thead>
                                    <tr>
                                        <th>STT</th>
                                        <th>Ngày giao dịch</th>
                                        <th>Loại giao dịch</th>
                                        <th>Số tiền</th>
                                        <th>Trạng thái</th>
                                        <th>Mã giao dịch</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loading ? (
                                        <tr><td colSpan="6" style={{ textAlign: "center", padding: "35px" }}>Đang tải lịch sử thanh toán...</td></tr>
                                    ) : errorMessage ? (
                                        <tr>
                                            <td colSpan="6" style={{ textAlign: "center", padding: "35px", color: "#dc2626" }}>
                                                <div>{errorMessage}</div>
                                                <button type="button" onClick={fetchPaymentHistory} style={{ marginTop: 12 }}>Thử lại</button>
                                            </td>
                                        </tr>
                                    ) : pageData.length === 0 ? (
                                        <tr><td colSpan="6" style={{ textAlign: "center", padding: "35px", color: "#7e7070" }}>Chưa có lịch sử thanh toán học phí</td></tr>
                                    ) : (
                                        pageData.map((item, index) => {
                                            const realIndex = start + index + 1;
                                            const statusClass = item.status.className;
                                            return (
                                                <tr key={item.id}>
                                                    <td>{realIndex}</td>
                                                    <td>{item.date}</td>
                                                    <td>
                                                        <div className="transaction-type">
                                                            <i className="bx bx-book-open"></i>
                                                            <span>{item.typeName}</span>
                                                        </div>
                                                    </td>
                                                    <td className="money out">- {formatMoney(item.amount)} VND</td>
                                                    <td>
                                                        <span className={`status ${statusClass}`}>
                                                            <span className="status-dot"></span>
                                                            {item.status.label}
                                                        </span>
                                                    </td>
                                                    <td>{item.code}</td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {!loading && !errorMessage && totalPages > 1 && (
                            <div className="pagination">
                                <button type="button" onClick={handlePrevious} disabled={currentPage === 1} aria-label="Trang trước">
                                    <i className="bx bx-chevron-left"></i>
                                </button>
                                {Array.from({ length: totalPages }, (_, index) => {
                                    const pageNumber = index + 1;
                                    return (
                                        <button
                                            key={pageNumber}
                                            type="button"
                                            className={currentPage === pageNumber ? "active-page" : ""}
                                            onClick={() => setCurrentPage(pageNumber)}
                                        >
                                            {pageNumber}
                                        </button>
                                    );
                                })}
                                <button type="button" onClick={handleNext} disabled={currentPage === totalPages} aria-label="Trang sau">
                                    <i className="bx bx-chevron-right"></i>
                                </button>
                            </div>
                        )}
                    </section>
                </section>
            </main>

            <div className={`toast ${showToast ? "show" : ""}`}>
                <i className="bx bx-info-circle"></i><span>{toastMessage}</span>
            </div>
        </div>
    );
}

export default TransactionHistory;
