// SwarmIt optional Windows host. The remote WebViews never get the shell message handler.
using System;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Net;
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
// Translate native captions only. Keep host events and saved values in their original form.
static class Captions {
    public static string Pick(string english,string original) {
#if ENGLISH_LABELS
        return english;
#else
        return original;
#endif
    }
    public static string Extension(string name) {
#if ENGLISH_LABELS
        if(name=="Расширения недоступны · проверьте WebView2 Runtime")return "Extensions unavailable · Check WebView2 Runtime";
#if !BROWSER_ONLY
        if(name=="SWARM IT · Лимиты (встроено)")return "SWARM IT · Limits (built in)";
#endif
        const string prefix="Не загружено · ";
        if(name!=null&&name.StartsWith(prefix,StringComparison.Ordinal))return "Not loaded · "+name.Substring(prefix.Length);
        if(name=="Расширения недоступны")return "Extensions unavailable";
#endif
        return name;
    }
}

public class Entry {
    public string id, name, character, proxy, portrait, label, color, color_bg;
}
#if !BROWSER_ONLY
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
#endif
public class Box {
    public string id;
    public double left, top, width, height;
}
#if !BROWSER_ONLY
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
    public string Id, Status="open", Job="", Conversation;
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
        Text=Captions.Pick("SwarmIt  ·  Group ", "SwarmIt  ·  Группа ")+(index+1);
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
                var bar=new Button{Dock=DockStyle.Top,Height=42,Text=Captions.Pick("←  Close temporary page and return to group", "←  Закрыть временную страницу и вернуться к группе"),FlatStyle=FlatStyle.Flat};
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
#endif

