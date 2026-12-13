/*
 * =====================================================
 *  MOCK BACKEND (chỉ dùng để demo khi BE chưa xong)
 * =====================================================
 *  Mô phỏng đúng các quy tắc nghiệp vụ của đề bài:
 *   - Chỉ thanh toán TOÀN BỘ khoản học phí chưa đóng
 *   - Số dư phải >= số tiền cần thanh toán
 *   - OTP 6 số, hết hạn sau 5 phút, chỉ dùng 1 lần,
 *     gắn với đúng 1 giao dịch (mã cũ bị vô hiệu khi gửi lại)
 *   - 1 khoản học phí đang được xử lý thì không cho
 *     tạo giao dịch thứ 2 (tránh thanh toán trùng)
 *   - Thành công: trừ số dư, đánh dấu đã đóng, lưu lịch sử
 *
 *  Tắt mock: tạo file .env ở FE với dòng
 *      VITE_USE_MOCK=false
 * =====================================================
 */

const STORAGE_KEY = "ibanking_mock_db_v1";
const OTP_TTL_MS = 5 * 60 * 1000;
const PAYMENT_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function initialDb() {
    return {
        balance: 30000000,
        accountNumber: "1029 384 756",
        students: {
            "522H0113": {
                mssv: "522H0113",
                fullname: "Nguyễn Văn A",
                faculty: "Công nghệ thông tin",
                semester: "HK1 2026 - 2027",
                tuitions: [
                    { tuitionId: 101, title: "Học phí tín chỉ (18 tín chỉ)", amount: 12500000, dueDate: "15/11/2026", status: "UNPAID" },
                    { tuitionId: 102, title: "Phí cơ sở vật chất", amount: 1000000, dueDate: "15/11/2026", status: "UNPAID" },
                    { tuitionId: 103, title: "Bảo hiểm y tế (BHYT)", amount: 680400, dueDate: "30/11/2026", status: "UNPAID" },
                    { tuitionId: 104, title: "Phí đoàn - hội", amount: 200000, dueDate: "30/09/2026", status: "PAID" }
                ]
            },
            "522H0245": {
                mssv: "522H0245",
                fullname: "Trần Thị Bình",
                faculty: "Quản trị kinh doanh",
                semester: "HK1 2026 - 2027",
                tuitions: [
                    { tuitionId: 201, title: "Học phí tín chỉ (15 tín chỉ)", amount: 8500000, dueDate: "15/11/2026", status: "UNPAID" },
                    { tuitionId: 202, title: "Phí cơ sở vật chất", amount: 1000000, dueDate: "15/11/2026", status: "UNPAID" }
                ]
            },
            "523H0311": {
                mssv: "523H0311",
                fullname: "Phạm Quốc Dũng",
                faculty: "Kỹ thuật phần mềm (Chất lượng cao)",
                semester: "HK1 2026 - 2027",
                tuitions: [
                    { tuitionId: 301, title: "Học phí chương trình chất lượng cao", amount: 25000000, dueDate: "15/11/2026", status: "UNPAID" },
                    { tuitionId: 302, title: "Phí cơ sở vật chất", amount: 1000000, dueDate: "15/11/2026", status: "UNPAID" }
                ]
            },
            "521H0078": {
                mssv: "521H0078",
                fullname: "Lê Minh Châu",
                faculty: "Ngôn ngữ Anh",
                semester: "HK1 2026 - 2027",
                tuitions: [
                    { tuitionId: 401, title: "Học phí tín chỉ (16 tín chỉ)", amount: 9000000, dueDate: "15/11/2026", status: "PAID" }
                ]
            }
        },
        payments: {},
        history: [],
        nextPaymentId: 1
    };
}

let db = load();

function load() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
    } catch {
        /* storage bị chặn -> dùng dữ liệu mặc định */
    }
    return initialDb();
}

function save() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
        /* bỏ qua */
    }
}

// Giả lập độ trễ mạng
const delay = (ms = 450) => new Promise((r) => setTimeout(r, ms));

function fail(message, status = 400) {
    const error = new Error(message);
    error.response = { status, data: { msg: message } };
    throw error;
}

function releaseExpiredPayments() {
    const now = Date.now();
    Object.values(db.payments).forEach((p) => {
        if (p.status === "PENDING" && now - p.createdAt > PAYMENT_TTL_MS) {
            p.status = "EXPIRED";
        }
    });
}

function isLocked(tuitionId) {
    return Object.values(db.payments).some(
        (p) => p.status === "PENDING" && p.tuitionIds.includes(tuitionId)
    );
}

export function resetMockDb() {
    db = initialDb();
    save();
}

// ---------------------------------------------------- API giả lập

export async function mockLookupTuition(mssv) {
    await delay();
    releaseExpiredPayments();

    const student = db.students[mssv.trim().toUpperCase()];
    if (!student) fail("Không tìm thấy sinh viên với MSSV này.", 404);

    return {
        mssv: student.mssv,
        fullname: student.fullname,
        faculty: student.faculty,
        semester: student.semester,
        tuitions: student.tuitions.map((t) => ({
            ...t,
            processing: t.status === "UNPAID" && isLocked(t.tuitionId)
        }))
    };
}

