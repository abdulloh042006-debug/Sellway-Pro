export const periods = ["7 kun", "30 kun", "90 kun"];
export const daysInPeriod = period => periods.includes(period) ? parseInt(period, 10) : 30;

export function periodRange(period, now = new Date(), timeZone = "Asia/Tashkent") {
  const to = new Intl.DateTimeFormat("sv-SE", { timeZone, dateStyle: "short" }).format(now);
  const from = new Date(to + "T00:00:00Z");
  from.setUTCDate(from.getUTCDate() - daysInPeriod(period) + 1);
  return { from: from.toISOString().slice(0, 10), to };
}

// The demo period ends on the date of the example orders. No live session uses this data.
const sampleEnd = new Date("2026-12-04T12:00:00Z");
const sampleDays = Array.from({ length: 180 }, (_, index) => {
  const day = new Date(sampleEnd);
  day.setUTCDate(day.getUTCDate() - 179 + index);
  const orders = Math.round(15 + index * 0.08 + 5 * Math.cos(index * 1.1) + 4 * Math.sin(index / 3));
  const revenue = orders * (141000 + (index * 5707) % 24000);
  return {
    date: day.toISOString().slice(0, 10),
    orders, units: orders + index % 5,
    revenue_uzs: revenue,
    seller_profit_uzs: Math.round(revenue * (0.24 + 0.025 * Math.sin(index * 0.3)))
  };
});

export function demoOverview(period) {
  const days = daysInPeriod(period);
  const trend = sampleDays.slice(-days);
  const previous = sampleDays.slice(-2 * days, -days);
  const totals = series => {
    const sum = key => series.reduce((n, row) => n + row[key], 0);
    return {
      orders: sum("orders"), sold_units: sum("units"), returned_units: Math.round(sum("orders") * 0.025),
      seller_profit_uzs: sum("seller_profit_uzs"), revenue_uzs: sum("revenue_uzs"),
      seller_profit_margin_percent: sum("seller_profit_uzs") / sum("revenue_uzs") * 100,
      commission_uzs: Math.round(sum("revenue_uzs") * 0.13), logistics_uzs: sum("units") * 5000,
      active_stock: 145, fbs_stock: 46
    };
  };
  const summary = totals(trend);
  const sample = [
    ["Parfyum 50 ml", "SKU-0782", 0, 0, 1.5],
    ["Smart Watch Pro", "SKU-1184", 12, 6, 3],
    ["Charm hamyon Mini", "SKU-0660", 5, 2, 1]
  ].map(([product_title, sku_id, quantity_active, quantity_fbs, average_daily_sales]) => ({
    product_title, sku_id, quantity_active, quantity_fbs, average_daily_sales,
    stock: quantity_active + quantity_fbs, days_cover: (quantity_active + quantity_fbs) / average_daily_sales,
    snapshot_date: trend.at(-1).date
  }));
  const channel = key => sample.map(item => ({ ...item, stock: item[key], days_cover: item[key] / item.average_daily_sales }));
  return {
    period: periodRange(period, sampleEnd), trend, previous, summary, previousSummary: totals(previous),
    data_status: { finance_orders: "available", product_snapshots: "available", product_snapshot_date: trend.at(-1).date },
    stock_alerts: sample, stock_alerts_fbo: channel("quantity_active"), stock_alerts_fbs: channel("quantity_fbs"),
    slow_stock: [], slow_stock_days_threshold: 90,
    top_products: [
      ["Charm sumka Classic", 0.25, 0.23], ["Sport krossovka Air", 0.22, 0.27],
      ["Smart Watch Pro", 0.18, 0.16], ["Parfyum 50 ml", 0.09, 0.11]
    ].map(([title, share, profitShare]) => ({
      title, sold_units: Math.round(summary.sold_units * share), revenue_uzs: Math.round(summary.revenue_uzs * share),
      seller_profit_uzs: Math.round(summary.seller_profit_uzs * profitShare)
    })),
    management_insights: { zero_profit_products: { items: [] }, frozen_capital: { available: true, complete: false, missing_cost_stock_skus: 1, estimate_uzs: 44016000 } },
    fulfillment: {
      fbs: { available: true, delivering: 11, packing: 3, at_customer_pickup_point: 8 },
      fbo: { available: true, in_delivery_invoices: 2, items_pending_acceptance: 36 },
      payments: { available: true, ready_to_withdraw_orders: 15, ready_to_withdraw_profit_uzs: 563000, processing_orders: 8, withdrawn_orders: 34 }
    }
  };
}