#if !BROWSER_ONLY
// Native playback also works when the board hasn't received a user gesture.
sealed class BoardChime {
    static readonly object Audio = new object();
    internal static readonly BoardChime Quota = new BoardChime(false), Answer = new BoardChime(true);
    readonly bool answer;
    int queued;
    BoardChime(bool answer){this.answer=answer;}
    static double QuotaTone(double t,double hz){
        if(t<=0)return 0;
        var phase=2*Math.PI*hz*t;
        var envelope=(1-Math.Exp(-t*180))*Math.Exp(-t*6.8);
        return envelope*(Math.Sin(phase)+0.13*Math.Sin(phase*2.01)*Math.Exp(-t*12));
    }
    static double AnswerTone(double t,double hz){
        if(t<=0)return 0;
        var phase=2*Math.PI*hz*t;
        var envelope=(1-Math.Exp(-t*260))*Math.Exp(-t*14);
        return envelope*(Math.Sin(phase)+Math.Exp(-t*32)*(0.28*Math.Sin(phase*2)+0.10*Math.Sin(phase*3.97)));
    }
    internal byte[] Wave(){
        const int rate=24000;
        int count=answer?rate*52/100:rate*9/10;
        using(var stream=new MemoryStream(44+count*2))
        using(var writer=new BinaryWriter(stream)){
            // RIFF PCM, 16-bit mono. Fade both notes to zero at the end.
            writer.Write(Encoding.ASCII.GetBytes("RIFF"));
            writer.Write(36+count*2);
            writer.Write(Encoding.ASCII.GetBytes("WAVEfmt "));
            writer.Write(16);
            writer.Write((short)1);
            writer.Write((short)1);
            writer.Write(rate);
            writer.Write(rate*2);
            writer.Write((short)2);
            writer.Write((short)16);
            writer.Write(Encoding.ASCII.GetBytes("data"));
            writer.Write(count*2);
            for(int i=0;i<count;i++){
                double t=(double)i/rate, fade=Math.Min(1,(count-1-i)/(rate*0.06));
                double tone=answer
                    ? 6500*(AnswerTone(t,698.46)+0.8*AnswerTone(t-0.08,1046.50)+AnswerTone(t-0.19,880.00))
                    : 11500*(QuotaTone(t,659.25)+0.85*QuotaTone(t-0.15,987.77));
                writer.Write((short)(fade*tone));
            }
            return stream.ToArray();
        }
    }
    internal void Play(){
        if(System.Threading.Interlocked.Exchange(ref queued,1)!=0)return;
        Task.Run(()=>{
            try{
                // SoundPlayer shares one audio channel. Let a second kind of chime finish too.
                lock(Audio)
                using(var stream=new MemoryStream(Wave()))
                using(var player=new System.Media.SoundPlayer(stream))player.PlaySync();
            }catch(Exception ex){Console.Error.WriteLine("Board chime: "+ex.GetType().Name);}
            finally{System.Threading.Interlocked.Exchange(ref queued,0);}
        });
    }
}
public class DeskLimitWindow {
    public double? remaining;
    public long? resetAt, durationSeconds;
    public string label;
}
public class DeskLimits {
    public long? updatedAt, staleAt, lastSeen;
    public string profileId, kind, source, status, message, error;
    public bool connected, reliable;
    public DeskLimitWindow @short, week;
}
#endif
public class DeskProfile {
    public string id, name, home, character, mascot, state, route;
    public bool running,web;
    public int revision, unread;
#if !BROWSER_ONLY
    public DeskLimits limits;
    public int answers;
#endif
}
public class DeskCredential {
    public long id;
    public string login, site;
    public object has_password;
    public bool has_totp;
    public bool CanCopyPassword { get { return true.Equals(has_password)||1.Equals(has_password); } }
    public override string ToString(){
        return String.IsNullOrEmpty(login)?site:String.IsNullOrEmpty(site)?login:login+" · "+site;
    }
}
#if !BROWSER_ONLY
public class AgentTask {
    public string id,task,state,result,label;
}
public class PageText {
    public string label,text;
}
public class PageSelection {
    public string id;
    public int epoch;
}
#endif
public class DeskResponse {
#if !BROWSER_ONLY
    public bool enabled;
    public AgentTask[] jobs;
#endif
    public int outstanding;
#if !BROWSER_ONLY
    public int limit;
#endif
    public DeskProfile[] profiles;
    public DeskCredential[] entries;
    public string[] extensions;
    public string proxy, name, value, error;
    public long expires;
    public int revision;
}
class DeskBrokerException:Exception {
    public DeskBrokerException(string message):base(message){}
}
class DeskBroker {
    readonly Uri url;
    readonly string key;
    const string Unavailable="Нет связи с менеджером SWARM IT.";
    DeskBroker(Uri url,string key){
        this.url=url;
        this.key=key;
    }
    public static DeskBroker FromEnvironment(){
        var raw=Environment.GetEnvironmentVariable("SWARMIT_DESK_URL");
        var key=Environment.GetEnvironmentVariable("SWARMIT_DESK_KEY");
        Environment.SetEnvironmentVariable("SWARMIT_DESK_URL",null);
        Environment.SetEnvironmentVariable("SWARMIT_DESK_KEY",null);
        Uri url;
        if(!Regex.IsMatch(raw??"",@"\Ahttp://127\.0\.0\.1:[1-9][0-9]{0,4}/desk\z")||
           !Uri.TryCreate(raw,UriKind.Absolute,out url)||
           !Regex.IsMatch(key??"",@"\A[A-Za-z0-9_-]{32,128}\z"))return null;
        return new DeskBroker(url,key);
    }
    public Task<DeskResponse> Send(object payload,int timeout=4000){
        return Task.Run(()=>SendLocal(payload,timeout));
    }
    DeskResponse SendLocal(object payload,int timeout){
        var serializer=new JavaScriptSerializer{MaxJsonLength=2000000,RecursionLimit=16};
        var request=(HttpWebRequest)WebRequest.Create(url);
        request.Proxy=null;
        request.AllowAutoRedirect=false;
        request.KeepAlive=false;
        request.ServicePoint.Expect100Continue=false;
        request.Method="POST";
        request.ContentType="application/json; charset=utf-8";
        request.Headers["X-SwarmIt-Desk"]=key;
        request.Timeout=timeout;
        request.ReadWriteTimeout=timeout;
        var bytes=Encoding.UTF8.GetBytes(serializer.Serialize(payload));
        request.ContentLength=bytes.Length;
        try{
            using(var body=request.GetRequestStream())body.Write(bytes,0,bytes.Length);
            using(var response=(HttpWebResponse)request.GetResponse()){
                if(response.StatusCode!=HttpStatusCode.OK)throw new DeskBrokerException(Unavailable);
                return Read(response,serializer);
            }
        }catch(WebException ex){
            using(var response=ex.Response as HttpWebResponse){
                if(response!=null&&response.StatusCode==HttpStatusCode.BadRequest){
                    var result=Read(response,serializer);
                    if(!String.IsNullOrWhiteSpace(result.error)&&result.error.Length<=240)
                        throw new DeskBrokerException(result.error);
                }
            }
            throw new DeskBrokerException(Unavailable);
        }
    }
    static DeskResponse Read(HttpWebResponse response,JavaScriptSerializer serializer){
        using(var reader=new StreamReader(response.GetResponseStream(),Encoding.UTF8)){
            var buffer=new char[4096];
            var result=new StringBuilder();
            int count;
            while((count=reader.Read(buffer,0,buffer.Length))!=0){
                if(result.Length+count>serializer.MaxJsonLength)throw new DeskBrokerException(Unavailable);
                result.Append(buffer,0,count);
            }
            var data=serializer.Deserialize<DeskResponse>(result.ToString());
            if(data==null)throw new DeskBrokerException(Unavailable);
            return data;
        }
    }
}
class DeskSurface {
    public WebView2 View;
    public ulong Navigation;
    public bool Loading, Ready, BrowserExited;
    public string Notice;
}
class DeskTab {
    public DeskProfile Profile;
    public readonly Panel Frame=new Panel{Visible=false,BackColor=Color.White};
    public string Photo, Error;
    public string[] Extensions=new string[0];
    public bool Visible;
    public Rectangle Badge;
    public Rectangle[] BoardOverlays=new Rectangle[0];
    public bool BadgeUnderCursor;
    public int Epoch, Lookup=-1;
    public DeskCredential[] Entries=new DeskCredential[0];
    public DateTime NextLookup=DateTime.MinValue;
    public CoreWebView2Environment Environment;
    public DeskSurface Main, Popup;
    public bool Opening, OpeningPopup, DetachWhenReady, BrowserRestarted;
    public Form Floating;
    public string Lifecycle {
        get {
            if(Opening||Error!=null||(Main!=null&&Main.Notice!=null))return "recovering";
            if(Profile.state=="generating")return "working";
            if(Profile.running)return "external";
            if(Main==null||Main.Loading)return "waiting";
            try{if(Main.View.CoreWebView2!=null&&Main.View.CoreWebView2.IsSuspended)return "suspended";}
            catch(NotImplementedException){}
            catch(System.Runtime.InteropServices.COMException){return "recovering";}
            if(Frame.ContainsFocus)return "active";
            return Frame.Visible?"visible":"background";
        }
    }
#if !BROWSER_ONLY
    public DateTime NextLimitCheck=DateTime.MaxValue, LastLimitSent;
    public string LastLimit;
    public bool Checking, Generating;
    public int Quiet, Generation;
    public string Signal="open", Conversation;
#endif
    public DeskSurface Current { get { return Popup??Main; } }
}
#if !BROWSER_ONLY
public class WebSample {
    public string status, activity;
    public DeskLimitWindow @short, week;
}
public class RelayResult {
    public string state,previous,message,text,error;
}
#endif
// A board session holds only the latest completed downloads. No directory scan
// and no filesystem paths in the shell protocol.
class RecentDownloads {
    internal class Item {
        public readonly string Id=Guid.NewGuid().ToString("N");
        public string Path, Name, Profile;
        public long Size;
        public DateTime Modified;
        public bool Available(){
            try{
                var file=new FileInfo(Path);
                return file.Exists&&file.Length==Size&&file.LastWriteTimeUtc==Modified&&
                    (file.Attributes&FileAttributes.ReparsePoint)==0;
            }catch(IOException){return false;}
             catch(UnauthorizedAccessException){return false;}
        }
    }
    internal class Summary {
        public string id, name, profile;
        public long size;
    }
    readonly List<Item> items=new List<Item>();
    public void Add(string path,string profile){
        var file=new FileInfo(path);
        if(!file.Exists||(file.Attributes&FileAttributes.ReparsePoint)!=0)return;
        var item=new Item{Path=file.FullName,Name=file.Name,Profile=profile,
            Size=file.Length,Modified=file.LastWriteTimeUtc};
        items.RemoveAll(i=>String.Equals(i.Path,item.Path,StringComparison.OrdinalIgnoreCase));
        items.Insert(0,item);
        if(items.Count>4)items.RemoveAt(4);
    }
    public Item Find(string id){return items.FirstOrDefault(i=>i.Id==id&&i.Available());}
    public Summary[] Snapshot(){
        items.RemoveAll(i=>!i.Available());
        return items.Select(i=>new Summary{id=i.Id,name=i.Name,profile=i.Profile,size=i.Size}).ToArray();
    }
    public void Clear(){items.Clear();}
}
public class BoardHotkey {
    public string key,label;
    public uint vk,modifiers;
}
public class BoardView:Box {
    public Box badge,toggle,tools;
}
public class BoardCommand {
#if !BROWSER_ONLY
    public string op,previous,url,repo,branch,stage,expectedBlob;
    public bool useToken,enabled;
    public Dictionary<string,string> team;
#endif
    public string type,id,text;
    public long account;
    public BoardHotkey[] keys;
    public bool drawer;
    public Box overlay,dock;
#if !BROWSER_ONLY
    public string[] tasks;
    public string job;
    public PageText[] sources;
    public PageSelection[] selection;
    public int request;
    public int limit;
#endif
    public int epoch;
    public double ratio;
    public BoardView[] views;
}
class BrowserWindow:Form {
    const string DefaultHome="https://chatgpt.com/";
    const string BoardUrl="https://swarmit.example/board.html";
    readonly RecentDownloads downloads=new RecentDownloads();
    readonly DeskBroker broker;
    readonly string sessionRoot;
#if !BROWSER_ONLY
    readonly string usageScript;
#endif
    internal readonly Dictionary<string,DeskTab> Profiles=new Dictionary<string,DeskTab>();
    internal readonly WebView2 Shell=new WebView2{Dock=DockStyle.Fill};
    readonly Timer timer=new Timer{Interval=2500};
    readonly Timer pointerTimer=new Timer{Interval=32};
    bool pollingRoster, saving, copying, stopping, ready;
    int rosterVersion;
#if !BROWSER_ONLY
    int boardGeneration;
    bool agentEnabled,changingMode;
#endif

    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool RegisterHotKey(IntPtr handle,int id,uint modifiers,uint key);
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool UnregisterHotKey(IntPtr handle,int id);
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool ReleaseCapture();
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern IntPtr SendMessage(IntPtr handle,int message,IntPtr wParam,IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    struct MinMaxInfo {
        public Point Reserved, MaxSize, MaxPosition, MinTrackSize, MaxTrackSize;
    }
    protected override CreateParams CreateParams {
        get {
            const int caption=0x00C00000;
            var parameters=base.CreateParams;
            // Keep the sizing frame and the title used by the taskbar.
            parameters.Style&=~caption;
            return parameters;
        }
    }
    readonly Dictionary<int,string> activeKeys=new Dictionary<int,string>();
    BoardHotkey[] boardKeys=new BoardHotkey[0];
    bool drawerOpen;
    void ReleaseKeys(){
        foreach(var id in activeKeys.Keys)UnregisterHotKey(Handle,id);
        activeKeys.Clear();
    }
    void BindKeys(){
        ReleaseKeys();
        if(ActiveForm!=this||!ready)return;
        int id=0;
        var bindings=drawerOpen ? boardKeys.Concat(new[]{new BoardHotkey{key="Escape",label="Esc",vk=27}}) : boardKeys;
        foreach(var binding in bindings){
            if(binding==null||!Regex.IsMatch(binding.key??"",@"\A[A-Za-z0-9+]{1,56}\z")||
               binding.vk==0||binding.vk>254||binding.modifiers>15)continue;
            id++;
            if(RegisterHotKey(Handle,id,binding.modifiers|0x4000,binding.vk))activeKeys.Add(id,binding.key);
            else Notice("Сочетание "+binding.label+" занято в Windows. Выберите другое в настройках доски.");
        }
    }
    protected override void WndProc(ref Message message){
        string key;
        if(message.Msg==0x0312&&activeKeys.TryGetValue(message.WParam.ToInt32(),out key)){
            Send(new{type="shortcut",text=key});
            return;
        }
        base.WndProc(ref message);

        const int getMinMaxInfo=0x0024;
        if(message.Msg==getMinMaxInfo){
            // The custom caption can make Windows treat the maximized board as fullscreen.
            var screen=Screen.FromHandle(message.HWnd);
            var area=screen.WorkingArea;
            var limits=Marshal.PtrToStructure<MinMaxInfo>(message.LParam);
            limits.MaxPosition=new Point(area.Left-screen.Bounds.Left,area.Top-screen.Bounds.Top);
            limits.MaxSize=new Point(area.Width,area.Height);
            Marshal.StructureToPtr(limits,message.LParam,false);
        }
    }

    public BrowserWindow(DeskBroker broker,string sessionRoot,string parsePath){
        this.broker=broker;
        this.sessionRoot=sessionRoot;
#if !BROWSER_ONLY
        if(File.Exists(parsePath))
            usageScript="(()=>{if(location.origin!=='https://chatgpt.com')return null;\n"+
                File.ReadAllText(parsePath,Encoding.UTF8)+
                "\nconst sample=readWebQuota();sample.activity="+
                Desk.ActivityScript()+";return sample;})()";
#endif
        Text=Captions.Pick("SWARM IT  ·  Board", "SWARM IT  ·  Доска");
        ControlBox=false;
        StartPosition=FormStartPosition.CenterScreen;
        Font=new Font("Segoe UI",9F);
        AutoScaleMode=AutoScaleMode.Dpi;
        MinimumSize=new Size(780,520);
        ClientSize=new Size(1280,800);
        WindowState=FormWindowState.Maximized;
        BackColor=Color.FromArgb(240,241,244);
        Controls.Add(Shell);
        Resize+=(s,e)=>PublishWindow();
        Activated+=(s,e)=>BindKeys();
        Deactivate+=(s,e)=>ReleaseKeys();
        FormClosing+=(s,e)=>ReleaseKeys();
#if !BROWSER_ONLY
        FormClosing+=(s,e)=>Revoke(null);
        SizeChanged+=(s,e)=>{if(WindowState==FormWindowState.Minimized)Revoke(null);};
#endif
        Shown+=async (s,e)=>{
            try{
                var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(sessionRoot,"board"));
                await Shell.EnsureCoreWebView2Async(env);
                var core=Shell.CoreWebView2;
                core.SetVirtualHostNameToFolderMapping("swarmit.example",Desk.UI,CoreWebView2HostResourceAccessKind.Deny);
                core.Settings.AreHostObjectsAllowed=false;
                core.Settings.IsZoomControlEnabled=false;
                core.Settings.AreDevToolsEnabled=false;
                core.Settings.AreDefaultContextMenusEnabled=false;
                core.Settings.IsStatusBarEnabled=false;
                core.NewWindowRequested+=(o,a)=>a.Handled=true;
                core.PermissionRequested+=(o,a)=>a.State=CoreWebView2PermissionState.Deny;
                core.NavigationStarting+=(o,a)=>{
                    if(a.Uri!=BoardUrl){a.Cancel=true;return;}
                    ready=false;
                    ReleaseKeys();
#if !BROWSER_ONLY
                    boardGeneration++;
#endif
                    foreach(var tab in Profiles.Values)SetBounds(tab,Rectangle.Empty);
                };
                core.NavigationCompleted+=(o,a)=>{
                    if(!a.IsSuccess&&!stopping)BoardFailed();
                };
                core.WebMessageReceived+=(o,a)=>{
                    if(a.Source!=BoardUrl||core.Source!=BoardUrl||stopping)return;
                    try{Receive(Desk.Decode<BoardCommand>(a.WebMessageAsJson));}
                    catch(Exception){Notice("Не удалось выполнить команду доски.");}
                };
                // The board has just one remote frame. Its DOM load event alone
                // cannot distinguish an HTTP/network error from a successful load.
                core.FrameCreated+=(sender,created)=>{
                    var frame=created.Frame;
                    var name=frame.Name;
                    if(!Regex.IsMatch(name??"",@"\Aatlas-[0-9]{1,10}\z"))return;
                    frame.NavigationCompleted+=(source,nav)=>{
                        if(!nav.IsSuccess||nav.HttpStatusCode>=400)
                            Send(new{type="atlasError",name});
                    };
                };
                core.Navigate(BoardUrl);
                timer.Start();
                pointerTimer.Start();
            }catch(Exception){if(!stopping)BoardFailed();}
        };
        timer.Tick+=(s,e)=>{
            PollRoster();
            foreach(var tab in Profiles.Values)RefreshCredentials(tab);
#if !BROWSER_ONLY
            foreach(var tab in Profiles.Values)ReadLimits(tab);
#endif
        };
        pointerTimer.Tick+=(s,e)=>UpdateBadgeHover(PointToClient(Cursor.Position));
        FormClosed+=(s,e)=>{stopping=true;timer.Dispose();pointerTimer.Dispose();};
    }
    void BoardFailed(){
        MessageBox.Show(this,Captions.Pick("Board failed to load. Check the desk folder and WebView2 Runtime.", "Доска не загрузилась. Проверьте папку desk и WebView2 Runtime."),"SWARM IT");
        Close();
    }
    void Send(object message){
        if(!ready||stopping||Shell.IsDisposed||Shell.CoreWebView2.Source!=BoardUrl)return;
        Shell.CoreWebView2.PostWebMessageAsJson(Desk.Encode(message));
    }
    void Notice(string text){Send(new{type="notice",text});}
#if !BROWSER_ONLY
    #pragma warning disable 0649
    public class VisibleRequest {
        public string op,tab,route,version,grant;
        public int index=-1,start,amount;
    }
    public class VisibleLink {public string href,version,error;}
    #pragma warning restore 0649
    readonly Dictionary<string,string> grants=new Dictionary<string,string>();
    readonly Dictionary<string,Dictionary<string,object>> summaries=new Dictionary<string,Dictionary<string,object>>();
    readonly Dictionary<string,string> operations=new Dictionary<string,string>();
    System.IO.Pipes.NamedPipeServerStream listener;
    bool listening;
    internal string PipeName="SwarmIt.Visible.1";

