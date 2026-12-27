export const demoStats = {
  orders: 84,
  units: 210,
  revenue: 128450000,
  profit: 31240000,
  margin: 24.3,
  inventory: 3420,
  returns: 3.8
};

const productRows = [
  { name: "Charm sumka Classic", sku: "SKU-1048", sales: "68 dona", stock: "124", cost: "189 000", revenue: "28 450 000", profit: "8 200 000", margin: "28.8%", status: "Faol" },
  { name: "Sport krossovka Air", sku: "SKU-0921", sales: "54 dona", stock: "42", cost: "310 000", revenue: "25 680 000", profit: "6 400 000", margin: "24.9%", status: "Faol" },
  { name: "Smart Watch Pro", sku: "SKU-1184", sales: "31 dona", stock: "18", cost: "420 000", revenue: "21 150 000", profit: "4 900 000", margin: "23.2%", status: "Kam qoldi" },
  { name: "Parfyum 50 ml", sku: "SKU-0782", sales: "46 dona", stock: "0", cost: "98 000", revenue: "10 074 000", profit: "3 200 000", margin: "31.8%", status: "Tugagan" },
  { name: "Charm hamyon Mini", sku: "SKU-0660", sales: "11 dona", stock: "7", cost: "—", revenue: "2 365 000", profit: "—", margin: "—", status: "Tannarxsiz" }
];

const orderRows = [
  { id: "#UZ-10482", product: "Charm sumka Classic", sku: "SKU-1048", type: "FBS", date: "04.12.2026 14:32", amount: "349 000", status: "Yig‘ilmoqda" },
  { id: "#UZ-10481", product: "Sport krossovka Air", sku: "SKU-0921", type: "FBO", date: "04.12.2026 13:58", amount: "529 000", status: "Yangi" },
  { id: "#UZ-10480", product: "Smart Watch Pro", sku: "SKU-1184", type: "DBS", date: "04.12.2026 12:41", amount: "899 000", status: "Yetkazildi" },
  { id: "#UZ-10479", product: "Parfyum 50 ml", sku: "SKU-0782", type: "FBS", date: "04.12.2026 11:22", amount: "219 000", status: "Yangi" },
  { id: "#UZ-10478", product: "Charm hamyon Mini", sku: "SKU-0660", type: "DBS", date: "03.12.2026 18:16", amount: "215 000", status: "Bekor qilindi" }
];

const invoiceRows = [
  { id: "N-2052", date: "04.12.2026", store: "Asosiy do‘kon", items: "24 SKU", quantity: "120", difference: "0", status: "Qabul qilindi" },
  { id: "N-2048", date: "03.12.2026", store: "Asosiy do‘kon", items: "18 SKU", quantity: "100", difference: "3 dona", status: "Tafovut bor" },
  { id: "N-2041", date: "01.12.2026", store: "Filial 02", items: "12 SKU", quantity: "74", difference: "0", status: "Yakunlangan" }
];

const taskRows = [
  { title: "Yetishmayotgan SKU’larni tekshirish", owner: "Aziza", due: "Bugun, 17:00", priority: "Yuqori", status: "Jarayonda" },
  { title: "Yangi mahsulot tannarxini kiritish", owner: "Sardor", due: "Ertaga", priority: "O‘rta", status: "Yangi" },
  { title: "Qaytarilgan buyurtmalarni solishtirish", owner: "Nemat", due: "06.12.2026", priority: "Past", status: "Bajarildi" }
];

const financeRows = [
  { date: "04.12.2026", category: "Uzum Market tushumi", type: "Kirim", amount: "+ 4 250 000", status: "Tasdiqlandi" },
  { date: "04.12.2026", category: "Logistika xarajati", type: "Chiqim", amount: "− 680 000", status: "Tasdiqlandi" },
  { date: "03.12.2026", category: "Reklama budjeti", type: "Chiqim", amount: "− 357 000", status: "Rejalashtirilgan" },
  { date: "02.12.2026", category: "Yetkazib beruvchi", type: "Chiqim", amount: "− 1 250 000", status: "Tasdiqlandi" }
];

