@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist node_modules call npm install
echo 1/3  Cloudflare hisobiga kirish (brauzer ochiladi)
call npx wrangler login || goto xato
echo 2/3  Dasturni yuklash
call npx wrangler deploy || goto xato
echo 3/3  O'qituvchi paroli (kamida 8 belgi, faqat lotin harflari va raqamlar)
call npx wrangler secret put ADMIN_PASSWORD || goto xato
echo.
echo Tayyor. Yuqoridagi https://...workers.dev manzilini oching.
pause
exit /b 0
:xato
echo.
echo Xatolik yuz berdi. Yuqoridagi xabarni o'qing.
pause
exit /b 1
