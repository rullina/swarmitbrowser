from pathlib import Path
import os,sys
base=Path(__file__).resolve().parents[1]
os.chdir(base/'SwarmItBrowser')
sys.path.insert(0,str(base/'SwarmItBrowser'))
import json
import identity, characters, base64
root=base/'Preview'
script=Path('ui/ui.js').read_text(encoding='utf-8')
html=Path('ui/index.html').read_text(encoding='utf-8')
read=lambda f: Path('ui/'+f).read_text(encoding='utf-8')
dialog=html[html.index('<dialog id="layoutDialog"'):html.index('<!-- Floating Bulk Action Bar')]
profiles=[]
for i, (name,status,f,w,role) in enumerate([
    ('Атлас','generating',86,67,'Оркестратор'),('Вега','done',71,91,'Ревью кода'),
    ('Кварц','idle',63,54,'Интерфейс'),('Дельта','generating',32,68,'База данных'),
    ('Орбита','done',93,79,'Интеграции'),('Эхо','idle',19,85,'Тесты'),
    ('Неон','idle',84,62,'Документация'),('Такт','idle',41,38,'Вёрстка'),
    ('','idle',70,51,'Инфраструктура'),('','idle',42,99,'Исследования'),
    ('','idle',51,34,'Сборка'),('','idle',33,11,'Проверка данных'),
    ('','idle',55,90,'Система'),('','idle',22,74,'Производительность'),
    ('','idle',67,33,'Релиз'),('','idle',48,78,'Координатор')]):
    col=identity.PALETTE[i%len(identity.PALETTE)]
    name,mas=characters.CAST[i]
    profiles.append(dict(id=f'{i+1:032x}',number=i+1,name=name,role=role,running=True,color=col['hex'],color_bg=col['bg'],color_fg=col['fg'],badge=str(i+1)+name[0],character=name,mascot=mas,chat_status={'state':status},usage={'five':f,'week':w}))
head='''<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; img-src data:">
<title>SwarmIt · Сетки окон</title><style>'''+read('ui.css')+read('layouts.css')+'''
body {display:block;background:#f6f7f9;padding:0 12px 30px}
.demo-bar{max-width:1080px;display:flex;align-items:center;margin:auto;padding:22px 0;gap:10px;}
.demo-bar svg{width:44px;height:44px}
.demo-bar b{font-size:20px;letter-spacing:-.7px}
.demo-bar span{margin-left:auto;color:#57606b;font-size:13px;text-align:right}
#layoutDialog{position:static;width:100%;margin:auto;box-shadow:0 4px 18px #16181a05;max-height:none;max-width:1080px;border-color:#e1e4e9}
#layoutDialog [data-close],#applyLayout,#undoLayout,#bulkArrange,#tileNow,#layoutBtn,.tile-open {display:none!important}
#layoutMsg{color:#5d6267}
.demo-bar small{font-weight:550;color:#707884;font-size:14px;}
.layout-footer {position:static}
@media(max-width:620px){.demo-bar{padding:10px 0}.demo-bar span{font-size:11px}.demo-bar small{display:none}}
</style></head>
<body><div class="demo-bar">'''+read('logo.svg')[read('logo.svg').index('<svg'):]+'''<b>SwarmIt <small>Browser</small></b><span>Демо · изменения сохраняются до перезагрузки</span></div>
<button id="layoutBtn"></button><button id="tileNow"></button><button id="bulkArrange"></button>
'''+dialog
bootstrap=script[:script.index('const key = location.hash')]+script[script.index('const make ='):script.index('function flagSvg')]+read('status.js').split('// Style 2')[0]
js='''const state={profiles: '''+json.dumps(profiles,ensure_ascii=False)+'''};
const selectedIds = new Set();
const target = {desktop:'current',display:'screen-a'};
let plans = [6,4,16].map(n=>({id:'demo'+n, name:n===6?'Релиз 2.1':n===4?'Разбор задачи':'Все 16 персонажей', revision:1, targets:[target],
    cells:state.profiles.slice(0,n).map(p=>({uid:p.id,role:p.role,desk:0})),preset:n===6?'six':n===4?'four':'auto'}));
let counter = 0;
const message = text => {el('layoutMsg').textContent=text;};
async function request(action,data={}) {
  if(action==='layout_info')return {plans,available:false,undo:false,current:'a',
    displays:[{id:'screen-a',name:'Основной'},{id:'screen-b',name:'Монитор 2'}],
    desktops:[{id:'current',name:'Текущий стол'},{id:'a',name:'Стол 1'},{id:'b',name:'Стол 2'}]};
  if(action==='layout_save') {
    if(!data.plan.name.trim() || !data.plan.cells.length)throw Error('Введите название и добавьте профили.');
    const saved={...structuredClone(data.plan),id:data.id||('new'+(++counter)),revision:1};
    plans=[saved,...plans.filter(p=>p.id!==saved.id)];
    return {plans,id:saved.id};
  }
  if(action==='layout_delete'){plans=plans.filter(p=>p.id!==data.id);return {plans};}
  throw Error('Управление реальными окнами доступно в приложении Windows.');
}
'''
demo=read('layouts.js').replace('dialog.showModal();','dialog.show();').replace("selectedIds.size?'marked':info.plans[0]?.id", "selectedIds.size?'marked':info.plans[0]?.id")
demo=demo.replace("Предпросмотр. Размещение окон доступно в Windows.","Выберите роль для редактирования. В демо окна Windows не перемещаются.").replace("Выберите два разных стола или монитора. Если стол не виден, откройте на нём окно через Win+Tab и заново откройте сетки.","Перенос между столами — кнопкой со стрелками. Ячейки можно поменять местами.")
embedded={key:'data:image/png;base64,'+base64.b64encode((Path('ui/avatars')/('256px' if len(sizes)>1 else 'large')/(key+'.png')).read_bytes()).decode() for key,sizes in characters.FILES.items()}
(root/'SwarmIt-Grid-Demo.html').write_text(head+'<script>window.swarmEmbedded='+json.dumps(embedded)+';'+read('faces.js')+'\n'+bootstrap+js+demo+'\nlayoutEditor.open().then(()=>document.querySelector(".tile-role").focus());</script></body></html>',encoding='utf8')
