@echo off
chcp 65001 > nul
title تشغيل تطبيق Huawei Manager PC

echo ========================================================
echo       جاري تشغيل Huawei Manager PC - REMiX_KSA
echo ========================================================
echo.

cd /d "%~dp0huawei-manager-pc"

echo [1/2] التحقق من الحزم والاعتماديات...
if not exist "node_modules" (
    echo جاري تثبيت الحزم للمرة الأولى...
    call npm install
)

echo [2/2] بدء خادم التطبيق وفتح المتصفح...
start "" "http://localhost:5173"
call npm run dev

pause
