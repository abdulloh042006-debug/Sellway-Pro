const format = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
const known = n => (typeof n === "number" || (typeof n === "string" && n.trim() !== "")) && Number.isFinite(Number(n));
export const number = n => known(n) ? format.format(n).replaceAll("\u202f", " ") : "—";
const money = n => known(n) ? number(n) + " so‘m" : "—";
const nameOf = item => item.product_title || item.title || item.sku_title || item.sku_id || item.product_id || "Nomsiz SKU";
const stockKnown = data => data?.data_status?.product_snapshots === "available";
const salesKnown = data => data?.data_status?.finance_orders === "available";

const cyrillic = {
  а:"a", б:"b", в:"v", г:"g", д:"d", е:"e", ё:"yo", ж:"j", з:"z", и:"i", й:"y", к:"k", л:"l", м:"m",
  н:"n", о:"o", п:"p", р:"r", с:"s", т:"t", у:"u", ф:"f", х:"x", ц:"ts", ч:"ch", ш:"sh", щ:"sh",
  ъ:"", ы:"i", ь:"", э:"e", ю:"yu", я:"ya", ў:"o", қ:"q", ғ:"g", ҳ:"h"
};
export const normalize = text => String(text).toLowerCase()
  .replace(/[а-яёўқғҳ]/g, letter => cyrillic[letter])
  .replace(/['’‘ʻʼ`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

export const stockHorizons = [7, 14, 21, 30];
export function requestedHorizon(text) {
  const match = normalize(text).match(/\b(\d+)\s*kun/);
  return match ? Number(match[1]) : null;
}

export function replenishment(data, targetDays = 14) {
  if (!stockKnown(data) || !Array.isArray(data.stock_alerts)) return null;
  const days = stockHorizons.includes(targetDays) ? targetDays : 14;
  // Uzum supplies a single daily rate for a SKU. Use the combined balance once.
  return data.stock_alerts.flatMap(item => {
    const rate = Number(item.average_daily_sales);
    const stock = Number(item.stock);
    if (!known(item.stock) || stock < 0 || !Number.isFinite(rate) || rate <= 0) return [];
    const units = Math.max(0, Math.ceil((Math.round(rate * 1000) * days) / 1000 - stock));
    return units ? [{ ...item, title: nameOf(item), units, coverage: stock / rate }] : [];
  }).sort((a, b) => a.coverage - b.coverage || b.units - a.units);
}

export function priorities(data) {
  const items = [];
  const add = (topic, title, detail, tone) => items.push({ topic, title, detail, tone });
  const urgent = replenishment(data)?.[0];
  const losses = data?.management_insights?.zero_profit_products?.items || [];
  const missing = data?.management_insights?.frozen_capital?.missing_cost_stock_skus;
  const payments = data?.fulfillment?.payments;
  const fbs = data?.fulfillment?.fbs;
  if (urgent) add("restock", urgent.title, urgent.coverage === 0 ? "Zaxira tugagan · qayta xaridni tekshiring" : number(urgent.stock) + " dona qoldi · " + number(urgent.coverage) + " kunlik zaxira", "warning");
  if (salesKnown(data) && losses.length) add("loss", "Foydasi chiqmagan mahsulotlar", nameOf(losses[0]) + " · " + money(losses[0].seller_profit_uzs), "warning");
  if (fbs?.available && fbs.packing > 0) add("delivery", "Qadoqlashni tekshiring", number(fbs.packing) + " ta FBS buyurtmasi", "info");
  if (payments?.available && payments.ready_to_withdraw_profit_uzs > 0) add("payout", "Yechishga tayyor", money(payments.ready_to_withdraw_profit_uzs) + " · barcha kanallar", "success");
  if (stockKnown(data) && missing > 0) add("capital", "Tannarxni tekshiring", number(missing) + " ta SKU narxi yetishmaydi", "warning");
  if (stockKnown(data) && data.slow_stock?.length) add("slow", "Sekin sotilayotgan zaxira", nameOf(data.slow_stock[0]) + " · " + number(data.slow_stock[0].days_cover) + " kun", "info");
  if (salesKnown(data) && data.summary?.returned_units > 0) add("returns", "Qaytarilgan mahsulotlar", number(data.summary.returned_units) + " dona qaytgan", "info");
  return items;
}

// Specific phrases precede general ones, e.g. money ready to withdraw before total profit.
export const topics = [
  ["connect", "Do‘konni qanday ulayman?", /api kalit|token|ulash|ulay|ulan|podklyuch|boglash/],
  ["refresh", "Ma’lumot nega ko‘rinmayapti?", /sinxron|yangila|korinma|malumot yoq|obnov|limit|429/],
  ["export", "Hisobotni qanday yuklayman?", /csv|excel|eksport|yukla|skacha/],
  ["login", "Parolni qanday tiklayman?", /parol|kirish|login/],
  ["plan", "Tarifni qayerda ko‘raman?", /tarif|obuna|podpisk/],
  ["schemes", "FBO va FBS farqi nima?", /farq|nima degan|chto takoe|fbo nima|fbs nima/],
  ["payout", "Qancha pul yechishga tayyor?", /\by?ech(ish|ilgan|sa|aman|moq|ib)|pul(i)? (tayyor|chiq|tush|ol|yech|ech)|tolov|tolangan|viplat|vivod/],
  ["delivery", "Nechta buyurtma yo‘lda yoki punktda?", /yetkaz|yetkazi|punkt|yolda|qadoq|dostav|topshir|otgruz|qabul|nakladnoy/],
  ["slow", "Qaysi tovar sekin sotilyapti?", /sekin|sotilmay|yotib|zaleja|medlenn/],
  ["capital", "Omborda qancha pul turibdi?", /kapital|muzla|tannarx|omborda qancha pul|sebestoim/],
  ["loss", "Qaysi mahsulot zarar keltirdi?", /zarar|minus|foydasiz|ubit|nol foyda/],
  ["returns", "Qancha mahsulot qaytdi?", /qayt(ar|gan|di|ib|ish)|vozvrat/],
  ["costs", "Komissiya va logistika qancha?", /komiss|logistik|xarajat|chiqim|rasxod/],
  ["restock", "Qaysi tovardan qancha olish kerak?", /tuga|\by?etadi|\by?etar|necha kun|kam qol|qayta buyurtma|zakup|za[xh]ira|zakaz ber|olish kerak|qancha olay|toldir|buyurtma (ber|qil)/],
  ["daily", "Bugun va kecha savdo qanday bo‘ldi?", /\b(bugun|kecha|segodnya|vchera)/],
  ["bestseller", "Qaysi tovar eng ko‘p sotildi?", /eng kop sot|koproq sot|kop ket|xaridorgir|xit sotuv/],
  ["stock", "FBO va FBS qoldig‘i qancha?", /qoldi|ombor|sklad|ostat|fbo|fbs/],
  ["best", "Qaysi mahsulot ko‘proq foyda berdi?", /eng kop|koproq|eng daromad|foydali|qaysi (mahsulot|tovar|sku)|top (mahsulot|tovar)|lider/],
  ["margin", "Marja necha foiz?", /marja|marzha|rentabel/],
  ["profit", "Foydam qancha?", /foyda|pribil/],
  ["orders", "Nechta buyurtma bo‘ldi?", /buyurtma|zakaz|necha dona/],
  ["sales", "Savdo natijasi qanday?", /savdo|sotuv|sotildi|tushum|daromad|aylanma|viruchka|oborot|hisobot|prodaj/],
  ["next", "Avval nimani tekshiray?", /avval|birinchi|bugun nima|nima qil|etibor|tavsiya|maslahat|vazifa|reja/]
];
export const promptFor = key => topics.find(([id]) => id === key)?.[1];
export function identify(text) {
  const q = normalize(text);
  if (!q) return null;
  if (/raqobat|bozor narx|internet|konkurent|ertaga|prognoz/.test(q)) return "unsupported";
  if (/\b(bugun|kecha|segodnya|vchera)/.test(q) && /savdo|tushum|foyda|daromad|sotil|sotuv|viruchka|prodaj/.test(q)) return "daily";
  if (/\b(bugun|kecha|segodnya|vchera)/.test(q) && /buyurtma|zakaz/.test(q) && !/punkt|yolda|qadoq|yetkaz|topshir|yech|pul|qayt/.test(q)) return "daily";
  if (/qaysi|eng kop|koproq/.test(q) && /sotildi|sotilyap|sotilgan|kop ket/.test(q) && !/sekin|kam |foyda/.test(q)) return "bestseller";
  if (/fb[os]/.test(q) && /buyurtma|zakaz/.test(q) && !/qayta|tolov|pul|qoldi|zaxira/.test(q)) return "delivery";
  if (/farq|nima degan|chto takoe/.test(q)) return /fb[os]/.test(q) ? "schemes" : null;
  if (/savdo|tushum|daromad/.test(q) && /foyda/.test(q) && !/qaysi/.test(q)) return "sales";
  if (/bugun nima|nima qil|nimani tekshir/.test(q) && !/ulash|korinma|sinxron|parol/.test(q)) return "next";
  return topics.find(([, , matches]) => matches.test(q))?.[0] ?? null;
}

const guides = {
  connect: ["Integratsiyalar bo‘limida «Do‘konni ulash»ni bosing. Uzum Seller kabinetidan faqat o‘qish huquqiga ega kalit oling. Kalitni faqat ulash oynasiga kiriting, do‘konni tanlang va sinxronlashni boshlang.", "integrations"],
  refresh: ["Do‘konning ulanish holati va oxirgi muvaffaqiyatli sinxronlash vaqtini tekshiring. So‘rov limiti tugasa, hisoblagich tugashini kuting. Keyin davr va faol do‘konni tekshiring.", "integrations"],
  export: ["Mahsulotlar, buyurtmalar yoki xarajatlar bo‘limida filtrni tanlang va «CSV eksport»ni bosing. Faylga filtrga mos barcha sahifalar kiradi. Eksport uchun hisob va tegishli tarif kerak.", "products"],
  login: ["Kirish sahifasida «Parolni unutdingizmi?»ni tanlang. Emailga kelgan havolani ochib, yangi parolni ikki marta kiriting.", "/login"],
  plan: ["Sozlamalarda «Tarif va obuna»ni oching. Do‘konlar soni va tahlil imkoniyatlarini shu yerda solishtirasiz.", "settings"],
  schemes: ["FBO’da tovar Uzum omborida saqlanadi. FBS’da sotuvchi tovarni o‘zi saqlaydi va qadoqlaydi. FBO yuk xati bilan FBS xaridor buyurtmasi alohida hisoblanadi.", "products"]
};

export function answer(topic, data, targetDays = 14) {
  const reply = (text, path, lines = []) => ({ text, path: path && (path.startsWith("/") ? path : "/dashboard/" + path), lines });
  if (Object.hasOwn(guides, topic)) return reply(...guides[topic]);
  if (topic === "unsupported") return reply("Bozor narxi, kelajakdagi savdo yoki raqobatchilar haqida ishonchli manba ulanmagan. Men do‘konning mavjud hisobotlaridan foydalanaman.");
  if (topic === "horizon") return reply("Zaxira uchun " + stockHorizons.join(", ") + " kunlik muddatlardan birini tanlang.");
  if (!topic) return reply("Savolni aniqlashtiring yoki quyidagi mavzulardan birini tanlang. Masalan, «Qancha pul yechishga tayyor?»");
  const missing = () => reply("Bu hisob uchun yetarli ma’lumot kelmagan. Faol do‘kon va oxirgi sinxronlashni tekshiring.", "integrations");
  if (!data) return missing();
  const summary = data.summary || {};
  const management = data.management_insights || {};
  const { fbo, fbs, payments } = data.fulfillment || {};
  if (topic === "next") {
    const list = priorities(data);
    if (!list.length) return reply("Hozircha mavjud yozuvlarda ustuvor vazifa topilmadi. Ma’lumotlarning yangiligini tekshiring.", "integrations");
    return reply("Birinchi navbatda shu holatlarni tekshiring.", "analytics", list.map(item => item.title + " · " + item.detail));
  }
  if (topic === "payout") {
    if (!payments?.available) return missing();
    return reply("Yechishga tayyor summa " + money(payments.ready_to_withdraw_profit_uzs) + ". Uzum bu summalarni FBO va FBS bo‘yicha ajratmaydi.", "finance/payouts", [
      "Tayyor · " + number(payments.ready_to_withdraw_orders) + " ta buyurtma",
      "Jarayonda · " + number(payments.processing_orders) + " ta",
      "Yechilgan · " + number(payments.withdrawn_orders) + " ta"
    ]);
  }
  if (topic === "delivery") {
    if (!fbs?.available && !fbo?.available) return missing();
    return reply("FBS xaridor buyurtmalari va FBO ombor yuk xatlari alohida ko‘rsatilgan.", "", [
      fbs?.available ? "FBS · Qadoqlanmoqda " + number(fbs.packing) + " ta, yo‘lda " + number(fbs.delivering) + " ta, topshirish punktida " + number(fbs.at_customer_pickup_point) + " ta." : "FBS ma’lumoti yo‘q.",
      fbo?.available ? "FBO · Yo‘lda " + number(fbo.in_delivery_invoices) + " ta yuk xati. Qabul kutilmoqda " + number(fbo.items_pending_acceptance) + " dona." : "FBO ma’lumoti yo‘q."
    ]);
  }
  if (["restock","stock","slow","capital"].includes(topic) && !stockKnown(data)) return missing();
  if (topic === "restock") {
    const rows = replenishment(data, targetDays);
    if (!rows) return missing();
    if (!rows.length) return reply("Tekshirilgan kam qoldiqli mahsulotlar orasida " + targetDays + " kunlik zaxira uchun qo‘shimcha xarid aniqlanmadi. Sotuv tezligi noma’lum mahsulotlar hisobga kirmaydi.", "products");
    return reply(targetDays + " kunlik zaxira uchun taxmin. Kunlik o‘rtacha sotuvni kunlar soniga ko‘paytirib, jami FBO va FBS qoldig‘ini ayirdim. Yo‘ldagi tovarni alohida tekshiring.", "products",
      rows.map(item => item.title + " · " + (item.sku_id || item.product_id || "") + " · " + number(item.stock) + " dona bor, yana " + number(item.units) + " dona kerak."));
  }
  if (topic === "stock") return reply("FBO omborida " + number(summary.active_stock) + " dona, FBS omborida " + number(summary.fbs_stock) + " dona.", "products",
    ["fbo","fbs"].flatMap(key => (data["stock_alerts_" + key] || []).slice(0,3).map(row => key.toUpperCase() + " · " + nameOf(row) + " · " + number(row.stock) + " dona qoldi")));
  if (topic === "slow") {
    if (!Array.isArray(data.slow_stock)) return missing();
    return reply(number(data.slow_stock_days_threshold ?? 90) + " kunlik va undan ortiq zaxiraga ega SKU’lar" + (data.slow_stock.length ? ". Qayta xariddan oldin qoldiqni tekshiring." : " topilmadi."), "analytics",
      data.slow_stock.slice(0,5).map(row => nameOf(row) + " · " + number(row.days_cover) + " kun"));
  }
  if (topic === "capital") {
    const capital = management.frozen_capital;
    if (!capital?.available || !known(capital.estimate_uzs)) return missing();
    return reply("Ombordagi tovarlarning ma’lum tannarx bo‘yicha bahosi " + money(capital.estimate_uzs) + ". " + (capital.complete ? "" : "Hisob qisman. " + number(capital.missing_cost_stock_skus) + " ta SKU tannarxi aniqlanmagan."), "finance/profit");
  }
  if (!salesKnown(data)) return missing();
  switch (topic) {
    case "daily": {
      const end = Date.parse(data.period?.to + "T00:00:00Z");
      if (!Number.isFinite(end) || !Array.isArray(data.trend)) return missing();
      const rows = [end, end - 86400000].map(time => {
        const date = new Date(time).toISOString().slice(0, 10);
        const day = data.trend.find(entry => entry.date === date);
        if (!day) return date + " · bu sana uchun yozuv kelmagan.";
        const count = known(day.orders) ? number(day.orders) + " ta buyurtma, " : "";
        return date + " · " + count + number(day.units) + " dona. Tushum " + money(day.revenue_uzs) + ", sotuvchi foydasi " + money(day.seller_profit_uzs) + ".";
      });
      return reply("Hisobotning oxirgi ikki kuni. Joriy kun ma’lumotlari hali to‘liq bo‘lmasligi mumkin.", "orders", rows);
    }
    case "bestseller": {
      const products = data.abc_xyz?.length ? data.abc_xyz : data.top_products || [];
      const rows = products.filter(row => known(row.sold_units)).sort((a,b) => b.sold_units - a.sold_units);
      if (!rows.length) return missing();
      return reply("Tushum bo‘yicha yetakchi " + rows.length + " ta mahsulot ichida sof sotilgan dona bo‘yicha tartib.", "products",
        rows.slice(0,5).map(row => nameOf(row) + " · " + number(row.sold_units) + " dona"));
    }
    case "loss": {
      const rows = management.zero_profit_products?.items;
      if (!Array.isArray(rows)) return missing();
      return reply(rows.length ? "Sotuvchi foydasi nol yoki manfiy bo‘lgan mahsulotlar. Tannarx, komissiya va logistikani tekshiring." : "Ko‘rilgan sotuvlarda foydasi nol yoki manfiy mahsulot topilmadi.", "finance/profit", rows.slice(0,5).map(row => nameOf(row) + " · " + money(row.seller_profit_uzs)));
    }
    case "returns":
      return reply(number(summary.returned_units) + " dona qaytarilgan.", "finance/profit", (management.returns?.products || []).slice(0,3).map(row => nameOf(row) + " · " + number(row.returned_units) + " dona"));
    case "costs":
      return reply("Komissiya " + money(summary.commission_uzs) + ". Logistika " + money(summary.logistics_uzs) + ". Boshqa xarajatlar bu hisobga kirmaydi.", "finance/expenses");
    case "best": {
      const rows = (data.top_products || []).filter(row => known(row.seller_profit_uzs)).sort((a,b) => b.seller_profit_uzs - a.seller_profit_uzs);
      if (!rows.length) return missing();
      return reply("Tushum bo‘yicha yetakchi " + rows.length + " ta mahsulot ichida sotuvchi foydasi bo‘yicha tartib.", "finance/profit", rows.slice(0,5).map(row => nameOf(row) + " · " + money(row.seller_profit_uzs)));
    }
    case "margin":
      return known(summary.seller_profit_margin_percent) ? reply("Sotuvchi marjasi " + number(summary.seller_profit_margin_percent) + "%. Bu sotuvchi foydasining tushumga nisbati.", "finance/profit") : missing();
    case "profit":
      return reply("Uzum hisoblagan sotuvchi foydasi " + money(summary.seller_profit_uzs) + ". Reklama va boshqa tashqi xarajatlar alohida hisoblanadi.", "finance/profit");
    case "orders":
      return reply(number(summary.orders) + " ta buyurtma, " + number(summary.sold_units) + " dona sof sotuv.", "orders");
    case "sales":
      return reply("Tushum " + money(summary.revenue_uzs) + ". Sotuvchi foydasi " + money(summary.seller_profit_uzs) + ". " + number(summary.orders) + " ta buyurtma.", "finance");
    default: return missing();
  }
}
