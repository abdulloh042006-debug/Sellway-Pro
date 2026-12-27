import { useContext, useEffect, useMemo, useState } from "react";
import { analyticsApi } from "./analytics-api";
import { UIContext } from "./context";
import { periodRange } from "./sales-period";

function activeTimezone() {
  try {
    const id = sessionStorage.getItem("sellway_workspace_id");
    const workspaces = JSON.parse(sessionStorage.getItem("sellway_workspaces") || "[]");
    const zone = workspaces.find(item => String(item.id) === id)?.timezone;
    if (zone) return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
  } catch { /* Older sessions may have no workspace metadata. */ }
  return "Asia/Tashkent";
}

function useReport(resource, params, revision, delay = 0) {
  const configured = analyticsApi.isConfigured();
  const [result, setResult] = useState(null);
  const query = JSON.stringify(params);
  const key = [resource, query, revision].join(":");
  useEffect(() => {
    if (!configured) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await analyticsApi[resource](JSON.parse(query), controller.signal);
        if (!controller.signal.aborted) setResult({ key, status: "ready", response });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ key, status: "error", error });
      }
    }, delay);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [configured, key, query, resource, delay]);
  if (!configured) return { status: "not_configured" };
  return result?.key === key ? result : { status: "loading" };
}

export function useOverview(autoRefresh = false) {
  const { period } = useContext(UIContext);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(n => n + 1);
  const range = useMemo(() => periodRange(period, new Date(), activeTimezone()), [period, revision]);
  const report = useReport("overview", range, revision);
  useEffect(() => {
    if (!autoRefresh || !analyticsApi.isConfigured()) return;
    const interval = 15 * 60 * 1000;
    const start = Date.now();
    const update = () => {
      if (!document.hidden && Date.now() - start >= interval) refresh();
    };
    const timer = setInterval(update, interval);
    document.addEventListener("visibilitychange", update);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", update); };
  }, [autoRefresh, revision, period]);
  return { ...report, payload: report.response?.data, range, revision, refresh, period };
}

export function usePagedReport(resource, paymentType) {
  const overview = useOverview();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(null);
  const scope = JSON.stringify([query.trim(), paymentType, overview.range]);
  const page = cursor?.scope === scope ? cursor.page : 1;
  const setPage = next => setCursor({ scope, page: next });
  const filters = resource === "products" ? { q: query.trim() }
    : resource === "orders" ? { ...overview.range, q: query.trim() }
    : { ...overview.range, type: paymentType };
  const result = useReport(resource, { ...filters, page }, overview.revision, query.trim() ? 300 : 0);
  const response = result.response;
  const meta = resource === "products" ? response?.data : response?.meta;
  const rows = resource === "products" ? meta?.data : response?.data;
  const last = meta?.last_page;
  useEffect(() => {
    if (last >= 1 && last < page) setCursor({ scope, page: last });
  }, [last, page, scope]);
  return {
    ...result, meta: meta || {}, rows: rows || [], setPage, query, setQuery, range: overview.range,
    period: overview.period, summary: overview.payload, summaryError: overview.error, refresh: overview.refresh,
    exportParams: resource === "expenses" ? { ...overview.range, payment_type: paymentType } : filters
  };
}
