// Compiled only for QA. Exercise the real WinForms controls with an offline page.
using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace SwarmIt {
    static class PaneSmoke {
        [System.Runtime.InteropServices.DllImport("user32.dll", EntryPoint="GetWindowLongW")]
        static extern int GetWindowLong(IntPtr handle,int index);

        static void CheckMaximizedWorkArea(BrowserWindow window) {
            var area=Screen.FromHandle(window.Handle).WorkingArea;
            if(window.WindowState!=FormWindowState.Maximized || window.Bounds!=area)
                throw new Exception("The maximized board must fit the monitor work area. Window: "+
                    window.Bounds+"; work area: "+area+".");
        }

        static async Task WaitFor(Func<bool> condition, string failure) {
            var deadline = DateTime.UtcNow.AddSeconds(20);
            while (!condition()) {
                if (DateTime.UtcNow >= deadline) throw new TimeoutException(failure);
                await Task.Delay(100);
            }
        }

        static async Task WaitForShell(BrowserWindow window, string condition) {
            var deadline = DateTime.UtcNow.AddSeconds(12);
            while (await window.Shell.ExecuteScriptAsync(condition) != "true") {
                if (DateTime.UtcNow >= deadline) throw new TimeoutException("Board condition failed: " + condition);
                await Task.Delay(100);
            }
        }

        static bool FrameCovers(DeskTab tab, Point point) {
            var region=tab.Frame.Region;
            return region==null||region.IsVisible(point.X-tab.Frame.Left,point.Y-tab.Frame.Top);
        }

        static async Task CheckPanelChrome(BrowserWindow window, DeskTab tab) {
            await WaitFor(() => !tab.Badge.IsEmpty, "The profile badge did not get native bounds.");
            await WaitForShell(window, "document.querySelector('.panel-tools').hidden");
            var bounds=tab.Frame.Bounds;
            var center=new Point(tab.Badge.Left+tab.Badge.Width/2,tab.Badge.Top+tab.Badge.Height/2);
            window.UpdateBadgeHover(Point.Empty);
            if(FrameCovers(tab,center))throw new Exception("WebView2 covered the profile badge.");
            window.UpdateBadgeHover(center);
            if(!FrameCovers(tab,center))throw new Exception("The badge blocked the website under the pointer.");
            window.UpdateBadgeHover(Point.Empty);
            if(FrameCovers(tab,center)||tab.Frame.Bounds!=bounds)
                throw new Exception("Showing the badge changed the native viewport.");
            await window.Shell.ExecuteScriptAsync("document.querySelector('.panel-toggle').click()");
            await WaitForShell(window, "document.activeElement.matches('.address')");
            await WaitFor(() => tab.BoardOverlays.Length>=2, "The open controls did not clip WebView2.");
            if(tab.Frame.Bounds!=bounds)throw new Exception("Opening the address bar resized WebView2.");
            await window.Shell.ExecuteScriptAsync("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
            await WaitForShell(window, "document.querySelector('.panel-tools').hidden");
            await WaitFor(() => tab.BoardOverlays.Length==1, "The closed controls still clipped WebView2.");
        }

        static void CheckRecentDownloads(string root) {
            var recent = new RecentDownloads();
            var folder = Directory.CreateDirectory(Path.Combine(root,"download-fixtures"));
            var paths = Enumerable.Range(1,5).Select(i=>Path.Combine(folder.FullName,"file "+i+".txt")).ToArray();
            foreach (var path in paths) {
                File.WriteAllText(path,"hello");
                recent.Add(path,"profile");
            }
            var list = recent.Snapshot();
            if (list.Length!=4 || list.Any(f=>f.name=="file 1.txt"))
                throw new Exception("Only four recent files should be retained.");
            var id = list[0].id;
            if (recent.Find(id).Path!=paths[4] || recent.Find(paths[4])!=null)
                throw new Exception("Only a valid download ID should resolve the latest file.");
            recent.Add(paths[4],"profile");
            if (recent.Snapshot().Length!=4 || recent.Find(id)!=null)
                throw new Exception("Duplicate file or expired ID.");
            File.AppendAllText(paths[4],"changed");
            File.Move(paths[3],paths[3]+".moved");
            if (recent.Snapshot().Length!=2)
                throw new Exception("Stale download in list.");
            recent.Clear();
            if (recent.Snapshot().Length!=0 || folder.GetFiles().Length!=5)
                throw new Exception("Clearing or evicting downloads must preserve files.");
        }

        // Local HTTP responses exercise the native frame result without contacting Atlas.
        static async Task CheckAtlas(BrowserWindow window) {
            var core=window.Shell.CoreWebView2;
            int requests=0;
            core.AddWebResourceRequestedFilter("https://rullina.github.io/kvartal01/*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=(sender,args)=>{
                bool first=++requests==1;
                var stream=new MemoryStream(Encoding.UTF8.GetBytes("<!doctype html><main>Test</main>"));
                args.Response=core.Environment.CreateWebResourceResponse(stream,first?503:200,first?"Unavailable":"OK",
                    "Content-Type: text/html\r\nCache-Control: no-store");
            };
            await window.Shell.ExecuteScriptAsync("document.querySelector('#atlasTab').click()");
            await WaitForShell(window, "document.querySelector('#atlasView').dataset.state==='error'");
            await window.Shell.ExecuteScriptAsync("document.querySelector('#retryAtlas').click()");
            await WaitForShell(window, "document.querySelector('#atlasView').dataset.state==='ready'");
            await window.Shell.ExecuteScriptAsync("document.querySelector('#closeAtlas').click()");
            await WaitForShell(window, "!document.querySelector('#atlasDrawer').open");
            Console.WriteLine("PASS: Atlas HTTP error and retry");
        }

        static async Task CheckTabs(Form owner) {
            var broker = DeskBroker.FromEnvironment();
            if (broker == null || Environment.GetEnvironmentVariable("SWARMIT_DESK_KEY") != null ||
                Environment.GetEnvironmentVariable("SWARMIT_DESK_URL") != null)
                throw new Exception("Workspace broker settings were missing or left available to child processes.");
            var root = AppDomain.CurrentDomain.BaseDirectory;
            CheckRecentDownloads(root);
            var exited = new TaskCompletionSource<bool>[2];
            using (var window = new BrowserWindow(broker, Path.Combine(root, "sessions"), Path.Combine(root, "parse.js"))) {
                window.Show(owner);
                try {
                    await WaitFor(() => window.Profiles.Count == 2, "Roster did not open.");
                    var first = window.Profiles[new string('1', 32)];
                    var second = window.Profiles[new string('2', 32)];
                    await Task.Delay(3500);
                    Console.WriteLine(await window.Shell.ExecuteScriptAsync("document.body.innerText"));
                    try {
                        await WaitFor(() => first.Main != null && first.Main.Ready && second.Main != null && second.Main.Ready,
                            "Board did not open both profiles.");
                    } catch (TimeoutException) {
                        foreach (var tab in window.Profiles.Values) {
                            Console.Error.WriteLine("Panel {0}: {1}, visible={2}, opening={3}, error={4}, page={5}",
                                tab.Profile.name, tab.Frame.Bounds, tab.Visible, tab.Opening, tab.Error,
                                tab.Main == null ? "missing" : tab.Main.Notice ?? tab.Main.View.CoreWebView2.Source);
                        }
                        throw;
                    }
                    if (!first.Frame.Visible || !second.Frame.Visible || first.Frame.Bounds.IntersectsWith(second.Frame.Bounds))
                        throw new Exception("Panels are hidden or overlap.");
                    await CheckPanelChrome(window,first);
                    if (!first.Extensions.Contains("Fixture addon") || second.Extensions.Contains("Fixture addon"))
                        throw new Exception("Incorrect extension assignment: " + String.Join(", ", first.Extensions));
                    var firstView = first.Main.View;
#if !BROWSER_ONLY
                    var groupProfile = new Pane {
                        Owner = (Room)owner,
                        Env = await CoreWebView2Environment.CreateAsync(null,
                            Path.Combine(root, "sessions", first.Profile.id), Desk.ProfileOptions("http://127.0.0.1:1"))
                    };
                    using (var groupView = await Desk.NewView(groupProfile)) {
                        if (groupView.CoreWebView2.BrowserProcessId != firstView.CoreWebView2.BrowserProcessId)
                            throw new Exception("Board and Groups did not share the profile's WebView2 browser process.");
                    }
#endif
                    // Save a local fixture into the disposable test root, never the user's Downloads.
                    var saved = Path.Combine(root, "fixture-download.txt");
                    firstView.CoreWebView2.DownloadStarting += (s,e) => {
                        e.ResultFilePath = saved;
                        e.Handled = true;
                    };
                    await firstView.ExecuteScriptAsync(
                        "const link=document.createElement('a');link.download='fixture-download.txt';link.href='/sample.txt';link.click()");
                    await WaitForShell(window, "document.querySelector('.fileName')?.textContent==='fixture-download.txt'");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('#downloadButton').click()");
                    await WaitFor(() => first.BoardOverlays.Length>1 || second.BoardOverlays.Length>1,
                        "Download popover did not clip the native panel.");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('#clearDownloads').click()");
                    await WaitForShell(window, "!document.querySelector('.fileName')");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('#downloadButton').click()");
                    await WaitFor(() => first.BoardOverlays.Length==1 && second.BoardOverlays.Length==1,
                        "Download popover did not restore native panels.");
                    if (File.ReadAllText(saved)!="sample") throw new Exception("Missing downloaded file.");
                    var dockBounds = first.Frame.Bounds;
                    await window.Shell.ExecuteScriptAsync("renderDock(['"+second.Profile.id+"']);document.querySelector('.chip').focus()");
                    await WaitFor(() => {
                        var region=first.Frame.Region;
                        return region!=null && !region.IsVisible(5,first.Frame.Height-2);
                    }, "The dock did not reveal itself over the native panel.");
                    if (first.Frame.Bounds!=dockBounds || !first.Frame.Region.IsVisible(5,46))
                        throw new Exception("The dock moved the native panel or clipped its top.");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('#downloadButton').focus();renderDock([])");
                    await WaitFor(() => first.BoardOverlays.Length==1 && second.BoardOverlays.Length==1,
                        "Hiding the dock did not restore native panels.");
                    exited[0] = new TaskCompletionSource<bool>();
                    first.Environment.BrowserProcessExited += (s, e) => exited[0].TrySetResult(true);
                    await firstView.ExecuteScriptAsync(
                        "localStorage.setItem('fixture', 'first'); document.querySelector('#draft').value='keep this draft';");

                    await WaitForShell(window, "!document.querySelector('#windowControls').hidden");
                    const int windowStyle=-16, caption=0x00C00000, sizingFrame=0x00040000;
                    var style=GetWindowLong(window.Handle,windowStyle);
                    if ((style&caption)!=0 || (style&sizingFrame)==0)
                        throw new Exception("The board must keep its resize frame without a Windows caption.");
                    CheckMaximizedWorkArea(window);
                    await window.Shell.ExecuteScriptAsync("document.querySelector('[data-window=maximize]').click()");
                    await WaitFor(() => window.WindowState==FormWindowState.Normal, "The board did not restore.");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('[data-window=maximize]').click()");
                    await WaitFor(() => window.WindowState==FormWindowState.Maximized, "The board did not maximize.");
                    CheckMaximizedWorkArea(window);
                    await firstView.ExecuteScriptAsync("document.body.style.minHeight='2600px';window.scrollTo(0,480)");
                    var scroll = await firstView.ExecuteScriptAsync("window.scrollY");
                    if (scroll=="0") throw new Exception("The resize test page did not scroll.");
                    await CheckAtlas(window);
                    await WaitFor(() => first.Frame.Visible && second.Frame.Visible,"Closing Atlas did not restore panels.");
                    var start = first.Frame.Bounds;
                    int navigations = 0;
                    EventHandler<CoreWebView2NavigationStartingEventArgs> countNavigation = (s,e)=>navigations++;
                    firstView.CoreWebView2.NavigationStarting+=countNavigation;
                    await window.Shell.ExecuteScriptAsync("document.querySelectorAll('article')[1].click();");
                    await WaitFor(() => first.Frame.Width<start.Width*.96 && second.Frame.Width>first.Frame.Width,
                        "The active WebView did not gain real space.");
                    if (first.Frame.Bounds.IntersectsWith(second.Frame.Bounds))
                        throw new Exception("Animated native panels overlap.");
                    await window.Shell.ExecuteScriptAsync("for(const i of [0,1,0])document.querySelectorAll('article')[i].click();");
                    await WaitFor(() => first.Frame.Bounds==start, "The board did not settle after rapid panel switching.");
                    firstView.CoreWebView2.NavigationStarting-=countNavigation;
                    if (navigations!=0 || first.Main.View!=firstView ||
                        await firstView.ExecuteScriptAsync("window.scrollY")!=scroll)
                        throw new Exception("Resizing reloaded the view or lost the scroll position.");

                    await window.Shell.ExecuteScriptAsync("document.querySelectorAll('.expand')[1].click()");
                    await WaitFor(() => !first.Frame.Visible && second.Frame.Visible, "Expand did not hide first panel.");
                    exited[1] = new TaskCompletionSource<bool>();
                    second.Environment.BrowserProcessExited += (s, e) => exited[1].TrySetResult(true);
                    var distinct = await second.Main.View.ExecuteScriptAsync(
                        "localStorage.getItem('fixture') === null && document.querySelector('#draft').value === ''");
                    if (distinct != "true") throw new Exception("Two profiles shared website state.");

                    await window.Shell.ExecuteScriptAsync("document.querySelector('.expand').click()");
                    await WaitFor(() => first.Frame.Visible && second.Frame.Visible, "Board did not return.");
                    var intact = await firstView.ExecuteScriptAsync("document.querySelector('#draft').value === 'keep this draft'");
                    if (first.Main.View != firstView || intact != "true") throw new Exception("Tab switching lost the live draft.");
                    await firstView.ExecuteScriptAsync("sessionStorage.fixture='session'; window.fixture='document'; window.scrollTo(0,480)");
                    const string pageState = "({document:window.fixture,session:sessionStorage.fixture,"+
                        "draft:document.querySelector('#draft').value,scroll:window.scrollY})";
                    var beforeMove = await firstView.ExecuteScriptAsync(pageState);
                    if (await firstView.ExecuteScriptAsync("window.scrollY")=="0")
                        throw new Exception("The transfer fixture did not scroll.");
                    firstView.CoreWebView2.NavigationStarting+=countNavigation;
                    foreach (var source in new[]{"sidebar","panel","hidden"}) {
                        if (source=="hidden") {
                            await window.Shell.ExecuteScriptAsync("document.querySelectorAll('.expand')[1].click()");
                            await WaitFor(() => !first.Frame.Visible, "Expected hidden first panel.");
                        }
                        var selector = source=="panel" ? "[data-action=detach]" : ".agent-slot .separate";
                        await window.Shell.ExecuteScriptAsync("document.querySelector('"+selector+"').click()");
                        await WaitFor(() => first.Floating!=null && first.Floating.Visible, "Did not detach via "+source);
                        await WaitForShell(window, "document.querySelectorAll('article').length===1 && !!document.querySelector('.chip')");
                        if (first.Frame.Parent!=first.Floating || !firstView.Visible)
                            throw new Exception("Wrong parent or hidden WebView via "+source);
                        var floatingState = await firstView.ExecuteScriptAsync(pageState);
                        if (floatingState!=beforeMove || navigations!=0)
                            throw new Exception("Detached via "+source+", navigations="+navigations+
                                ", before="+beforeMove+", after="+floatingState);
                        first.Floating.Close();
                        await WaitFor(() => first.Frame.Visible && first.Frame.Parent==window, "View did not return.");
                        var returnedState = await firstView.ExecuteScriptAsync(pageState);
                        if (first.Main.View!=firstView || navigations!=0 || returnedState!=beforeMove)
                            throw new Exception("Returned via "+source+", navigations="+navigations+
                                ", before="+beforeMove+", after="+returnedState);
                    }
                    firstView.CoreWebView2.NavigationStarting-=countNavigation;
                    await window.Shell.ExecuteScriptAsync("document.querySelector('.expand').click()");
                    await WaitFor(() => first.Frame.Visible && second.Frame.Visible, "Board did not return.");

                    await window.Shell.ExecuteScriptAsync(
                        "document.querySelector('.name').click(); const input=document.querySelector('.rename');" +
                        "input.value='Renamed fixture'; input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}));");
                    await WaitFor(() => first.Profile.name == "Renamed fixture", "The browser profile was not renamed.");

                    var pages = Directory.CreateDirectory(Path.Combine(root, "pages"));
                    File.WriteAllText(Path.Combine(pages.FullName, "index.html"),
                        "<!doctype html><main><h1>Fixture</h1><textarea>private draft</textarea></main>");
                    firstView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                        "desk-smoke.example", pages.FullName, CoreWebView2HostResourceAccessKind.Deny);
                    firstView.CoreWebView2.Navigate("https://desk-smoke.example/index.html?private=fixture#fragment");
                    await WaitFor(() => first.Entries.Length == 1, "Missing HTTPS account.");
                    if (second.Entries.Length != 0) throw new Exception("Account leaked across profiles.");
                    await Task.Delay(300);
                    if (await window.Shell.ExecuteScriptAsync("document.querySelectorAll('article select option').length") != "1")
                        throw new Exception("Incorrect login prompt count on board.");
                    await WaitForShell(window, "document.querySelector('.credentials').hidden");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('.panel-toggle').click();document.querySelector('.login-toggle').click()");
                    await WaitForShell(window, "!document.querySelector('.credentials').hidden");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('.login-dismiss').click()");
                    await WaitForShell(window, "document.querySelector('.credentials').hidden");

#if BROWSER_ONLY
                    await WaitForShell(window, "!document.querySelector('#queue,#agents,#bridgeToggle,.pick,.codex,#relayPanel,#handoffAlert,#quotaSound')");
                    bool chatHome=false;
                    firstView.CoreWebView2.NavigationStarting+=(s,e)=>{
                        if(e.Uri=="https://chatgpt.com/"){chatHome=true;e.Cancel=true;}
                    };
                    await window.Shell.ExecuteScriptAsync("document.querySelector('[data-action=home]').click()");
                    await WaitFor(() => chatHome, "Expected ChatGPT home.");
#else
                    await window.Shell.ExecuteScriptAsync("document.querySelector('#agentMode').click()");
                    await WaitForShell(window,"document.querySelector('#agentMode').getAttribute('aria-checked')==='true'");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('[data-action=summary]').click()");
                    await WaitFor(() => !first.Frame.Visible && !second.Frame.Visible, "Queue did not cover both WebViews.");
                    await WaitForShell(window, "document.querySelector('#limit').value === '4'");
                    var preview = await window.Shell.ExecuteScriptAsync("document.querySelector('#context').value");
                    if (Desk.Decode<string>(preview) != "desk-smoke.example\n# Fixture")
                        throw new Exception("Unexpected page excerpt in the Codex preview.");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('#closeQueue').click()");
                    await WaitFor(() => first.Frame.Visible && second.Frame.Visible && first.Entries.Length == 1,
                        "Closing the queue did not restore both views and the sign-in controls.");

                    File.WriteAllText(Path.Combine(pages.FullName, "other.html"),
                        "<!doctype html><main><h1>Other</h1><textarea>other draft</textarea></main>");
                    second.Main.View.CoreWebView2.SetVirtualHostNameToFolderMapping(
                        "other-smoke.example", pages.FullName, CoreWebView2HostResourceAccessKind.Deny);
                    second.Main.View.CoreWebView2.Navigate("https://other-smoke.example/other.html");
                    await WaitForShell(window, "document.querySelectorAll('.pick:enabled').length===2");
                    await window.Shell.ExecuteScriptAsync("document.querySelectorAll('.pick').forEach(el=>el.click());"+
                        "document.querySelector('#prepare').click()");
                    await WaitForShell(window, "document.querySelectorAll('#sources textarea').length===2 && "+
                        "!document.querySelector('#enqueue').disabled");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('#tasks').value='fixture task';"+
                        "document.querySelector('#enqueue').click()");
                    await WaitForShell(window, "document.querySelectorAll('#jobs details').length===2 && "+
                        "document.querySelector('#jobs').textContent.includes('Second fixture')");
                    await window.Shell.ExecuteScriptAsync("document.querySelector('#closeQueue').click()");
                    await WaitFor(() => first.Frame.Visible && second.Frame.Visible, "Could not reopen panels.");
                    await CheckRelay(window,first,second,pages.FullName);
#endif
                } finally {
                    window.Close();
                }
            }
            var shutdown = Task.WhenAll(exited.Select(source => source.Task));
            if (await Task.WhenAny(shutdown, Task.Delay(15000)) != shutdown)
                throw new TimeoutException("The tab browser still holds the fixture profiles.");
            Console.WriteLine("PASS: side-by-side WebView2, profile extension, expand/restore, isolated state, retained draft, rename and HTTPS credential widget");
        }

#if !BROWSER_ONLY
        // A local virtual host on both isolated test profiles, never a live chat session.
        static async Task CheckRelay(BrowserWindow window,DeskTab first,DeskTab second,string root) {
            var dir=Directory.CreateDirectory(Path.Combine(root,"c"));
            var markup="<!doctype html><meta charset='utf-8'><aside style='width:52px'><nav>"+
                "<button id='quota' aria-label='Использование' aria-expanded='true' aria-haspopup='menu' aria-controls='limits' "+
                "aria-description='5-часовой лимит — осталось 11%. Недельный лимит — осталось 82%'></button></nav>"+
                "<div role='menu' id='limits' aria-labelledby='quota'><div role='menuitem' aria-describedby='reset-time'>5-часовой лимит Осталось 11%</div>"+
                "<div role='menuitem'>Недельный лимит Осталось 82%</div></div><span id='reset-time' role='tooltip'>Сброс через 2 ч 46 мин</span>"+
                "<div inert style='opacity:0'><button aria-label='Использование' aria-description='5-часовой лимит — осталось 99%'></button></div></aside>"+
                "<main><div data-message-author-role='user' data-message-id='old'>q</div>"+
                "<div data-message-author-role='assistant' data-message-id='answer'>Fixture task</div></main>"+
                "<textarea id='prompt-textarea'></textarea><button data-testid='send-button'>Send</button>"+
                "<script>document.querySelector('[data-testid=send-button]').onclick=()=>{const field=document.querySelector('textarea');"+
                "const add=(role,text)=>{let node=document.createElement('div');node.dataset.messageAuthorRole=role;"+
                "node.dataset.messageId='new-'+role;node.innerText=text;document.querySelector('main').append(node)};"+
                "add('user',field.value);field.value='';add('assistant','Fixture result')};</script>";
            foreach(var tab in new[]{first,second}){
                string fixture=tab==first?"first.html":"second.html";
                File.WriteAllText(Path.Combine(dir.FullName,fixture),markup);
                var core=tab.Main.View.CoreWebView2;
                core.SetVirtualHostNameToFolderMapping("chatgpt.com",root,CoreWebView2HostResourceAccessKind.Deny);
                core.Navigate("https://chatgpt.com/c/"+fixture);
            }
            await WaitForShell(window,"Array.from(document.querySelectorAll('.address')).every(n=>n.value.endsWith('/c/first.html')||n.value.endsWith('/c/second.html')) && "+
                "document.querySelectorAll('.pick:enabled').length===2");
            await window.Shell.ExecuteScriptAsync("document.querySelector('#bridgeToggle').click();"+
                "document.querySelector('#lead').selectedIndex=1;document.querySelector('#lead').dispatchEvent(new Event('change'));"+
                "document.querySelector('#relayCheck').click()");
            await WaitForShell(window,"document.querySelector('#relayStatus').textContent==='Codex fixture ready'");
            await window.Shell.ExecuteScriptAsync(
                "document.querySelector('#relayMode').value='handoff';document.querySelector('#relayMode').dispatchEvent(new Event('change'));"+
                "document.querySelector('#relayLink').value='https://github.com/example/project/blob/'+'a'.repeat(40)+'/.swarmit/handoff.json';"+
                "document.querySelector('#relayLink').dispatchEvent(new Event('input'));document.querySelector('#relayGithub').click()");
            await WaitForShell(window,"document.querySelector('#relayStatus').textContent.includes('поколение 2') && !document.querySelector('#relaySend').hidden");
            await window.Shell.ExecuteScriptAsync(
                "document.querySelector('#relayMode').value='task';document.querySelector('#relayMode').dispatchEvent(new Event('change'));"+
                "document.querySelector('#relayRead').click()");
            await WaitForShell(window,"document.querySelector('#relayText').value==='Fixture task'");
            await window.Shell.ExecuteScriptAsync("document.querySelector('#relaySend').click()");
            await WaitForShell(window,"document.querySelector('#relayText').value.includes('Fixture result')");
            await window.Shell.ExecuteScriptAsync("document.querySelector('#relayInsert').click()");
            await WaitForShell(window,"document.querySelector('#relayStatus').textContent.includes('Черновик')");
            if(await first.Main.View.ExecuteScriptAsync("document.querySelector('textarea').value.includes('Fixture result')")!="true")
                throw new Exception("Reply did not return to orchestrator.");
            if(await second.Main.View.ExecuteScriptAsync("document.querySelector('textarea').value")!="\"\"")
                throw new Exception("Unexpected content left in executor draft.");
            Console.WriteLine("PASS: WebView2 relay completed one local round trip");
            await CheckActivity(window,second);
            await WaitForShell(window, "document.querySelectorAll('.agent-button')[1].dataset.activity==='done' && "+
                "document.querySelectorAll('.panel-state')[1].textContent==='Готово'");
        }

        static async Task CheckActivity(BrowserWindow window,DeskTab tab) {
            var quota=BoardChime.Quota.Wave();
            var answer=BoardChime.Answer.Wave();
            foreach(var wave in new[]{quota,answer})
                if(Encoding.ASCII.GetString(wave,0,4)!="RIFF"||Encoding.ASCII.GetString(wave,8,4)!="WAVE"||
                    BitConverter.ToInt32(wave,40)!=wave.Length-44||!wave.Skip(44).Any(b=>b!=0))
                    throw new Exception("Invalid or empty notification sound.");
            if(quota.SequenceEqual(answer))throw new Exception("Notifications use the same sound.");
            int chimes=0,answers=0;
            window.Shell.CoreWebView2.WebMessageReceived+=(sender,e)=>{
                var type=Desk.Decode<BoardCommand>(e.WebMessageAsJson).type;
                if(type=="quotaChime")chimes++;
                if(type=="answerChime")answers++;
            };
            var view=tab.Main.View;
            await view.ExecuteScriptAsync(
                "document.querySelector('main').innerHTML=`<div data-turn-key='test'><div data-completed-response-item='step'>progress</div></div>"+
                "<div data-codex-composer-root data-composer-placement='thread'><div data-composer-body>"+
                "<button data-composer-primary-action aria-label='Stop'>x</button></div></div>`");
            tab.NextLimitCheck=DateTime.UtcNow;
            await WaitFor(()=>tab.Signal=="generating"&&!tab.Checking,"WebView2 missed Stop.");
            await WaitForShell(window,"!document.querySelector('#handoffAlert').hidden && "+
                "document.querySelector('#handoffRemaining').textContent==='11%' && "+
                "document.querySelectorAll('.agent-button')[1].classList.contains('low-quota')");
            await WaitFor(()=>chimes==1,"Missing first notification.");
            await view.ExecuteScriptAsync("document.querySelector('[data-composer-primary-action]').ariaLabel='Отправить'");
            await WaitFor(()=>tab.Signal=="idle"&&!tab.Checking,"A progress item was treated as an answer.");
            await WaitForShell(window,"document.querySelector('#handoffAlert').hidden");
            await view.ExecuteScriptAsync("document.querySelector('[data-composer-primary-action]').ariaLabel='Stop'");
            tab.NextLimitCheck=DateTime.UtcNow;
            await WaitFor(()=>tab.Signal=="generating"&&!tab.Checking,"WebView2 missed the next Stop.");
            await WaitFor(()=>chimes==2,"Missing notification for the next request.");
            await view.ExecuteScriptAsync(
                "document.querySelector('[data-composer-primary-action]').ariaLabel='Отправить';"+
                "document.querySelector('[data-turn-key]').innerHTML=`<div data-turn-response='answer'>"+
                "<div data-final-response='true' data-completed-response-item='reply'>fixture</div></div>`");
            await WaitFor(()=>tab.Signal=="done"&&!tab.Checking,"WebView2 did not confirm a final reply.");
            if(tab.Quiet<2)throw new Exception("WebView2 missed the confirmation poll.");
            await WaitForShell(window,"document.querySelector('#handoffAlert').hidden");
            await WaitFor(()=>answers==1,"Missing answer notification.");
            if(chimes!=2)throw new Exception("Repeated sound for a single request.");
            Console.WriteLine("PASS: one low-quota chime per active request and automatic dismissal");
            Console.WriteLine("PASS: collapsed rail and confirmed reply on a local WebView2 page");
        }

        static async Task Check(Room first, Room second) {
            var data = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "fixture");
            var environment = await CoreWebView2Environment.CreateAsync(null, data);
            Console.WriteLine("WebView2 " + environment.BrowserVersionString);
            var exited = new TaskCompletionSource<bool>();
            environment.BrowserProcessExited += (s, e) => exited.TrySetResult(true);
            var moves = MoveDraft(first, second, environment);
            // Keep pumping WinForms events until WebView2 releases its files, even on failure.
            await Task.WhenAny(moves);
            await Task.WhenAny(exited.Task, Task.Delay(15000));
            await moves;
            if (!exited.Task.IsCompleted) throw new TimeoutException("Fixture browser is still running");
            Console.WriteLine("PASS: two moves, one navigation, draft intact");
        }

        static async Task MoveDraft(Room first, Room second, CoreWebView2Environment environment) {
            var pane = new Pane { Id = "test", Env = environment, Owner = first,
                                  Place = new Rectangle(10, 60, 550, 320) };
            using (var view = await Desk.NewView(pane)) {
                pane.View = view;
                pane.Display(first, pane.Place);
                var loaded = new TaskCompletionSource<string>();
                int navigations = 0;
                view.CoreWebView2.NavigationStarting += (s, e) => navigations++;
                view.CoreWebView2.NavigationCompleted += (s, e) =>
                    loaded.TrySetResult(e.IsSuccess ? null : e.WebErrorStatus.ToString());
                // Use an HTTPS virtual host under the same restrictions as a real chat.
                var pages = Directory.CreateDirectory(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "pages"));
                File.WriteAllText(Path.Combine(pages.FullName, "index.html"), "<!doctype html><textarea id='draft'></textarea>");
                view.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    "draft.example", pages.FullName, CoreWebView2HostResourceAccessKind.Deny);
                view.CoreWebView2.Navigate("https://draft.example/index.html");
                var error = await loaded.Task;
                if (error != null) throw new Exception("Offline page failed to load: " + error);
                await view.ExecuteScriptAsync("document.querySelector('#draft').value='test 123456';");
                foreach (var room in new[] { second, first }) {
                    pane.Hide();
                    if (view.Visible) throw new Exception("Old view is still visible");
                    room.Activate();
                    pane.PendingFocus = true;
                    var box = new Rectangle(20, 70, 480 + 80 * room.Index, 300);
                    pane.Display(room, box);
                    if (view.Parent != room || !view.Visible || view.Bounds != box || pane.PendingFocus)
                        throw new Exception("Incorrect parent, bounds, visibility or focus request");
                    var intact = await view.ExecuteScriptAsync("document.querySelector('#draft').value === 'test 123456'");
                    if (intact != "true" || navigations != 1)
                        throw new Exception("Moving the panel lost the draft or navigated again");
                }
            }
        }

#endif
        [STAThread]
        public static int Main() {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            int result = 1;
#if BROWSER_ONLY
            using (var first = new Form()) {
                first.Shown += async (s, e) => {
                    try {
                        await CheckTabs(first);
                        result = 0;
                    } catch (Exception error) {
                        Console.Error.WriteLine(error);
                    } finally { first.Close(); }
                };
                Application.Run(first);
            }
#else
            using (var first = new Room(0))
            using (var second = new Room(1)) {
                first.Shown += async (s, e) => {
                    try {
                        second.Show();
                        await Check(first, second);
                        await CheckTabs(first);
                        result = 0;
                    } catch (Exception error) {
                        Console.Error.WriteLine(error);
                    } finally {
                        Desk.Exiting = true;
                        second.Close();
                        first.Close();
                    }
                };
                Application.Run(first);
            }
#endif
            return result;
        }
    }
}
