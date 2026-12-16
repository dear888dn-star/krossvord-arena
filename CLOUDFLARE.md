# Cloudflare'ga yuklash

## Bir marta
1. https://dash.cloudflare.com da bepul hisob oching va emailni tasdiqlang.
2. `Cloudflare-ga-yuklash.bat` ni ikki marta bosing:
   - brauzerda ruxsat bering (Allow);
   - birinchi marta `workers.dev` subdomen nomi so'ralishi mumkin;
   - o'qituvchi parolini kiriting (kamida 8 belgi, lotin harflari va raqamlar; uzunroq bo'lsa yaxshi).
3. Chiqqan `https://krossvord-arena.<nomingiz>.workers.dev` manzilini oching.

Parol o'rnatilmaguncha o'qituvchi paneli ishlamaydi.

## Keyinchalik
- Dastur o'zgarsa: `npx wrangler deploy`
- Parolni almashtirish: `npx wrangler secret put ADMIN_PASSWORD`
- AI kaliti: paneldagi "Sozlamalar" yoki `npx wrangler secret put ANTHROPIC_API_KEY`

## Bilish kerak
- Cloudflare'dagi ma'lumotlar kompyuterdagi `data/` dan alohida.
- Bepul tarif (2026-12-04 holatiga): kuniga 100 000 so'rov, 100 000 qator yozish. Har bir talaba daqiqasiga kamida 24 so'rov, harf yozganda ko'proq yuboradi; 40 talabalik o'yin taxminan 15–30 ming so'rov. Limit tugasa, ertasigacha ishlamaydi.
- Hamma ma'lumot bitta Durable Object'da: bitta o'qituvchi yoki kichik kafedra uchun yetarli.
- 10 marta noto'g'ri parol kiritilsa, o'sha tarmoqdan o'qituvchi paneli 10 daqiqa bloklanadi.

## Kompyuterda Cloudflare muhitini sinash
`.dev.vars` faylida `ADMIN_PASSWORD=...` yozing, so'ng `npm run cf:dev`.
