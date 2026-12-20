const assert=require('node:assert/strict');
const {readAllowance}=require('./extension/parse.js');
const cases=[
 ['5 hour usage limit\n78% left\nResets 3:12 PM\nWeekly usage limit\n12% left',78,12],
 ['Лимит на 5 часов\nОсталось 10%\nНедельный лимит\n49% осталось',10,49],
 ['Лимит использования за 5 часов\nОсталось 34 %\nНедельный лимит\nОсталось 75 %',34,75],
 ['5h limit 33% used\nWeekly limit 88% remaining',67,88],
 ['5 ч\n50% осталось\nНеделя\n99% осталось',50,99],
 ['5-hour limit\n50% remaining\nWeekly limit\n100% left',50,100],
 ['5-hour limit\n0% remaining\nWeekly limit\n100% used',0,0],
 ['Лимит на 5 ч\nИзрасходовано 88%\nЛимит на неделю\nИспользовано 32%',12,68],
 ['Weekly usage limit\n7% left\nResets tomorrow',null,7],
 ['Current weekly limit\n6.5% used',null,94],
 ['5h limit\n40%\nWeekly limit\n95%',null,null],
 ['Weekly limit\n40% left\nWeekly code review limit\n95% left',null,40],
 ['Weekly limit\n40% left\nWeekly limit\n95% left',null,null],
 ['Credit balance: 87% left\nOther limit\n40% used',null,null],
 ['Weekly limit\n101% left',null,null],
 ['5h\n50% used 50% remaining',null,null],
 ['5\u202fh limit\r\n7,5 % used',93,null],
 ['5-hour limit\nBalance\n50% left',null,null],
 ['Week\u200bly allowance\n33% consumed',null,67],
 ['Недельный лимит\nОсталось 2,5 %',null,3],
 ['5h\n-10% left',null,null],
 ['Weekly limit\n10% used\nCredits\n30% left',null,90],
 [null,null,null],
 ['Sign in to ChatGPT',null,null]
];
for(const [text,five,week] of cases)assert.deepEqual(readAllowance(text),{five,week},text);
console.log('Parsed '+cases.length+' synthetic usage panels successfully.');
const {webQuotaText}=require('./extension/parse.js');
assert.deepEqual(webQuotaText('5h limit 12.5% used\nWeekly limit 0% left'),{
  short:{remaining:87.5,durationSeconds:18000},week:{remaining:0,durationSeconds:604800}});
assert.deepEqual(webQuotaText('3 часа · осталось 0,25 %\nСброс через 15 минут',1000000),
  {short:{remaining:0.25,durationSeconds:10800,resetAt:1900}});
assert.equal(webQuotaText('Недельный лимит\nОсталось 21 %').week.remaining,21);
assert.deepEqual(webQuotaText('Codex\n5 hours 88% left'),{});
assert.deepEqual(webQuotaText('Weekly 77%'),{});
assert.deepEqual(webQuotaText('5h 77% remaining\n5h 20% remaining'),{});
assert.equal(webQuotaText('Semanal 45% restante').week.remaining,45);
assert.equal(webQuotaText('5 heures 9％ disponible').short.remaining,9);