    bool OnScreen(DeskTab tab){
        return !stopping && ready && Visible && WindowState!=FormWindowState.Minimized &&
            tab.Visible && tab.Frame.Visible && tab.Floating==null && !tab.Profile.running &&
            tab.Popup==null && tab.Main!=null && tab.Main.Ready && !tab.Main.Loading;
    }
    string Effective(DeskTab tab){return tab.Profile.web && tab.Profile.route=="direct"?"direct":"proxy";}
    void PublishAgent(){
        Send(new{type="visibleAgent",ids=grants.Keys.ToArray(),actions=operations});
    }
    void Revoke(string id){
        if(id==null){grants.Clear();operations.Clear();summaries.Clear();}
        else if(grants.Remove(id)){operations.Remove(id);summaries.Remove(id);}
        else return;
        if(grants.Count==0 && listener!=null)listener.Dispose();
        PublishAgent();
    }
    void DelegateVisible(string id){
        DeskTab tab;
        if(grants.ContainsKey(id)){Revoke(id);return;}
        if(!Profiles.TryGetValue(id,out tab)||!OnScreen(tab)){Notice("Дождитесь загрузки видимой страницы.");return;}
        grants[id]=Guid.NewGuid().ToString("N");
        operations[id]="Ждёт команду";
        PublishAgent();
        if(!listening)ListenVisible();
    }
    async void ListenVisible(){
        listening=true;
        try{
            var acl=new System.IO.Pipes.PipeSecurity();
            acl.SetAccessRuleProtection(true,false);
            acl.AddAccessRule(new System.IO.Pipes.PipeAccessRule(
                new System.Security.Principal.SecurityIdentifier(System.Security.Principal.WellKnownSidType.NetworkSid,null),
                System.IO.Pipes.PipeAccessRights.FullControl,System.Security.AccessControl.AccessControlType.Deny));
            acl.AddAccessRule(new System.IO.Pipes.PipeAccessRule(System.Security.Principal.WindowsIdentity.GetCurrent().User,
                System.IO.Pipes.PipeAccessRights.FullControl,System.Security.AccessControl.AccessControlType.Allow));
            while(grants.Count>0&&!stopping){
                using(var pipe=new System.IO.Pipes.NamedPipeServerStream(PipeName,System.IO.Pipes.PipeDirection.InOut,1,
                    System.IO.Pipes.PipeTransmissionMode.Byte,System.IO.Pipes.PipeOptions.Asynchronous,4096,65536,acl)){
                    listener=pipe;
                    try{
                        await Task.Factory.FromAsync(pipe.BeginWaitForConnection,pipe.EndWaitForConnection,null);
                        var bytes=new byte[2049];
                        int size=0;
                        var timeout=Task.Delay(4000);
                        while(size<bytes.Length){
                            var pending=pipe.ReadAsync(bytes,size,bytes.Length-size);
                            if(await Task.WhenAny(pending,timeout)!=pending)break;
                            var n=await pending;
                            if(n==0)break;
                            size+=n;
                            if(bytes[size-1]!=10)continue;
                            object result;
                            try{result=await ExecuteVisible(Desk.Decode<VisibleRequest>(Encoding.UTF8.GetString(bytes,0,size)));}
                            catch(Exception){result=new{error="unavailable"};}
                            var output=Encoding.UTF8.GetBytes(Desk.Encode(result)+"\n");
                            await pipe.WriteAsync(output,0,output.Length);
                            // Let the client consume the message before the pipe is closed.
                            await Task.WhenAny(pipe.ReadAsync(bytes,0,1),Task.Delay(1200));
                            break;
                        }
                    }catch(ObjectDisposedException){}catch(IOException){}
                    finally{listener=null;}
                }
            }
        }catch(Exception){Revoke(null);if(!stopping)Notice("Канал агента недоступен. Проверьте другую доску.");}
        finally{listening=false;}
    }
    async Task<object> ExecuteVisible(VisibleRequest q){
        if(q.op=="list")return new{tabs=Profiles.Values.Where(t=>grants.ContainsKey(t.Profile.id)&&OnScreen(t))
            .Select(t=>new{tab=t.Profile.id,grant=grants[t.Profile.id],route=Effective(t),
                kind=t.Profile.web?"browser":"mascot",label=t.Profile.name}).ToArray()};
        DeskTab tab;
        string grant;
        if(q.tab==null||!Profiles.TryGetValue(q.tab,out tab)||!grants.TryGetValue(q.tab,out grant)||
            grant!=q.grant||!OnScreen(tab)||Effective(tab)!=q.route)return new{error="not_shared"};
        if(q.op=="scroll"&&q.version==null)return new{error="stale"};
        if(!new[]{"snapshot","fragment","links","follow","scroll"}.Contains(q.op))return new{error="command"};
        var surface=tab.Main;
        var core=surface.View.CoreWebView2;
        var source=core.Source;
        Uri origin;
        if(!PageUri(source,out origin)||!String.IsNullOrEmpty(origin.UserInfo))return new{error="page"};
        var page=surface.Navigation.ToString()+"-"+tab.Epoch.ToString();
        var script=File.ReadAllText(Path.Combine(Desk.UI,"visible.js"),Encoding.UTF8);
        var json=await core.ExecuteScriptAsync("("+script+")("+Desk.Encode(new{
            q.op,page,q.version,q.start,q.amount,q.index})+")");
        if(!grants.ContainsKey(q.tab)||grants[q.tab]!=grant||!OnScreen(tab)||surface!=tab.Main||
            source!=core.Source||page!=surface.Navigation.ToString()+"-"+tab.Epoch.ToString())return new{error="stale"};
        if(json==null||json=="null"||json.Length>16000)return new{error="unavailable"};
        var target=Desk.Decode<VisibleLink>(json);
        if(target.error!=null){
            if(target.error=="owner_required"){
                Revoke(q.tab);
                Notice("Доступ агента отключён. Проверьте вход или ограничение сайта.");
            }
            return new{error=target.error};
        }
        if(q.op=="follow"){
            Uri next;
            if(q.version==null||target.version!=q.version||target.href==null||!PageUri(target.href,out next)||
                next.GetLeftPart(UriPartial.Authority)!=origin.GetLeftPart(UriPartial.Authority)||
                next.UserInfo!=""||next.Query!=""||next.Fragment!=""||next.AbsoluteUri==source||
                Regex.IsMatch(Uri.UnescapeDataString(next.AbsolutePath),
                    "logout|signout|unsubscribe|delete|remove|activate|approve|checkout|payment|confirm|reset|token|verify|login|oauth",RegexOptions.IgnoreCase))
                return new{error="owner_required"};
            // Rotate the capability before dispatch. A replay cannot navigate again.
            grants[q.tab]=Guid.NewGuid().ToString("N");
            operations[q.tab]="Переход по ссылке";
            PublishAgent();
            // WebView2 dispatches NavigationStarting asynchronously. Do not expose
            // a fresh grant for the previous document in that interval.
            surface.Loading=true;
            try{core.Navigate(next.AbsoluteUri);}
            catch{surface.Loading=false;Revoke(q.tab);throw;}
            return new{state="pending",next="list"};
        }
        operations[q.tab]=q.op=="scroll"?"Прокрутка":q.op=="links"?"Чтение ссылок":q.op=="fragment"?"Чтение фрагмента":"Проверка страницы";
        PublishAgent();
        var data=Desk.Decode<Dictionary<string,object>>(json);
        if(q.op=="scroll"){
            grants[q.tab]=Guid.NewGuid().ToString("N");
            data["next"]="list";
        }
        if(q.op=="snapshot"&&!data.ContainsKey("unchanged")){
            Dictionary<string,object> old;
            summaries.TryGetValue(q.tab,out old);
            summaries[q.tab]=data;
            if(old!=null&&q.version!=null&&old.ContainsKey("version")&&Equals(old["version"],q.version)){
                var delta=data.Where(k=>!old.ContainsKey(k.Key)||!Equals(old[k.Key],k.Value))
                    .ToDictionary(k=>k.Key,k=>k.Value);
                delta["delta"]=true;
                if(Desk.Encode(delta).Length<json.Length)return delta;
            }
        }
        return data;
    }
#endif

