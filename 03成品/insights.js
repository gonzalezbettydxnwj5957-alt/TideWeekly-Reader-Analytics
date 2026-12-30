'use strict';

function changeText(value,baseline) {
  const gap=value-baseline;
  if(!gap)return '与上期持平';
  const pct=baseline?format(Math.abs(gap)*100/baseline,3):'';
  return (gap>0?'增加 ':'减少 ')+format(Math.abs(gap))+' 人'+(pct?'（'+pct+'）':'');
}

function insight(){
  $('brief').hidden=!model;
  if(!model){
    for(const id of ['context','finding','explain','versus'])$(id).replaceChildren();
    return;
  }
  const {now,prev,days,comparable}=model;
  const [ ,uv,n]=now.values, [ ,oldUV,old]=prev.values;
  const launch=day('2026-11-17');
  const redesign=!sampleMode && !edited && start===launch;
  const title=redesign?'改版前后 · 各 '+days+' 天':'相邻周期 · 各 '+days+' 天';
  $('context').textContent=title+'　/　'+(source||'全部来源');
  const rows=$('versus');
  rows.replaceChildren();
  if(!comparable){
    $('finding').textContent='历史不足，暂时无法判断回访';
    $('explain').textContent='当前区间有 '+format(uv)+' 位独立访客，缺少完整的等长上期。';
    return;
  }
  $('finding').textContent=(redesign?'改版后，':'')+'回访读者'+
    (old==null?'共 '+format(n)+' 人':changeText(n,old));
  const note=old==null?'缺少更早一期，无法计算上期回访人数。':
    redesign?'尚不能归因于改版。':'回访按相邻两期的访客交集计算。';
  $('explain').textContent='独立访客'+changeText(uv,oldUV)+'。'+note;
  const max=Math.max(uv,oldUV,1);
  rows.innerHTML=`<div class="compareHead"><span>指标</span><span>人数对照</span>
    <span>${redesign?'改版前':'上期'}</span><span>${redesign?'改版后':'本期'}</span><span>净变化</span></div>`;
  for(const [name,before,after] of [['回访读者',old,n],['独立访客',oldUV,uv]]){
    const diff=before==null?null:after-before;
    const row=document.createElement('div');
    const sign=diff>0?'+':diff<0?'−':'';
    row.innerHTML=`<span>${name}</span>
      <span class="benchmark" aria-hidden="true"><i style="width:${100*after/max}%"></i>
      ${before==null?'':'<em style="left:'+100*before/max+'%"></em>'}</span>
      <span>${format(before)}</span><b>${format(after)}</b>
      <strong class="${diff>0?'up':diff<0?'down':''}">${diff==null?'—':sign+format(Math.abs(diff))}</strong>`;
    rows.append(row);
  }
}

function attribution(){
  const area=$('credits');
  area.replaceChildren();
  $('allocation').textContent='';
  $('rule').hidden=!model?.credit.now;
  if(!model?.credit.now){
    area.textContent=model?'对照期数据不足':'未选择日期';
    return;
  }
  const {now,prev}=model.credit;
  $('allocation').textContent='本期 '+format(now.first.size)+' 人';
  const max=Math.max(...now.counts,...(prev?.counts||[]),1);
  area.innerHTML='<div class="creditHead"><span>渠道</span><span>本期与上期</span><span>本期</span><span>上期</span><span>净变化</span></div>';
  channels.forEach((name,i)=>{
    const n=now.counts[i],old=prev?.counts[i],diff=n-old;
    const button=document.createElement('button');
    button.className='credit';
    button.dataset.channel=name;
    button.style.setProperty('--channel',palette[i]);
    button.title='查看全站回访中首次来自'+name+'的读者';
    button.disabled=!n&&!old;
    pressed(button,credited===name);
    const delta=old==null?'暂无对照':diff===0?'持平':(diff>0?'+':'−')+format(Math.abs(diff))+' 人';
    button.innerHTML=`<span class="creditName"><i></i>${name}</span>
      <span class="bars"><i style="width:${100*n/max}%"></i><i style="width:${100*(old||0)/max}%"></i></span>
      <span aria-label="本期"><b>${format(n)}</b></span><span aria-label="上期"><b>${format(old)}</b></span>
      <strong class="${diff<0?'down':diff>0?'up':''}">${delta}</strong>`;
    button.onclick=()=>{
      source='';
      metric=2;
      credited=name;
      current=n?'now':'prev';
      page=1;
      $('query').value='';
      render();
      $('details').scrollIntoView({block:'start'});
      $('release').focus({preventScroll:true});
    };
    area.append(button);
  });
  $('rule').textContent='每名回访读者只归入该期首次访问的渠道。'+
    (source?'上方按两期均来自「'+source+'」筛选，此处仍为全站。':'同一读者跨渠道访问不重复计数。');
}
