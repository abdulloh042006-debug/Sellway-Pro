const apiBase = () => (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const readToken = () => sessionStorage.getItem("sellway_access_token") || "";

async function request(path, { method = "GET", body, authenticated = false } = {}) {
  const baseUrl = apiBase();
  if (!baseUrl) {
    const error = new Error("Backend API manzili sozlanmagan.");
    error.code = "api_not_configured";
    throw error;
  }
  const token = readToken();
  if (authenticated && !token) {
    const error = new Error("Hisob sessiyasi topilmadi. Qayta kiring.");
    error.code = "auth_required";
    throw error;
  }
  const response = await fetch(baseUrl + "/api" + path, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(authenticated ? { Authorization: "Bearer " + token } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const validation = payload.errors ? Object.values(payload.errors).flat()[0] : null;
    const error = new Error(validation || payload.message || ("Server xatosi: " + response.status));
    error.status = response.status;
    error.code = payload.code || "api_error";
    error.payload = payload;
    throw error;
  }
  return payload;
}

function saveSession(payload) {
  if (payload.token) sessionStorage.setItem("sellway_access_token", payload.token);
  if (payload.user) sessionStorage.setItem("sellway_user", JSON.stringify(payload.user));
  const workspaces = payload.workspaces?.data || payload.workspaces || [];
  if (workspaces[0]?.id) sessionStorage.setItem("sellway_workspace_id", String(workspaces[0].id));
  if (typeof payload.email_verified === "boolean") sessionStorage.setItem("sellway_email_verified", String(payload.email_verified));
  if (typeof payload.telegram_verified === "boolean") sessionStorage.setItem("sellway_telegram_verified", String(payload.telegram_verified));
  if (payload.telegram?.deep_link) sessionStorage.setItem("sellway_telegram_deep_link", payload.telegram.deep_link);
  if (payload.telegram?.configured === false) sessionStorage.removeItem("sellway_telegram_deep_link");
}

export const authApi = {
  isConfigured: () => Boolean(apiBase()),
  async login(email, password) {
    const payload = await request("/auth/login", { method: "POST", body: { email, password, device_name: "Sellway Web" } });
    saveSession(payload);
    if (!payload.telegram_verified) {
      try {
        const link = await request("/auth/telegram/link", { method: "POST", authenticated: true });
        if (link.telegram) saveSession({ telegram: link.telegram });
      } catch { /* The account can still finish email verification first. */ }
    }
    return payload;
  },
  async register({ name, email, password, workspaceName }) {
    const payload = await request("/auth/register", {
      method: "POST",
      body: { name, email, password, password_confirmation: password, workspace_name: workspaceName, device_name: "Sellway Web" }
    });
    saveSession(payload);
    return payload;
  },
  async resendEmailVerification() {
    return request("/auth/email/verification-notification", { method: "POST", authenticated: true });
  },
  async newTelegramLink() {
    const payload = await request("/auth/telegram/link", { method: "POST", authenticated: true });
    if (payload.telegram) saveSession({ telegram: payload.telegram });
    return payload.telegram;
  },
  async refresh() {
    const payload = await request("/auth/me", { authenticated: true });
    saveSession({
      user: payload.user,
      telegram_verified: payload.telegram_verified,
      workspaces: payload.workspaces,
      email_verified: Boolean(payload.user?.email_verified_at)
    });
    return payload;
  },
  async logout() {
    try { await request("/auth/logout", { method: "POST", authenticated: true }); }
    finally {
      ["sellway_access_token","sellway_user","sellway_workspace_id","sellway_email_verified","sellway_telegram_verified","sellway_telegram_deep_link"].forEach((key) => sessionStorage.removeItem(key));
    }
  }
};
