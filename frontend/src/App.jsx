
import { useEffect, useState } from "react";

import Login from "./pages/auth/Login";
import Homepage from "./pages/homepage/HomePage";
import TransactionHistory from "./pages/transaction/TransactionHistory";
import Tuition from "./pages/tuition/Tuition";
import StudentInfo from "./pages/tuition/StudentInfo";
import TuitionDetail from "./pages/tuition/TuitionDetail";
import PaymentConfirm from "./pages/tuition/PaymentConfirm";
import PaymentResult from "./pages/tuition/PaymentResult";
import AdminTuitionFee from "./pages/admin/AdminTuitionFee";


import {
    getProfile,
    getRole,
    getStoredUser,
    logout,
    hasSession,
    AUTH_LOGOUT_EVENT,
    tokenStorage,
    getErrorMessage
} from "./lib/api";

const pages = {
    home: Homepage,
    "transaction-history": TransactionHistory,
    tuition: Tuition,
    "student-info": StudentInfo,
    "tuition-detail": TuitionDetail,
    "payment-confirm": PaymentConfirm,
    "payment-result": PaymentResult
};

export default function App() {
    const [user, setUser] = useState(null);
    const [role, setRole] = useState(null);
    const [page, setPage] = useState("home");
    const [pageData, setPageData] = useState(null);

    function navigate(nextPage, data = null) {
        setPage(nextPage);
        setPageData(data);
        window.scrollTo({ top: 0 });
    }
    const [authError, setAuthError] = useState("");
    const [checking, setChecking] = useState(true);

    // Kiểm tra phiên đăng nhập khi mở hoặc F5 website
    useEffect(() => {
        let cancelled = false;

        async function restoreSession() {
            if (!hasSession()) {
                if (!cancelled) setChecking(false);
                return;
            }

            try {
                const savedRole = getRole();

                if (savedRole === "admin") {
                    // Chỉ khôi phục Admin khi có token và user đã lưu
                    const savedUser = getStoredUser();

                    if (!savedUser || !tokenStorage.getAccess()) {
                        throw new Error("Phiên Admin không hợp lệ");
                    }

                    if (!cancelled) {
                        setUser(savedUser);
                        setRole("admin");
                    }
                } else if (savedRole === "student") {
                    // Sinh viên được kiểm tra lại bằng Backend
                    const profile = await getProfile();

                    if (!cancelled) {
                        setUser(profile);
                        setRole("student");
                    }
                } else {
                    throw new Error("Vai trò tài khoản không hợp lệ");
                }
            } catch (error) {
                if (!cancelled) {
                    logout();
                    setUser(null);
                    setRole(null);

                    if (error?.response?.status !== 401) {
                        setAuthError(
                            getErrorMessage(
                                error,
                                "Không thể khôi phục phiên đăng nhập"
                            )
                        );
                    }
                }
            } finally {
                if (!cancelled) {
                    setChecking(false);
                }
            }
        }

        restoreSession();

        return () => {
            cancelled = true;
        };
    }, []);

    // Tự đăng xuất khi hệ thống báo phiên hết hạn
    useEffect(() => {
        function onForceLogout(event) {
            logout();
            setUser(null);
            setRole(null);
            setPage("home");
            setChecking(false);
            setAuthError(
                event.detail?.reason || "Phiên đăng nhập đã hết hạn"
            );
        }

        window.addEventListener(
            AUTH_LOGOUT_EVENT,
            onForceLogout
        );

        return () => {
            window.removeEventListener(
                AUTH_LOGOUT_EVENT,
                onForceLogout
            );
        };
    }, []);

    // Đăng nhập thành công
    function handleLogin(profile, loginRole) {
        setAuthError("");
        setUser(profile);
        setRole(loginRole || "student");
        setPage("home");
    }

    // Đăng xuất thủ công
    function handleLogout() {
        logout();
        setUser(null);
        setRole(null);
        setPage("home");
        setAuthError("");
    }

    // Đang kiểm tra phiên
    if (checking) {
        return (
            <p style={{ textAlign: "center", marginTop: 40 }}>
                Đang xác thực tài khoản...
            </p>
        );
    }

    // Chưa đăng nhập
    if (!user) {
        return (
            <>
                {authError && (
                    <p
                        role="alert"
                        style={{
                            color: "red",
                            textAlign: "center"
                        }}
                    >
                        {authError}
                    </p>
                )}

                <Login onLogin={handleLogin} />
            </>
        );
    }

    // Trang Admin
    if (role === "admin") {
        return (
            <AdminTuitionFee
                user={user}
                onLogout={handleLogout}
            />
        );
    }

    // Trang Sinh viên
    const CurrentPage = pages[page] || Homepage;

    return (
        <CurrentPage
            user={user}
            token={tokenStorage.getAccess()}
            data={pageData}
            onNavigate={navigate}
            onLogout={handleLogout}
        />
    );
}