    void PublishWindow(){
        if(WindowState!=FormWindowState.Minimized)
            Send(new{type="window",maximized=WindowState==FormWindowState.Maximized});
    }
    void Receive(BoardCommand command){
        if(command==null)return;
        if(command.type=="ready"){
            ready=true;
            PublishDownloads(false);
            PublishWindow();
#if !BROWSER_ONLY
            if(!changingMode)Send(new{type="agentMode",enabled=agentEnabled});
#endif
            PollRoster();
            return;
        }
        if(!ready)return;
        if(command.type=="window"){
            if(command.text=="close")BeginInvoke((Action)Close);
            else if(command.text=="minimize")WindowState=FormWindowState.Minimized;
            else if(command.text=="maximize")
                WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;
            else if(command.text=="move")BeginInvoke((Action)(()=>{
                const int nonClientLeftDown=0x00A1, captionHit=2;
                var cursor=Cursor.Position;
                ReleaseCapture();
                SendMessage(Handle,nonClientLeftDown,new IntPtr(captionHit),
                    new IntPtr((cursor.Y<<16)|(cursor.X&0xffff)));
            }));
            return;
        }
        if(command.type=="downloads"||command.type=="clearDownloads"){
            if(command.type=="clearDownloads")downloads.Clear();
            PublishDownloads(false);
            return;
        }
        if(command.type=="copyDownload"||command.type=="dragDownload"||command.type=="revealDownload"){
            // OLE drag-and-drop runs a nested message loop outside WebView2 callbacks.
            BeginInvoke((Action)(()=>TransferDownload(command)));
            return;
        }
        if(command.type=="shortcuts"){
            boardKeys=(command.keys??new BoardHotkey[0]).Take(32).ToArray();
            drawerOpen=command.drawer;
            BindKeys();
            return;
        }
#if !BROWSER_ONLY
        if(command.type=="visibleGrant"&&command.id!=null){DelegateVisible(command.id);return;}
        if(command.type=="visibleStop"){Revoke(null);return;}
        if(command.type=="secondScreen"){
            var monitor=Screen.AllScreens.FirstOrDefault(x=>!x.Primary);
            if(monitor==null){Notice("Второй монитор недоступен.");return;}
            WindowState=FormWindowState.Normal;
            Bounds=monitor.WorkingArea;
            WindowState=FormWindowState.Maximized;
            return;
        }
        if(command.type=="quotaChime"||command.type=="answerChime"){
            (command.type=="answerChime"?BoardChime.Answer:BoardChime.Quota).Play();
            return;
        }
        if(command.type=="agentMode"){
            if(!changingMode)SwitchMode(command.enabled);
            return;
        }
        if(command.type=="relay"||command.type=="summary"||
           new[]{"enqueue","jobs","retry","clear","cancel"}.Contains(command.type)){
            if(!agentEnabled||changingMode)return;
            if(command.type=="relay")Relay(command);
            else if(command.type=="summary")ReadPages(command);
            else Tasks(command);
            return;
        }
#endif
        if(command.type=="layout"){
            if(command.views==null||command.views.Length>6)return;
            var ratio=Math.Max(0.5,Math.Min(5,command.ratio));
            var pointer=PointToClient(Cursor.Position);
            foreach(var item in Profiles.Values){
                if(item.Floating!=null)continue;
                var box=command.views.FirstOrDefault(b=>b.id==item.Profile.id);
                Rectangle area=Rectangle.Empty;
                if(box!=null){
                    area=Rectangle.FromLTRB((int)Math.Round(box.left*ratio),(int)Math.Round(box.top*ratio),
                        (int)Math.Round((box.left+box.width)*ratio),(int)Math.Round((box.top+box.height)*ratio));
                    area.Intersect(ClientRectangle);
                }
                SetBounds(item,area);
#if !BROWSER_ONLY
                if(!item.Visible||item.Profile.running)Revoke(item.Profile.id);
#endif
                item.Badge=OverlayBounds(box==null?null:box.badge,ratio);
                item.BadgeUnderCursor=item.Badge.Contains(pointer);
                item.BoardOverlays=new[]{command.overlay,command.dock,box==null?null:box.toggle,box==null?null:box.tools}
                    .Select(overlay=>OverlayBounds(overlay,ratio)).Where(hole=>hole.IntersectsWith(area)).ToArray();
                UpdateFrameRegion(item);
            }
            return;
        }
        DeskTab tab;
        if(command.id==null||!Profiles.TryGetValue(command.id,out tab))return;
        if(command.type=="detach"||command.type=="external"){
#if !BROWSER_ONLY
            Revoke(command.id);
#endif
            if(tab.Floating!=null){
                if(tab.Floating.WindowState==FormWindowState.Minimized)tab.Floating.WindowState=FormWindowState.Normal;
                tab.Floating.Activate();
                if(tab.Main==null)OpenTab(tab);
            }else if(command.type=="detach")Detach(tab);
            else if(tab.Profile.running)OpenExternal(tab,command.epoch);
            return;
        }
        if(!tab.Visible||tab.Floating!=null)return;
        if(command.type=="addons"){
            var addons=tab.Extensions.Length==0?Captions.Pick("No extensions connected", "Нет подключённых расширений"):String.Join(Environment.NewLine,tab.Extensions.Select(Captions.Extension));
            var help=Captions.Pick("To control tabs through ChatGPT, open a separate profile window and choose Extensions → ChatGPT. The board and browser use separate sign-ins.\n\nOpen a separate window?", "Для управления вкладками через ChatGPT откройте отдельное окно профиля и выберите «Расширения → ChatGPT». Вход на доске и в браузере раздельный.\n\nОткрыть отдельное окно?");
            if(MessageBox.Show(this,addons+"\n\n"+help,Captions.Pick("Extensions · ", "Расширения · ")+tab.Profile.name,
                MessageBoxButtons.YesNo,MessageBoxIcon.Information,MessageBoxDefaultButton.Button2)==DialogResult.Yes)
                OpenExternal(tab,tab.Profile.revision);
            return;
        }
        var page=tab.Current;
        if(command.type=="reload"&&!Present(page)){OpenTab(tab);return;}
        if(command.type=="rename"){SaveRename(tab,command.text,command.epoch);return;}
        if(!Present(page)||command.epoch!=tab.Epoch)return;
        var core=page.View.CoreWebView2;
        switch(command.type){
            case "back": if(core.CanGoBack)core.GoBack();break;
            case "forward": if(core.CanGoForward)core.GoForward();break;
            case "home": NavigateHome(tab,page);break;
            case "reload": core.Reload();break;
            case "close": ClosePopup(tab);break;
            case "navigate":
                string address=(command.text??"").Trim();
                if(!address.Contains("://"))address="https://"+address;
                Uri uri;
                if(!PageUri(address,out uri)){Notice("Введите адрес с HTTPS или HTTP.");return;}
                core.Navigate(uri.AbsoluteUri);
                break;
            case "login": case "password": CopyCredential(tab,command.account,command.type);break;
            case "showTotp": ReadTotp(tab,command.account);break;
            case "totp": CopyCredential(tab,command.account,"totp");break;
            case "add": AddCredential(tab);break;
        }
    }
    static Rectangle OverlayBounds(Box box,double ratio){
        if(box==null||box.width<=0||box.height<=0)return Rectangle.Empty;
        return Rectangle.FromLTRB((int)Math.Floor(box.left*ratio),(int)Math.Floor(box.top*ratio),
            (int)Math.Ceiling((box.left+box.width)*ratio),(int)Math.Ceiling((box.top+box.height)*ratio));
    }
    internal void UpdateBadgeHover(Point pointer){
        foreach(var tab in Profiles.Values){
            if(!tab.Visible||tab.Floating!=null)continue;
            bool underCursor=tab.Badge.Contains(pointer);
            if(underCursor==tab.BadgeUnderCursor)continue;
            tab.BadgeUnderCursor=underCursor;
            UpdateFrameRegion(tab);
        }
    }
    static void UpdateFrameRegion(DeskTab tab){
        Region region=null;
        if(tab.Visible){
            // Reveal the full page under the badge while the mouse is there.
            // The native view then receives the pointer instead of the shell.
            var area=tab.Frame.Bounds;
            var holes=tab.BoardOverlays;
            if(!tab.BadgeUnderCursor&&tab.Badge.IntersectsWith(area))
                holes=holes.Concat(new[]{tab.Badge}).ToArray();
            foreach(var rectangle in holes){
                var hole=rectangle;
                hole.Offset(-area.Left,-area.Top);
                if(region==null)region=new Region(tab.Frame.ClientRectangle);
                region.Exclude(hole);
            }
        }
        if(region!=null||tab.Frame.Region!=null)tab.Frame.Region=region;
    }
#if !BROWSER_ONLY
    async void SwitchMode(bool enabled){
        changingMode=true;
        string error=null;
        try{
            var response=await broker.Send(new{action="agent_mode",enabled});
            agentEnabled=response.enabled;
        }catch(DeskBrokerException ex){error=ex.Message;}
        catch(Exception){error="Не удалось переключить режим. Проверьте связь с менеджером.";}
        finally{changingMode=false;}
        Send(new{type="agentMode",enabled=agentEnabled,error});
    }
    string GitHubAccess(BoardCommand command){
        bool write=command.op=="handoff_write";
        if(!write&&!command.useToken)return "";
        var target=write?command.repo+" · "+command.branch+" · "+command.stage:command.url;
        using(var form=new Form{Text=write?Captions.Pick("Confirm GitHub write", "Подтвердить запись в GitHub"):Captions.Pick("Read from GitHub", "Чтение GitHub"),
            Font=Font,ClientSize=new Size(530,192),FormBorderStyle=FormBorderStyle.FixedDialog,
            StartPosition=FormStartPosition.CenterParent,MaximizeBox=false,MinimizeBox=false}){
            var key=new TextBox{MaxLength=512,UseSystemPasswordChar=true,AccessibleName=Captions.Pick("GitHub token", "Токен GitHub"),
                Bounds=new Rectangle(16,107,498,26)};
            var ok=new Button{Text=write?Captions.Pick("Write", "Записать"):Captions.Pick("Read", "Прочитать"),Bounds=new Rectangle(286,146,110,30),
                DialogResult=DialogResult.OK,Enabled=false};
            var cancel=new Button{Text=Captions.Pick("Cancel", "Отмена"),Bounds=new Rectangle(404,146,110,30),DialogResult=DialogResult.Cancel};
            form.Controls.AddRange(new Control[]{key,ok,cancel,
                new Label{Text=".swarmit/handoff.json · "+target,Bounds=new Rectangle(16,12,498,52)},
                new Label{Text=Captions.Pick("Single-repository token · Contents ", "Токен одного репозитория · Contents ")+(write?"Read and write":"Read")+
                    Captions.Pick(". For this operation only.", ". Только для этой операции."),Bounds=new Rectangle(16,68,498,38)}});
            key.TextChanged+=(s,e)=>ok.Enabled=key.Text.Trim().Length>0;
            form.CancelButton=cancel;
            if(form.ShowDialog(this)!=DialogResult.OK)throw new DeskBrokerException("Действие отменено.");
            return key.Text.Trim();
        }
    }
    async void Relay(BoardCommand command){
        var result=new RelayResult{error="Диалог изменился. Проверьте адрес и повторите действие."};
        try{
            if(command.op=="plan"){
                var suggestion=await broker.Send(new{action="relay_plan",command.text,command.team},100000);
                result=new RelayResult{state="plan",text=suggestion.value};
            }else if(command.op=="check"||command.op=="login"){
                var diagnostic=await broker.Send(new{action="relay_"+command.op},command.op=="login"?210000:26000);
                result=new RelayResult{state=command.op,text=diagnostic.value};
            }else if(command.op=="handoff_read"||command.op=="handoff_write"){
                var token=GitHubAccess(command);
                var file=await broker.Send(new{action=command.op,command.url,command.repo,command.branch,
                    command.stage,command.text,command.expectedBlob,token},50000);
                result=new RelayResult{state=command.op,text=file.value};
            }
            DeskTab tab;
            if(command.id!=null&&Profiles.TryGetValue(command.id,out tab)&&tab.Visible&&!tab.Profile.running&&
               tab.Popup==null&&tab.Epoch==command.epoch&&new[]{"read","watch","question","draft","probe","submit"}.Contains(command.op)&&
               (command.text??"").Length<=12000&&(command.previous??"").Length<=256){
                var page=tab.Current;
                var url=CredentialSource(page);
                if(url!=null&&new Uri(url).Host=="chatgpt.com"&&
                   Regex.IsMatch(new Uri(url).AbsolutePath,@"^/(?:g/[\w-]+/)?c/[\w.-]+/?$")){
                    var script=File.ReadAllText(Path.Combine(Desk.UI,"relay-page.js"),Encoding.UTF8);
                    var args=Desk.Encode(new{url,command.op,command.text,command.previous});
                    var raw=await page.View.ExecuteScriptAsync("("+script+")("+args+")");
                    if(SameCredentials(tab,page,command.epoch,url)&&raw!=null&&raw.Length<=100000){
                        var reply=Desk.Decode<RelayResult>(raw);
                        if(reply!=null&&(reply.text??"").Length<=12000)result=reply;
                    }
                }
            }
        }catch(DeskBrokerException e){result.error=e.Message;}
        catch(Exception){result.error="Проверьте чат. Автоматического повтора не будет.";}
        if(ready&&!stopping)Send(new{type="relay",command.request,result});
    }
    async void Tasks(BoardCommand command){
        int generation=boardGeneration;
        try{
            var response=await broker.Send(new{action=command.type,command.tasks,command.sources,command.job,command.limit});
            if(generation==boardGeneration)Send(new{type="jobs",response.jobs,response.limit});
        }catch(DeskBrokerException ex){if(generation==boardGeneration)Send(new{type="jobsError",text=ex.Message});}
        catch(Exception){if(generation==boardGeneration)Send(new{type="jobsError",text="Очередь недоступна."});}
    }
    async Task<PageText> ReadPage(PageSelection pick,string script){
        DeskTab tab;
        if(!Profiles.TryGetValue(pick.id,out tab)||!tab.Visible||tab.Epoch!=pick.epoch)return null;
        var page=tab.Current;
        var source=CredentialSource(page);
        if(source==null)return null;
        var result=Desk.Decode<string>(await page.View.ExecuteScriptAsync(script));
        if(!SameCredentials(tab,page,pick.epoch,source)||String.IsNullOrWhiteSpace(result)||result.Length>4000)
            return null;
        return new PageText{label=tab.Profile.name,text=result};
    }
    async void ReadPages(BoardCommand command){
        int generation=boardGeneration;
        var picks=command.selection;
        if(picks==null||picks.Length<1||picks.Length>6)return;
        try{
            var script=File.ReadAllText(Path.Combine(Desk.UI,"summary.js"),Encoding.UTF8);
            var sources=await Task.WhenAll(picks.Select(p=>ReadPage(p,script)));
            if(generation!=boardGeneration)return;
            for(int i=0;i<picks.Length;i++){
                DeskTab tab;
                var pick=picks[i];
                if(!Profiles.TryGetValue(pick.id,out tab)||!tab.Visible||tab.Epoch!=pick.epoch||sources[i]==null){
                    var name=tab==null?"Профиль":tab.Profile.name;
                    Send(new{type="summary",command.request,error=name+" · Проверьте страницу. Формы входа недоступны."});
                    return;
                }
            }
            Send(new{type="summary",command.request,sources});
        }catch(Exception){
            if(generation==boardGeneration)Send(new{type="summary",command.request,error="Не удалось прочитать страницы. Повторите выбор."});
        }
    }
#endif
    // The sidebar can also target a hidden panel or one still starting up.
    void Detach(DeskTab tab){
        if(!IsLive(tab)||tab.Profile.running||tab.Floating!=null)return;
        if(tab.Main==null){
            tab.DetachWhenReady=true;
            if(!tab.Opening)OpenTab(tab);
            return;
        }
        // Move the existing parent HWND, including any login popup.
        if(!Present(tab.Current))return;
        var window=new Form{Text=tab.Profile.name+Captions.Pick(" · WebView2 · Close this window to return to the board", " · WebView2 · Закройте окно для возврата на доску"),
            Icon=Icon,ClientSize=new Size(1060,780),MinimumSize=new Size(460,320),StartPosition=FormStartPosition.CenterScreen};
        window.FormClosing+=(s,e)=>{
            if(!IsLive(tab)||e.CloseReason==CloseReason.FormOwnerClosing)return;
            tab.Frame.Visible=false;
            tab.Frame.Dock=DockStyle.None;
            Controls.Add(tab.Frame);
            tab.Floating=null;
            tab.Visible=false;
            InvalidateCredentials(tab);
            rosterVersion++;
            BeginInvoke((Action)(()=>{
                if(!IsLive(tab)||tab.Floating!=null)return;
                Send(new{type="floating",tab.Profile.id,tab.Profile.running});
                PollRoster();
            }));
        };
        tab.Floating=window;
        tab.Frame.Region=null;
        window.Controls.Add(tab.Frame);
        tab.Frame.Dock=DockStyle.Fill;
        tab.Visible=true;
        tab.Frame.Visible=true;
        MemoryTarget(tab,true);
        // WinForms selects the first tab stop on Show. WebView2 treats that as
        // keyboard traversal and scrolls the first input on the page into view.
        var view=tab.Current.View;
        bool tabStop=view.TabStop;
        view.TabStop=false;
        try{window.Show(this);}
        finally{view.TabStop=tabStop;}
        rosterVersion++;
        Send(new{type="floating",tab.Profile.id,running=true});
        PollRoster();
    }
    static void MemoryTarget(DeskTab tab,bool visible){
        // Low is a cache hint. A hidden pane may still be generating or waiting for a reply.
        if(!Present(tab.Main))return;
        try{tab.Main.View.CoreWebView2.MemoryUsageTargetLevel=visible?
            CoreWebView2MemoryUsageTargetLevel.Normal:CoreWebView2MemoryUsageTargetLevel.Low;}
        catch(NotImplementedException){}
        catch(System.Runtime.InteropServices.COMException){}
    }
    void SetBounds(DeskTab tab,Rectangle area){
        if(tab.Floating!=null)return;
        bool wasVisible=tab.Visible;
        tab.Visible=area.Width>=120&&area.Height>=65;
        if(wasVisible!=tab.Visible)MemoryTarget(tab,tab.Visible);
        if(!tab.Visible){
            tab.Frame.Visible=false;
            if(wasVisible)InvalidateCredentials(tab);
            return;
        }
        if(tab.Frame.Bounds!=area)tab.Frame.Bounds=area;
        if(wasVisible)return;
        tab.Frame.Visible=true;
        tab.Frame.BringToFront();
        Publish(tab);
        if(tab.Main==null)OpenTab(tab);
        else RefreshCredentials(tab);
    }
    static bool PageUri(string value,out Uri uri){
        uri=null;
        return !String.IsNullOrWhiteSpace(value)&&value.IndexOfAny(new[]{'\\','"'})<0&&
            !value.Any(c=>Char.IsWhiteSpace(c)||Char.IsControl(c))&&Uri.TryCreate(value,UriKind.Absolute,out uri)&&
            (uri.Scheme=="https"||uri.Scheme=="http")&&uri.Host.Length>0&&
            uri.UserInfo.Length==0&&uri.Port>0;
    }
    static bool ValidPage(string value){Uri uri;return PageUri(value,out uri);}
    static bool Present(DeskSurface surface){
        return surface!=null&&!surface.BrowserExited&&!surface.View.IsDisposed&&surface.View.CoreWebView2!=null;
    }
    bool IsLive(DeskTab tab){
        DeskTab found;
        return !stopping&&tab!=null&&Profiles.TryGetValue(tab.Profile.id,out found)&&found==tab;
    }
    bool IsCurrent(DeskTab tab,DeskSurface surface){
        return IsLive(tab)&&tab.Visible&&tab.Current==surface;
    }
    void Publish(DeskTab tab){
        if(!IsLive(tab)||!tab.Visible)return;
        var page=tab.Current;
        var core=Present(page)?page.View.CoreWebView2:null;
        Send(new{type="page",tab.Profile.id,epoch=tab.Epoch,
            url=core!=null&&ValidPage(core.Source)?core.Source:"",
            back=core!=null&&core.CanGoBack,forward=core!=null&&core.CanGoForward,
            extensions=tab.Extensions,popup=tab.Popup!=null,loading=tab.Opening||(page!=null&&page.Loading),
            error=page==null?tab.Error:page.Notice,secure=CredentialSource(page)!=null,
            entries=tab.Entries.Select(a=>new{a.id,a.login,password=a.CanCopyPassword,totp=a.has_totp}).ToArray()});
    }
    async void PollRoster(){
        if(!ready||stopping||pollingRoster||saving)return;
        pollingRoster=true;
        int version=rosterVersion;
        try{
            var result=await broker.Send(new{action="roster"});
            if(stopping||version!=rosterVersion||result.profiles==null)return;
            var seen=new HashSet<string>();
            var roster=new List<object>();
            foreach(var profile in result.profiles){
                if(profile==null||!Regex.IsMatch(profile.id??"",@"\A[a-f0-9]{32}\z")||!seen.Add(profile.id))continue;
                DeskTab tab;
                if(!Profiles.TryGetValue(profile.id,out tab)){
                    tab=new DeskTab();
                    Profiles.Add(profile.id,tab);
                    Controls.Add(tab.Frame);
                }
                if(tab.Profile==null||tab.Profile.mascot!=profile.mascot)
                    tab.Photo=Desk.Photo(new Entry{portrait=profile.mascot});
                tab.Profile=profile;
                roster.Add(new{profile.id,profile.web,profile.name,profile.character,profile.revision,running=profile.running||tab.Floating!=null,
                    profile.state,profile.unread,lifecycle=tab.Lifecycle,photo=tab.Photo
#if !BROWSER_ONLY
                    ,profile.limits,profile.answers,generation=tab.Generating&&!profile.running&&
                        tab.Main!=null&&tab.Main.Ready?tab.Generation:0
#endif
                });
            }
            foreach(var id in Profiles.Keys.Where(id=>!seen.Contains(id)).ToArray()){
                var tab=Profiles[id];
                Profiles.Remove(id);
                if(tab.Floating!=null)tab.Floating.Close();
                tab.Frame.Dispose();
            }
            Send(new{type="roster",profiles=roster,result.outstanding});
        }catch(Exception){
            if(!stopping)Notice("Не удалось обновить профили. Проверьте связь с менеджером.");
        }finally{pollingRoster=false;}
    }
    async void OpenExternal(DeskTab tab,int revision){
        try{
            await broker.Send(new{action="external",profile_id=tab.Profile.id,revision});
            rosterVersion++;
            PollRoster();
        }catch(DeskBrokerException e){Notice(e.Message);}
        catch(Exception){Notice("Не удалось открыть окно.");}
    }
    async void SaveRename(DeskTab tab,string text,int revision){
        if(saving||String.IsNullOrWhiteSpace(text))return;
        saving=true;
        rosterVersion++;
        try{
            await broker.Send(new{action="rename",profile_id=tab.Profile.id,revision,name=text.Trim()});
            if(IsLive(tab))Notice("Имя профиля сохранено.");
        }catch(DeskBrokerException e){Notice(e.Message);}
        catch(Exception){Notice("Не удалось сохранить имя профиля.");}
        finally{saving=false;rosterVersion++;PollRoster();}
    }
    void NavigateHome(DeskTab tab,DeskSurface surface){
        var value=tab.Profile.home;
        if(String.IsNullOrWhiteSpace(value))value=DefaultHome;
        Uri uri;
        if(PageUri(value,out uri)){surface.View.CoreWebView2.Navigate(uri.AbsoluteUri);return;}
        surface.Notice="У профиля указан недоступный домашний адрес.";
        Publish(tab);
    }
    async void OpenTab(DeskTab tab,bool restarting=false){
        if(!IsLive(tab)||tab.Opening||tab.Main!=null)return;
        tab.Opening=true;
        tab.BrowserRestarted=restarting;
        tab.Error=null;
        Publish(tab);
        WebView2 web=null;
        try{
            var route=await broker.Send(new{action="route",profile_id=tab.Profile.id});
            if(!IsLive(tab))return;
            var proxy=Regex.Match(route.proxy??"",@"\A(https?|socks5)://(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9.:]+\]):([0-9]{1,5})\z");
            int port;
            bool direct=tab.Profile.web&&route.proxy=="direct";
            if(!direct&&(!proxy.Success||!Int32.TryParse(proxy.Groups[2].Value,out port)||port<1||port>65535))
                throw new DeskBrokerException("Проверьте прокси профиля.");
            var options=direct ? new CoreWebView2EnvironmentOptions{
                AdditionalBrowserArguments="--no-proxy-server --disable-quic",AreBrowserExtensionsEnabled=true
            }:Desk.ProfileOptions(route.proxy);
            if(tab.Profile.web&&!direct)options.AdditionalBrowserArguments+=" --proxy-bypass-list=<-loopback> --disable-quic --force-webrtc-ip-handling-policy=disable_non_proxied_udp";
            var folder=Path.Combine(sessionRoot,tab.Profile.id);
            try{
                tab.Environment=await CoreWebView2Environment.CreateAsync(null,folder,options);
                if(!IsLive(tab))return;
                web=AddView(tab.Frame);
                await web.EnsureCoreWebView2Async(tab.Environment);
            }catch(System.Runtime.InteropServices.COMException ex){
                Console.Error.WriteLine("WebView2 extensions startup: {0:X} {1}",ex.HResult,ex.StackTrace);
                if(web!=null)web.Dispose();
                if(!IsLive(tab))return;
                options.AreBrowserExtensionsEnabled=false;
            }
            if(!options.AreBrowserExtensionsEnabled){
                tab.Environment=await CoreWebView2Environment.CreateAsync(null,folder,options);
                if(!IsLive(tab))return;
                web=AddView(tab.Frame);
                await web.EnsureCoreWebView2Async(tab.Environment);
            }
            if(!IsLive(tab))return;
            if(options.AreBrowserExtensionsEnabled)await LoadExtensions(tab,web.CoreWebView2.Profile);
            else tab.Extensions=new[]{"Расширения недоступны · проверьте WebView2 Runtime"};
            if(!IsLive(tab))return;
            tab.Main=Watch(tab,web);
            var environment=tab.Environment;
            environment.BrowserProcessExited+=(s,e)=>BrowserExited(tab,environment);
            web=null;
            tab.Main.View.Visible=true;
#if !BROWSER_ONLY
            tab.NextLimitCheck=DateTime.UtcNow;
#endif
            NavigateHome(tab,tab.Main);
        }catch(DeskBrokerException e){
            tab.Error=e.Message;
        }catch(Exception ex){
            Console.Error.WriteLine("OpenTab: {0} ({1:X}) {2}",ex.GetType().Name,ex.HResult,ex.StackTrace);
            tab.Error="Профиль не открылся. Проверьте WebView2 и папку профиля.";
        }finally{
            if(web!=null)web.Dispose();
            tab.Opening=false;
            Publish(tab);
            if(tab.DetachWhenReady&&IsLive(tab)){
                tab.DetachWhenReady=false;
                if(tab.Main!=null)Detach(tab);
                else Notice(tab.Error);
            }
        }
    }
    void BrowserExited(DeskTab tab,CoreWebView2Environment environment){
        if(!IsLive(tab)||tab.Environment!=environment||tab.Main==null)return;
        // The environment reports exit after the process releases its data folder.
        // Keep the frame in its current window and recreate its dead controllers.
        BeginInvoke((Action)(()=>{
            if(!IsLive(tab)||tab.Environment!=environment||tab.Main==null)return;
            var main=tab.Main;
            var popup=tab.Popup;
            tab.Main=null;
            tab.Popup=null;
            tab.Environment=null;
            tab.Extensions=new string[0];
            tab.Error="Ошибка WebView2. Обновите страницу.";
            if(popup!=null)popup.View.Dispose();
            main.View.Dispose();
            InvalidateCredentials(tab);
            // A persistently failing runtime should wait for a reload or mascot click.
            if(tab.Visible&&!tab.BrowserRestarted)OpenTab(tab,restarting:true);
        }));
    }
    async Task LoadExtensions(DeskTab tab,CoreWebView2Profile profile){
        var names=new List<string>();
#if !BROWSER_ONLY
        names.Add("SWARM IT · Лимиты (встроено)");
#endif
        // These private WebView2 profiles are managed by the board. Reconcile
        // before navigating so disabled or removed add-ons cannot run on a site.
        var retained=new HashSet<string>();
        try{
            var result=await broker.Send(new{action="extensions",profile_id=tab.Profile.id});
            foreach(var path in result.extensions??new string[0]){
                if(!IsLive(tab))return;
                try{
                    var addon=await profile.AddBrowserExtensionAsync(path);
                    if(!addon.IsEnabled)await addon.EnableAsync(true);
                    names.Add(addon.Name);
                    retained.Add(addon.Id);
                }catch(Exception ex){
                    Console.Error.WriteLine("Add extension: {0:X} {1}",ex.HResult,ex.StackTrace);
                    names.Add("Не загружено · "+Path.GetFileName(path));
                }
            }
            foreach(var old in await profile.GetBrowserExtensionsAsync()){
                // Встроенные компоненты WebView2 для буфера обмена и PDF не поддерживают RemoveAsync.
                if(old.Id=="dgiklkfkllikcanfonkcabmbdfmgleag"||old.Id=="mhjfbmdgcfjbbpaeojofohoefgiehjai")continue;
                if(!retained.Contains(old.Id))await old.RemoveAsync();
            }
        }catch(Exception ex){
            Console.Error.WriteLine("Extensions: {0:X} {1}",ex.HResult,ex.StackTrace);
            names.Add("Расширения недоступны");
        }
        tab.Extensions=names.ToArray();
    }
    static WebView2 AddView(Control parent){
        var view=new WebView2{Dock=DockStyle.Fill,Visible=false};
        parent.Controls.Add(view);
        try{
            if(view.Handle==IntPtr.Zero)throw new InvalidOperationException();
            return view;
        }catch{view.Dispose();throw;}
    }
    void PublishDownloads(bool added){
        Send(new{type="downloads",files=downloads.Snapshot(),added});
    }
    void WatchDownload(CoreWebView2DownloadOperation operation,string profile){
        EventHandler<object> changed=null;
        changed=(sender,args)=>{
            try{
                var state=operation.State;
                if(state==CoreWebView2DownloadState.InProgress||
                   (state==CoreWebView2DownloadState.Interrupted&&operation.CanResume))return;
                operation.StateChanged-=changed;
                if(stopping||state!=CoreWebView2DownloadState.Completed)return;
                downloads.Add(operation.ResultFilePath,profile);
                PublishDownloads(true);
            }catch(Exception){if(!stopping)Notice("Не удалось добавить файл в загрузки.");}
        };
        operation.StateChanged+=changed;
        changed(operation,null);
    }
    void TransferDownload(BoardCommand command){
        if(!ready||stopping)return;
        try{
            var file=downloads.Find(command.id);
            if(file==null){
                PublishDownloads(false);
                Notice("Файл перемещён, изменён или удалён.");
                return;
            }
            if(command.type=="revealDownload"){
                System.Diagnostics.Process.Start(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),
                    "explorer.exe"),"/select,\""+file.Path+"\"");
            }else if(command.type=="copyDownload"){
                Clipboard.SetFileDropList(new System.Collections.Specialized.StringCollection{file.Path});
                Notice("Файл скопирован. Вставьте его с помощью Ctrl+V.");
            }else if((Control.MouseButtons&MouseButtons.Left)!=0){
                DoDragDrop(new DataObject(DataFormats.FileDrop,new[]{file.Path}),DragDropEffects.Copy);
            }
        }catch(Exception){Notice("Не удалось передать файл. Попробуйте ещё раз.");}
    }
    DeskSurface Watch(DeskTab tab,WebView2 web){
        Desk.Restrict(web,ValidPage);
        var page=new DeskSurface{View=web};
        var core=web.CoreWebView2;
        // Preserve WebView2's save prompt, safety checks and progress UI.
        core.DownloadStarting+=(s,e)=>WatchDownload(e.DownloadOperation,tab.Profile.name);
        web.Enter+=(s,e)=>{if(IsCurrent(tab,page))Send(new{type="focus",tab.Profile.id});};
        core.NavigationStarting+=(s,e)=>{
            if(e.Cancel)return;
#if !BROWSER_ONLY
            if(grants.ContainsKey(tab.Profile.id)){
                Uri before,after;
                if(!PageUri(core.Source,out before)||!PageUri(e.Uri,out after)||
                   before.GetLeftPart(UriPartial.Authority)!=after.GetLeftPart(UriPartial.Authority))Revoke(tab.Profile.id);
            }
#endif
            page.Navigation=e.NavigationId;
            page.Loading=true;
            page.Ready=false;
            page.Notice=null;
            if(IsCurrent(tab,page))InvalidateCredentials(tab);
        };
        core.SourceChanged+=(s,e)=>{
            if(!IsCurrent(tab,page))return;
            InvalidateCredentials(tab);
            if(!page.Loading)RefreshCredentials(tab);
        };
        core.NavigationCompleted+=(s,e)=>{
            if(e.NavigationId!=page.Navigation)return;
            page.Loading=false;
            page.Ready=e.IsSuccess;
            page.Notice=e.IsSuccess?null:"Страница не загрузилась. Проверьте адрес и прокси.";
#if !BROWSER_ONLY
            if(tab.Main==page){tab.NextLimitCheck=DateTime.UtcNow;ReadLimits(tab);}
#endif
#if !BROWSER_ONLY
            if(grants.ContainsKey(tab.Profile.id)){
                operations[tab.Profile.id]=e.IsSuccess?"Страница загружена · проверьте текст":"Ошибка загрузки";
                PublishAgent();
            }
#endif
            if(IsCurrent(tab,page)){Publish(tab);RefreshCredentials(tab);}
        };
        core.HistoryChanged+=(s,e)=>{if(IsCurrent(tab,page))Publish(tab);};
        core.ProcessFailed+=(s,e)=>{
            page.Ready=false;
            page.Notice="Ошибка WebView2. Обновите страницу.";
            if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited){
                page.BrowserExited=true;
                return;
            }
            if(IsCurrent(tab,page))InvalidateCredentials(tab);
        };
        core.NewWindowRequested+=(s,e)=>OpenPopup(tab,page,e);
        core.WindowCloseRequested+=(s,e)=>{
            if(tab.Popup==page&&!stopping)
                BeginInvoke((Action)(()=>{if(tab.Popup==page)ClosePopup(tab);}));
        };
        return page;
    }
    async void OpenPopup(DeskTab tab,DeskSurface owner,CoreWebView2NewWindowRequestedEventArgs args){
        args.Handled=true;
        if(!IsCurrent(tab,owner)||!args.IsUserInitiated||tab.OpeningPopup||tab.Popup!=null||
           (args.Uri!="about:blank"&&!ValidPage(args.Uri)))return;
        tab.OpeningPopup=true;
        var environment=tab.Environment;
        using(var deferral=args.GetDeferral()){
            WebView2 web=null;
            try{
                web=AddView(tab.Frame);
                await web.EnsureCoreWebView2Async(environment);
                if(!IsLive(tab)||tab.Environment!=environment||tab.Current!=owner)return;
                var page=Watch(tab,web);
                args.NewWindow=web.CoreWebView2;
                tab.Popup=page;
                tab.Main.View.Visible=false;
                tab.Popup.View.Visible=true;
                tab.Popup.View.BringToFront();
                web=null;
                InvalidateCredentials(tab);
            }catch(Exception){
                if(IsLive(tab))Notice("Не удалось открыть новое окно.");
            }finally{
                if(web!=null)web.Dispose();
                tab.OpeningPopup=false;
            }
        }
    }
    void ClosePopup(DeskTab tab){
        if(!IsLive(tab)||tab.Popup==null)return;
        var popup=tab.Popup;
        tab.Popup=null;
        popup.View.Dispose();
        tab.Main.View.Visible=true;
        InvalidateCredentials(tab);
        RefreshCredentials(tab);
    }
    static string CredentialSource(DeskSurface page){
        Uri uri;
        return Present(page)&&page.Ready&&!page.Loading&&PageUri(page.View.CoreWebView2.Source,out uri)&&
            uri.Scheme=="https"&&uri.IsDefaultPort?uri.AbsoluteUri:null;
    }
    void InvalidateCredentials(DeskTab tab){
        tab.Epoch++;
        tab.NextLookup=DateTime.MinValue;
        tab.Entries=new DeskCredential[0];
        Publish(tab);
    }
    bool SameCredentials(DeskTab tab,DeskSurface page,int epoch,string source){
        return IsCurrent(tab,page)&&tab.Epoch==epoch&&CredentialSource(page)==source;
    }
    async void RefreshCredentials(DeskTab tab){
        if(!tab.Visible||!IsLive(tab)||tab.Lookup==tab.Epoch||DateTime.UtcNow<tab.NextLookup)return;
        var page=tab.Current;
        var source=CredentialSource(page);
        if(source==null)return;
        int epoch=tab.Epoch;
        tab.Lookup=epoch;
        tab.NextLookup=DateTime.UtcNow.AddSeconds(5);
        try{
            var result=await broker.Send(new{
                action="credentials",profile_id=tab.Profile.id,url=new Uri(source).GetLeftPart(UriPartial.Path)
            });
            if(!SameCredentials(tab,page,epoch,source))return;
            tab.Entries=result.entries??new DeskCredential[0];
            Publish(tab);
        }catch(Exception){
            if(!SameCredentials(tab,page,epoch,source))return;
            tab.Entries=new DeskCredential[0];
            Publish(tab);
            Notice("Сейф недоступен. Проверьте связь с менеджером.");
        }finally{if(tab.Lookup==epoch)tab.Lookup=-1;}
    }
    async void ReadTotp(DeskTab tab,long account){
        var page=tab.Current;
        var source=CredentialSource(page);
        if(source==null||!tab.Entries.Any(e=>e.id==account&&e.has_totp))return;
        int epoch=tab.Epoch;
        try{
            var result=await broker.Send(new{action="credentials",profile_id=tab.Profile.id,
                url=new Uri(source).GetLeftPart(UriPartial.Path),id=account,field="totp"});
            if(SameCredentials(tab,page,epoch,source))
                Send(new{type="totp",tab.Profile.id,epoch,account,result.value,result.expires});
        }catch(Exception){
            if(SameCredentials(tab,page,epoch,source))
                Send(new{type="totp",tab.Profile.id,epoch,account,unavailable=true});
        }
    }
    async void CopyCredential(DeskTab tab,long account,string field){
        var page=tab.Current;
        var source=CredentialSource(page);
        if(copying||source==null||!tab.Entries.Any(e=>e.id==account))return;
        int epoch=tab.Epoch;
        copying=true;
        try{
            var result=await broker.Send(new{
                action="credentials",profile_id=tab.Profile.id,url=new Uri(source).GetLeftPart(UriPartial.Path),
                id=account,field=field
            });
            if(!SameCredentials(tab,page,epoch,source)||ActiveForm!=this||WindowState==FormWindowState.Minimized||
               !tab.Entries.Any(e=>e.id==account)||String.IsNullOrEmpty(result.value))return;
            if(field=="totp"&&result.expires<=DateTimeOffset.UtcNow.ToUnixTimeSeconds())return;
            Clipboard.SetText(result.value,TextDataFormat.UnicodeText);
            Notice(tab.Profile.name+(field=="totp"?" · Код 2FA скопирован":field=="login"?" · Логин скопирован":" · Пароль скопирован"));
        }catch(DeskBrokerException e){if(SameCredentials(tab,page,epoch,source))Notice(e.Message);}
        catch(Exception){if(SameCredentials(tab,page,epoch,source))Notice("Не удалось скопировать данные.");}
        finally{copying=false;}
    }
    async void AddCredential(DeskTab tab){
        var page=tab.Current;
        var source=CredentialSource(page);
        if(source==null)return;
        var origin=new Uri(source).GetLeftPart(UriPartial.Authority);
        int epoch=tab.Epoch;
        using(var form=new Form{Text=Captions.Pick("Add login  ·  ", "Добавить вход  ·  ")+tab.Profile.name,ClientSize=new Size(424,236),
            Font=Font,BackColor=Color.White,FormBorderStyle=FormBorderStyle.FixedDialog,
            StartPosition=FormStartPosition.CenterParent,ShowInTaskbar=false,MaximizeBox=false,MinimizeBox=false}){
            var login=new TextBox{MaxLength=254,AccessibleName=Captions.Pick("Login", "Логин"),Bounds=new Rectangle(22,76,380,28)};
            var password=new TextBox{MaxLength=512,AccessibleName=Captions.Pick("Password", "Пароль"),UseSystemPasswordChar=true,
                Bounds=new Rectangle(22,132,380,28)};
            var save=new Button{Text=Captions.Pick("Save", "Сохранить"),Bounds=new Rectangle(284,182,118,32),DialogResult=DialogResult.OK};
            var cancel=new Button{Text=Captions.Pick("Cancel", "Отмена"),Bounds=new Rectangle(172,182,104,32),DialogResult=DialogResult.Cancel};
            form.Controls.AddRange(new Control[]{login,password,save,cancel,
                new Label{Text=origin,UseMnemonic=false,AutoEllipsis=true,Bounds=new Rectangle(22,16,380,30)},
                new Label{Text=Captions.Pick("Login", "Логин"),Bounds=new Rectangle(22,53,380,22)},
                new Label{Text=Captions.Pick("Password", "Пароль"),Bounds=new Rectangle(22,109,380,22)}});
            form.AcceptButton=save;
            form.CancelButton=cancel;
            save.Enabled=false;
            EventHandler validate=(s,e)=>save.Enabled=login.Text.Trim().Length>0&&password.TextLength>0;
            login.TextChanged+=validate;
            password.TextChanged+=validate;
            if(form.ShowDialog(this)!=DialogResult.OK)return;
            if(!SameCredentials(tab,page,epoch,source)){Notice("Страница изменилась. Откройте вход заново.");return;}
            try{
                await broker.Send(new{action="add_login",profile_id=tab.Profile.id,url=origin,
                    login=login.Text,password=password.Text});
                if(!SameCredentials(tab,page,epoch,source))return;
                InvalidateCredentials(tab);
                RefreshCredentials(tab);
                Notice(tab.Profile.name+" · Данные сохранены в сейфе");
            }catch(DeskBrokerException e){Notice(e.Message);}
            catch(Exception){Notice("Не удалось сохранить данные входа.");}
        }
    }
