using System;
using System.Diagnostics;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace SwarmIt {
static class WindowSmoke {
    static async Task WaitFor(Func<bool> check, string error) {
        var until = DateTime.UtcNow.AddSeconds(15);
        while (!check()) {
            if (DateTime.UtcNow >= until) throw new TimeoutException(error);
            await Task.Delay(100);
        }
    }

    static async Task Click(BrowserWindow window, string selector) {
        if (await window.Shell.ExecuteScriptAsync(
            "(()=>{const button=document.querySelector("+Desk.Encode(selector)+");if(!button)return false;button.click();return true;})()") != "true")
            throw new Exception("Missing board command: " + selector);
    }

    static async Task ExitBrowser(DeskTab tab, string folder) {
        if (tab.Environment.UserDataFolder != folder)
            throw new Exception("Refusing to stop a browser outside the disposable profile.");
        var ended = new TaskCompletionSource<bool>();
        tab.Environment.BrowserProcessExited += (s,e) => ended.TrySetResult(true);
        using (var process = Process.GetProcessById((int)tab.Main.View.CoreWebView2.BrowserProcessId))
            process.Kill();
        await WaitFor(() => ended.Task.IsCompleted, "Isolated profile browser did not exit.");
    }

    static async Task<Process[]> Run(BrowserWindow window, string root, bool seed) {
        var ids=Environment.GetEnvironmentVariable("FIXTURE_IDS");
        if(ids!=null) {
            var list=ids.Split(',');
            await WaitFor(()=>window.Profiles.Count==4,"Expected two selected chats and two web tabs.");
            await Click(window,"[data-size='4']");
            var handles=new System.Collections.Generic.List<Process>();
            handles.Add(Process.GetProcessById((int)window.Shell.CoreWebView2.BrowserProcessId));
            for(int i=0;i<4;i++){
                var pane=window.Profiles[list[i]];
                await WaitFor(()=>pane.Main!=null && pane.Main.Ready,"Missing tile "+i);
                var view=pane.Main.View;
                if(await view.ExecuteScriptAsync("document.body.innerText")!=Desk.Encode(i==2?"direct":"proxy"))
                    throw new Exception("Unexpected route "+i);
                if(i>=2 && await view.ExecuteScriptAsync("localStorage.marker===undefined")!="true")
                    throw new Exception("Web contexts shared state");
                await view.ExecuteScriptAsync("localStorage.marker='fixture'");
                handles.Add(Process.GetProcessById((int)view.CoreWebView2.BrowserProcessId));
            }
            await Click(window,"#webTabs button:nth-child(2)");
            await Click(window,"#webTabs button:nth-child(3)");
            await Click(window,"#webTabs button:first-child");
#if !BROWSER_ONLY
            window.PipeName=Environment.GetEnvironmentVariable("FIXTURE_PIPE");
            var sample=window.Profiles[list[2]].Main.View;
            await sample.ExecuteScriptAsync("document.body.innerHTML='<h1>Fixture</h1><div role=status>ready</div><div hidden>PRIVATE</div><div style=opacity:0>PRIVATE</div><a href=/next>Read</a>'");
            await window.Shell.ExecuteScriptAsync("window.chrome.webview.postMessage({type:'visibleGrant',id:"+Desk.Encode(list[2])+"})");
            File.WriteAllText("started","1");
            await WaitFor(()=>File.Exists("tested"),"Agent did not complete");
            await WaitFor(()=>window.Profiles[list[2]].Main.Ready,"Follow did not load");
            if(await sample.ExecuteScriptAsync("document.body.innerText")!=Desk.Encode("direct"))
                throw new Exception("Missing direct content after follow");
            await Click(window,"#visibleStop");
            File.WriteAllText("stopped","1");
            await WaitFor(()=>File.Exists("revoked"),"Could not revoke agent");
#endif
            var failed=new TaskCompletionSource<bool>();
            var isolated=window.Profiles[list[3]].Main.View;
            isolated.NavigationCompleted+=(s,e)=>failed.TrySetResult(!e.IsSuccess);
            isolated.CoreWebView2.Navigate(new Uri(isolated.Source,"/fail").AbsoluteUri);
            await WaitFor(()=>failed.Task.IsCompleted,"Proxy failure not observed");
            if(!failed.Task.Result || await window.Profiles[list[2]].Main.View.ExecuteScriptAsync(
                "document.body.innerText==='direct' && localStorage.marker==='fixture'")!="true")
                throw new Exception("Proxy failure affected direct tab");
            Console.WriteLine("PASS: 2/14 chats, direct + proxy, isolated storage, tab switch");
            return handles.ToArray();
        }
        var id = new string('1', 32);
        var folder = Path.Combine(root, id);
        await WaitFor(() => window.Profiles.ContainsKey(id), "Missing profile.");
        var tab = window.Profiles[id];
        await WaitFor(() => tab.Main != null && tab.Main.Ready, "Profile did not load through proxy.");
        if (Array.IndexOf(tab.Extensions,"Расширения недоступны") >= 0)
            throw new Exception("Extension reconciliation failed on a clean WebView2 profile.");
        var original = tab.Main.View;
        if (tab.Environment.UserDataFolder != folder)
            throw new Exception("WebView2 did not use the synthetic profile folder.");

        if (seed) {
            await original.ExecuteScriptAsync("document.querySelector('#sign-in').click();"+
                "sessionStorage.fixture='session';document.querySelector('#draft').value='draft'");
        }
        var state = "localStorage.signedIn==='yes'";
        if (seed) state += "&&sessionStorage.fixture==='session'&&document.querySelector('#draft').value==='draft'";
        if (await original.ExecuteScriptAsync(state) != "true")
            throw new Exception("Synthetic sign-in missing after opening the profile.");

        await Click(window, ".agent-slot .separate");
        await WaitFor(() => tab.Floating != null && tab.Floating.Visible, "Profile did not detach.");
        var floating = tab.Floating;
        await Click(window, ".chip");

        if (!seed) {
            await ExitBrowser(tab, folder);
            await WaitFor(() => tab.Main != null && tab.Main.View != original && tab.Main.Ready,
                "The detached window did not recover its WebView2.");
            if (await tab.Main.View.ExecuteScriptAsync(state) != "true")
                throw new Exception("Automatic recovery lost the synthetic sign-in.");
            await ExitBrowser(tab, folder);
            await WaitFor(() => tab.Main == null, "A repeated failure left the dead WebView2 attached.");
            await Click(window, ".chip");
            await WaitFor(() => tab.Main != null && tab.Main.Ready, "The mascot did not retry the profile.");
        }

        if (tab.Environment.UserDataFolder != folder ||
            tab.Frame.Parent != floating || !tab.Main.View.Visible ||
            await tab.Main.View.ExecuteScriptAsync(state) != "true")
            throw new Exception("Detached window did not preserve the synthetic sign-in.");
        var current = tab.Main.View;
        floating.Close();
        await WaitFor(() => tab.Floating == null && tab.Frame.Parent == window && current.Visible,
            "Profile did not return to the board.");
        if (tab.Main.View != current || await current.ExecuteScriptAsync(state) != "true")
            throw new Exception("Returning to the board lost the live view or its state.");
        if (seed) {
            await Click(window, ".agent-slot .separate");
            await WaitFor(() => tab.Floating != null && current.Visible,
                "Profile did not detach before board shutdown.");
        }
        Console.WriteLine(seed ? "PASS: board, mascot and return preserve the live session" :
            "PASS: restart and browser recovery use the current proxy and preserve synthetic sign-in");
        return new[] { Process.GetProcessById((int)window.Shell.CoreWebView2.BrowserProcessId),
            Process.GetProcessById((int)current.CoreWebView2.BrowserProcessId) };
    }

    [STAThread]
    public static int Main(string[] args) {
        using (var log = File.CreateText(args[0] + ".log")) {
            log.AutoFlush = true;
            Console.SetOut(log);
            Console.SetError(log);
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            var root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "sessions");
            int result = 1;
            Process[] browsers = new Process[0];
            using (var window = new BrowserWindow(DeskBroker.FromEnvironment(), root, "")) {
                window.Shown += async (sender, eventArgs) => {
                    try {
                        browsers = await Run(window, root, args[0] == "seed");
                        foreach (var browser in browsers) {
                            if (browser.Handle == IntPtr.Zero) throw new Exception("Missing isolated process handle.");
                        }
                        result = 0;
                    } catch (Exception error) {
                        Console.Error.WriteLine(error);
                    } finally {
                        window.Close();
                    }
                };
                Application.Run(window);
            }
            foreach (var browser in browsers) {
                using (browser) {
                    if (!browser.WaitForExit(10000)) {
                        Console.Error.WriteLine("Isolated WebView2 process did not exit.");
                        result = 1;
                    }
                }
            }
            return result;
        }
    }
}
}