export async function mockGetBalance() {
    await delay(250);
    return { balance: db.balance, accountNumber: db.accountNumber };
}

export async function mockCreatePayment(mssv, tuitionIds, payerEmail) {
    await delay();
    releaseExpiredPayments();

    const student = db.students[mssv];
    if (!student) fail("Không tìm thấy sinh viên.", 404);

    const unpaid = student.tuitions.filter((t) => t.status === "UNPAID");
    const unpaidIds = unpaid.map((t) => t.tuitionId).sort();

    // Chỉ cho thanh toán toàn bộ
    if (unpaidIds.length === 0) fail("Sinh viên không còn khoản học phí nào cần thanh toán.");
    if (JSON.stringify(unpaidIds) !== JSON.stringify([...tuitionIds].sort())) {
        fail("Phải thanh toán toàn bộ khoản học phí, không thanh toán một phần.");
    }

    // Khoản học phí đang nằm trong giao dịch khác
    if (unpaidIds.some(isLocked)) {
        fail("Khoản học phí này đang được xử lý trong một giao dịch khác. Vui lòng thử lại sau.", 409);
    }

    const amount = unpaid.reduce((sum, t) => sum + t.amount, 0);
    if (db.balance < amount) fail("Số dư khả dụng không đủ để thanh toán.");

    const paymentId = db.nextPaymentId++;
    db.payments[paymentId] = {
        paymentId,
        mssv,
        tuitionIds: unpaidIds,
        amount,
        payerEmail,
        status: "PENDING",
        createdAt: Date.now(),
        otp: null
    };
    save();

    return { paymentId, amount };
}

export async function mockRequestOtp(paymentId) {
    await delay();
    const payment = db.payments[paymentId];
    if (!payment || payment.status !== "PENDING") fail("Giao dịch không tồn tại hoặc đã hết hạn.");

    // Gửi lại -> mã cũ mất hiệu lực, mỗi mã là duy nhất
    let code;
    do {
        code = String(Math.floor(100000 + Math.random() * 900000));
    } while (Object.values(db.payments).some((p) => p.otp?.code === code));

    payment.otp = { code, expiresAt: Date.now() + OTP_TTL_MS, attempts: 0, used: false };
    save();

    // Không có email thật -> in ra console để demo
    console.info(`[DEMO] OTP cho giao dịch #${paymentId}: ${code}`);

    return { expiresIn: OTP_TTL_MS / 1000, sentTo: payment.payerEmail, demoCode: code };
}

export async function mockConfirmPayment(paymentId, otp) {
    await delay(700);
    const payment = db.payments[paymentId];
    if (!payment || payment.status !== "PENDING") fail("Giao dịch không tồn tại hoặc đã hết hạn.");

    const record = payment.otp;
    if (!record || record.used) fail("Mã OTP không hợp lệ. Vui lòng yêu cầu mã mới.");
    if (Date.now() > record.expiresAt) fail("Mã OTP đã hết hạn. Vui lòng gửi lại mã mới.");

    if (record.code !== otp) {
        record.attempts += 1;
        save();
        const left = MAX_OTP_ATTEMPTS - record.attempts;
        if (left <= 0) {
            record.used = true;
            save();
            fail("Nhập sai OTP quá số lần cho phép. Vui lòng gửi lại mã mới.");
        }
        fail(`Mã OTP không đúng. Bạn còn ${left} lần thử.`);
    }

    // Kiểm tra lại trước khi trừ tiền (số dư có thể đã đổi)
    const student = db.students[payment.mssv];
    const stillUnpaid = student.tuitions.filter(
        (t) => payment.tuitionIds.includes(t.tuitionId) && t.status === "UNPAID"
    );
    if (stillUnpaid.length !== payment.tuitionIds.length) {
        payment.status = "FAILED";
        save();
        fail("Khoản học phí đã được thanh toán bởi giao dịch khác.", 409);
    }
    if (db.balance < payment.amount) {
        payment.status = "FAILED";
        save();
        fail("Số dư khả dụng không đủ để thanh toán.");
    }

    // Hoàn tất giao dịch
    record.used = true;
    db.balance -= payment.amount;
    stillUnpaid.forEach((t) => (t.status = "PAID"));
    payment.status = "SUCCESS";
    payment.completedAt = Date.now();
    payment.transactionCode = `TXN-${String(paymentId).padStart(4, "0")}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

    db.history.unshift({
        code: payment.transactionCode,
        type: "TUITION",
        mssv: payment.mssv,
        studentName: student.fullname,
        amount: payment.amount,
        time: payment.completedAt,
        status: "SUCCESS"
    });
    save();

    return {
        transactionCode: payment.transactionCode,
        paidAt: payment.completedAt,
        amount: payment.amount,
        balanceAfter: db.balance
    };
}

export async function mockCancelPayment(paymentId) {
    const payment = db.payments[paymentId];
    if (payment && payment.status === "PENDING") {
        payment.status = "CANCELLED";
        save();
    }
}
