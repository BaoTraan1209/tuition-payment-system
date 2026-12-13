import api, { tokenStorage } from "@/lib/api";

// BE bọc mọi response trong { code, success, data, msg, time }
const unwrap = (res) => res.data?.data ?? res.data;

export async function login(username, password) {
    const res = await api.post("/api/auth/login", { username, password });
    const data = unwrap(res);

    // data = { access_token, refresh_token, token_type, expires_in, user }
    tokenStorage.set(data);

    return data;
}

export async function getProfile() {
    const res = await api.get("/api/auth/me");
    return unwrap(res);
}

export function logout() {
    tokenStorage.clear();
}

export function hasSession() {
    return Boolean(tokenStorage.getAccess() || tokenStorage.getRefresh());
}

export default { login, getProfile, logout, hasSession };
