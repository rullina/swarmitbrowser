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
 ("Оркестратор","Разложи первый запуск по шагам.","Сначала откроем проект в Unity и проверим консоль. Затем — стартовая сцена и переход в комнату. Критерий готовности — чистый запуск без ручных исправлений.","Жду результат проверки сцены","generating","r-first"),
 ("Сборка","Какая версия нужна для проекта?","В плане указана Unity 6000.3.30f1. До открытия проекта я бы сверил версию редактора с ProjectVersion.txt и проверил список пакетов.","Два пункта для проверки","done","demo-f1"),
 ("Интерфейс","А если чатов шесть?","Для 2K беру сетку 3 × 2. Убираю вторую адресную строку и оставляю имя, статус и четыре короткие команды. Для чтения кода — разворот на весь экран.","Проверяю раскладку на двух мониторах","generating","room"),
 ("Ревью","Что ещё может сломаться?","Проверил три перехода. После переноса в другую группу нужно сохранить текущий черновик. При возврате из Атласа фокус должен остаться на выбранном чате.","Два пограничных случая","done","r-first"),
 ("Тесты","С чего начнёшь?","С чистого запуска. Затем проверю загрузку сцены и повторный вход. Результат отмечу после реального прогона на Windows.","Жду сборку","idle","hz-m0"),
 ("Архитектура","Где хранить роль?","В рабочей группе отдельно от логина. При переносе чата его роль и задача следуют за ним, а клавиша быстрого доступа определяется новым местом.","Сверяю границы модулей","generating","godot"),
 ("Звук","Как отмечать готовность?","Один негромкий сигнал на группу. Если готовы сразу три ответа, покажем общий счётчик.","","done","room"),
 ("Графика","Убери шум.","Оставляю один акцент на активной панели. Остальным достаточно нейтральной рамки.","","idle","room")]
order=[14,0,1,2,3,7,5,6,15,4,8,9,10,11,12,13]
data=[]
for i,num in enumerate(order):
    nick,label,face=characters.PORTRAITS[num]
    role,q,reply,hint,state,node=items[i%8]
    if i>=8:role=['Координатор','Прототип','Ревью','Звук','Релиз','Сборка','Сюжет','Данные'][i-8]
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
