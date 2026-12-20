/* A place belongs to a chat until the operator explicitly releases or swaps it.
   Folding only changes open. The count, column and shortcut never depend on that flag. */
(() => {
  const seat = (team, position) => team.find(p => p.place === position);
  const available = team => [1,2,3,4,5,6].find(i => !seat(team,i)) || 0;
  function assign(team) {
    const seen=new Set();
    for(const p of team) {
      if(!Number.isInteger(p.place)||p.place<1||p.place>6||seen.has(p.place))p.place=0;
      if(p.place)seen.add(p.place);
    }
    for(const p of team)if(p.open&&!p.place){
      p.place=available(team);
      if(!p.place)p.open=false;
    }
  }
  function columns(team,style) {
    const n=Math.max(0,...team.map(p=>p.place||0));
    if(!n&&style!=='four'&&style!=='six'&&style!=='three')return [];
    const size=Math.max(n,({four:4,six:6,three:3})[style]||0);
    const focus=style==='focus'&&size>1;
    const count=focus?(size>4?3:2):
      style==='four'?2:style==='column'?(size<=3?1:2):
      style==='three'||style==='six'?3:size===4?2:Math.min(3,size);
    const groups=Array.from({length:count},()=>[]);
    for(let i=1;i<=size;i++){
      const c=focus?(i===1?0:1+(i-2)%(count-1)):(i-1)%count;
      groups[c].push(i);
    }
    return groups;
  }
  function move(p,team,next,position=0) {
    const place=position || available(team.filter(q=>q!==p));
    if(!place||place<1||place>6)return false;
    const old=p.group,other=seat(team,place);
    if(other&&other!==p){
      other.place=old===next?p.place:0;
      if(!other.place)other.open=false;
    }
    p.group=next;
    p.place=place;
    return true;
  }
  globalThis.SwarmSlots={assign,available,seat,columns,move};
})();
