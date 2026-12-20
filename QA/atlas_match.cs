// Compile alongside SwarmDesk.cs. No WinForms windows, accounts or WebView2 runtime.
using System;
using System.Collections.Generic;
using System.Linq;

namespace SwarmIt {
static class AtlasChecks {
    const string First="2026-12-20T10:00:00.0000000Z", Later="2026-12-20T10:00:04.0000000Z";
    static readonly Entry Person=new Entry{id="p",character="Серёга 2",label="Тайлер",color="#2468ac",color_bg="#e8f0ff"};
    static readonly Seat Seat=new Seat{id="p",node=""};
    static readonly Pane Chat=new Pane{Id="p",Status="idle"};
    static readonly List<string> Messages=new List<string>();

    static void Check(bool ok,string why){
        if(!ok)throw new Exception(why);
    }
    static Job Card(string node,string name="Серёга 2",string status="В работе",bool waiting=false){
        return new Job{node=node,name=name,status=status,waiting=waiting};
    }
    static void Relay(object message){
        Messages.Add(Desk.Encode(message));
    }
    static void Expect(string match,Job[] jobs,Job selected=null,string time=First){
        Check(jobs==null||AtlasMatch.Complete(jobs),"invalid fixture");
        var utc=DateTime.Parse(time,null,System.Globalization.DateTimeStyles.RoundtripKind);
        var found=Chat.Observe(jobs,Seat,Person,utc,Relay);
        Check(found==selected&&Chat.Hint.match==match,"wrong match: "+Desk.Encode(Chat.Hint));
        Check(Chat.Hint.node==(selected==null?null:selected.node),"wrong node");
        Check(Chat.Hint.waiting==(selected==null?null:selected.waiting),"wrong waiting");
        Check(Chat.Job==(selected==null?"":selected.node+" · "+selected.status),"stale job");
        Check(Chat.Status=="idle","Atlas changed ChatGPT status");
    }
    // Optional integration pass. The browser supplies public dock snapshots on stdin.
    static void Bridge(){
        Console.InputEncoding=new System.Text.UTF8Encoding(false);
        Console.OutputEncoding=new System.Text.UTF8Encoding(false);
        var panes=Enumerable.Range(0,20).Select(i=>new Pane{Id=i.ToString(),Status="idle"}).ToArray();
        var people=panes.Select(p=>new Entry{id=p.Id,character=p.Id=="0"?"Гуслик 2":"Чат "+p.Id,
            color=Person.color,color_bg=Person.color_bg}).ToArray();
        var seats=panes.Select((p,i)=>new Seat{id=p.Id,group=i/10,started=i%10<3,place=i%10<3?i%10+1:0,
            open=i%10<3,node="",role="Test",service="ChatGPT"}).ToArray();
        var now=DateTime.UtcNow;
        string line;
        while((line=Console.ReadLine())!=null){
            if(line=="sync"||line=="move"){
                if(line=="move"){seats[0].group=1;seats[0].place=4;}
                var rows=panes.Select((p,k)=>p.Profile(seats[k],people[k],"logo.svg")).ToArray();
                for(int i=0;i<2;i++)Console.WriteLine(Desk.Encode(new{type="sync",group=i,version=0,
                    styles=new[]{"six","six"},custom=new string[0],profiles=rows}));
            }else{
                var jobs=Desk.DecodeAtlas(line);
                now=now.AddSeconds(4);
                for(int i=0;i<panes.Length;i++)
                    panes[i].Observe(jobs,seats[i],people[i],now,m=>Console.WriteLine(Desk.Encode(m)));
            }
        }
    }
    static void Main(string[] args){
        if(args.Contains("--bridge")){Bridge();return;}
        var a=Card("hz-m2");
        var b=Card("issue-352",status:"Ждёт вашего ответа",waiting:true);
        Check(!AtlasMatch.Complete(null)&&!AtlasMatch.Complete(new[]{a,a})&&
              !AtlasMatch.Complete(new[]{new Job{name="X",node="x",status="В работе"}}),"partial snapshot");
        Expect("unknown",null);
        Expect("none",new Job[0]);
        Check(Chat.Hint.seenAt==null,"invented sighting");
        Expect("many",new[]{a,b});
        int count=Messages.Count;
        Expect("many",new[]{b,a});
        Check(Messages.Count==count,"redraw on reorder");
        foreach(var pin in new[]{"M2","М2","hz-m2","HZ-M2"}){
            Seat.node=pin;
            Expect("one",new[]{b,a},a);
            Expect("one",new[]{a,b},a);
        }
        foreach(var invalid in new[]{"#350","issue 350","https://example.invalid/350",new string('x',73)}){
            // Clean normalizes saved seats before the matcher sees the pin.
            Seat.node=AtlasMatch.Node(invalid);
            Expect("unknown",new[]{a});
        }
        Seat.node="issue-350";
        Expect("none",new[]{a,b});
        Seat.node="pr-351";
        Expect("none",new[]{a,b});
        Seat.node="hz-m2";
        Expect("none",new[]{Card("hz-m2","Другой"),b});
        Seat.node="";
        Expect("none",new[]{Card("hz-m2",Person.label)});
        foreach(var spelling in new[]{"серёга 2","Серега 2","СЕРЁГА  2"}){
            var weak=Card("issue-350",spelling);
            Expect("unknown",new[]{weak});
            Expect("one",new[]{weak,a},a);
        }
        Expect("many",new[]{Card("issue-350","серёга 2"),Card("issue-351","Серега 2")});
        Expect("one",new[]{a},a);
        count=Messages.Count;
        Expect("one",new[]{a},a,Later);
        Check(Messages.Count==count&&Chat.Hint.seenAt==Later,"clock-only repaint or old timestamp");
        var next=Card("issue-350");
        Expect("one",new[]{next},next,Later);
        Check(Messages.Count==count+1,"same ChatGPT state hid a new job");
        next.status="Результат передан";
        Expect("one",new[]{next},next,Later);
        count=Messages.Count;
        next.waiting=true;
        Expect("one",new[]{next},next,Later);
        Check(Messages.Count==count+1,"waiting change was suppressed");
        var status=Desk.Decode<Dictionary<string,object>>(Messages.Last());
        Check((string)status["type"]=="status"&&(string)status["job"]==Chat.Job,"status envelope");
        foreach(int group in new[]{0,1}){
            Seat.group=group;
            var profile=Desk.Decode<Dictionary<string,object>>(Desk.Encode(Chat.Profile(Seat,Person,"logo.svg")));
            Check((int)profile["group"]==group&&(string)profile["state"]=="idle","group move");
            Check((string)profile["color"]==Person.color&&(string)profile["color_bg"]==Person.color_bg,
                  "profile colors lost on sync");
            Check(Desk.Encode(profile["atlasHint"])==Desk.Encode(status["atlasHint"]),"sync/status disagreement");
        }
        Expect("one",new[]{b},b,Later);
        Expect("unknown",null);
        Check(Chat.Hint.seenAt==Later,"lost last sighting on hide");
        Expect("one",new[]{next},next,Later);
        Expect("none",new Job[0]);
        Check(Chat.Hint.seenAt==Later,"disappearance reset last sighting");
        Expect("one",new[]{a},a,Later);
        count=Messages.Count;
        Expect("one",new[]{a},a,"2026-12-20T10:01:05.0000000Z");
        Check(Messages.Count==count+1&&Messages.Last().Contains("10:01:05.0000000Z"),"stale observation");
        Console.WriteLine("Atlas host OK, {0} status updates",Messages.Count);
    }
}
}