#if !BROWSER_ONLY
    async void ReadLimits(DeskTab tab){
        var now=DateTime.UtcNow;
        if(!IsLive(tab)||tab.Checking||tab.Profile.running||!Present(tab.Main)||tab.Main.Loading)return;
        bool force=tab.Profile.limits!=null&&tab.Profile.limits.status=="refreshing";
        if(!force&&now<tab.NextLimitCheck)return;
        var page=tab.Main;
        var navigation=page.Navigation;
        tab.Checking=true;
        try{
            var core=page.View.CoreWebView2;
            var source=core.Source;
            Uri url;
            var sample=new WebSample{status="unavailable"};
            if(PageUri(source,out url)&&url.Scheme=="https"&&url.IsDefaultPort){
                if(url.Host=="auth.openai.com")sample.status="login";
                if(url.Host=="chatgpt.com"&&page.Ready&&usageScript!=null){
                    sample.status="error";
                    try{
                        var read=core.ExecuteScriptAsync(usageScript);
                        if(await Task.WhenAny(read,Task.Delay(4000))==read){
                            var result=await read;
                            if(result!=null&&result.Length<1024)sample=Desk.Decode<WebSample>(result)??sample;
                        }
                    }catch(Exception){sample.status="error";}
                }
            }
            if(!IsLive(tab)||page!=tab.Main||navigation!=page.Navigation||source!=core.Source||page.Loading)return;
            var conversation=url==null?null:url.GetLeftPart(UriPartial.Path);
            // A brief idle state can fall between roster polls. Count starts locally,
            // without sending chat URLs or message identifiers to the board.
            bool continuing=tab.Signal=="generating"&&
                (tab.Conversation==conversation||tab.Conversation==DefaultHome);
            if(tab.Conversation!=conversation){
                tab.Signal="open";tab.Quiet=0;tab.Conversation=conversation;
            }
            var state=sample.status=="login"?"login":sample.activity;
            tab.Generating=state=="generating";
            if(tab.Generating&&!continuing)tab.Generation++;
            if(state=="generating"||state=="limit"||state=="login"||state=="idle"){
                tab.Quiet=0;tab.Signal=state;
            }else if(state=="answer"){
                if(tab.Signal=="generating"){
                    if(++tab.Quiet>=2)tab.Signal="done";
                }else if(tab.Signal!="done"||tab.Frame.ContainsFocus)tab.Signal="idle";
            }else{
                tab.Quiet=0;
                if(tab.Signal!="generating")tab.Signal="open";
            }
            var payload=new{action="web_limits",profile_id=tab.Profile.id,activity=tab.Signal,sample=new{
                sample.status,
                @short=WindowValues(sample.@short),week=WindowValues(sample.week)}};
            var tag=Desk.Encode(payload);
            if(!force&&tag==tab.LastLimit&&(now-tab.LastLimitSent).TotalSeconds<60)return;
            await broker.Send(payload);
            tab.LastLimit=tag;tab.LastLimitSent=now;
        }catch(Exception){tab.LastLimit=null;}
        finally{
            tab.Checking=false;
            tab.NextLimitCheck=DateTime.UtcNow.AddSeconds(tab.Signal=="generating"?2:tab.Frame.Visible?5:25);
        }
    }
    static object WindowValues(DeskLimitWindow value){
        if(value==null)return null;
        return new{value.remaining,value.durationSeconds,value.resetAt};
    }
