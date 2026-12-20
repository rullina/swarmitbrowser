// SwarmIt optional Windows host. The remote WebViews never get the shell message handler.
using System;
using System.IO;
using System.Linq;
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

public class DeskProfile {
    public string id, name, home, character;
    public int revision;
}
public class DeskCredential {
    public long id;
    public string login, site;
    public object has_password;
    public bool CanCopyPassword { get { return true.Equals(has_password)||1.Equals(has_password); } }
    public override string ToString(){
        return String.IsNullOrEmpty(login)?site:String.IsNullOrEmpty(site)?login:login+" · "+site;
    }
}
public class DeskResponse {
    public DeskProfile[] profiles;
    public DeskCredential[] entries;
    public string proxy, name, value, error;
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
    public Task<DeskResponse> Send(object payload){
        return Task.Run(()=>SendLocal(payload));
    }
    DeskResponse SendLocal(object payload){
        var serializer=new JavaScriptSerializer{MaxJsonLength=2000000,RecursionLimit=16};
        var request=(HttpWebRequest)WebRequest.Create(url);
        request.Proxy=null;
        request.AllowAutoRedirect=false;
        request.KeepAlive=false;
        request.ServicePoint.Expect100Continue=false;
        request.Method="POST";
        request.ContentType="application/json; charset=utf-8";
        request.Headers["X-SwarmIt-Desk"]=key;
        request.Timeout=4000;
        request.ReadWriteTimeout=4000;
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
    public bool Loading, Ready;
    public string Notice;
}
class DeskTab {
    public DeskProfile Profile;
    public readonly TabPage Page=new TabPage();
    public CoreWebView2Environment Environment;
    public DeskSurface Main, Popup;
    public bool Opening, OpeningPopup;
    public DateTime NextLimitCheck=DateTime.MaxValue;
    public DeskSurface Current { get { return Popup??Main; } }
}
public class DeskAllowance {
    public int? five, week;
    public bool HasReading {
        get { return (five.HasValue||week.HasValue)&&Valid(five)&&Valid(week); }
    }
    static bool Valid(int? value){return !value.HasValue||(value.Value>=0&&value.Value<=100);}
}
class BrowserWindow:Form {
    const string DefaultHome="https://chatgpt.com/";
    const string UsageUrl="https://chatgpt.com/codex/settings/usage";
    const string NoManager="Нет связи с менеджером SWARM IT.";
    static readonly Color Chrome=Color.FromArgb(241,245,243);
    static readonly Color Ink=Color.FromArgb(27,40,41);
    static readonly Color Accent=Color.FromArgb(210,236,225);
    readonly DeskBroker broker;
    readonly string sessionRoot;
    readonly string usageScript;
    readonly Dictionary<string,DeskTab> byId=new Dictionary<string,DeskTab>();
    readonly TabControl tabs=new TabControl{
        Dock=DockStyle.Fill,SizeMode=TabSizeMode.Fixed,DrawMode=TabDrawMode.OwnerDrawFixed,
        ItemSize=new Size(148,34),ShowToolTips=true,Visible=false
    };
    readonly Label empty=new Label{
        Dock=DockStyle.Fill,Text="Загрузка профилей…",TextAlign=ContentAlignment.MiddleCenter
    };
    readonly TextBox address=new TextBox{Dock=DockStyle.Fill,Margin=new Padding(0,7,8,5)};
    readonly Button back=ButtonWith("←"),forward=ButtonWith("→"),reload=ButtonWith("↻"),home=ButtonWith("⌂");
    readonly Button rename=ButtonWith("Переименовать"),closePopup=ButtonWith("Закрыть окно");
    readonly FlowLayoutPanel renameRow=new FlowLayoutPanel{
        Dock=DockStyle.Top,Height=42,WrapContents=false,Visible=false,Padding=new Padding(12,4,0,0)
    };
    readonly TextBox nameInput=new TextBox{Width=265,MaxLength=64,AccessibleName="Имя профиля"};
    readonly Button renameSave=ButtonWith("Сохранить");
    readonly ToolStripStatusLabel status=new ToolStripStatusLabel{
        Spring=true,TextAlign=ContentAlignment.MiddleLeft
    };
    readonly Panel credentialBox=new Panel{
        Width=366,Height=79,BackColor=Color.FromArgb(224,242,234),BorderStyle=BorderStyle.FixedSingle,Visible=false
    };
    readonly ComboBox credentialChoice=new ComboBox{
        DropDownStyle=ComboBoxStyle.DropDownList,DropDownWidth=322,AccessibleName="Учётная запись"
    };
    readonly Button copyLogin=ButtonWith("Логин"),copyPassword=ButtonWith("Пароль");
    readonly Button credentialToggle=ButtonWith("−");
    readonly Timer timer=new Timer{Interval=2500};
    DeskTab current, editing;
    int editRevision, rosterVersion, credentialEpoch, lookupEpoch=-1;
    bool applyingRoster, pollingRoster, saving, copying, credentialCollapsed, checkingLimits, stopping;
    DateTime nextLimitProbe=DateTime.MinValue;
    DateTime nextCredentialLookup=DateTime.MinValue;

