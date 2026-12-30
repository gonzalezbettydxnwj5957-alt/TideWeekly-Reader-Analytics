'use strict';
const DAY = 86400000;
const dateKey = n => new Date(n * DAY).toISOString().slice(0,10);
const day = s => Date.parse(s+'T00:00:00Z') / DAY;
const channels = ['自然搜索','直接访问','社交媒体','外部链接'];
const fields = ['event_id','time','visitor_id','source','article'];
const reportFields=[...fields,'reader_type','first_return_channel'];
const sample = [
 ['P1','2026-11-29 08:01','A','自然搜索','早班渡轮'],
 ['P2','2026-11-29 12:15','B','直接访问','街角的面包房'],
 ['A1','2026-11-30 09:00','A','自然搜索','早班渡轮'],
 ['A2','2026-11-30 09:30','A','直接访问','街角的面包房'],
 ['B3','2026-11-30 14:20','B','直接访问','潮线以北'],
 ['C4','2026-11-30 18:45','C','社交媒体','潮线以北']
];

// A reproducible newsroom feed, with a larger pool of regulars on the last 14 days.
function newsroom() {
  const titles = ['早班渡轮','街角的面包房','潮线以北','岛上的旧书店','沿河骑行指南','当灯塔熄灯以后'];
  let seed = 2215;
  const rand = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296;
  const rows = [];
  for(let i=0;i<90;i++){
    const date = dateKey(day('2026-11-30') - 89 + i);
    const count = [153,186,174,208,189,151,170,181,189,217,188,210,170,195][i%14]
      + (i>=76 ? 34 : 0) + Math.floor(rand()*54);
    for(let j=0;j<count;j++){
      const m = Math.floor(rand()*1440), r = rand();
      const source = channels[r<.426?0:r<.704?1:r<.889?2:3];
      const regular = rand() < (i<76?.40:.54);
      const reader = (regular?1000:2000) + Math.floor(rand()*(regular?750:7700));
      const time = date+' '+String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
      rows.push(['E'+(10001+rows.length),time,'V'+reader,source,titles[Math.floor(rand()*titles.length)]]);
    }
  }
  return rows;
}
function unique(rows) {
  const byId = new Map();
  for(const row of rows){
    const [id,time,visitor,source,article] = row;
    const validId = s=>/^[A-Za-z0-9_]{1,32}$/.test(s);
    if(row.length!==5 || !validId(id) || !validId(visitor) || !channels.includes(source) ||
       !/^20\d\d-\d\d-\d\d ([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
       !Number.isFinite(day(time.slice(0,10))) || dateKey(day(time.slice(0,10)))!==time.slice(0,10) ||
       !/^[\u3400-\u9fffA-Za-z0-9_ ]{1,40}$/.test(article) || !article.trim()) throw Error('数据格式有误，未导入');
    if(byId.has(id) && byId.get(id).join(',')!==row.join(',')) throw Error('事件号 '+id+' 的内容冲突，未导入');
    byId.set(id,row);
  }
  return [...byId.values()].sort((a,b)=>b[1].localeCompare(a[1])||(a[0]<b[0]?1:-1));
}

// Keep field whitespace intact, including the last title in the file.
function parseUpload(text) {
  const [head,...rows]=text.replace(/^\uFEFF/,'').split(/\r?\n/);
  while(rows.at(-1)==='')rows.pop();
  const report=head===reportFields.join(',');
  if((!report&&head!==fields.join(','))||!rows.length) throw Error('请检查 CSV 表头或数据行');
  return rows.map(line=>{
    const cells=line.split(',');
    if(report && cells.length!==reportFields.length)throw Error('导出表列数有误，未导入');
    return report?cells.slice(0,fields.length):cells;
  });
}

// Rows are newest first; overwrite until the earliest visit remains.
function attribute(rows,before,complete){
  if(!complete)return null;
  const old=new Set(before.map(r=>r[2])), first=new Map();
  for(const r of rows)if(old.has(r[2]))first.set(r[2],r[3]);
  const counts=channels.map(()=>0);
  for(const channel of first.values())counts[channels.indexOf(channel)]++;
  return {first,counts};
}

function period(rows, before, start, days, hasHistory) {
  const old = new Set(before.map(r=>r[2]));
  const returning = r=>old.has(r[2]);
  function totals(group){
    const visitors = new Set(group.map(r=>r[2])).size;
    const count = new Set(group.filter(returning).map(r=>r[2])).size;
    return [group.length,visitors,hasHistory?count:null,hasHistory&&visitors?100*count/visitors:null];
  }
  const byDay = Array.from({length:days},()=>[]);
  for(const row of rows) byDay[day(row[1].slice(0,10))-start].push(row);
  return {rows,returning,hasHistory,values:totals(rows),daily:byDay.map(totals),start};
}

function analyze(events, start, end, source) {
  const days = end-start+1;
  const groups = [[],[],[]], site=[[],[],[]], counts = channels.map(()=>0);
  const firstDay = day(events.at(-1)[1].slice(0,10));
  for(const row of events){
    const interval = Math.floor((end-day(row[1].slice(0,10)))/days);
    if(interval<0||interval>2) continue;
    site[interval].push(row);
    if(interval===0) counts[channels.indexOf(row[3])]++;
    if(!source||source===row[3]) groups[interval].push(row);
  }
  return {counts,days,
    credit:{
      now:attribute(site[0],site[1],start-days>=firstDay),
      prev:attribute(site[1],site[2],start-2*days>=firstDay)
    },
    now:period(groups[0],groups[1],start,days,start-days>=firstDay),
    prev:period(groups[1],groups[2],start-days,days,start-2*days>=firstDay),
    comparable:start-days>=firstDay};
}
