const apiConfig = () => ({
  baseUrl: (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, ""),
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
async function request(path, { method = "GET", body, signal } = {}) {
  const config = apiConfig();
  if (!config.baseUrl || !config.token || !config.workspaceId) {
    const error = new Error("API ulanishi hali sozlanmagan.");
    error.code = "api_not_configured";
    throw error;
  }
  const response = await fetch(`${config.baseUrl}/api${path}`, {
    method, signal,
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${config.token}`,
      "X-Workspace-ID": config.workspaceId,
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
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
  if (contentType.includes("text/csv")) return response.blob();
  return response.json();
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
  aiConsent(signal) { return request("/analytics/ai-consent", { signal }); },
  acceptAiConsent() {
    return request("/analytics/ai-consent", { method: "POST", body: { accepted: true, non_confidential_data_confirmed: true, adult_user_confirmed: true } });
  },
  revokeAiConsent() { return request("/analytics/ai-consent", { method: "DELETE" }); },
  ask(question, params) { return request("/analytics/ai", { method: "POST", body: { question, ...params } }); },
  async exportCsv(type, params = {}) {
    const blob = await request(`/analytics/export?${buildQuery({ type, ...params })}`);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sellway-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
};