const reviewRows = [
  { product: "Sport krossovka Air", rating: "5 ★", author: "Xaridor 104", date: "Bugun, 15:04", text: "Sifatiga gap yo‘q, tez yetib keldi.", status: "Javob berilgan" },
  { product: "Parfyum 50 ml", rating: "2 ★", author: "Xaridor 087", date: "Bugun, 12:16", text: "Hidi kutilganidan boshqacha.", status: "Javobsiz" },
  { product: "Charm sumka Classic", rating: "4 ★", author: "Xaridor 062", date: "Kecha", text: "Yaxshi, faqat qadoqni yaxshilash mumkin.", status: "Qoralama" }
];

const campaignRows = [
  { name: "Yangi yil chegirmalari", dates: "01.12 — 15.12.2026", products: "12 ta SKU", budget: "2 500 000", result: "Faol" },
  { name: "Hafta taklifi", dates: "05.12 — 10.12.2026", products: "8 ta SKU", budget: "950 000", result: "Rejalashtirilgan" },
  { name: "Kuzgi chegirmalar", dates: "20.11 — 30.11.2026", products: "6 ta SKU", budget: "1 200 000", result: "Tugagan" }
];

export const pageConfigs = {
  "/dashboard/products": {
    title: "Mahsulotlar", description: "SKU katalogi, qoldiq va har bir mahsulotning sof foydasi.",
    action: "Mahsulot qo‘shish", tabs: ["Barchasi", "Sotuvda", "Kam qoldi", "Tannarxsiz", "Zarar"],
    metrics: [["Jami mahsulot", "11 SKU", "+2 yangi"], ["Sotuvdagi qoldiq", "3 420 dona", "−2.1%"], ["Tannarxsiz SKU", "3", "Hisobni to‘ldiring"], ["Zarar ko‘rayotgan", "1 SKU", "Tekshirish kerak"]],
    columns: [{key:"name",label:"Mahsulot"},{key:"sku",label:"SKU"},{key:"sales",label:"Sotuv (7 kun)"},{key:"stock",label:"Qoldiq"},{key:"cost",label:"Tannarx"},{key:"profit",label:"Sof foyda"},{key:"margin",label:"Marja"},{key:"status",label:"Holat"}],
    rows: productRows
  },
  "/dashboard/invoices": {
    title: "Nakladnoylar", description: "Jo‘natmalar, qabul qilingan mahsulotlar va tafovutlarni nazorat qiling.",
    action: "Yangi nakladnoy", tabs: ["Barchasi", "Yashil koridor", "Tafovutlar", "Tarix", "Qaytarishlar", "Vaqt slotlari"],
    metrics: [["Jami dalolatnoma", "5", "Bu oy"], ["Tafovut", "1", "3 dona farq"], ["Ochiq", "1", "Ko‘rib chiqish kerak"], ["Qabul qilingan", "4", "80%"]],
    columns: [{key:"id",label:"Dalolatnoma"},{key:"date",label:"Sana"},{key:"store",label:"Do‘kon"},{key:"items",label:"Mahsulotlar"},{key:"quantity",label:"Miqdor"},{key:"difference",label:"Tafovut"},{key:"status",label:"Holat"}],
    rows: invoiceRows
  },
  "/dashboard/orders": {
    title: "Buyurtmalar", description: "FBO, FBS va DBS buyurtmalarini bir oynada boshqaring.",
    action: "Yangilash", tabs: ["Barchasi", "FBS", "DBS", "FBO", "Yangi", "Yig‘ilmoqda"],
    metrics: [["Buyurtmalar", "84", "+9.2%"], ["Yig‘ilmoqda", "7", "Amal talab qiladi"], ["Bugun", "18", "Yangi buyurtma"], ["Bekor qilish", "2.1%", "−0.4%"]],
    columns: [{key:"id",label:"Buyurtma"},{key:"product",label:"Mahsulot"},{key:"sku",label:"SKU"},{key:"type",label:"Model"},{key:"date",label:"Sana"},{key:"amount",label:"Summa"},{key:"status",label:"Holat"}],
    rows: orderRows
  },
  "/dashboard/tasks": {
    title: "Vazifalar va jamoa", description: "Kundalik ishlarni xodimlarga taqsimlang va bajarilishini kuzating.",
    action: "Vazifa yaratish", tabs: ["Vazifalar", "Avtomatik qoidalar", "Jamoa", "Yig‘ilishlar", "Mening vazifalarim", "Kanban"],
    metrics: [["Ochiq vazifalar", "12", "3 ta bugun"], ["Muddati o‘tgan", "2", "E’tibor kerak"], ["Shoshilinch", "1", "Hozir"], ["Jamoa", "4 xodim", "2 faol"]],
    columns: [{key:"title",label:"Vazifa"},{key:"owner",label:"Mas’ul"},{key:"due",label:"Muddat"},{key:"priority",label:"Ustuvorlik"},{key:"status",label:"Holat"}],
    rows: taskRows
  },
  "/dashboard/finance": {
    title: "Moliya", description: "Tushum, xarajatlar va haqiqiy sof foyda bitta panelda.",
    action: "Hisobotni eksport qilish", tabs: ["Umumiy", "Pul oqimi", "Foyda tahlili", "Xarajatlar", "Uzum to‘lovlari", "Soliqlar"],
    metrics: [["Tushum", "128,45 mln", "+18.4%"], ["Sof foyda", "31,24 mln", "+12.8%"], ["Xarajatlar", "97,21 mln", "Tushumning 75.7%"], ["Marja", "24.3%", "+1.4%"]],
    columns: [{key:"date",label:"Sana"},{key:"category",label:"Kategoriya"},{key:"type",label:"Turi"},{key:"amount",label:"Summa"},{key:"status",label:"Holat"}],
    rows: financeRows
  },
  "/dashboard/finance/cash-flow": {
    title: "Pul oqimi", description: "Kirim-chiqimlar, qarzlar va kassa balansini boshqaring.",
    action: "Operatsiya qo‘shish", tabs: ["Umumiy", "Operatsiyalar", "Kirimlar", "Chiqimlar", "Xaridlar", "Qarzlar", "Kontragentlar", "Balans"],
    metrics: [["Jami kirim", "18,4 mln", "Bu oy"], ["Jami chiqim", "11,2 mln", "Bu oy"], ["Balans", "7,2 mln", "Musbat"], ["Kutilayotgan", "2,1 mln", "3 ta operatsiya"]],
    columns: [{key:"date",label:"Sana"},{key:"category",label:"Kategoriya"},{key:"type",label:"Turi"},{key:"amount",label:"Summa"},{key:"status",label:"Holat"}],
    rows: financeRows
  },
  "/dashboard/finance/profit": {
    title: "Foyda tahlili", description: "Har bir SKU bo‘yicha komissiya, logistika, tannarx va foyda.",
    action: "Excel eksport", tabs: ["Barchasi", "Zarar", "Past marja", "Tannarxsiz"],
    metrics: [["Sof foyda", "31,24 mln", "+12.8%"], ["O‘rtacha marja", "24.3%", "+1.4%"], ["Zararli SKU", "1", "E’tibor kerak"], ["Tannarxsiz SKU", "3", "To‘ldiring"]],
    columns: [{key:"name",label:"Mahsulot"},{key:"sku",label:"SKU"},{key:"revenue",label:"Tushum"},{key:"cost",label:"Tannarx"},{key:"profit",label:"Foyda"},{key:"margin",label:"Marja"},{key:"status",label:"Holat"}],
    rows: productRows
  },
  "/dashboard/finance/expenses": {
    title: "Xarajatlar", description: "Logistika, reklama, saqlash va boshqa xarajatlar dinamikasi.",
    action: "Xarajat qo‘shish", tabs: ["Barcha", "Pullik", "Bepul", "Saqlash", "Logistika"],
    metrics: [["Xarajatlar", "97,21 mln", "Bu oy"], ["Marketing", "14%", "Jami xarajatdan"], ["Logistika", "24%", "Jami xarajatdan"], ["Saqlash", "8%", "Jami xarajatdan"]],
    columns: [{key:"date",label:"Sana"},{key:"category",label:"Kategoriya"},{key:"type",label:"Turi"},{key:"amount",label:"Summa"},{key:"status",label:"Holat"}],
    rows: financeRows
  },
  "/dashboard/finance/payouts": {
    title: "Uzum to‘lovlari", description: "Kutilayotgan tushum va to‘lovlar tarixini kuzating.",
    action: "To‘lov kiritish", tabs: ["Kutilayotgan", "Qabul qilingan", "Tarix"],
    metrics: [["Kutilayotgan", "4,85 mln", "Keyingi to‘lov"], ["Qabul qilingan", "18,2 mln", "Bu oy"], ["Farq", "0 so‘m", "Mos keladi"], ["To‘lovlar", "6", "Bu oy"]],
    columns: [{key:"date",label:"Sana"},{key:"category",label:"Manba"},{key:"amount",label:"Summa"},{key:"status",label:"Holat"}],
    rows: financeRows
  },
  "/dashboard/finance/tax": {
    title: "Soliqlar", description: "Aylanma va hisoblangan soliq bo‘yicha taxminiy hisobot.",
    action: "Hisobotni yuklash", tabs: ["Joriy davr", "Oy", "Chorak", "Yil"],
    metrics: [["Aylanma", "128,45 mln", "Bu oy"], ["Hisoblangan soliq", "5,14 mln", "Taxminiy"], ["To‘langan", "3,80 mln", "Bu oy"], ["Qoldiq", "1,34 mln", "Tekshirish kerak"]],
    columns: [{key:"date",label:"Sana"},{key:"category",label:"Asos"},{key:"amount",label:"Summa"},{key:"status",label:"Holat"}],
    rows: financeRows
  },
  "/dashboard/marketing": {
    title: "Marketing markazi", description: "Aksiyalar, reklama va sotuv voronkasi samaradorligi.",
    action: "Aksiya yaratish", tabs: ["Umumiy", "Aksiyalar", "Reklama", "Reklama havolalari", "Voronka", "Budjet"],
    metrics: [["Reklama ROI", "4.2x", "+0.6"], ["Reklama xarajati", "9,4 mln", "Bu oy"], ["Aksiyalar", "4 faol", "2 rejalashtirilgan"], ["Konversiya", "8.6%", "+1.1%"]],
    columns: [{key:"name",label:"Aksiya"},{key:"dates",label:"Davr"},{key:"products",label:"Mahsulotlar"},{key:"budget",label:"Budjet"},{key:"result",label:"Holat"}],
    rows: campaignRows
  },
  "/dashboard/marketing/campaigns": {
    title: "Aksiyalar", description: "Uzum aksiyalarini rejalashtiring va SKU’larni boshqaring.",
    action: "Yangi aksiya", tabs: ["Faol", "Rejalashtirilgan", "Yakunlangan", "Barchasi"],
    metrics: [["Faol aksiyalar", "4", "2 do‘konda"], ["Ishtirokdagi SKU", "24", "+4 qo‘shish mumkin"], ["Aksiya daromadi", "18,6 mln", "Bu oy"], ["Yaqin tugaydi", "1", "06.12.2026"]],
    columns: [{key:"name",label:"Aksiya"},{key:"dates",label:"Davr"},{key:"products",label:"SKU"},{key:"budget",label:"Budjet"},{key:"result",label:"Holat"}],
    rows: campaignRows
  },
  "/dashboard/stats": {
    title: "Statistika", description: "Savdo, mahsulot, ombor va xaridor ko‘rsatkichlari.",
    action: "Hisobotni eksport qilish", tabs: ["Umumiy", "Sotuv", "Ombor", "Qaytarishlar", "Reyting"],
    metrics: [["Sotuv", "1 284", "+9.2%"], ["O‘rtacha chek", "100 039", "+4.6%"], ["Qaytarishlar", "3.8%", "−0.4%"], ["Ombor qoldig‘i", "3 420 SKU", "−2.1%"]],
    columns: [{key:"date",label:"Sana"},{key:"category",label:"Ko‘rsatkich"},{key:"amount",label:"Qiymat"},{key:"status",label:"O‘zgarish"}],
    rows: financeRows
  },
  "/dashboard/stats/reviews": {
    title: "Sharhlar tahlili", description: "Reyting, mijoz fikri va javob berish tezligi.",
    action: "Yangilash", tabs: ["7 kun", "30 kun", "90 kun"],
    metrics: [["O‘rtacha reyting", "4.7 ★", "+0.2"], ["Yangi sharhlar", "18", "Bu davr"], ["Javobsiz", "5", "Ko‘rib chiqing"], ["Salbiy sharhlar", "2", "Oxirgi 7 kun"]],
    columns: [{key:"product",label:"Mahsulot"},{key:"rating",label:"Baho"},{key:"author",label:"Xaridor"},{key:"date",label:"Sana"},{key:"status",label:"Holat"}],
    rows: reviewRows
  },
  "/dashboard/business/compare": {
    title: "Do‘konlar taqqoslanishi", description: "Bir nechta do‘konning savdosi, foydasi va omborini solishtiring.",
    action: "Excel eksport", tabs: ["Bugun", "7 kun", "30 kun", "90 kun"],
    metrics: [["Do‘konlar", "2", "Ulangan"], ["Jami tushum", "128,45 mln", "+18.4%"], ["Sof foyda", "31,24 mln", "+12.8%"], ["OOS xavfi", "2 SKU", "Nazorat"]],
    columns: [{key:"category",label:"Ko‘rsatkich"},{key:"date",label:"Asosiy do‘kon"},{key:"amount",label:"Filial 02"},{key:"status",label:"Farq"}],
    rows: [
      {category:"Tushum",date:"98 450 000",amount:"30 000 000",status:"+8.2%"},
      {category:"Sof foyda",date:"24 100 000",amount:"7 140 000",status:"+6.1%"},
      {category:"Buyurtmalar",date:"842",amount:"442",status:"+12.5%"}
    ]
  },
  "/dashboard/business/control": {
    title: "Operatsion nazorat", description: "OOS, muzlagan kapital va zarar xavflarini erta aniqlang.",
    action: "Filtrlarni sozlash", tabs: ["Mahsulot", "SKU", "OOS", "Zarar", "Kam zaxira"],
    metrics: [["OOS xavfi", "2 SKU", "Kritik"], ["Muzlagan kapital", "2,86 mln", "25.9% zaxira"], ["Kam qoldi", "3 SKU", "Buyurtma bering"], ["Zararli SKU", "1", "Tekshirish kerak"]],
    columns: [{key:"name",label:"Mahsulot"},{key:"sku",label:"SKU"},{key:"stock",label:"Qoldiq"},{key:"sales",label:"7 kunlik sotuv"},{key:"status",label:"Xavf"}],
    rows: productRows
  },
  "/dashboard/reviews": {
    title: "Sharhlar", description: "Xaridor fikrlarini bir joydan ko‘ring va javoblarni boshqaring.",
    action: "Uzum’dan yangilash", tabs: ["Barchasi", "Javobsiz", "Qoralama", "Tasdiq talab", "Ijobiy", "Salbiy"],
    metrics: [["Jami sharhlar", "18", "Bu oy"], ["Javobsiz", "5", "3 ta salbiy"], ["O‘rtacha baho", "4.7 ★", "+0.2"], ["Qoralama", "2", "Yuborishga tayyor"]],
    columns: [{key:"product",label:"Mahsulot"},{key:"rating",label:"Baho"},{key:"author",label:"Xaridor"},{key:"date",label:"Sana"},{key:"text",label:"Sharh"},{key:"status",label:"Holat"}],
    rows: reviewRows
  }
};

export const chatThreads = [
  { id: 1, name: "Xaridor 104", product: "Sport krossovka Air", time: "15:04", unread: true, messages: [{from:"them",text:"Assalomu alaykum, o‘lchami 42 bormi?"},{from:"me",text:"Va alaykum assalom! Ha, 42 o‘lcham mavjud."},{from:"them",text:"Rahmat, buyurtma berdim."}] },
  { id: 2, name: "Xaridor 087", product: "Parfyum 50 ml", time: "12:16", unread: true, messages: [{from:"them",text:"Mahsulot qachon yetkaziladi?"}] },
  { id: 3, name: "Xaridor 062", product: "Charm sumka Classic", time: "Kecha", unread: false, messages: [{from:"them",text:"Ranglari bormi?"},{from:"me",text:"Hozircha qora va jigarrang ranglar bor."}] }
];