    public BrowserWindow(DeskBroker broker,string sessionRoot,string parsePath){
        this.broker=broker;
        this.sessionRoot=sessionRoot;
        if(File.Exists(parsePath))
            usageScript="(()=>{if(location.origin!=='https://chatgpt.com'||"+
                "!/^\\/codex\\/settings\\/usage\\/?$/.test(location.pathname)||location.search||location.hash)return null;\n"+
                File.ReadAllText(parsePath,Encoding.UTF8)+
                "\nreturn readAllowance(document.body?document.body.innerText.slice(0,100000):'');})()";
        Text="SWARM IT";
        StartPosition=FormStartPosition.CenterScreen;
        Font=new Font("Segoe UI",9F);
        AutoScaleMode=AutoScaleMode.Dpi;
        MinimumSize=new Size(740,480);
        ClientSize=new Size(1170,760);
        BackColor=Chrome;
        ForeColor=Ink;
        KeyPreview=true;

        var chrome=new TableLayoutPanel{
            Dock=DockStyle.Top,Height=43,ColumnCount=7,RowCount=1,Padding=new Padding(8,3,8,3)
        };
        foreach(var width in new[]{40,40,40,40})chrome.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,width));
        chrome.ColumnStyles.Add(new ColumnStyle(SizeType.Percent,100));
        chrome.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,0));
        chrome.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute,131));
        foreach(var control in new Control[]{back,forward,reload,home,address,closePopup,rename})
            chrome.Controls.Add(control);
        address.AccessibleName="Адрес страницы";
        back.AccessibleName="Назад";
        forward.AccessibleName="Вперёд";
        reload.AccessibleName="Обновить";
        home.AccessibleName="Домашняя страница";
        closePopup.VisibleChanged+=(s,e)=>chrome.ColumnStyles[5].Width=closePopup.Visible?112:0;
        back.Click+=(s,e)=>GoHistory(false);
        forward.Click+=(s,e)=>GoHistory(true);
        reload.Click+=(s,e)=>Reload();
        home.Click+=(s,e)=>NavigateHome();
        closePopup.Click+=(s,e)=>ClosePopup(current);
        address.KeyDown+=(s,e)=>{
            if(e.KeyCode==Keys.Enter){e.SuppressKeyPress=true;NavigateAddress();}
            if(e.KeyCode==Keys.Escape){e.SuppressKeyPress=true;UpdateToolbar(true);}
        };
        rename.Click+=(s,e)=>BeginRename();
        renameRow.Controls.Add(nameInput);
        renameSave.AutoSize=true;
        renameSave.Dock=DockStyle.None;
        renameRow.Controls.Add(renameSave);
        var cancelRename=ButtonWith("Отмена");
        cancelRename.AutoSize=true;
        cancelRename.Dock=DockStyle.None;
        renameRow.Controls.Add(cancelRename);
        renameSave.Click+=(s,e)=>SaveRename();
        cancelRename.Click+=(s,e)=>EndRename();
        nameInput.KeyDown+=(s,e)=>{
            if(e.KeyCode==Keys.Enter){e.SuppressKeyPress=true;SaveRename();}
            if(e.KeyCode==Keys.Escape){e.SuppressKeyPress=true;EndRename();}
        };
        KeyDown+=(s,e)=>{
            if(e.KeyCode==Keys.F2){e.SuppressKeyPress=true;BeginRename();}
            if(e.Control&&e.KeyCode==Keys.L){e.SuppressKeyPress=true;address.Focus();address.SelectAll();}
        };

        var usageLabel=new Label{
            Text="Данные для входа",AutoSize=true,Location=new Point(12,9),
            Font=new Font(Font,FontStyle.Bold)
        };
        credentialBox.Controls.Add(usageLabel);
        credentialChoice.SetBounds(12,35,165,30);
        credentialBox.Controls.Add(credentialChoice);
        copyLogin.Dock=DockStyle.None;copyLogin.SetBounds(186,34,77,30);
        copyPassword.Dock=DockStyle.None;copyPassword.SetBounds(270,34,82,30);
        copyLogin.AccessibleName="Скопировать логин";
        copyPassword.AccessibleName="Скопировать пароль";
        credentialBox.Controls.Add(copyLogin);
        credentialBox.Controls.Add(copyPassword);
        credentialToggle.Dock=DockStyle.None;
        credentialToggle.Click+=(s,e)=>{credentialCollapsed=!credentialCollapsed;SizeCredentials();};
        credentialBox.Controls.Add(credentialToggle);
        SizeCredentials();
        credentialChoice.SelectedIndexChanged+=(s,e)=>UpdateCredentialButtons();
        copyLogin.Click+=(s,e)=>CopyCredential("login");
        copyPassword.Click+=(s,e)=>CopyCredential("password");

        tabs.DrawItem+=DrawTab;
        tabs.SelectedIndexChanged+=(s,e)=>{if(!applyingRoster)SelectTab();};
        var content=new Panel{Dock=DockStyle.Fill};
        content.Controls.Add(tabs);
        content.Controls.Add(empty);
        var footer=new StatusStrip{SizingGrip=false,BackColor=Chrome};
        footer.Items.Add(status);
        Controls.Add(content);
        Controls.Add(footer);
        Controls.Add(renameRow);
        Controls.Add(chrome);
        closePopup.Visible=false;
        UpdateToolbar(true);
        Shown+=(s,e)=>{timer.Start();PollRoster();};
        timer.Tick+=(s,e)=>{PollRoster();RefreshCredentials();ProbeLimits();};
        FormClosed+=(s,e)=>{stopping=true;timer.Dispose();credentialBox.Dispose();};
    }

    static Button ButtonWith(string text){
        return new Button{
            Text=text,Dock=DockStyle.Fill,FlatStyle=FlatStyle.Flat,BackColor=Color.White,
            ForeColor=Ink,UseMnemonic=false,Margin=new Padding(2,2,5,2),
            FlatAppearance={BorderColor=Color.FromArgb(192,211,204),MouseOverBackColor=Accent}
        };
    }
    void DrawTab(object sender,DrawItemEventArgs e){
        if(e.Index<0||e.Index>=tabs.TabCount)return;
        bool active=e.Index==tabs.SelectedIndex;
        using(var brush=new SolidBrush(active?Accent:Chrome))e.Graphics.FillRectangle(brush,e.Bounds);
        var bounds=Rectangle.Inflate(e.Bounds,-9,-2);
        TextRenderer.DrawText(e.Graphics,tabs.TabPages[e.Index].Text,Font,bounds,Ink,
            TextFormatFlags.EndEllipsis|TextFormatFlags.SingleLine|TextFormatFlags.VerticalCenter|TextFormatFlags.NoPrefix);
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
        return surface!=null&&!surface.View.IsDisposed&&surface.View.CoreWebView2!=null;
    }
    bool IsLive(DeskTab tab){
        DeskTab found;
        return !stopping&&tab!=null&&byId.TryGetValue(tab.Profile.id,out found)&&found==tab;
    }
    bool IsCurrent(DeskTab tab,DeskSurface surface){
        return IsLive(tab)&&tab==current&&tab.Current==surface;
    }
    void ShowStatus(string text){status.Text=text??"";}
    async void PollRoster(){
        if(stopping||pollingRoster||saving)return;
        pollingRoster=true;
        int version=rosterVersion;
        try{
            var result=await broker.Send(new{action="roster"});
            if(!stopping&&version==rosterVersion&&result.profiles!=null)ApplyRoster(result.profiles);
        }catch(Exception){
            if(!stopping&&byId.Count==0)empty.Text=NoManager;
        }finally{pollingRoster=false;}
    }
    void ApplyRoster(DeskProfile[] profiles){
        var seen=new HashSet<string>();
        applyingRoster=true;
        try{
            foreach(var profile in profiles){
                if(profile==null||!Regex.IsMatch(profile.id??"",@"\A[a-f0-9]{32}\z")||!seen.Add(profile.id))continue;
                DeskTab tab;
                if(!byId.TryGetValue(profile.id,out tab)){
                    tab=new DeskTab{Profile=profile};
                    tab.Page.Tag=tab;
                    tab.Page.Resize+=(s,e)=>{if(tab==current)PlaceCredentials();};
                    UpdateProfile(tab,profile);
                    byId.Add(profile.id,tab);
                    tabs.TabPages.Add(tab.Page);
                }else UpdateProfile(tab,profile);
            }
            foreach(var id in byId.Keys.Where(id=>!seen.Contains(id)).ToArray()){
                var tab=byId[id];
                if(credentialBox.Parent==tab.Page){ClearCredentials();tab.Page.Controls.Remove(credentialBox);}
                if(tab==editing)EndRename();
                byId.Remove(id);
                tabs.TabPages.Remove(tab.Page);
                tab.Page.Dispose();
            }
            if(current!=null&&IsLive(current))tabs.SelectedTab=current.Page;
            tabs.Visible=byId.Count!=0;
            empty.Visible=byId.Count==0;
            if(empty.Visible)empty.Text="Создайте профиль в менеджере SWARM IT.";
        }finally{applyingRoster=false;}
        var selected=tabs.SelectedTab==null?null:(DeskTab)tabs.SelectedTab.Tag;
        if(selected!=current)SelectTab();
    }
    void UpdateProfile(DeskTab tab,DeskProfile profile){
        tab.Profile=profile;
        var label=String.IsNullOrWhiteSpace(profile.name)?profile.character:profile.name;
        if(String.IsNullOrWhiteSpace(label))label="Профиль";
        if(tab.Page.Text!=label)tab.Page.Text=label;
        var description=profile.character==label||String.IsNullOrWhiteSpace(profile.character)
            ?label:label+" · "+profile.character;
        if(tab.Page.ToolTipText!=description)tab.Page.ToolTipText=description;
        if(editing==tab&&editRevision!=profile.revision&&!saving){
            EndRename();
            ShowStatus("Имя профиля изменилось. Откройте переименование снова.");
        }
    }
    void SelectTab(){
        ClearCredentials();
        EndRename();
        current=tabs.SelectedTab==null?null:(DeskTab)tabs.SelectedTab.Tag;
        UpdateToolbar(true);
        if(current==null){ShowStatus("");return;}
        if(Present(current.Current)){
            ShowStatus(current.Current.Notice);
            RefreshCredentials();
        }else OpenTab(current);
    }
    void BeginRename(){
        if(current==null||saving)return;
        editing=current;
        editRevision=current.Profile.revision;
        nameInput.Text=current.Profile.name??"";
        renameRow.Visible=true;
        nameInput.Focus();
        nameInput.SelectAll();
    }
    void EndRename(){
        editing=null;
        renameRow.Visible=false;
        nameInput.Text="";
    }
    async void SaveRename(){
        if(editing==null||saving)return;
        var tab=editing;
        var name=nameInput.Text.Trim();
        if(name.Length==0){ShowStatus("Введите имя профиля.");return;}
        saving=true;
        rosterVersion++;
        renameSave.Enabled=false;
        try{
            var result=await broker.Send(new{action="rename",profile_id=tab.Profile.id,revision=editRevision,name=name});
            if(!IsLive(tab)||String.IsNullOrWhiteSpace(result.name))return;
            UpdateProfile(tab,new DeskProfile{
                id=tab.Profile.id,name=result.name,revision=result.revision,home=tab.Profile.home,character=tab.Profile.character
            });
            if(editing==tab)EndRename();
            if(tab==current)ShowStatus("Имя профиля сохранено.");
        }catch(DeskBrokerException e){
            if(IsLive(tab)&&tab==current)ShowStatus(e.Message);
        }catch(Exception){
            if(IsLive(tab)&&tab==current)ShowStatus("Не удалось сохранить имя профиля.");
        }finally{
            saving=false;
            rosterVersion++;
            if(!stopping){renameSave.Enabled=true;PollRoster();}
        }
    }
    void UpdateToolbar(bool forceAddress){
        var view=current==null?null:current.Current;
        bool ready=Present(view);
        var core=ready?view.View.CoreWebView2:null;
        back.Enabled=ready&&core.CanGoBack;
        forward.Enabled=ready&&core.CanGoForward;
        reload.Enabled=current!=null&&!current.Opening;
        home.Enabled=ready;
        address.Enabled=ready;
        rename.Enabled=current!=null;
        closePopup.Visible=current!=null&&current.Popup!=null;
        if(forceAddress||!address.Focused)address.Text=ready&&core.Source!="about:blank"?core.Source:"";
    }
    void GoHistory(bool next){
        var surface=current==null?null:current.Current;
        if(!Present(surface))return;
        var core=surface.View.CoreWebView2;
        if(next&&core.CanGoForward)core.GoForward();
        if(!next&&core.CanGoBack)core.GoBack();
    }
    void Reload(){
        if(current==null)return;
        if(Present(current.Current))current.Current.View.CoreWebView2.Reload();
        else OpenTab(current);
    }
    void NavigateHome(){
        if(current!=null&&Present(current.Current))NavigateHome(current,current.Current);
    }
    void NavigateHome(DeskTab tab,DeskSurface surface){
        var value=tab.Profile.home;
        if(String.IsNullOrWhiteSpace(value))value=DefaultHome;
        Uri uri;
        if(PageUri(value,out uri)){surface.View.CoreWebView2.Navigate(uri.AbsoluteUri);return;}
        surface.Notice="У профиля указан недоступный домашний адрес.";
        if(IsCurrent(tab,surface))ShowStatus(surface.Notice);
    }
    void NavigateAddress(){
        var surface=current==null?null:current.Current;
        if(!Present(surface))return;
        var value=address.Text.Trim();
        if(value.Length!=0&&!value.Contains("://"))value="https://"+value;
        Uri uri;
        if(!PageUri(value,out uri)){ShowStatus("Введите адрес с HTTPS или HTTP.");return;}
        surface.View.Focus();
        surface.View.CoreWebView2.Navigate(uri.AbsoluteUri);
    }
    async void OpenTab(DeskTab tab){
        if(!IsLive(tab)||tab.Opening||tab.Main!=null)return;
        tab.Opening=true;
        if(current==tab){ShowStatus("Открытие профиля…");UpdateToolbar(false);}
        WebView2 web=null;
        try{
            var route=await broker.Send(new{action="route",profile_id=tab.Profile.id});
            if(!IsLive(tab))return;
            var proxy=Regex.Match(route.proxy??"",@"\A(https?|socks5)://(?:[a-zA-Z0-9.-]+|\[[a-fA-F0-9.:]+\]):([0-9]{1,5})\z");
            int port;
            if(!proxy.Success||!Int32.TryParse(proxy.Groups[2].Value,out port)||port<1||port>65535)
                throw new DeskBrokerException("Проверьте прокси профиля.");
            var options=new CoreWebView2EnvironmentOptions{
                AdditionalBrowserArguments="--proxy-server="+route.proxy,
                AreBrowserExtensionsEnabled=false
            };
            tab.Environment=await CoreWebView2Environment.CreateAsync(null,Path.Combine(sessionRoot,tab.Profile.id),options);
            if(!IsLive(tab))return;
            web=AddView(tab.Page);
            await web.EnsureCoreWebView2Async(tab.Environment);
            if(!IsLive(tab))return;
            tab.Main=Watch(tab,web);
            web=null;
            tab.Main.View.Visible=true;
            tab.NextLimitCheck=DateTime.UtcNow.AddSeconds(12);
            NavigateHome(tab,tab.Main);
        }catch(DeskBrokerException e){
            if(IsLive(tab)&&tab==current)ShowStatus(e.Message);
        }catch(Exception){
            if(IsLive(tab)&&tab==current)ShowStatus("Профиль не открылся. Проверьте WebView2 и папку профиля.");
        }finally{
            if(web!=null)web.Dispose();
            tab.Opening=false;
            if(IsLive(tab)&&tab==current)UpdateToolbar(true);
        }
    }
    static WebView2 AddView(Control parent){
        var view=new WebView2{Dock=DockStyle.Fill,Visible=false};
        parent.Controls.Add(view);
        try{
            if(view.Handle==IntPtr.Zero)throw new InvalidOperationException();
            return view;
        }catch{view.Dispose();throw;}
    }
    DeskSurface Watch(DeskTab tab,WebView2 web){
        Desk.Restrict(web,ValidPage);
        var page=new DeskSurface{View=web};
        var core=web.CoreWebView2;
        core.NavigationStarting+=(s,e)=>{
            if(e.Cancel)return;
            page.Navigation=e.NavigationId;
            page.Loading=true;
            page.Ready=false;
            page.Notice=null;
            if(IsCurrent(tab,page)){ClearCredentials();ShowStatus(null);}
        };
        core.SourceChanged+=(s,e)=>{
            if(!IsCurrent(tab,page))return;
            ClearCredentials();
            UpdateToolbar(false);
            if(!page.Loading)RefreshCredentials();
        };
        core.NavigationCompleted+=(s,e)=>{
            if(e.NavigationId!=page.Navigation)return;
            page.Loading=false;
            page.Ready=e.IsSuccess;
            page.Notice=e.IsSuccess?null:"Страница не загрузилась. Проверьте адрес и прокси.";
            if(IsCurrent(tab,page)){
                UpdateToolbar(false);
                ShowStatus(page.Notice);
                RefreshCredentials();
            }
        };
        core.HistoryChanged+=(s,e)=>{if(IsCurrent(tab,page))UpdateToolbar(false);};
        core.ProcessFailed+=(s,e)=>{
            page.Ready=false;
            page.Notice="Ошибка WebView2. Обновите страницу.";
            if(IsCurrent(tab,page)){ClearCredentials();ShowStatus(page.Notice);}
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
        using(var deferral=args.GetDeferral()){
            WebView2 web=null;
            try{
                web=AddView(tab.Page);
                await web.EnsureCoreWebView2Async(tab.Environment);
                if(!IsLive(tab))return;
                var page=Watch(tab,web);
                args.NewWindow=web.CoreWebView2;
                tab.Popup=page;
                tab.Main.View.Visible=false;
                tab.Popup.View.Visible=true;
                tab.Popup.View.BringToFront();
                web=null;
                if(tab==current){ClearCredentials();UpdateToolbar(true);}
            }catch(Exception){
                if(IsLive(tab)&&tab==current)ShowStatus("Не удалось открыть новое окно.");
            }finally{
                if(web!=null)web.Dispose();
                tab.OpeningPopup=false;
            }
        }
    }
    void ClosePopup(DeskTab tab){
        if(!IsLive(tab)||tab.Popup==null)return;
        if(tab==current)ClearCredentials();
        var popup=tab.Popup;
        tab.Popup=null;
        popup.View.Dispose();
        tab.Main.View.Visible=true;
        if(tab==current){
            UpdateToolbar(true);
            ShowStatus(tab.Main.Notice);
            RefreshCredentials();
        }
    }
    void ClearCredentials(){
        credentialEpoch++;
        nextCredentialLookup=DateTime.MinValue;
        credentialBox.Visible=false;
        credentialChoice.Items.Clear();
    }
    void PlaceCredentials(){
        if(current==null||credentialBox.Parent!=current.Page)return;
        credentialBox.Location=new Point(Math.Max(8,current.Page.ClientSize.Width-credentialBox.Width-12),12);
        if(credentialBox.Visible)credentialBox.BringToFront();
    }
    void SizeCredentials(){
        credentialBox.Size=credentialCollapsed?new Size(169,37):new Size(366,79);
        credentialChoice.Visible=copyLogin.Visible=copyPassword.Visible=!credentialCollapsed;
        credentialToggle.SetBounds(credentialBox.Width-32,4,24,26);
        credentialToggle.Text=credentialCollapsed?"+":"−";
        credentialToggle.AccessibleName=credentialCollapsed?"Развернуть данные для входа":"Свернуть данные для входа";
        PlaceCredentials();
    }
    string CredentialSource(DeskSurface page){
        Uri uri;
        return Present(page)&&page.Ready&&!page.Loading&&PageUri(page.View.CoreWebView2.Source,out uri)&&
            uri.Scheme=="https"&&uri.IsDefaultPort?uri.AbsoluteUri:null;
    }
    bool SameCredentials(DeskTab tab,DeskSurface page,int epoch,string source){
        return IsCurrent(tab,page)&&credentialEpoch==epoch&&CredentialSource(page)==source;
    }
    async void RefreshCredentials(){
        var tab=current;
        var page=tab==null?null:tab.Current;
        var source=CredentialSource(page);
        int epoch=credentialEpoch;
        if(stopping||source==null||lookupEpoch==epoch||DateTime.UtcNow<nextCredentialLookup)return;
        lookupEpoch=epoch;
        nextCredentialLookup=DateTime.UtcNow.AddSeconds(5);
        try{
            var result=await broker.Send(new{
                action="credentials",profile_id=tab.Profile.id,url=new Uri(source).GetLeftPart(UriPartial.Path)
            });
            if(SameCredentials(tab,page,epoch,source))ShowCredentials(tab,result.entries??new DeskCredential[0]);
        }catch(Exception){
            if(SameCredentials(tab,page,epoch,source))ShowCredentials(tab,new DeskCredential[0]);
        }finally{if(lookupEpoch==epoch)lookupEpoch=-1;}
    }
    void ShowCredentials(DeskTab tab,DeskCredential[] entries){
        var old=credentialChoice.Items.Cast<DeskCredential>().ToArray();
        if(old.Length!=entries.Length||!old.Zip(entries,(a,b)=>a.id==b.id&&a.login==b.login&&a.site==b.site&&
            a.CanCopyPassword==b.CanCopyPassword).All(same=>same)){
            var previous=credentialChoice.SelectedItem as DeskCredential;
            credentialChoice.Items.Clear();
            credentialChoice.Items.AddRange(entries);
            if(entries.Length>0){
                int index=previous==null?-1:Array.FindIndex(entries,c=>c.id==previous.id);
                credentialChoice.SelectedIndex=Math.Max(0,index);
            }
        }
        if(entries.Length==0){credentialBox.Visible=false;return;}
        if(credentialBox.Parent!=tab.Page)tab.Page.Controls.Add(credentialBox);
        credentialBox.Visible=true;
        PlaceCredentials();
    }
    void UpdateCredentialButtons(){
        var entry=credentialChoice.SelectedItem as DeskCredential;
        copyLogin.Enabled=!copying&&entry!=null&&!String.IsNullOrEmpty(entry.login);
        copyPassword.Enabled=!copying&&entry!=null&&entry.CanCopyPassword;
    }
    async void CopyCredential(string field){
        var tab=current;
        var page=tab==null?null:tab.Current;
        var source=CredentialSource(page);
        var entry=credentialChoice.SelectedItem as DeskCredential;
        if(copying||source==null||entry==null||!credentialBox.Visible)return;
        int epoch=credentialEpoch;
        copying=true;
        UpdateCredentialButtons();
        try{
            var result=await broker.Send(new{
                action="credentials",profile_id=tab.Profile.id,url=new Uri(source).GetLeftPart(UriPartial.Path),
                id=entry.id,field=field
            });
            var selected=credentialChoice.SelectedItem as DeskCredential;
            if(!SameCredentials(tab,page,epoch,source)||!credentialBox.Visible||
               selected==null||selected.id!=entry.id||ActiveForm!=this||WindowState==FormWindowState.Minimized||
               String.IsNullOrEmpty(result.value))return;
            Clipboard.SetText(result.value,TextDataFormat.UnicodeText);
            ShowStatus(field=="login"?"Логин скопирован.":"Пароль скопирован.");
        }catch(DeskBrokerException e){
            if(SameCredentials(tab,page,epoch,source))ShowStatus(e.Message);
        }catch(Exception){
            if(SameCredentials(tab,page,epoch,source))ShowStatus("Не удалось скопировать данные.");
        }finally{
            copying=false;
            if(!stopping)UpdateCredentialButtons();
        }
    }
    static bool UsagePage(string url){return url==UsageUrl||url==UsageUrl+"/";}
    async void ProbeLimits(){
        var now=DateTime.UtcNow;
        if(stopping||checkingLimits||usageScript==null||now<nextLimitProbe)return;
        var tab=byId.Values.Where(t=>t.Main!=null&&t.NextLimitCheck<=now)
            .OrderBy(t=>t.NextLimitCheck).FirstOrDefault();
        if(tab==null)return;
        checkingLimits=true;
        WebView2 probe=null;
        bool saved=false;
        try{
            probe=AddView(tab.Page);
            var initialize=probe.EnsureCoreWebView2Async(tab.Environment);
            if(await Task.WhenAny(initialize,Task.Delay(8000))!=initialize||!IsLive(tab))return;
            await initialize;
            Desk.Restrict(probe,UsagePage);
            var core=probe.CoreWebView2;
            core.NewWindowRequested+=(s,e)=>e.Handled=true;
            core.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
            var loaded=new TaskCompletionSource<bool>();
            core.NavigationCompleted+=(s,e)=>loaded.TrySetResult(e.IsSuccess);
            core.Navigate(UsageUrl);
            if(await Task.WhenAny(loaded.Task,Task.Delay(12000))!=loaded.Task||
               !await loaded.Task||!IsLive(tab)||!UsagePage(core.Source))return;
            DeskAllowance reading=null;
            for(int attempt=0;attempt<8&&IsLive(tab)&&UsagePage(core.Source);attempt++){
                var extract=core.ExecuteScriptAsync(usageScript);
                if(await Task.WhenAny(extract,Task.Delay(3500))!=extract||!IsLive(tab)||!UsagePage(core.Source))return;
                var sample=Desk.Decode<DeskAllowance>(await extract);
                if(sample!=null&&sample.HasReading){
                    reading=sample;
                    if(reading.five.HasValue&&reading.week.HasValue)break;
                }
                await Task.Delay(900);
            }
            if(reading!=null&&IsLive(tab)&&UsagePage(core.Source)){
                await broker.Send(new{action="limits",profile_id=tab.Profile.id,reading.five,reading.week});
                saved=true;
            }
        }catch(Exception){}
        finally{
            if(probe!=null)probe.Dispose();
            tab.NextLimitCheck=DateTime.UtcNow.AddMinutes(saved?5:2);
            nextLimitProbe=DateTime.UtcNow.AddSeconds(6);
            checkingLimits=false;
        }
    }
}

