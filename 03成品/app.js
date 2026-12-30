'use strict';
const $ = id=>document.getElementById(id);
const icon = (key,size=17)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const labels = ['浏览量','独立访客','回访读者','回访占比'];
const ink='#0E5A52';
const palette=[ink,'#3B5B75','#B87333','#766B8A'];
const short = d=>dateKey(d).slice(5).replace('-','/');
const format = (n,i)=>n==null?'—':i===3?n.toFixed(1)+'%':n.toLocaleString('en-US');
const pretty = (a,b)=>dateKey(a).replaceAll('-','/')+' – '+short(b);
const empty = s=>`<div class="empty">${s}</div>`;
const pressed = (el,value)=>el.setAttribute('aria-pressed',String(value));
const closeMenus=()=>document.querySelectorAll('details').forEach(d=>d.open=false);
let events, start, end, source='', metric=2, current='now', model, page=1, visible=[], timer;
let credited='', edited=false, sampleMode=false;
const perPage=8;
function notify(msg){
  $('notice').textContent=msg;
  $('notice').hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>$('notice').hidden=true,3600);
}
function selectDays(days){
  end=day(events[0][1].slice(0,10));
  start=end-days+1;
  resetList();
}
function loadDataset(tiny){
  closeMenus();
  $('notice').hidden=true;
  events=unique(tiny?sample:newsroom());
  sampleMode=tiny;edited=false;
  $('dataset').textContent=tiny?'去重样例':'改版观察';
  pressed($('tiny'),tiny);
  pressed($('demo'),!tiny);
  metric=tiny?0:2;
  source='';
  selectDays(tiny?1:14);
}
function resetList(){
  credited='';
  current='now';
  $('query').value='';
  page=1;
  render();
}
function delta(n,p,i){
  if(n==null||p==null||(!p&&i!==3)) return '<span>暂无可比数据</span>';
  const v=i===3?n-p:(n-p)*100/p;
  const str=Math.abs(v).toFixed(1)+(i===3?' 个百分点':'%');
  return `<b class="${v<0?'neg':''}">${v?icon(v<0?'ArrowDownRight':'ArrowUpRight',14):''}${str}</b><span>较上期</span>`;
}