#endif
}

static class Desk {
    public static bool Exiting;
    static readonly string AppDir=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".."));
    static readonly string Root=Path.GetFullPath(Environment.GetEnvironmentVariable("SWARMIT_GROUPS_ROOT")
        ??Path.Combine(AppDir,"profiles","groups"));
    public static readonly string UI=Path.Combine(AppDir,"desk");
#if !BROWSER_ONLY
    public const string ShellUrl="https://swarmit.example/desk.html";
    const string AtlasUrl="https://rullina.github.io/kvartal01/#atlas";
    static string FileName=Path.Combine(Root,"seats.json");
#endif
    static JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=8000000,RecursionLimit=20};
#if !BROWSER_ONLY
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
#endif
    public static string Encode(object x){return json.Serialize(x);}
    public static T Decode<T>(string text){return json.Deserialize<T>(text);}
    internal static CoreWebView2EnvironmentOptions ProfileOptions(string proxy){
        // Board and Groups can open the same profile concurrently. WebView2
        // requires matching options for every controller sharing its data folder.
        return new CoreWebView2EnvironmentOptions{
            AdditionalBrowserArguments="--proxy-server="+proxy,
            AreBrowserExtensionsEnabled=true
        };
    }
    internal static string ActivityScript(){
        return "(()=>{\n"+Script("observe.js")+"\nreturn readWebViewActivity();})()";
    }
    static string Script(string name){return File.ReadAllText(Path.Combine(UI,name),Encoding.UTF8);}
    internal static string Photo(Entry r) {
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
#if !BROWSER_ONLY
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
    public static void Restrict(WebView2 w) { Restrict(w,Https); }
#endif
    internal static void Restrict(WebView2 w,Predicate<string> allowed) {
        var core=w.CoreWebView2;
        core.Settings.AreHostObjectsAllowed=false;
        core.Settings.IsWebMessageEnabled=false;
        core.Settings.IsPasswordAutosaveEnabled=false;
        core.Settings.IsGeneralAutofillEnabled=false;
        core.NavigationStarting+=(s,e)=>{if(!allowed(e.Uri)&&e.Uri!="about:blank")e.Cancel=true;};
    }
#if !BROWSER_ONLY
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
                options=ProfileOptions(pr);
                var service=plan.profiles.First(x=>x.id==p.Id).service;
                url=service=="Claude"?"https://claude.ai/":service=="Gemini"?"https://gemini.google.com/":"https://chatgpt.com/";
            }
            var folder=Path.Combine(Root,"views",p.Id);
            try{
                p.Env=await CoreWebView2Environment.CreateAsync(null,folder,options);
                p.View=await NewView(p);
            }catch(System.Runtime.InteropServices.COMException){
                if(map)throw;
                options.AreBrowserExtensionsEnabled=false;
            }
            if(!options.AreBrowserExtensionsEnabled&&p.View==null){
                p.Env=await CoreWebView2Environment.CreateAsync(null,folder,options);
                p.View=await NewView(p);
            }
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
            var view=p.View;
            var source=view.CoreWebView2.Source;
            if(!source.StartsWith("https://chatgpt.com/",StringComparison.Ordinal)&&
               !source.StartsWith("https://auth.openai.com/",StringComparison.Ordinal))return;
            var state=Decode<string>(await view.ExecuteScriptAsync(detect));
            if(view!=p.View||view.IsDisposed||view.CoreWebView2.Source!=source)return;
            if(!new[]{"idle","answer","limit","login","open","generating"}.Contains(state))return;
            var path=new Uri(source).GetLeftPart(UriPartial.Path);
            bool same=p.Conversation==path;
            p.Conversation=path;
            if(!same||state!="answer"){
                p.Unread=false;p.Quiet=0;p.FocusSince=DateTime.MaxValue;
            }
            if(state=="answer"){
                if(same&&p.Status=="generating"){
                    if(++p.Quiet<2)return;
                    p.Unread=true;
                }
                state="idle";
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
            if(MessageBox.Show(room,Captions.Pick("Close both groups? You may lose unsaved drafts on websites. To hide one group, minimize it.", "Закрыть обе группы? Несохранённые черновики сайтов могут пропасть. Чтобы спрятать одну группу, сверните её."),"SwarmIt",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return;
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
            MessageBox.Show(Captions.Pick("Install Microsoft Edge WebView2 Runtime and check the Windows folder.\n", "Установите Microsoft Edge WebView2 Runtime и проверьте папку Windows.\n")+ex.Message,"SwarmIt");
            Shutdown();
        }
    }
#endif
    [System.Runtime.InteropServices.DllImport("shell32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode,ExactSpelling=true)]
    static extern int SetCurrentProcessExplicitAppUserModelID(string appId);
    [STAThread] static void Main(string[] args){
        var broker=DeskBroker.FromEnvironment();
        bool browser=args.Length==1&&args[0]=="--browser";
        if(browser)SetCurrentProcessExplicitAppUserModelID("SwarmIt.Browser.Board");
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        var mutexName=browser?@"Local\SwarmIt_WebView2_Board":@"Local\SwarmIt_WebView2_Groups_21";
        using(var mutex=new System.Threading.Mutex(true,mutexName,out first)) {
            if(!first){MessageBox.Show(browser?Captions.Pick("The board is already open.", "Доска уже открыта."):Captions.Pick("The groups are already open.", "Группы уже открыты."),"SWARM IT");return;}
            if(browser){
                if(broker==null){MessageBox.Show(Captions.Pick("Open SWARM IT from the profile manager.", "Откройте SWARM IT из менеджера профилей."),"SWARM IT");return;}
                try{
                    using(var icon=new Icon(Path.Combine(AppDir,"ui","board.ico")))
                    using(var window=new BrowserWindow(broker,Path.Combine(Root,"views"),
                        Path.Combine(AppDir,"extension","parse.js"))){
                        window.Icon=icon;
                        window.WindowState=FormWindowState.Maximized;
                        Application.Run(window);
                    }
                }catch(Exception){
                    MessageBox.Show(Captions.Pick("Could not open SWARM IT. Check .NET Framework 4.8, WebView2 Runtime and the application files.", "Не удалось открыть SWARM IT. Проверьте .NET Framework 4.8, WebView2 Runtime и файлы приложения."),"SWARM IT");
                }
                return;
            }
#if !BROWSER_ONLY
            try{
                detect=ActivityScript();atlas=Script("atlas.js");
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
                MessageBox.Show(Captions.Pick("Open groups with the Groups button in the SwarmIt manager. Check .NET Framework 4.8, WebView2 Runtime and the group data.\n", "Откройте группы кнопкой «Группы» в менеджере SwarmIt. Проверьте .NET Framework 4.8, WebView2 Runtime и данные групп.\n")+ex.Message,"SwarmIt");
            }
#endif
        }
    }
}
}