static class Desk {
    public static bool Exiting;
    static readonly string AppDir=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,".."));
    static readonly string Root=Path.Combine(AppDir,"profiles","groups");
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
    public static void Restrict(WebView2 w) { Restrict(w,Https); }
    internal static void Restrict(WebView2 w,Predicate<string> allowed) {
        var core=w.CoreWebView2;
        core.Settings.AreHostObjectsAllowed=false;
        core.Settings.IsWebMessageEnabled=false;
        core.Settings.IsPasswordAutosaveEnabled=false;
        core.Settings.IsGeneralAutofillEnabled=false;
        core.NavigationStarting+=(s,e)=>{if(!allowed(e.Uri)&&e.Uri!="about:blank")e.Cancel=true;};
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
    [STAThread] static void Main(string[] args){
        var broker=DeskBroker.FromEnvironment();
        bool browser=args.Length==1&&args[0]=="--browser";
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        using(var mutex=new System.Threading.Mutex(true,@"Local\SwarmIt_WebView2_Groups_21",out first)) {
            if(!first){MessageBox.Show("Окно SWARM IT или группы уже открыты. Сначала закройте их.","SWARM IT");return;}
            if(browser){
                if(broker==null){MessageBox.Show("Откройте SWARM IT из менеджера профилей.","SWARM IT");return;}
                try{
                    using(var icon=new Icon(Path.Combine(AppDir,"ui","taskbar.ico")))
                    using(var window=new BrowserWindow(broker,Path.Combine(Root,"views"),
                        Path.Combine(AppDir,"extension","parse.js"))){
                        window.Icon=icon;
                        Application.Run(window);
                    }
                }catch(Exception){
                    MessageBox.Show("Не удалось открыть SWARM IT. Проверьте .NET Framework 4.8, WebView2 Runtime и файлы приложения.","SWARM IT");
                }
                return;
            }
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
