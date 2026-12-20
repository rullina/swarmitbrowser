// Compiled only for QA. Exercise the real WinForms controls with an offline page.
using System;
using System.Drawing;
using System.IO;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace SwarmIt {
    static class PaneSmoke {
        static async Task Check(Room first, Room second) {
            var data = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "fixture");
            var environment = await CoreWebView2Environment.CreateAsync(null, data);
            Console.WriteLine("WebView2 " + environment.BrowserVersionString);
            var exited = new TaskCompletionSource<bool>();
            environment.BrowserProcessExited += (s, e) => exited.TrySetResult(true);
            var pane = new Pane { Id = "test", Env = environment, Owner = first,
                                  Place = new Rectangle(10, 60, 550, 320) };
            using (var view = await Desk.NewView(pane)) {
                pane.View = view;
                pane.Display(first, pane.Place);
                var loaded = new TaskCompletionSource<bool>();
                int navigations = 0;
                view.CoreWebView2.NavigationStarting += (s, e) => navigations++;
                view.CoreWebView2.NavigationCompleted += (s, e) => loaded.TrySetResult(e.IsSuccess);
                view.CoreWebView2.NavigateToString("<!doctype html><textarea id='draft'></textarea>");
                if (!await loaded.Task) throw new Exception("Offline page failed to load");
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
            if (await Task.WhenAny(exited.Task, Task.Delay(15000)) != exited.Task)
                throw new TimeoutException("Fixture browser is still running");
            Console.WriteLine("PASS: two moves, one navigation, draft intact");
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
