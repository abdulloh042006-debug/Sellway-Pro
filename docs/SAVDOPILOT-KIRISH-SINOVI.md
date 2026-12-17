# SavdoPilot: kirish va ro‘yxatdan o‘tish sinovi

## Preview’ni sozlash

- Vercel Preview’da `VITE_API_BASE_URL` Render sinov API’iga yo‘naltirilsin. `VITE_GOOGLE_CLIENT_ID` va `VITE_TELEGRAM_CLIENT_ID` brauzerga beriladigan Client ID’lar. Render’dagi `GOOGLE_CLIENT_ID` va `TELEGRAM_CLIENT_ID` mos bo‘lsin. Yashirin kalitlar frontendga, Git yoki chatga yozilmaydi. Vite o‘zgaruvchilari o‘zgarsa, preview qayta quriladi.
- Preview’ning aniq HTTPS manzilini Google OAuth → Authorized JavaScript origins, Telegram Login → Allowed URLs hamda Render CORS sozlamalarida tekshiring. Google sinov rejimida ruxsat berilgan sinov hisobidan foydalaning.
- Telegram Login va bot orqali kod yuborish ikki alohida yo‘l. Telegram Login’ni birinchi ishlatishdan oldin sinov hisobiga email yoki Google orqali kiring va Profil bo‘limida Telegram hisobini bog‘lang.

## Tekshiruv

1. Bir xil preview manzilida `/login` va `/register`’ni oching. Ikkala provayder tugmasi chiqishi va bosiladigan bo‘lishini tekshiring.
2. API sust bo‘lsa, provayderlar yuklanayotgani ko‘rinishi, API javobsiz qolsa taxminan 20 soniyada izoh va qayta urinish imkoniyati chiqishi kerak. Provayder skriptining yuklanish chegarasi alohida: 12 soniya.
3. Email so‘rovi kechiksa, foydalanuvchiga avval pochtasini tekshirish aytiladi: brauzer kutishni to‘xtatgani server so‘rovni bajarmaganini anglatmaydi. Ilova POST so‘rovini o‘zidan takrorlamaydi.
4. Sinov hisobida Google bilan kirish, profil orqali Telegram’ni bog‘lash va Telegram bilan qayta kirish hamda email tasdiqlash oqimini alohida yakunlang. Tugmalar ko‘rinishi muvaffaqiyatli autentifikatsiya degani emas.

Lokal regressiya: `cd frontend && node --test scripts/auth-timeout.test.mjs`.
