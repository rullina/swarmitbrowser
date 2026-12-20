// SwarmIt optional Windows host. The remote WebViews never get the shell message handler.
using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace SwarmIt {
public class Entry {
    public string id, name, character, proxy, portrait, label, color, color_bg;
}
public class Seat {
    public string id, role, service, node;
    public bool open, started;
    public int group, place;
}
public class Layout {
    public Seat[] profiles;
    public string[] styles;
    public string[] custom;
}
public class Box {
    public string id;
    public double left, top, width, height;
}
public class Request : Layout {
    public string type, id, text, what;
    public bool hidden;
    public int version;
    public string[] ids;
    public Box[] views;
    public double ratio;
}
public class Job {
    public string name, status, node;
    public bool? waiting;
    public bool decorated;
}
class AtlasHint {
    public string match="unknown", node, seenAt;
    public bool? waiting;
}
static class AtlasMatch {
    // An empty pin allows lookup by name. Keep an invalid saved pin distinct
    // across layout saves, without forwarding arbitrary input to either page.
    const string InvalidNode="?";
    public static string Node(string value){
        if(String.IsNullOrWhiteSpace(value))return "";
        var key=value.Trim();
        if(Regex.IsMatch(key,@"^[mMмМ][0-4]\z"))return "hz-m"+key[1];
        return Regex.IsMatch(key,@"^[A-Za-z0-9_-]{1,72}\z")?key.ToLowerInvariant():InvalidNode;
    }
    public static bool Complete(Job[] jobs){
        var ids=new HashSet<string>();
        return jobs!=null&&jobs.Length<=80&&jobs.All(j=>j!=null&&j.waiting.HasValue&&
            !String.IsNullOrWhiteSpace(j.name)&&j.name.Length<=64&&
            !String.IsNullOrWhiteSpace(j.status)&&j.status.Length<=44&&
            Regex.IsMatch(j.node??"",@"^[A-Za-z0-9_-]{1,72}\z")&&ids.Add(j.node));
    }
    static string Fold(string name){
        return Regex.Replace(name.Trim().ToLowerInvariant().Replace('ё','е'),@"\s+"," ");
    }
    // The journal compares chat names literally. A portrait label is not an alias.
    public static Job Resolve(Job[] jobs,Seat seat,Entry person,AtlasHint hint){
        if(jobs==null||String.IsNullOrWhiteSpace(person.character))return null;
        var pin=Node(seat.node);
        if(pin==InvalidNode)return null;
        var scoped=jobs.Where(j=>pin==""||j.node==pin);
        var name=person.character.Normalize();
        var exact=scoped.Where(j=>j.name.Normalize()==name).ToArray();
        if(exact.Length==1){
            var job=exact[0];
            hint.match="one";hint.node=job.node;hint.waiting=job.waiting;
            return job;
        }
        var folded=Fold(name);
        int similar=scoped.Count(j=>Fold(j.name.Normalize())==folded);
        hint.match=similar>1?"many":similar==1?"unknown":"none";
        return null;
    }
}
class Pane {
    public string Id, Status="open", Job="";
    public AtlasHint Hint=new AtlasHint();
    DateTime lastReport=DateTime.MinValue;
    public WebView2 View, Settings;
    public CoreWebView2Environment Env;
    public Rectangle Place;
    public Room Owner;
    public int Quiet;
    public bool Loading, WantSettings, SettingsLoading, Polling, Unread, PendingFocus;
    public DateTime FocusSince=DateTime.MaxValue;
    public object Profile(Seat seat,Entry info,string photo){
        return new {seat.id,seat.group,seat.place,seat.open,seat.started,seat.role,seat.node,seat.service,
            info.name,info.character,photo=photo,info.color,info.color_bg,state=Status,job=Job,atlasHint=Hint};
    }
    public object Update(string state,string job,AtlasHint hint,bool refresh=false){
        bool changed=Status!=state||Job!=job||Hint.match!=hint.match||
            Hint.node!=hint.node||Hint.waiting!=hint.waiting;
        Status=state;Job=job;Hint=hint;
        if(!changed&&!refresh)return null;
        return new {type="status",id=Id,state=Status,job=Job,atlasHint=Hint};
    }
    public Job Observe(Job[] jobs,Seat seat,Entry person,DateTime utc,Action<object> send){
        var hint=new AtlasHint();
        var job=AtlasMatch.Resolve(jobs,seat,person,hint);
        // Sync always has the latest sighting. Limit clock-only status messages to
        // once a minute and never change the legacy caption just to show the time.
        bool seen=hint.match=="one"||hint.match=="many";
        hint.seenAt=seen?utc.ToString("o",System.Globalization.CultureInfo.InvariantCulture):Hint.seenAt;
        var update=Update(Status,job==null?"":job.node+" · "+job.status,hint,
                          seen&&(utc-lastReport).TotalMinutes>=1);
        if(update!=null){
            lastReport=utc;
            send(update);
        }
        return job;
    }
    public void Display(Room room, Rectangle bounds) {
        Owner=room;Place=bounds;
        Show(View,!WantSettings||Settings==null);
        Show(Settings,WantSettings);
        if(PendingFocus&&View!=null){
            PendingFocus=false;
            (WantSettings&&Settings!=null?Settings:View).Focus();
        }
    }
    void Show(WebView2 control,bool enabled) {
        if(control==null||control.IsDisposed)return;
        bool moved=control.Parent!=Owner;
        if(moved)control.Parent=Owner;
        if(control.Bounds!=Place)control.Bounds=Place;
        if(!moved&&enabled&&control.Visible)return;
        control.Visible=enabled;
        if(enabled)control.BringToFront();
    }
    public void Hide() {
        if(View!=null)View.Visible=false;
        if(Settings!=null)Settings.Visible=false;
        FocusSince=DateTime.MaxValue;
    }
}
class Room:Form {
    public WebView2 Shell=new WebView2{Dock=DockStyle.Fill};
    public int Index;
    public bool Ready;
    public bool Covered;
    public Panel Temporary;
    public Room(int index) {
        Index=index;
        Text="SwarmIt  ·  Группа "+(index+1);
        BackColor=Color.FromArgb(244,245,246);
        MinimumSize=new Size(930,640);
        Controls.Add(Shell);
        StartPosition=FormStartPosition.CenterScreen;
        WindowState=FormWindowState.Maximized;
        FormClosing+=(s,e)=>{if(!Desk.Exiting&&e.CloseReason==CloseReason.UserClosing){
            e.Cancel=true;
            BeginInvoke((Action)(()=>Desk.AskExit(this)));
        }};
    }
    public void Send(object message) {
        if(!Ready||IsDisposed||Shell.CoreWebView2==null)return;
        try {Shell.CoreWebView2.PostWebMessageAsJson(Desk.Encode(message));}
        catch(InvalidOperationException) {}
    }
    public void Info(string text) { Send(new{type="info",text=text}); }
    public async Task Start(CoreWebView2Environment env) {
        await Shell.EnsureCoreWebView2Async(env);
        var core=Shell.CoreWebView2;
        core.SetVirtualHostNameToFolderMapping("swarmit.example",Desk.UI,CoreWebView2HostResourceAccessKind.Deny);
        core.Settings.AreHostObjectsAllowed=false;
        core.Settings.AreDefaultContextMenusEnabled=false;
        core.Settings.IsZoomControlEnabled=false;
        core.Settings.AreDevToolsEnabled=false;
        core.Settings.IsStatusBarEnabled=false;
        core.NavigationStarting+=(s,e)=>{
            if(e.Uri!=Desk.ShellUrl)e.Cancel=true;
            else {Ready=false;Desk.Hide(this);}
        };
        core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
        core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
        core.WebMessageReceived+=(s,e)=>{
            if(e.Source!=Desk.ShellUrl||core.Source!=Desk.ShellUrl)return;
            try {Desk.Receive(this,Desk.Decode<Request>(e.WebMessageAsJson));}
            catch(Exception){Info("Не удалось применить действие. Проверьте данные группы.");}
        };
        core.Navigate(Desk.ShellUrl);
    }
    public void CloseTemp() {
        if(Temporary==null)return;
        var panel=Temporary;Temporary=null;
        Controls.Remove(panel);panel.Dispose();
        Shell.Focus();
    }
    public async void Popup(Pane p, CoreWebView2NewWindowRequestedEventArgs args) {
        args.Handled=true;
        if(!args.IsUserInitiated||Temporary!=null)return;
        Uri uri;
        if(args.Uri!="about:blank"&&(!Uri.TryCreate(args.Uri,UriKind.Absolute,out uri)||uri.Scheme!="https"))return;
        using(var def=args.GetDeferral()){
            try {
                var bar=new Button{Dock=DockStyle.Top,Height=42,Text="←  Закрыть временную страницу и вернуться к группе",FlatStyle=FlatStyle.Flat};
                var web=new WebView2{Dock=DockStyle.Fill};
                Temporary=new Panel{Dock=DockStyle.Fill,BackColor=Color.White};
                Temporary.Controls.Add(web);Temporary.Controls.Add(bar);
                Controls.Add(Temporary);Temporary.BringToFront();
                bar.Click+=(s,e)=>CloseTemp();
                await web.EnsureCoreWebView2Async(p.Env);
                Desk.Restrict(web);
                web.CoreWebView2.WindowCloseRequested+=(s,e)=>BeginInvoke((Action)CloseTemp);
                web.CoreWebView2.NewWindowRequested+=(s,e)=>e.Handled=true;
                args.NewWindow=web.CoreWebView2;
            } catch(Exception){CloseTemp();Info("Ссылка не открылась. Используйте обычный браузер.");}
        }
    }
}

static class Desk {
    public static bool Exiting;
    static readonly string Root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"PolkaProfiles","groups");
    static readonly string AppDir=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".."));
    public static readonly string UI=Path.Combine(AppDir,"desk");
    public const string ShellUrl="https://swarmit.example/desk.html";
    const string AtlasUrl="https://rullina.github.io/kvartal01/#development?worldId=kvartal01&nodeId=r-first";
    static string FileName=Path.Combine(Root,"seats.json");
    static JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=8000000,RecursionLimit=20};
    static Dictionary<string,Entry> roster;
    static Dictionary<string,string> images=new Dictionary<string,string>();
    static Dictionary<string,Pane> panels=new Dictionary<string,Pane>();
    static Layout plan;
    static int revision;
    static Room[] rooms;
    static Timer timer;
    static string detect,atlas;
    static ApplicationContext app;
    static bool ExitingDialog;
    public static string Encode(object x){return json.Serialize(x);}
    public static T Decode<T>(string text){return json.Deserialize<T>(text);}
    static string Script(string name){return File.ReadAllText(Path.Combine(UI,name),Encoding.UTF8);}
    static string Photo(Entry r) {
        if(!Regex.IsMatch(r.portrait??"","^[0-9]{2}-[a-z-]+$"))return "logo.svg";
        var file=Path.Combine(AppDir,"ui","avatars","64px",r.portrait+".png");
        if(!File.Exists(file))file=Path.Combine(AppDir,"ui","avatars","large",r.portrait+".png");
        if(!File.Exists(file))return "logo.svg";
        using(var image=Image.FromFile(file))
        using(var bitmap=new Bitmap(image,64,64))
        using(var stream=new MemoryStream()){
            bitmap.Save(stream,ImageFormat.Png);
            return "data:image/png;base64,"+Convert.ToBase64String(stream.ToArray());
        }
    }
    static string Safe(string s,int n) {
        if(string.IsNullOrEmpty(s))return "";
        return s.Substring(0,Math.Min(n,s.Length));
    }
    static Layout Clean(Layout raw) {
        var seen=new HashSet<string>();
        var next=new List<Seat>();
        foreach(var seat in raw.profiles??new Seat[0]){
            if(seat==null||seat.id==null||!roster.ContainsKey(seat.id)||!seen.Add(seat.id))continue;
            seat.group=seat.group==1?1:0;
            seat.started=seat.started||seat.open;
            if(seat.place<1||seat.place>6||next.Any(p=>p.group==seat.group&&p.place==seat.place))
                seat.place=0;
            if(seat.open&&seat.place==0)
                seat.place=Enumerable.Range(1,6).FirstOrDefault(n=>!next.Any(p=>p.group==seat.group&&p.place==n));
            if(seat.place==0)seat.open=false;
            if(!seat.started)seat.place=0;
            seat.role=Safe(seat.role,48);
            seat.node=AtlasMatch.Node(seat.node);
            if(seat.service!="Gemini"&&seat.service!="Claude")seat.service="ChatGPT";
            next.Add(seat);
        }
        foreach(var k in roster.Keys.Where(k=>!seen.Contains(k))){
            int g=next.Count<((roster.Count+1)/2)?0:1;
            var count=next.Count(p=>p.group==g);
            next.Add(new Seat{id=k,group=g,role=count==0?"Оркестратор":"Исполнитель "+count,service="ChatGPT",node=""});
        }
        var styles=new[]{"auto","auto"};
        if(raw.styles!=null&&raw.styles.Length==2)for(int i=0;i<2;i++)
            if(new[]{"auto","three","four","six","balanced","focus","column"}.Contains(raw.styles[i]))styles[i]=raw.styles[i];
        return new Layout{profiles=next.ToArray(),styles=styles,custom=(raw.custom??new string[0])
            .Where(x=>!String.IsNullOrWhiteSpace(x)).Take(4).Select(x=>Safe(x,1500)).ToArray()};
    }
    static void Save(Layout next){
        var tmp=FileName+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            File.WriteAllText(tmp,Encode(next),new UTF8Encoding(false));
            if(File.Exists(FileName))File.Replace(tmp,FileName,null);
            else File.Move(tmp,FileName);
        }finally{if(File.Exists(tmp))File.Delete(tmp);}
    }
    static void Sync(Room room) {
        var rows=plan.profiles.Select(p=>panels[p.id].Profile(p,roster[p.id],images[p.id])).ToArray();
        room.Send(new{type="sync",group=room.Index,version=revision,styles=plan.styles,custom=plan.custom,profiles=rows});
    }
    public static void Hide(Room room){foreach(var p in panels.Values)if(p.Owner==room)p.Hide();}
    public static void Receive(Room room,Request r) {
        if(r==null||Exiting)return;
        if(r.type=="ready"){room.Ready=true;Sync(room);return;}
        if(!room.Ready)return;
        if(r.type=="state"){
            if(r.version!=revision){Sync(room);room.Info("Другая группа успела изменить раскладку. Повторите действие.");return;}
            var next=Clean(r);
            try{Save(next);}catch(Exception){Sync(room);room.Info("Не удалось записать группы.");return;}
            foreach(var seat in next.profiles){
                var old=plan.profiles.First(x=>x.id==seat.id);
                if(old.node==seat.node)continue;
                atlasEpoch++;
                var panel=panels[seat.id];
                panel.Update(panel.Status,"",new AtlasHint());
            }
            plan=next;revision++;
            foreach(var pane in panels.Values.Where(p=>p.Owner!=null&&p.Id!="atlas"))
                if(!plan.profiles.Any(a=>a.id==pane.Id&&a.open&&a.group==pane.Owner.Index))pane.Hide();
            foreach(var w in rooms)Sync(w);
            return;
        }
        if(r.type=="cover"){room.Covered=true;Hide(room);return;}
        var current=new HashSet<string>(plan.profiles.Where(p=>p.group==room.Index&&p.open).Select(p=>p.id));
        if(r.type=="layout"&&r.views!=null&&r.views.Length<=6){
            if(r.version!=revision)return;
            room.Covered=false;
            var live=new HashSet<string>();
            foreach(var b in r.views){
                if(b.id!="atlas"&&!current.Contains(b.id))continue;
                double ratio=Math.Max(0.5,Math.Min(5,r.ratio));
                var rect=new Rectangle((int)Math.Round(b.left*ratio),(int)Math.Round(b.top*ratio),
                    (int)Math.Round(b.width*ratio),(int)Math.Round(b.height*ratio));
                rect.Intersect(room.ClientRectangle);
                if(rect.Width<120||rect.Height<80)continue;
                var pane=panels[b.id];
                if(pane.Id=="atlas"&&pane.Owner!=null&&pane.Owner!=room&&pane.View!=null&&pane.View.Visible)
                    pane.Owner.Send(new{type="atlasOff"});
                live.Add(b.id);
                pane.Display(room,rect);
                if(pane.View==null&&!pane.Loading)StartPane(pane);
            }
            foreach(var p in panels.Values)if(p.Owner==room&&!live.Contains(p.Id))p.Hide();
            if(room.Temporary!=null)room.Temporary.BringToFront();
            return;
        }
        if(r.type=="command"&&r.ids!=null) {
            foreach(var id in r.ids.Distinct().Where(current.Contains))
                if(plan.profiles.First(p=>p.id==id).service=="ChatGPT")ToggleSettings(panels[id],r.what=="settings");
            return;
        }
        if(!current.Contains(r.id))return;
        var target=panels[r.id];
        if(r.type=="focus"){
            target.PendingFocus=true;
            if(target.View!=null&&target.Owner==room&&!room.Covered&&target.View.Visible){
                target.PendingFocus=false;target.View.Focus();
            }
        }
        if(r.type=="copy"&&!String.IsNullOrEmpty(r.text)&&r.text.Length<=8000){
            try{
                Clipboard.SetText(r.text,TextDataFormat.UnicodeText);
                room.Info(roster[r.id].character+" · скопировано");
            }catch(Exception){room.Send(new{type="copyFailed",text=r.text});}
        }
    }
    static bool Https(string raw) {
        Uri u;
        return Uri.TryCreate(raw,UriKind.Absolute,out u)&&u.Scheme=="https"&&u.IsDefaultPort;
    }
    public static void Restrict(WebView2 w) {
        var core=w.CoreWebView2;
        core.Settings.AreHostObjectsAllowed=false;
        core.Settings.IsWebMessageEnabled=false;
        core.Settings.IsPasswordAutosaveEnabled=false;
        core.Settings.IsGeneralAutofillEnabled=false;
        core.NavigationStarting+=(s,e)=>{if(!Https(e.Uri)&&e.Uri!="about:blank")e.Cancel=true;};
    }
    internal static async Task<WebView2> NewView(Pane p){
        var web=new WebView2{Visible=false,Bounds=p.Place};
        p.Owner.Controls.Add(web);
        try {
            if(!web.IsHandleCreated&&web.Handle==IntPtr.Zero)throw new InvalidOperationException();
            await web.EnsureCoreWebView2Async(p.Env);
            Restrict(web);
            web.Enter+=(s,e)=>p.Owner.Send(new{type="focused",id=p.Id});
            web.CoreWebView2.NewWindowRequested+=(s,e)=>p.Owner.Popup(p,e);
            return web;
        }catch{web.Dispose();throw;}
    }
    static async void StartPane(Pane p){
        p.Loading=true;
        try {
            bool map=p.Id=="atlas";
            string url=AtlasUrl;
            var options=new CoreWebView2EnvironmentOptions();
            if(!map){
                var pr=roster[p.Id].proxy;
                if(!Regex.IsMatch(pr,@"^(https?|socks5)://[a-zA-Z0-9.\[\]:-]+:[0-9]{1,5}$"))throw new InvalidDataException();
                options.AdditionalBrowserArguments="--proxy-server="+pr;
                var service=plan.profiles.First(x=>x.id==p.Id).service;
                url=service=="Claude"?"https://claude.ai/":service=="Gemini"?"https://gemini.google.com/":"https://chatgpt.com/";
            }
            p.Env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Root,"views",p.Id),options);
            p.View=await NewView(p);
            if(map){
                p.View.VisibleChanged+=(s,e)=>{if(!((WebView2)s).Visible)ForgetAtlas();};
                p.View.CoreWebView2.NavigationStarting+=(s,e)=>ForgetAtlas();
                p.View.CoreWebView2.ProcessFailed+=(s,e)=>ForgetAtlas();
                p.View.CoreWebView2.WindowCloseRequested+=(s,e)=>{
                    ForgetAtlas();
                    p.Owner.Send(new{type="atlasOff"});
                };
            }
            p.View.CoreWebView2.Navigate(url);
            if(!p.Owner.Covered)Sync(p.Owner);
        }catch(Exception){if(p.View!=null){p.View.Dispose();p.View=null;}p.Owner.Info("Панель не запустилась. Проверьте WebView2 и папку данных.");}
        finally{p.Loading=false;}
    }
    static async void ToggleSettings(Pane p,bool open) {
        if(p.View==null)return;
        p.WantSettings=open;
        if(p.SettingsLoading)return;
        try{
            if(open&&p.Settings==null){
                p.SettingsLoading=true;
                p.Settings=await NewView(p);
                p.Settings.CoreWebView2.Navigate("https://chatgpt.com/#settings");
            }
            if(!p.Owner.Covered)Sync(p.Owner);
        }catch(Exception){p.WantSettings=false;p.Owner.Info("Не удалось открыть настройки.");}
        finally{p.SettingsLoading=false;}
    }
    static int atlasEpoch;
    static DateTime atlasDeadline=DateTime.MaxValue;
    static void Broadcast(object message){
        if(message!=null)foreach(var room in rooms)room.Send(message);
    }
    static void ForgetAtlas(){
        atlasEpoch++;
        atlasDeadline=DateTime.MaxValue;
        if(Exiting)return;
        foreach(var seat in plan.profiles)
            panels[seat.id].Observe(null,seat,roster[seat.id],DateTime.UtcNow,Broadcast);
    }
    static bool AtlasVisible(Pane p){
        if(Exiting||p.View==null||p.View.IsDisposed||!p.View.Visible||p.Owner.Covered||
           p.Owner.Temporary!=null||p.Owner.WindowState==FormWindowState.Minimized||p.View.CoreWebView2==null)return false;
        Uri url;
        return Uri.TryCreate(p.View.CoreWebView2.Source,UriKind.Absolute,out url)&&
            url.GetLeftPart(UriPartial.Path)=="https://rullina.github.io/kvartal01/";
    }
    internal static Job[] DecodeAtlas(string result){
        if(String.IsNullOrEmpty(result)||result=="null")return null;
        var jobs=Decode<Job[]>(result);
        return AtlasMatch.Complete(jobs)?jobs:null;
    }
    static object PictureRequest(Job[] jobs){
        var faces=new List<object>();
        int decorated=0;
        foreach(var seat in plan.profiles){
            if(!images[seat.id].StartsWith("data:image/png;base64,",StringComparison.Ordinal))continue;
            var job=AtlasMatch.Resolve(jobs,seat,roster[seat.id],new AtlasHint());
            if(job==null)continue;
            if(job.decorated)decorated++;
            faces.Add(new{job.name,job.node,photo=job.decorated?null:images[seat.id]});
        }
        if(faces.Count==decorated&&jobs.Count(j=>j.decorated)==decorated)return null;
        // Only public identifiers from this page and missing pictures leave the host.
        return new{faces=faces,expected=jobs.Select(j=>new{j.node,j.name}).ToArray()};
    }
    static async Task ReadAtlas(Pane p) {
        if(!AtlasVisible(p))return;
        int epoch=atlasEpoch;
        var started=DateTime.UtcNow;
        string request="null";
        for(int pass=0;pass<2;pass++){
            var result=await p.View.ExecuteScriptAsync(atlas+"("+request+")");
            if(epoch!=atlasEpoch)return;
            var jobs=DecodeAtlas(result);
            var now=DateTime.UtcNow;
            if(!AtlasVisible(p)||jobs==null||(now-started).TotalSeconds>10){
                ForgetAtlas();return;
            }
            if(pass==0){
                var pictures=PictureRequest(jobs);
                if(pictures!=null){
                    request=Encode(pictures);
                    continue;
                }
            }
            // Publish once, using the last DOM read even if only waiting changed.
            atlasDeadline=now.AddSeconds(12);
            foreach(var seat in plan.profiles)
                panels[seat.id].Observe(jobs,seat,roster[seat.id],now,Broadcast);
            return;
        }
    }
    static async void Poll(Pane p){
        if(p.View==null||p.Polling||p.View.IsDisposed||p.View.CoreWebView2==null||Exiting)return;
        p.Polling=true;
        try{
            if(p.Id=="atlas"){await ReadAtlas(p);return;}
            if(!p.View.CoreWebView2.Source.StartsWith("https://chatgpt.com/",StringComparison.Ordinal)&&
               !p.View.CoreWebView2.Source.StartsWith("https://auth.openai.com/",StringComparison.Ordinal))return;
            var state=Decode<string>(await p.View.ExecuteScriptAsync(detect));
            if(!new[]{"idle","limit","login","open","generating"}.Contains(state))return;
            if(state=="generating"||state=="limit"||state=="login"){
                p.Unread=false;p.Quiet=0;p.FocusSince=DateTime.MaxValue;
            }else if(p.Status=="generating"){
                if(state!="idle"||++p.Quiet<2)return;
                p.Unread=true;
            }
            if(p.Unread){
                if(p.View.Visible&&p.View.ContainsFocus&&Form.ActiveForm==p.Owner&&!p.WantSettings){
                    if(p.FocusSince==DateTime.MaxValue)p.FocusSince=DateTime.UtcNow;
                    if((DateTime.UtcNow-p.FocusSince).TotalSeconds>1.2)p.Unread=false;
                }else p.FocusSince=DateTime.MaxValue;
                if(p.Unread)state="done";
            }
            Broadcast(p.Update(state,p.Job,p.Hint));
        }catch(Exception){
            if(p.Id=="atlas")ForgetAtlas();
        }
        finally{p.Polling=false;}
    }
    public static void AskExit(Room room) {
        if(Exiting||ExitingDialog)return;
        ExitingDialog=true;
        try{
            if(MessageBox.Show(room,"Закрыть обе группы? Несохранённые черновики сайтов могут пропасть. Чтобы спрятать одну группу, сверните её.","SwarmIt",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
            Shutdown();
        }finally{ExitingDialog=false;}
    }
    static void Shutdown(){
        Exiting=true;
        if(timer!=null)timer.Stop();
        foreach(var room in rooms)room.Close();
        app.ExitThread();
    }
    static async void Boot(){
        try{
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Root,"interface"));
            foreach(var r in rooms)await r.Start(env);
            int tick=0;
            timer=new Timer{Interval=950};
            timer.Tick+=(s,e)=>{
                tick++;
                // A hung ExecuteScriptAsync must not leave a valid-looking assignment.
                if(atlasDeadline!=DateTime.MaxValue&&
                   (DateTime.UtcNow>=atlasDeadline||!AtlasVisible(panels["atlas"])))ForgetAtlas();
                foreach(var p in panels.Values)if(p.Id!="atlas"||tick%4==0)Poll(p);
            };
            timer.Start();
        }catch(Exception ex){
            MessageBox.Show("Установите Microsoft Edge WebView2 Runtime и проверьте папку Windows.\n"+ex.Message,"SwarmIt");
            Shutdown();
        }
    }
    [STAThread] static void Main(){
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        using(var mutex=new System.Threading.Mutex(true,@"Local\SwarmIt_WebView2_Groups_21",out first)) {
            if(!first){MessageBox.Show("Группы уже открыты. Для обновления списка закройте обе группы и откройте их снова.","SwarmIt");return;}
            try{
                detect=Script("observe.js");atlas=Script("atlas.js");
                roster=Decode<Entry[]>(File.ReadAllText(Path.Combine(Root,"profiles.json"),Encoding.UTF8))
                       .Where(x=>Regex.IsMatch(x.id??"","^[a-f0-9]{32}$")).ToDictionary(x=>x.id);
                foreach(var e in roster.Values){images[e.id]=Photo(e);panels.Add(e.id,new Pane{Id=e.id});}
                panels.Add("atlas",new Pane{Id="atlas"});
                plan=Clean(File.Exists(FileName)?Decode<Layout>(File.ReadAllText(FileName,Encoding.UTF8)):new Layout());
                app=new ApplicationContext();
                rooms=new[]{new Room(0),new Room(1)};
                using(var icon=new Icon(Path.Combine(AppDir,"ui","taskbar.ico"))){
                    foreach(var room in rooms)room.Icon=icon;
                    rooms[0].Shown+=(s,e)=>rooms[0].BeginInvoke((Action)Boot);
                    rooms[1].Show();rooms[0].Show();
                    Application.Run(app);
                }
            }catch(Exception ex){
                MessageBox.Show("Откройте группы кнопкой «Группы» в менеджере SwarmIt. Проверьте .NET Framework 4.8, WebView2 Runtime и данные групп.\n"+ex.Message,"SwarmIt");
            }
        }
    }
}
}
