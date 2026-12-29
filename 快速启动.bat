@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "PAGE=%CD%\out\UCAS-planner.html"
if /i "%~1"=="--rebuild" goto build
if exist "%PAGE%" goto launch
if exist "%CD%\UCAS-planner.html" (
    set "PAGE=%CD%\UCAS-planner.html"
    goto launch
)
:build
where node >nul 2>nul || goto missing
where npm.cmd >nul 2>nul || goto missing
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||a===22&&b>=13?0:1)" || goto missing
if not exist "node_modules\vite\package.json" (
    echo 首次启动，正在安装项目依赖...
    call npm.cmd install --no-audit --no-fund || goto fail
)
echo 正在生成离线选课规划器...
call npm.cmd run offline || goto fail
:launch
if not exist "%PAGE%" goto fail
if /i "%~1"=="--check" (
    echo "%PAGE%"
) else (
    start "" "%PAGE%" || goto fail
)
popd
exit /b 0
:missing
echo 未找到可用的 Node.js 22.13 或更高版本及 npm，请安装后再试。
:fail
echo 启动失败，请检查上方提示。
popd
if /i not "%~1"=="--check" pause
exit /b 1