function linePath(points){
  let path='';
  points.forEach((pt,i)=>{
    if(!pt) return;
    const [x,y]=pt, last=points[i-1];
    if(!last){path+=`M${x} ${y}`;return}
    const k=(x-last[0])*.4;
    path+=`C${last[0]+k} ${last[1]} ${x-k} ${y} ${x} ${y}`;
  });
  return path;
}
function fillShape(id,path,x1,x2,base,color){
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
    <stop stop-color="${color}" stop-opacity=".075"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>
    </linearGradient></defs><path d="${path}L${x2} ${base}H${x1}Z" fill="url(#${id})"/>`;
}
function spark(i){
  if(!model||model.days<2)return '';
  const vals=model.now.daily.map(d=>d[i]);
  if(vals.some(v=>v==null))return '';
  const lo=Math.min(...vals), hi=Math.max(...vals);
  const path=linePath(vals.map((v,j)=>[j*100/(vals.length-1),37-30*(v-lo)/(hi-lo||1)]));
  return `<svg id="s${i}" class="spark" aria-hidden="true" viewBox="0 0 100 42" preserveAspectRatio="none"><path d="${path}" stroke="currentColor" vector-effect="non-scaling-stroke" fill="none"/></svg>`;
}
function metrics(){
  $('metrics').innerHTML=labels.map((label,i)=>{
    const n=model?.now.values[i], p=model?.comparable?model.prev.values[i]:null;
    return `<button class="metric" aria-pressed="${i===metric}" title="${label} · 上期 ${format(p,i)}">
      <span class="label">${label}</span>
      <strong>${format(n,i)}</strong>
      <span class="delta">${model?delta(n,p,i):'未选择日期'}</span>${spark(i)}</button>`;
  }).join('');
  [...$('metrics').children].forEach((b,i)=>b.onclick=()=>{
    metric=i;
    [...$('metrics').children].forEach((btn,j)=>pressed(btn,i===j));
    credited='';current='now';page=1;$('query').value='';
    chart();table();
  });
}
function chart(){
  const box=$('chart'),color=ink;
  $('metricTitle').textContent=labels[metric]+'趋势';
  document.querySelector('.legend').style.setProperty('--line',color);
  box.onpointermove=box.onpointerdown=box.onpointerleave=box.onkeydown=box.onblur=null;
  box.removeAttribute('tabindex');
  if(!model || model.now.values[metric]==null){
    box.innerHTML=empty(!model?'请选择日期区间':'暂无可计算的数据');return;
  }
  const {now,prev,days,comparable}=model;
  const a=now.daily.map(d=>d[metric]), b=prev.daily.map(d=>comparable?d[metric]:null);
  const width=box.clientWidth, height=box.clientHeight;
  const left=metric===3?47:36, right=width-20, top=16, bottom=height-32;
  const max=Math.max(...a,...b,1);
  const tick=[1,2,3,4,5,8,10,15,20,25,30,35,40,50,75,100,150,200,250,500,1000,2000,5000,10000,25000].find(v=>v>=max/4);
  const X=j=>days===1?(left+right)/2:left+(right-left)*j/(days-1);
  const Y=v=>bottom-(bottom-top)*v/(tick*4);
  let svg=`<svg width="100%" height="100%" role="img" aria-label="${labels[metric]}按日对比">`;
  for(let j=0;j<=4;j++){
    const y=Y(j*tick);
    svg+=`<path d="M${left} ${y}H${right}" stroke="#E5E2DA" stroke-dasharray="${j?'2 4':'none'}"/><text x="${left-9}" y="${y+4}" text-anchor="end">${j*tick}${metric===3?'%':''}</text>`;
  }
  const ticks=Math.min(days,Math.max(2,Math.floor((right-left)/73)+1));
  for(let j=0;j<ticks;j++){
    const index=Math.round(j*(days-1)/Math.max(1,ticks-1));
    svg+=`<text x="${X(index)}" y="${height-6}" text-anchor="middle">${short(now.start+index)}</text>`;
  }
  for(const series of [b,a]){
    const main=series===a, stroke=main?color:'#A39F95';
    const pts=series.map((v,j)=>v==null?null:[X(j),Y(v)]);
    const path=linePath(pts);
    if(main && days>1 && pts.every(Boolean))svg+=fillShape('trend',path,left,right,bottom,color);
    svg+=`<path d="${path}" fill="none" stroke="${stroke}" stroke-width="${main?2:1.4}" stroke-dasharray="${main?'none':'5 5'}"/>`;
    pts.forEach((pt,j)=>{
      if(pt && (main&&j===days-1 || days===1 || !pts[j-1]&&!pts[j+1]))svg+=`<circle cx="${pt[0]}" cy="${pt[1]}" r="2.7" stroke="white" stroke-width=".8" fill="${stroke}"/>`;
    });
  }
  box.innerHTML=svg+'<g id="cursor"></g></svg><div hidden class="tip"></div>';
  const tip=box.querySelector('.tip');
  let index=-1;
  function inspect(j){
    index=Math.min(days-1,Math.max(0,j));
    const x=X(index);
    $('cursor').innerHTML=`<path d="M${x} ${top}V${bottom}" stroke="#87877E" stroke-dasharray="3 4"/>`+
      [a,b].map((series,i)=>series[index]==null?'':`<circle cx="${x}" cy="${Y(series[index])}" r="${i?4:5}" fill="${i?'#928E84':color}" stroke="white" stroke-width="2"/>`).join('');
    tip.textContent=short(now.start+index)+' 本期 '+format(a[index],metric);
    tip.append(document.createElement('br'),short(prev.start+index)+' 上期 '+format(b[index],metric));
    tip.hidden=false;
    tip.style.left=Math.max(0,x+tip.offsetWidth+10<width?x+10:x-tip.offsetWidth-10)+'px';
  }
  box.tabIndex=0;
  box.onpointerdown=box.onpointermove=e=>inspect(Math.round((days-1)*(e.clientX-box.getBoundingClientRect().left-left)/(right-left)));
  box.onkeydown=e=>{
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();inspect(index+(e.key==='ArrowLeft'?-1:1))}
    if(e.key==='Escape')box.onblur();
  };
  box.onblur=()=>{tip.hidden=true;$('cursor').innerHTML=''};
  box.onpointerleave=e=>{if(e.pointerType==='mouse')box.onblur()};
}
document.addEventListener('pointerdown',e=>{
  if(!$('chart').contains(e.target))$('chart').onblur?.();
});
function sources(){
  if(!model){$('sources').innerHTML=empty('未选择日期');return}
  const total=model.counts.reduce((a,b)=>a+b,0);
  let offset=0;
  const segments=model.counts.map((v,i)=>{
    if(!v)return '';
    const pct=v*100/total;
    const arc=`<circle data-src="${i}" fill="none" cx="60" cy="60" r="50" pathLength="100" stroke="${palette[i]}" stroke-width="15" opacity="${!source||source===channels[i]?1:.25}" stroke-dasharray="${pct===100?100:pct-Math.min(.72,pct/4)} 100" stroke-dashoffset="${-offset}"><title>${channels[i]} · ${v}</title></circle>`;
    offset+=pct;
    return arc;
  }).join('');
  $('sources').innerHTML=`<div class="ring"><svg viewBox="0 0 120 120" aria-label="各来源浏览量">${segments}</svg><div><b>${format(total)}</b>总浏览量</div></div>
  <div class="channels">${channels.map((s,i)=>`<button data-src="${i}" aria-pressed="${source===s}"><i style="--channel:${palette[i]}"></i><span>${s}</span><b>${format(model.counts[i])}</b><small>${total?format(model.counts[i]*100/total,3):'—'}</small><span class="micro" aria-hidden="true"><i style="width:${total?model.counts[i]*100/total:0}%;background:${palette[i]}"></i></span></button>`).join('')}</div>`;
  $('sources').querySelectorAll('[data-src]').forEach(el=>el.onclick=()=>{
    const selected=channels[el.dataset.src];
    source=source===selected?'':selected;
    resetList();
  });
}

function showHistory(id){
  const group=model[current];
  $('person').textContent='访客 '+id;
  $('proof').replaceChildren();
  for(const offset of [0,1]){
    const first=group.start-offset*model.days;
    const last=first+model.days-1;
    const title=document.createElement('h3');
    title.textContent=(offset?'对照区间':'所选区间')+' · '+pretty(first,last);
    $('proof').append(title);
    const rows=events.filter(r=>r[2]===id&&(!source||source===r[3])&&
      day(r[1].slice(0,10))>=first&&day(r[1].slice(0,10))<=last);
    if((offset&&!group.hasHistory)||!rows.length){
      const note=document.createElement('p');
      note.textContent=offset&&!group.hasHistory?'历史数据不足':'无访问记录';
      $('proof').append(note);
      continue;
    }
    const list=document.createElement('ul');
    $('proof').append(list);
    for(const [event,time,,channel,article] of rows){
      const line=document.createElement('li');
      const stamp=document.createElement('time');
      const tag=document.createElement('code');
      const origin=document.createElement('span');
      const work=document.createElement('cite');
      stamp.textContent=time;
      tag.textContent=event;
      origin.style.setProperty('--channel',palette[channels.indexOf(channel)]);
      origin.textContent=channel;
      work.textContent='《'+article+'》';
      line.append(stamp,tag,origin,work);
      list.append(line);
    }
  }
  $('history').showModal();
}
$('close').onclick=()=>$('history').close();
function table(){
  const group=model?.[current], query=$('query').value.trim().toLowerCase();
  const distinct=new Set();
  visible=[];
  if(group && group.values[metric]!=null && (current==='now'||model.comparable)){
    for(const row of group.rows){
      if(metric===2 && !group.returning(row)) continue;
      if(credited && model.credit[current]?.first.get(row[2])!==credited)continue;
      if(metric!==0 && distinct.has(row[2])) continue;
      distinct.add(row[2]);
      if(!query||[row[0],row[2]].some(s=>s.toLowerCase().includes(query)))visible.push(row);
    }
  }
  $('release').hidden=!credited;
  $('scope').textContent=credited?'首次来自'+credited+' · 最近访问':['全部浏览','每人最近一次','回访者最近一次','占比分母 · 每人一次'][metric];
  document.querySelectorAll('[data-period]').forEach(b=>{
    pressed(b,b.dataset.period===current);
    b.disabled=!model || (b.dataset.period==='prev'&&(!model.comparable || model.prev.values[metric]==null));
  });
  const count=Math.max(1,Math.ceil(visible.length/perPage));
  page=Math.max(1,Math.min(count,page));
  $('page').textContent=page+' / '+count;
  $('back').disabled=page===1;
  $('next').disabled=page===count;
  $('total').textContent='共 '+format(visible.length)+' 条';
  $('export').disabled=!visible.length;
  $('query').disabled=!model;
  $('query').placeholder=metric===0?'搜索访客或事件号':'访客或最近事件号';
  if(!visible.length){
    $('table').innerHTML=empty(!model?'请选择日期区间':query?'没有匹配的记录':'暂无明细');
    return;
  }
  const table=document.createElement('table');
  const originColumn=!source && metric>=2;
  table.innerHTML='<thead><tr><th>事件号</th><th>访问时间</th><th>访客编号</th><th>访问来源</th><th>文章</th><th>访客类型</th>'+(originColumn?'<th>回访归属</th>':'')+'</tr></thead>';
  const body=table.createTBody();
  for(const row of visible.slice(perPage*(page-1),perPage*page)){
    const tr=body.insertRow();
    for(const value of row)tr.insertCell().textContent=value;
    const visitor=document.createElement('button');
    visitor.className='visitor';
    visitor.title='查看两期访问记录';
    visitor.textContent=row[2];
    visitor.onclick=()=>showHistory(row[2]);
    tr.cells[2].replaceChildren(visitor);
    const badge=document.createElement('span');
    const back=group.returning(row);
    badge.textContent=!group.hasHistory?'未知':back?'回访':'非回访';
    if(back)badge.className='return';
    tr.insertCell().append(badge);
    if(originColumn)tr.insertCell().textContent=model.credit[current].first.get(row[2])||'—';
  }
  $('table').replaceChildren(table);
}
function render(){
  model=start==null?null:analyze(events,start,end,source);
  $('range').textContent=model?pretty(start,end):'选择日期';
  $('comparison').textContent=!model?'未选择日期':model.comparable?'对比上期：'+pretty(model.prev.start,start-1):'对比上期：历史数据不足';
  $('source').value=source;
  const lo=events.at(-1)[1].slice(0,10),hi=events[0][1].slice(0,10);
  for(const field of [$('start'),$('end')]){
    field.min=lo;field.max=hi;
    field.value=model?dateKey(field.id==='start'?start:end):'';
  }
  document.querySelectorAll('[data-days]').forEach(b=>{
    b.disabled=day(hi)-day(lo)+1<Number(b.dataset.days);
    pressed(b,!!model && model.days===Number(b.dataset.days)&&end===day(hi));
  });
  insight(); metrics(); chart(); sources(); attribution(); table();
}
$('demo').onclick=()=>loadDataset(false);
$('tiny').onclick=()=>loadDataset(true);
$('append').onclick=()=>{closeMenus();$('upload').click()};
$('upload').onchange=async e=>{
  const file=e.target.files[0];
  if(!file)return;
  e.target.value='';
  try{
    if(file.size>3000000)throw Error('文件过大，限 3 MB');
    const snapshot=events;
    const lines=parseUpload(await file.text());
    if(snapshot!==events)throw Error('数据集已切换，请重新导入');
    if(lines.length+events.length>50000)throw Error('合计最多 50,000 行');
    const merged=unique(events.concat(lines));
    const added=merged.length-events.length;
    events=merged;
    if(added){edited=true;$('dataset').textContent='追加数据'}
    resetList();
    notify(`新增 ${added} 条，忽略重复 ${lines.length-added} 条`);
  }catch(err){notify(err.message)}
};
$('export').onclick=()=>{
  const group=model[current];
  const csv=[reportFields,...visible.map(row=>[
    ...row, !group.hasHistory?'未知':group.returning(row)?'回访':'非回访',
    source?'':model.credit[current]?.first.get(row[2])||''
  ])].map(row=>row.join(',')).join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.download=[labels[metric],dateKey(group.start),dateKey(group.start+model.days-1),
    credited?'归属'+credited:source||'全部',$('query').value.trim()?'搜索结果':'明细'].join('_')+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1500);
};
document.querySelectorAll('[data-days]').forEach(b=>b.onclick=()=>selectDays(Number(b.dataset.days)));
channels.forEach(s=>$('source').add(new Option(s,s)));
$('source').onchange=e=>{source=e.target.value;resetList()};
$('dates').onsubmit=e=>{
  e.preventDefault();
  const a=day($('start').value), b=day($('end').value);
  if(a>b||b-a>=90){$('end').setCustomValidity('请选择 1 至 90 天，结束日期不能早于开始日期');$('end').reportValidity();return}
  start=a;end=b;closeMenus();resetList();
};
$('dates').oninput=()=>$('end').setCustomValidity('');
$('clear').onclick=()=>{start=end=null;closeMenus();resetList()};
$('query').oninput=()=>{page=1;table()};
$('back').onclick=()=>{page--;table()};
$('next').onclick=()=>{page++;table()};
$('release').onclick=()=>{credited='';page=1;$('query').value='';table();attribution()};
document.querySelectorAll('[data-period]').forEach(b=>b.onclick=()=>{
  current=b.dataset.period;page=1;$('query').value='';table();
});
document.addEventListener('click',e=>document.querySelectorAll('details').forEach(d=>{if(!d.contains(e.target))d.open=false}));
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus()});
$('calendar').querySelector('summary').onclick=()=>{
  if($('calendar').open)return;
  $('end').setCustomValidity('');
  $('start').value=model?dateKey(start):'';
  $('end').value=model?dateKey(end):'';
};
new ResizeObserver(chart).observe($('chart'));
loadDataset(false);
