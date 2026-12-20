// Compiled only for QA. Exercise the real WinForms controls with an offline page.
using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace SwarmIt {
    static class PaneSmoke {
        static async Task WaitFor(Func<bool> condition, string failure) {
            var deadline = DateTime.UtcNow.AddSeconds(20);
            while (!condition()) {
                if (DateTime.UtcNow >= deadline) throw new TimeoutException(failure);
                await Task.Delay(100);
            }
        }

        static async Task CheckTabs(Form owner) {
            var broker = DeskBroker.FromEnvironment();
            if (broker == null || Environment.GetEnvironmentVariable("SWARMIT_DESK_KEY") != null ||
                Environment.GetEnvironmentVariable("SWARMIT_DESK_URL") != null)
                throw new Exception("Workspace broker settings were missing or left available to child processes.");
            var root = AppDomain.CurrentDomain.BaseDirectory;
            var exited = new TaskCompletionSource<bool>[2];
            using (var window = new BrowserWindow(broker, Path.Combine(root, "sessions"), Path.Combine(root, "absent.js"))) {
                var tabControl = window.Controls.OfType<Panel>().SelectMany(panel =>
                    panel.Controls.OfType<TabControl>()).Single();
                window.Show(owner);
                try {
                    await WaitFor(() => tabControl.TabCount == 2, "Roster did not open two tabs.");
                    var first = (DeskTab)tabControl.TabPages[0].Tag;
                    var second = (DeskTab)tabControl.TabPages[1].Tag;
                    await WaitFor(() => first.Main != null && first.Main.Ready, "First profile did not load.");
                    if (second.Main != null) throw new Exception("Unselected profile started eagerly.");
                    var firstView = first.Main.View;
                    exited[0] = new TaskCompletionSource<bool>();
                    first.Environment.BrowserProcessExited += (s, e) => exited[0].TrySetResult(true);
                    await firstView.ExecuteScriptAsync(
                        "localStorage.setItem('fixture', 'first'); document.querySelector('#draft').value='keep this draft';");

                    tabControl.SelectedIndex = 1;
                    await WaitFor(() => second.Main != null && second.Main.Ready, "Second profile did not load.");
                    exited[1] = new TaskCompletionSource<bool>();
                    second.Environment.BrowserProcessExited += (s, e) => exited[1].TrySetResult(true);
                    var distinct = await second.Main.View.ExecuteScriptAsync(
                        "localStorage.getItem('fixture') === null && document.querySelector('#draft').value === ''");
                    if (distinct != "true") throw new Exception("Two profiles shared website state.");

                    tabControl.SelectedIndex = 0;
                    var intact = await firstView.ExecuteScriptAsync("document.querySelector('#draft').value === 'keep this draft'");
                    if (first.Main.View != firstView || intact != "true") throw new Exception("Tab switching lost the live draft.");

                    var chrome = window.Controls.OfType<TableLayoutPanel>().Single();
                    chrome.Controls.OfType<Button>().Single(button => button.Text == "Переименовать").PerformClick();
                    var editor = window.Controls.OfType<FlowLayoutPanel>().Single();
                    editor.Controls.OfType<TextBox>().Single().Text = "Renamed fixture";
                    editor.Controls.OfType<Button>().Single(button => button.Text == "Сохранить").PerformClick();
                    await WaitFor(() => first.Page.Text == "Renamed fixture", "The browser tab was not renamed.");

                    var pages = Directory.CreateDirectory(Path.Combine(root, "pages"));
                    firstView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                        "desk-smoke.example", pages.FullName, CoreWebView2HostResourceAccessKind.Deny);
                    firstView.CoreWebView2.Navigate("https://desk-smoke.example/index.html?private=fixture#fragment");
                    await WaitFor(() => first.Page.Controls.OfType<Panel>().Any(panel => panel.Visible &&
                        panel.Controls.OfType<ComboBox>().Any(box => box.Items.Count == 1)),
                        "Matching credentials did not appear on the HTTPS page.");
                    tabControl.SelectedIndex = 1;
                    if (second.Page.Controls.OfType<Panel>().Any(panel => panel.Visible))
                        throw new Exception("The credential widget carried over to another profile.");
                } finally {
                    window.Close();
                }
            }
            var shutdown = Task.WhenAll(exited.Select(source => source.Task));
            if (await Task.WhenAny(shutdown, Task.Delay(15000)) != shutdown)
                throw new TimeoutException("The tab browser still holds the fixture profiles.");
            Console.WriteLine("PASS: lazy tabs, isolated state, retained draft, rename and HTTPS credential widget");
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

        [STAThread]
        public static int Main() {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            int result = 1;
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
            return result;
        }
    }
}
