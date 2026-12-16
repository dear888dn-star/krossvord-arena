# Krossvord Arena

Ma'ruza materialidan avtomatik krossvord tuzib, guruhlararo musobaqa o'tkazish dasturi.

## Ishga tushirish
`Ishga-tushirish.bat` faylini ikki marta bosing (yoki `node server.js`).
O'qituvchi paneli: http://localhost:3000. Node.js 18+ kerak.

## Dars tartibi
1. Material yuklang (.docx, .pptx, .txt, .pdf) yoki matn qo'ying.
2. So'z, guruh soni va taymerni tanlang, savollarni tayyorlang.
3. Savollarni tekshirib tahrirlang, "Krossvordlarni tuzish".
4. Talabalar o'z guruhining QR kodini skanerlaydi.
5. "Boshlash". Proyektorda "Proyektor" sahifasini oching.

## Ball tizimi
- So'z: 10 + har harfga 2 ball
- Noto'g'ri to'liq so'z: −2; harf ochish: −5
- To'liq yechganlarga: 1-o'rin +100, 2-o'rin +70, 3-o'rin +50, 4-o'rin +30, keyingilar +20; qolgan har 10 soniyaga +1

## Muhim
- Telefonlar kompyuter bilan bitta Wi-Fi'da bo'lishi kerak. Windows Firewall so'rasa, "Private network" uchun ruxsat bering.
- AI rejimi Claude API kalitini talab qiladi (pullik xizmat). Kalitsiz "Oddiy" rejim ishlaydi, lekin savollar sifati pastroq.
- PDF faqat AI rejimida o'qiladi.
- Ma'lumotlar `data/db.json` da saqlanadi (API kalit ham shu yerda, ochiq holda; faylni boshqalarga bermang).

## Internetga joylash
[CLOUDFLARE.md](CLOUDFLARE.md) ga qarang.
