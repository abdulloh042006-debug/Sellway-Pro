import { withDeadline } from "./request-deadline";
import { apiBase } from "./auth-api";

const apiConfig = () => ({
  baseUrl: apiBase(),
  token: sessionStorage.getItem("sellway_access_token") || "",
  workspaceId: sessionStorage.getItem("sellway_workspace_id") || ""
});
const buildQuery = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  return query.toString();
};
function request(path, { signal, csv = false } = {}) {
  return withDeadline(signal, active => fetchReport(path, active, csv), csv ? 90000 : 25000);
}
async function fetchReport(path, signal, csv) {
  const config = apiConfig();
  if (!config.baseUrl || !config.token || !config.workspaceId) {
    const error = new Error("API ulanishi hali sozlanmagan.");
    error.code = "api_not_configured";
    throw error;
  }
  const response = await fetch(`${config.baseUrl}/api${path}`, {
    signal,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${config.token}`,
      "X-Workspace-ID": config.workspaceId
    }
  });
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok) {
    const payload = contentType.includes("application/json") ? await response.json().catch(() => ({})) : {};
    const error = new Error(payload.message || `Server xatosi: ${response.status}`);
    error.status = response.status;
    error.code = payload.code || "api_error";
    error.payload = payload;
    throw error;
  }
  if (csv && contentType.includes("text/csv")) return response.blob();
  if (!csv && contentType.includes("application/json")) {
    const payload = await response.json();
    if (payload?.data != null) return payload;
  }
  throw new Error("Server kutilgan hisobotni qaytarmadi. Qayta urinib ko‘ring.");
}
export const analyticsApi = {
  isConfigured() {
    const config = apiConfig();
    return Boolean(config.baseUrl && config.token && config.workspaceId);
  },
  missingSettings() {
    const config = apiConfig();
    return [
      !config.baseUrl && "VITE_API_BASE_URL",
      !config.token && "sellway_access_token (login sessiyasi)",
      !config.workspaceId && "sellway_workspace_id (tanlangan workspace)"
    ].filter(Boolean);
  },
  overview(params, signal) { return request(`/analytics/overview?${buildQuery(params)}`, { signal }); },
  orders(params, signal) { return request(`/analytics/orders?${buildQuery(params)}`, { signal }); },
  expenses(params, signal) { return request(`/analytics/expenses?${buildQuery(params)}`, { signal }); },
  products(params, signal) { return request(`/analytics/products?${buildQuery(params)}`, { signal }); },
  stock(params, signal) { return request(`/analytics/stock?${buildQuery(params)}`, { signal }); },
  async exportCsv(type, params = {}) {
    const blob = await request(`/analytics/export?${buildQuery({ ...params, type })}`, { csv: true });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `savdopilot-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
};
