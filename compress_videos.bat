@echo off
chcp 65001 >nul
echo 若本機已安裝 ffmpeg，此腳本可將 site_assets 內的 mp4 影片進一步壓縮為 720p H.264 網頁串流格式...
where ffmpeg >nul 2>nul
if %errorlevel% neq 0 (
    echo [提示] 系統尚未安裝 ffmpeg，目前網頁已內建原始 H.264 MP4 影片可直接播放。
    pause
    exit /b
)
for /r site_assets %%f in (*.mp4) do (
    echo 壓縮中: %%f
    ffmpeg -y -i "%%f" -vf "scale='min(1280,iw)':-2" -c:v libx264 -crf 28 -preset fast -an -movflags +faststart "%%~dpnf_tmp.mp4"
    move /y "%%~dpnf_tmp.mp4" "%%f" >nul
)
echo 全部影片壓縮完成！
pause
