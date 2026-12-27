import { withDeadline } from "./request-deadline";
import { apiBase } from "./auth-api";
const apiConfig = () => ({
  baseUrl: apiBase(),
  token: sessionStorage.getItem("sellway_access_token") || "",
  workspaceId: sessionStorage.getItem("sellway_workspace_id") || ""
});

function request(path, options = {}) {
  return withDeadline(options.signal, signal => fetchMarketplace(path, { ...options, signal }), 40000);
}

async function fetchMarketplace(path, { method = "GET", body, signal } = {}) {
  const config = apiConfig();
  if (!config.baseUrl || !config.token || !config.workspaceId) {
    const error = new Error("Backend manzili, login sessiyasi yoki workspace tanlanmagan.");
    error.code = "api_not_configured";
    error.missing = [
      !config.baseUrl && "VITE_API_BASE_URL",
      !config.token && "sellway_access_token",
      !config.workspaceId && "sellway_workspace_id"
    ].filter(Boolean);
    throw error;
  }

  const localHttp = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(config.baseUrl);
  if (!/^https:\/\//i.test(config.baseUrl) && !localHttp) {
    const error = new Error("Uzum API kalitini yuborish uchun backend HTTPS manzilida bo‘lishi kerak.");
    error.code = "insecure_backend_url";
    throw error;
  }

  const response = await fetch(config.baseUrl + "/api" + path, {
    method,
    signal,
    headers: {
      Accept: "application/json",
      Authorization: "Bearer " + config.token,
      "X-Workspace-ID": config.workspaceId,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(error => { if (signal.aborted) throw error; return null; })
    : null;

  if (!payload || typeof payload !== "object") {
    throw new Error("So‘rov natijasini tasdiqlab bo‘lmadi. Avval ma’lumotlarni yangilang.");
  }
  if (!response.ok) {
    const validation = payload.errors ? Object.values(payload.errors).flat()[0] : null;
    const error = new Error(validation || payload.message || ("Server xatosi: " + response.status));
    error.status = response.status;
    const retryAfter = Number(response.headers.get("Retry-After") || 0);
    error.retryAfterSeconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
    error.code = payload.code || "api_error";
    error.payload = payload;
    throw error;
  }
  return payload;
}

const collection = (payload) => {
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.data?.data)) return payload.data.data;
  return Array.isArray(payload) ? payload : [];
};

export const marketplaceApi = {
  isConfigured() {
    const config = apiConfig();
    return Boolean(config.baseUrl && config.token && config.workspaceId);
  },
  readiness() {
    const { baseUrl, token, workspaceId } = apiConfig();
    if (!baseUrl) return { title: "Backend API hali sozlanmagan", message: "Do‘kon ulash uchun backend manzili sozlanishi kerak." };
    if (!token) return { title: "Do‘kon ulash uchun tizimga kiring", message: "Demo rejimida haqiqiy Uzum do‘konlari ko‘rsatilmaydi.", signIn: true };
    if (!workspaceId) return { title: "Ish maydonini tanlang", message: "Uzum do‘konini ulashdan oldin faol ish maydonini tanlang." };
    return null;
  },
  connections(signal) { return request("/connections", { signal }); },
  syncRuns(signal) { return request("/sync-runs", { signal }); },
  subscription(signal) { return request("/subscription", { signal }); },
  paymentMethod(signal) { return request("/subscription/payment-method", { signal }); },
  paymentRequests(signal) { return request("/subscription/payment-requests", { signal }); },
  createPaymentRequest(payload) { return request("/subscription/payment-requests", { method: "POST", body: payload }); },
  workspaceMembers(signal) { return request("/workspace/members", { signal }); },
  discoverUzum(apiToken, signal) {
    return request("/marketplaces/uzum/discover", { method: "POST", body: { api_token: apiToken }, signal });
  },
  connectUzum({ name, shopId, apiToken }) {
    return request("/connections", {
      method: "POST",
      body: { name, shop_id: String(shopId), api_token: apiToken, read_only: true }
    });
  },
  testConnection(connectionId) {
    return request("/connections/" + encodeURIComponent(connectionId) + "/test", { method: "POST" });
  },
  syncConnection(connectionId) {
    return request("/connections/" + encodeURIComponent(connectionId) + "/sync", { method: "POST" });
  },
  collection
};
