# Приёмочная проверка SwarmIt Full

Подготовьте две чистые распакованные сборки Full на D:. Для прежней версии при локальной проверке использовался `0c084e0`, для новой — `95481b1`. Обе собраны штатным `QA/windows_build.py`. Для выпуска укажите кандидат штаба и выполните браузерные проверки из его исходников.

В PowerShell из корня worktree на D: задайте пути к пакетам. Нужны Windows x64, Python 3.12, компилятор .NET Framework 4.8 и Node.js с зависимостями `QA`.

```powershell
$previous = 'D:/path/previous/SwarmItBrowser'
$candidate = 'D:/path/candidate/SwarmItBrowser'
$env:PYTHONUTF8 = '1'
python -B QA/qa_release.py --previous $previous --candidate $candidate
if ($LASTEXITCODE) { exit $LASTEXITCODE }

$qaTemp = New-Item -ItemType Directory -Force QA/output/headless-temp
$env:TEMP = $qaTemp.FullName
$env:TMP = $qaTemp.FullName
$env:LOCALAPPDATA = $qaTemp.FullName
$env:APPDATA = $qaTemp.FullName
$env:npm_config_cache = Join-Path $qaTemp.FullName 'npm-cache'
npm ci --prefix QA --ignore-scripts
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$env:SWARMIT_TEST_BROWSER = Join-Path $candidate 'chromium-win64/chrome.exe'
node QA/qa_browser_isolation.cjs $env:SWARMIT_TEST_BROWSER
if ($LASTEXITCODE) { exit $LASTEXITCODE }
foreach ($suite in 'board_checks.cjs','groups_checks.cjs','relay_checks.cjs') {
    node (Join-Path 'QA' $suite)
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
}
```

`qa_release.py` запускает менеджеры обеих версий на отдельном рабочем столе Windows. Подставной браузер читает список профилей через штатный локальный интерфейс менеджера. Проверка использует только новое хранилище в `QA/output`, печатает SHA-256 двух EXE и удаляет временные данные при выходе.

Проверяются перенос портативной папки, резервная копия, приоритет постоянного хранилища, запуск новой версии, восстановление с сохранением изменённых данных в `before-restore-*` и повторный запуск прежней версии. Проверяются ID, настройки, прокси-адреса, связь с шаблоном, раздельные привязки расширения и синтетические файлы профилей и WebView2.

`qa_browser_isolation.cjs` запускает комплектный Chromium без окна. Два профиля посещают одну синтетическую страницу и сохраняют разные значения `localStorage` после закрытия и запуска. `board_checks.cjs`, `groups_checks.cjs` и `relay_checks.cjs` используют стенды доски и групп. В границы этой проверки входят только локальные данные. Живые входы, подключение аккаунта к ИИ-расширению и нативный запуск доски WebView2 требуют отдельной приёмки.
