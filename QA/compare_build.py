from pathlib import Path
import os,sys
base=Path(__file__).resolve().parents[1]
os.chdir(base/'SwarmItBrowser')
sys.path.insert(0,str(base/'SwarmItBrowser'))
import base64,json,characters,identity
d=Path("desk")
url=lambda f:"data:image/png;base64,"+base64.b64encode(f.read_bytes()).decode()
out=base/'Preview'/'SwarmIt-Prototype.html'
items=[
 ("Orchestrator","Walk me through the first launch.","Open the Unity project and check the console. Then test the startup scene and the transition into the room. We need a clean launch without manual fixes.","Waiting for the scene check","generating","r-first"),
 ("Build","Which version does the project need?","The plan specifies Unity 6000.3.30f1. Before opening the project, I’d compare the editor version with ProjectVersion.txt and check the package list.","Two things to check","done","demo-f1"),
 ("Interface","What if we have six chats?","For 2K I’ll use a 3 × 2 grid, drop the second address bar and keep the name, status and four short commands. Go full screen to read code.","Checking the layout on two monitors","generating","room"),
 ("Review","What else could break?","I checked three transitions. Moving a chat to another group must preserve the draft. Returning from Atlas should keep focus on the selected chat.","Two edge cases","done","r-first"),
 ("Testing","Where will you start?","A clean launch. Then I’ll check scene loading and sign in again. I’ll record the result only after a real Windows run.","Waiting for the build","idle","hz-m0"),
 ("Architecture","Where should we store the role?","Keep it in the workgroup, separate from sign-in. The role and task follow the chat when it moves. The new slot sets the shortcut.","Checking module boundaries","generating","godot"),
 ("Audio","How do we signal a new reply?","One soft chime per group. If three replies arrive at once, show a combined count.","","done","room"),
 ("Graphics","Clear the clutter.","I’ll give the active panel one accent and keep the other borders neutral.","","idle","room")]
order=[14,0,1,2,3,7,5,6,15,4,8,9,10,11,12,13]
data=[]
for i,num in enumerate(order):
    nick,label,face=characters.PORTRAITS[num]
    role,q,reply,hint,state,node=items[i%8]
    if i>=8:role=['Coordinator','Prototype','Review','Audio','Release','Build','Story','Data'][i-8]
    color=identity.character_color(nick)
    data.append(dict(color=color['hex'],color_bg=color['bg'],id='chat-'+str(num),character=nick,name=label,photo=url(Path("ui/avatars")/('64px' if num<14 else 'large')/(face+'.png')),group=int(i>=8),role=role,open=(i<6 or 8<=i<11),started=i not in (7,14,15),service='ChatGPT',node=node,state=state,question=q,answer=reply,hint=hint))
h=(d/'desk.html').read_text(encoding='utf-8')
h=h.replace('<link rel="stylesheet" href="desk.css">','<style>'+(d/'desk.css').read_text(encoding='utf-8')+'</style>')
h=h.replace('src="logo.svg"', 'src="data:image/svg+xml;base64,'+base64.b64encode(Path('ui/logo.svg').read_bytes()).decode()+'"')
h=h.replace('<script src="prompts.js"></script>', '<script>window.SWARM_DEMO='+json.dumps(data,ensure_ascii=False)+';\n'+(d/'prompts.js').read_text(encoding='utf-8')+'</script>')
h=h.replace('<script src="slots.js"></script>','<script>'+(d/'slots.js').read_text(encoding='utf-8')+'</script>')
h=h.replace('<script src="desk.js"></script>','<script>'+(d/'desk.js').read_text(encoding='utf-8')+'</script>')
h=h.replace("script-src 'self'","script-src 'unsafe-inline'")
out.write_text(h, encoding='utf-8')
comparison=(base/'QA'/'layout_demo.js').read_text(encoding='utf-8')
out.with_name('SwarmIt-Layout.html').write_text(
    h.replace('</body>', '<script>'+comparison+'</script></body>'), encoding='utf-8')
