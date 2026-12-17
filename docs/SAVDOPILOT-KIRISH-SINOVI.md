
## 2026-12-18: izolyatsiyalangan sinov

- Lokal Laravel + SQLite + tashqariga yubormaydigan SMTP’da brauzer orqali profil yaratildi, email havolasi ochildi, tizimga kirildi, profil va integratsiyalar ochildi, parol tiklandi va eski sessiya bekor bo‘ldi.
- 390 px kenglikdagi autentifikatsiyalangan profil gorizontal siljimadi. Avval parolni tiklash havolasini /login oynasining o‘zida ochish shaklni yangilamasdi. Endi sahifa email havolasi o‘zgarishini kuzatadi va tokenni manzil satridan olib tashlaydi.
- Mobil menyu tugmalari nomlandi, yopiq panel fokusdan chiqarildi, harakatni kamaytirish sozlamasiga mos o‘tishlar qo‘shildi. Kichik ekranda kirish shakli reklama blokidan oldin.
- Google/Telegram tashqi provayderlari, Uzum sinovi va Gemini javoblari avtomatlashtirilgan testlarda sinov javoblari bilan almashtiriladi. Vercel/Render’dagi nonce va ruxsat sinovlari to‘liq OAuth emas. Haqiqiy email yetkazilishi va Uzum akkaunti bilan sinov alohida talab qilinadi.
