# SwarmIt Browser

Менеджер изолированных профилей Chrome, Edge и Chromium для Windows 10/11 x64.
Окна можно расставить по сетке или открыть две группы WebView2 и держать до шести чатов в каждой.
Входы Chrome и WebView2 хранятся отдельно.

![Группа из шести чатов на демонстрационных данных](Preview/SwarmIt-Workspace.png)

## Запуск

1. Установите [Python 3.10+](https://www.python.org/downloads/windows/) и один из поддерживаемых браузеров. Зависимостей pip нет.
2. Скачайте [ZIP из main](https://github.com/rullina/swarmitbrowser/archive/refs/heads/main.zip) и распакуйте в папку с правом записи. Для разработки подойдёт `git clone https://github.com/rullina/swarmitbrowser.git`.
3. Запустите [SwarmItBrowser/Start.cmd](SwarmItBrowser/Start.cmd). Создайте профиль и укажите адрес своего прокси без пароля. Проверьте запуск одного окна.
4. Для режима групп запустите [Start-Groups.cmd](SwarmItBrowser/Start-Groups.cmd) или нажмите «Группы» в менеджере. Понадобятся .NET Framework 4.8 и [WebView2 Runtime x64](https://developer.microsoft.com/microsoft-edge/webview2/). При первом запуске программа локально собирает `Windows\SwarmDesk.exe` из исходников. Если сайт блокирует встроенный вход, используйте отдельное окно Chrome.

Перед обновлением закройте менеджер, группы и профили. Сделайте резервную копию `%LOCALAPPDATA%\PolkaProfiles` вне репозитория. Храните там же экспорты, локальные данные браузеров и архивы сейфа.

## Разработка

**Только настольные ПК.** Мобильная версия, телефонные раскладки и мобильные тесты исключены из проекта. Основной сценарий — монитор 2560 × 1440, клавиатура и мышь. При изменении размеров окна и масштаба Windows сохраняйте сетку, компактные заголовки и боковую панель Chrome.

- [Инструкция пользователя](SwarmItBrowser/README.txt) описывает расширение, горячие клавиши, группы и хранение данных.
- [Проверки и сборка демо](QA/README.md) запускаются без рабочих аккаунтов. Для тестов интерфейса нужны Node.js и Playwright.
- [Ревизия версии 2.1](Docs/REVIEW.md) описывает ограничения, ход разработки и ручные проверки на Windows.
- [Исходники Windows](SwarmItBrowser/Windows) содержат компоненты [Microsoft.Web.WebView2 1.0.4402.50](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.4402.50), [лицензию](SwarmItBrowser/Windows/LICENSE-WebView2.txt) и [уведомления](SwarmItBrowser/Windows/NOTICE-WebView2.txt). Для ручной пересборки используйте `Windows\Build.cmd`.

![Менеджер профилей на тестовых данных](Preview/Manager.png)
