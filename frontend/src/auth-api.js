export function apiBase() {
  const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
  if (!base) return "";
  try {
    const url = new URL(base);
    if (url.username || url.password || url.search || url.hash) return "";
    if (url.protocol === "https:" || (url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return base;
  } catch { return ""; }
  return "";
}
const readToken = () => sessionStorage.getItem("sellway_access_token") || "";

async function request(path, { method = "GET", body, authenticated = false, signal } = {}) {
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
  const deadline = AbortSignal.timeout(20000);
  const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline;
  let response;
  let payload;
  try {
    response = await fetch(baseUrl + "/api" + path, {
      method,
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(authenticated ? { Authorization: "Bearer " + token } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: requestSignal
    });
    payload = await response.json().catch((error) => {
      if (requestSignal.aborted) throw error;
      return {};
    });
  } catch (cause) {
    if (!requestSignal.aborted || requestSignal.reason !== deadline.reason) throw cause;
    const message = path === "/auth/register" || path === "/auth/forgot-password"
      ? "Javob kechikdi. Avval emailingizni tekshiring, xat kelmasa qayta urinib ko‘ring."
      : "Server vaqtida javob bermadi. Bir ozdan keyin qayta urinib ko‘ring.";
    const error = new Error(message, { cause });
    error.code = "request_timeout";
    throw error;
  }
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
  if (payload.token) {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith("sellway_") || key === "sellway-demo-session") sessionStorage.removeItem(key);
    }
  }
  if (payload.token) sessionStorage.setItem("sellway_access_token", payload.token);
  if (payload.user) sessionStorage.setItem("sellway_user", JSON.stringify(payload.user));
  if (Object.prototype.hasOwnProperty.call(payload, "workspaces")) {
    const workspaces = payload.workspaces?.data || payload.workspaces || [];
    if (Array.isArray(workspaces) && workspaces.length) {
      const currentId = sessionStorage.getItem("sellway_workspace_id");
      const selected = workspaces.find((workspace) => String(workspace.id) === currentId) || workspaces[0];
      if (selected?.id) {
        sessionStorage.setItem("sellway_workspace_id", String(selected.id));
        sessionStorage.setItem("sellway_workspace_name", selected.name || "SavdoPilot workspace");
      }
      sessionStorage.setItem("sellway_workspaces", JSON.stringify(workspaces));
    } else if (Array.isArray(workspaces)) {
      ["sellway_workspace_id", "sellway_workspace_name"].forEach((key) => sessionStorage.removeItem(key));
      sessionStorage.setItem("sellway_workspaces", "[]");
    }
  }
  if (typeof payload.email_verified === "boolean") sessionStorage.setItem("sellway_email_verified", String(payload.email_verified));
  if (typeof payload.telegram_verified === "boolean") sessionStorage.setItem("sellway_telegram_verified", String(payload.telegram_verified));
  if (typeof payload.telegram_linked === "boolean") sessionStorage.setItem("sellway_telegram_linked", String(payload.telegram_linked));
  if (payload.telegram?.deep_link) sessionStorage.setItem("sellway_telegram_deep_link", payload.telegram.deep_link);
  if (payload.telegram?.configured === false) sessionStorage.removeItem("sellway_telegram_deep_link");
  const challengeId = payload.telegram_challenge?.challenge_id || payload.challenge?.challenge_id;
  if (challengeId) sessionStorage.setItem("sellway_telegram_challenge", challengeId);
}

export const authApi = {
  isConfigured: () => Boolean(apiBase()),
  isAuthenticated: () => Boolean(readToken()),
  selectWorkspace(id, workspaces = []) {
    const selected = workspaces.find((workspace) => String(workspace.id) === String(id));
    if (!selected?.id) throw new Error("Tanlangan ish maydoni hisobingizga tegishli emas.");
    sessionStorage.setItem("sellway_workspace_id", String(selected.id));
    sessionStorage.setItem("sellway_workspace_name", selected.name || "SavdoPilot workspace");
    window.dispatchEvent(new Event("sellway:workspace-changed"));
    return selected;
  },
  async submit(path, body, authenticated = false, method = "POST") {
    const result = await request("/auth/" + path, { method, body, authenticated });
    if (result.token) saveSession(result);
    return result;
  },
  telegramNonce: () => request("/auth/telegram/nonce"),
  async googleNonce() {
    return request("/auth/google/nonce");
  },
  async googleLogin(credential, nonce) {
    const payload = await request("/auth/google", {
      method: "POST",
      body: { credential, nonce }
    });
    saveSession(payload);
    return payload;
  },
  async telegramStatus() {
    return request("/auth/telegram/status", { authenticated: true });
  },
  async plans(signal) {
    return request("/plans", { authenticated: true, signal });
  },
  async unlinkTelegram() {
    const result = await request("/auth/telegram/link", { method: "DELETE", authenticated: true });
    sessionStorage.setItem("sellway_telegram_verified", String(result.telegram_verified));
    sessionStorage.setItem("sellway_telegram_linked", "false");
    ["sellway_telegram_deep_link", "sellway_telegram_challenge"].forEach((key) => sessionStorage.removeItem(key));
    return result;
  },
  async sendTelegramCode() {
    const payload = await request("/auth/telegram/send-code", { method: "POST", authenticated: true });
    saveSession(payload);
    return payload;
  },
  async verifyTelegramCode(challengeId, code) {
    const payload = await request("/auth/telegram/verify-code", {
      method: "POST",
      authenticated: true,
      body: { challenge_id: challengeId, code }
    });
    saveSession({ ...payload, telegram_verified: true, telegram_linked: true });
    sessionStorage.removeItem("sellway_telegram_challenge");
    return payload;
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
      telegram_linked: payload.telegram_linked,
      workspaces: payload.workspaces,
      email_verified: Boolean(payload.user?.email_verified_at)
    });
    return payload;
  },
  async logout() {
    try { await request("/auth/logout", { method: "POST", authenticated: true }); }
    finally {
      ["sellway_access_token", "sellway_user", "sellway_workspace_id", "sellway_workspace_name", "sellway_workspaces", "sellway_email_verified", "sellway_telegram_verified", "sellway_telegram_linked", "sellway_telegram_deep_link", "sellway_telegram_challenge", "sellway-demo-session"].forEach((key) => sessionStorage.removeItem(key));
    }
  }
};
