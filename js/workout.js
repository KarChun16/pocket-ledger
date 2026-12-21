/* workout.js
   Exercise tracking, in the style of Apple Fitness (weekly ring), Strava (timer + activity list) and Hevy (history, records).
   Data lives in Records:
     mod "workout"  one session   {text: type id, val: minutes, date, time, extra: JSON {km, int (0 easy / 1 moderate / 2 hard), note}}
     mod "wkcfg"    {id: CFG_ID, extra: JSON {goal}}  weekly goal in minutes
   The running timer is only on this device (localStorage "pocketledger.wktimer"); when it is stopped the form opens with the time filled in. */
(function(){
var CFG_ID=393000000000000,TKEY="pocketledger.wktimer";
var TYPES=[
  {id:"run",name:"跑步",icon:"🏃"},{id:"walk",name:"步行",icon:"🚶"},{id:"gym",name:"健身",icon:"🏋️"},
  {id:"cycle",name:"骑车",icon:"🚴"},{id:"swim",name:"游泳",icon:"🏊"},{id:"badminton",name:"羽毛球",icon:"🏸"},
  {id:"football",name:"足球",icon:"⚽"},{id:"stretch",name:"拉伸",icon:"🧘"},{id:"other",name:"其他",icon:"➕"}
];
var QUICK=["run","gym","badminton","walk"];
var INTS=["轻松","适中","吃力"];
var RING=251.3;
var form={id:null,type:"run",int:1},limit=30,tickT=null;

function num(n){return Number(n).toLocaleString("en-MY",{maximumFractionDigits:1})}
function type(id){return TYPES.filter(function(t){return t.id===id})[0]||TYPES[TYPES.length-1]}
function addDays(date,n){var d=new Date(date+"T00:00:00");d.setDate(d.getDate()+n);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function monday(date){var d=new Date(date+"T00:00:00"),k=(d.getDay()+6)%7;return addDays(date,-k)}
function pad(n){return String(n).padStart(2,"0")}
function hm(min){min=Math.round(min);return min>=60?(min%60?tl("{0} 小时 {1} 分",Math.floor(min/60),min%60):tl("{0} 小时",min/60)):tl("{0} 分钟",min)}
function X(r){return PL.rec.data(r)}
function sessions(){return PL.rec.list("workout")}
function cfg(){var r=PL.rec.get(CFG_ID),x=r?X(r):{};return {goal:x.goal>0?x.goal:150}}
function saveGoal(g){var r=PL.rec.get(CFG_ID),x={goal:g};if(r)PL.rec.update(CFG_ID,{extra:x});else PL.rec.add({id:CFG_ID,mod:"wkcfg",text:"goal",extra:x})}
function sum(rows){var t=0;rows.forEach(function(r){t+=r.val});return t}
function km(rows){var t=0;rows.forEach(function(r){t+=Number(X(r).km)||0});return Math.round(t*10)/10}
function byDate(){var m={};sessions().forEach(function(r){(m[r.date]=m[r.date]||[]).push(r)});return m}
function streak(m){
  var t=today(),d=m[t]?t:addDays(t,-1),n=0;
  while(m[d]){n++;d=addDays(d,-1)}
  return n;
}
function stats(){
  var t=today(),m=byDate(),w0=monday(t),week=[],i;
  for(i=0;i<7;i++){var d=addDays(w0,i);week.push({date:d,min:sum(m[d]||[]),n:(m[d]||[]).length})}
  var wk=sessions().filter(function(r){return r.date>=w0&&r.date<=addDays(w0,6)}),ym=t.slice(0,7),mo=sessions().filter(function(r){return r.date.slice(0,7)===ym});
  return {week:week,weekMin:sum(wk),weekN:wk.length,streak:streak(m),moMin:sum(mo),moN:mo.length,moKm:km(mo),mo:mo,goal:cfg().goal,m:m};
}

/* ---- timer ---- */
function timer(){try{var x=JSON.parse(localStorage.getItem(TKEY)||"null");return x&&x.t0?x:null}catch(e){return null}}
function setTimer(x){try{if(x)localStorage.setItem(TKEY,JSON.stringify(x));else localStorage.removeItem(TKEY)}catch(e){}}
function clock(ms){var s=Math.max(0,Math.floor(ms/1000));return pad(Math.floor(s/3600))+":"+pad(Math.floor(s/60)%60)+":"+pad(s%60)}
function timerHtml(){
  var t=timer();if(!t)return "";
  var ty=type(t.type);
  return '<div class="wktimer"><span class="wkti">'+ty.icon+'</span><div class="wktx"><small>'+esc(tl("进行中"))+' · '+esc(tl(ty.name))+'</small><b data-wktick>'+clock(Date.now()-t.t0)+'</b></div><button class="btn small" data-wkstop>'+esc(tl("结束"))+'</button><button class="x" data-wkdrop aria-label="'+esc(tl("放弃"))+'">×</button></div>';
}
function tick(){
  var els=document.querySelectorAll("[data-wktick]"),t=timer();
  if(!els.length||!t)return;
  var s=clock(Date.now()-t.t0);Array.prototype.forEach.call(els,function(e){if(e.textContent!==s)e.textContent=s});
}
function ensureTick(){if(!tickT)tickT=setInterval(tick,1000)}

/* ---- pieces ---- */
function ring(st,size){
  var p=Math.min(1,st.weekMin/st.goal),done=st.weekMin>=st.goal;
  return '<div class="wkring" style="width:'+size+'px;height:'+size+'px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="trk" cx="50" cy="50" r="40"/><circle class="prg'+(done?" done":"")+'" cx="50" cy="50" r="40" stroke-dasharray="'+RING+'" stroke-dashoffset="'+(RING*(1-p))+'"/></svg><div class="wkrc"><b>'+num(st.weekMin)+'</b><small>/ '+num(st.goal)+'</small></div></div>';
}
var DAYS_ZH=["一","二","三","四","五","六","日"],DAYS_EN=["M","T","W","T","F","S","S"];
function weekStrip(st){
  var t=today();
  return '<div class="wkweek">'+st.week.map(function(d,i){
    return '<div class="wkd'+(d.min?" on":"")+(d.date===t?" now":"")+(d.date>t?" fut":"")+'"><small>'+(LANG==="en"?DAYS_EN[i]:DAYS_ZH[i])+'</small><i>'+(d.min?(d.min>=100?"✓":Math.round(d.min)):"")+'</i></div>';
  }).join("")+'</div>';
}
function statRow(st){
  return '<div class="wkstats"><div><small>'+esc(tl("本周次数"))+'</small><b>'+st.weekN+'</b></div><div><small>'+esc(tl("连续天数"))+'</small><b>'+st.streak+'</b></div><div><small>'+esc(tl("本月分钟"))+'</small><b>'+num(st.moMin)+'</b></div></div>';
}
function tilesHtml(){
  return '<div class="wkq">'+QUICK.map(function(id){var t=type(id);return '<button class="qtile" data-wkadd="'+id+'"><span class="qr"><span class="qi">'+t.icon+'</span></span><span class="qn">'+esc(tl(t.name))+'</span></button>'}).join("")+'<button class="qtile qother" data-wkadd="">'+esc(tl("＋ 记运动"))+'</button></div>';
}

/* ---- home card ---- */
function drawHome(el){
  var st=stats();
  var html='<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px"><h2 style="margin:0;font-size:13px;font-weight:600;color:var(--muted)">'+esc(tl("本周运动"))+'</h2><button class="lkbtn" id="wkAll" style="margin:0">'+esc(tl("全部 ›"))+'</button></div>'+
    timerHtml()+'<div class="wkhero">'+ring(st,92)+'<div class="wkside">'+statRow(st)+'</div></div>'+weekStrip(st)+tilesHtml();
  if(el._h!==html||!el.firstChild){var y=window.scrollY;el.innerHTML=html;el._h=html;if(window.scrollY!==y)window.scrollTo(0,y)}
}

/* ---- the page ---- */
function dayLabel(date){
  var t=today();if(date===t)return tl("今天");if(date===addDays(t,-1))return tl("昨天");
  var d=new Date(date+"T00:00:00");return tl("{0}月{1}日",d.getMonth()+1,d.getDate());
}
function recordsHtml(all){
  if(!all.length)return "";
  var best=all.slice().sort(function(a,b){return b.val-a.val})[0],far=all.slice().sort(function(a,b){return (Number(X(b).km)||0)-(Number(X(a).km)||0)})[0];
  var wk={};all.forEach(function(r){var k=monday(r.date);wk[k]=(wk[k]||0)+r.val});
  var bw=Object.keys(wk).sort(function(a,b){return wk[b]-wk[a]})[0];
  var h='<div class="stat wkrec"><div><small>'+esc(tl("最长一次"))+'</small><strong>'+esc(hm(best.val))+'</strong></div>';
  h+='<div><small>'+esc(tl("最远距离"))+'</small><strong>'+((Number(X(far).km)||0)>0?num(X(far).km)+' km':'—')+'</strong></div>';
  h+='<div><small>'+esc(tl("最多的一周"))+'</small><strong>'+esc(hm(wk[bw]))+'</strong></div></div>';
  return h;
}
function drawPage(){
  var el=$("wkPage");if(!el)return;
  var st=stats(),all=sessions(),h="";
  h+='<div class="card wkpagehero">'+timerHtml()+'<div class="wkhero big">'+ring(st,128)+'<div class="wkside"><small class="wkcap">'+esc(tl("本周分钟 / 目标"))+'</small>'+statRow(st)+'</div></div>'+weekStrip(st)+'</div>';
  h+='<div class="card">'+tilesHtml()+'</div>';
  /* last 7 days */
  var mx=1;st.week.forEach(function(d){if(d.min>mx)mx=d.min});
  h+='<div class="card"><h2>'+esc(tl("本周"))+'</h2><div class="wchart">'+st.week.map(function(d,i){
    return '<div class="wc"><small class="wv">'+(d.min?num(Math.round(d.min)):"")+'</small><div class="wb"><i style="height:'+(d.min/mx*100)+'%"></i></div><small>'+(LANG==="en"?DAYS_EN[i]:DAYS_ZH[i])+'</small></div>';
  }).join("")+'</div></div>';
  /* this month */
  h+='<div class="card"><h2>'+esc(tl("本月"))+'</h2><div class="stat"><div><small>'+esc(tl("次数"))+'</small><strong>'+st.moN+'</strong></div><div><small>'+esc(tl("总时长"))+'</small><strong>'+esc(hm(st.moMin))+'</strong></div><div><small>'+esc(tl("总距离"))+'</small><strong>'+num(st.moKm)+' km</strong></div></div>';
  var by={};st.mo.forEach(function(r){var b=by[r.text]=by[r.text]||{n:0,min:0};b.n++;b.min+=r.val});
  var ids=Object.keys(by).sort(function(a,b){return by[b].min-by[a].min}),top=ids.length?by[ids[0]].min:1;
  if(ids.length)h+='<div class="wkby">'+ids.map(function(id){var t=type(id),b=by[id];
    return '<div class="wkbr"><span>'+t.icon+' '+esc(tl(t.name))+'</span><div class="bar"><i style="width:'+Math.max(4,b.min/top*100)+'%"></i></div><small>'+esc(tl("{0} 次 · {1}",b.n,hm(b.min)))+'</small></div>';
  }).join("")+'</div>';
  h+='</div>';
  /* records */
  if(all.length)h+='<div class="card"><h2>'+esc(tl("个人纪录"))+'</h2>'+recordsHtml(all)+'</div>';
  /* history */
  var rows=all.slice().reverse(),shown=rows.slice(0,limit),lastD="";
  h+='<div class="card"><h2>'+esc(tl("历史"))+'</h2>';
  if(!rows.length)h+='<p class="msg">'+esc(tl("还没有运动记录。点上面的按钮记一次，或者开始计时。"))+'</p>';
  shown.forEach(function(r){
    var x=X(r),t=type(r.text),sub=[hm(r.val)];
    if(Number(x.km)>0)sub.push(num(x.km)+" km");
    if(x.int!==undefined&&x.int!==""&&INTS[x.int])sub.push(tl(INTS[x.int]));
    if(r.date!==lastD){lastD=r.date;h+='<h3 class="wkday">'+esc(dayLabel(r.date))+'</h3>'}
    h+='<button class="rowbtn" data-wkedit="'+r.id+'"><span class="rbt">'+t.icon+' '+esc(tl(t.name))+(r.time?' <small style="color:var(--muted)">'+esc(r.time)+'</small>':'')+'</span><span class="rbsub">'+esc(sub.join(" · "))+'</span><span class="rbc" aria-hidden="true">›</span></button>';
  });
  if(rows.length>shown.length)h+='<button class="btn ghost small" id="wkMore" style="margin-top:10px">'+esc(tl("显示更多"))+'</button>';
  h+='</div>';
  /* goal */
  h+='<div class="card"><h2>'+esc(tl("每周目标"))+'</h2><div class="row"><input type="number" inputmode="numeric" min="10" step="10" id="wkGoal" value="'+st.goal+'" style="flex:1" aria-label="'+esc(tl("每周目标（分钟）"))+'"><button class="btn small" id="wkGoalSave">'+esc(tl("保存"))+'</button></div><p class="msg">'+esc(tl("每周运动多少分钟，圆环按这个算。世界卫生组织建议成年人每周至少 150 分钟中等强度运动。"))+'</p></div>';
  if(el._h!==h||!el.firstChild){var y=window.scrollY;el.innerHTML=h;el._h=h;if(window.scrollY!==y)window.scrollTo(0,y)}
}

/* ---- the form (add, change, delete) ---- */
var FORM_HTML='<div class="card" id="wkForm"><div class="wktypes" id="wkTypes"></div>'+
  '<label for="wkMin">时长（分钟）</label><div class="wkdur"><button class="x" data-wkdm aria-label="−5">−</button><input type="number" inputmode="numeric" min="1" step="1" id="wkMin"><button class="x" data-wkdp aria-label="+5">+</button></div>'+
  '<div class="wkpre"><button class="lkbtn" data-wkpre="15">15</button><button class="lkbtn" data-wkpre="30">30</button><button class="lkbtn" data-wkpre="45">45</button><button class="lkbtn" data-wkpre="60">60</button><button class="lkbtn" data-wkpre="90">90</button></div>'+
  '<div class="grid" style="margin-top:12px"><div><label for="wkKm">距离 km（可不填）</label><input type="number" inputmode="decimal" step="any" min="0" id="wkKm"></div><div><label>强度</label><div class="seg" id="wkInt"></div></div>'+
  '<div class="full"><label for="wkNote">备注（可不填）</label><input type="text" id="wkNote" maxlength="120"></div></div>'+
  '<details class="more" style="margin-top:10px" id="wkWhen"><summary>改日期 / 时间</summary><div class="grid" style="margin-top:8px"><div><label for="wkDate">日期</label><input type="date" id="wkDate"></div><div><label for="wkTime">开始时间</label><input type="time" id="wkTime"></div></div></details>'+
  '<div class="row" style="margin-top:14px"><button class="btn grow" id="wkSave">保存</button><button class="btn ghost grow" id="wkStart">▶ 开始计时</button></div>'+
  '<button class="btn ghost" id="wkDel" hidden style="margin-top:10px;width:100%;color:var(--bad)">删除这次</button><div class="msg" id="wkMsg"></div></div>';

function nowHM(){var n=new Date();return pad(n.getHours())+":"+pad(n.getMinutes())}
function drawForm(){
  $("wkTypes").innerHTML=TYPES.map(function(t){return '<button data-wkt="'+t.id+'" aria-pressed="'+(t.id===form.type)+'"><span>'+t.icon+'</span><small>'+esc(tl(t.name))+'</small></button>'}).join("");
  $("wkInt").innerHTML=INTS.map(function(n,i){return '<button data-wki="'+i+'" aria-pressed="'+(i===form.int)+'">'+esc(tl(n))+'</button>'}).join("");
  $("wkStart").hidden=!!form.id;$("wkDel").hidden=!form.id;
  $("wkSave").textContent=tl(form.id?"保存修改":"保存");
  if(LANG==="en")trNode($("wkForm"));
}
function openForm(o){
  o=o||{};
  var r=o.id?PL.rec.get(o.id):null,x=r?X(r):{};
  form.id=r?r.id:null;form.type=r?r.text:(o.type||"run");form.int=r&&x.int!==undefined&&x.int!==""?Number(x.int):1;
  PL.popup("wkForm","记运动",FORM_HTML);
  PL.popTitle("wkForm",tl(r?"修改运动":"记运动"),"🏃");
  if(!$("wkForm").getAttribute("data-wired")){$("wkForm").setAttribute("data-wired","1");$("wkForm").addEventListener("click",formClick)}
  $("wkMin").value=r?r.val:(o.min||"");
  $("wkKm").value=r&&Number(x.km)>0?x.km:(o.km||"");
  $("wkNote").value=r?(x.note||""):"";
  $("wkDate").value=r?r.date:(o.date||today());
  $("wkTime").value=r?(r.time||""):(o.time||nowHM());
  $("wkWhen").open=!!r;$("wkMsg").textContent="";
  drawForm();openPop("wkForm");
}
function formClick(e){
  var b=e.target.closest&&e.target.closest("button");if(!b)return;
  var t=b.getAttribute("data-wkt"),i=b.getAttribute("data-wki"),p=b.getAttribute("data-wkpre");
  if(t){form.type=t;drawForm()}
  else if(i!==null){form.int=Number(i);drawForm()}
  else if(p)$("wkMin").value=p;
  else if(b.hasAttribute("data-wkdm"))$("wkMin").value=Math.max(0,(Number($("wkMin").value)||0)-5)||"";
  else if(b.hasAttribute("data-wkdp"))$("wkMin").value=(Number($("wkMin").value)||0)+5;
  else if(b.id==="wkSave")save();
  else if(b.id==="wkStart"){setTimer({type:form.type,t0:Date.now()});closeSheet("P_wkForm");PL.emit("data");toast(tl("开始计时"),tl(type(form.type).name))}
  else if(b.id==="wkDel"&&form.id){
    if(b.getAttribute("data-sure")){PL.rec.del(form.id);closeSheet("P_wkForm");toast(tl("已删除"),"")}
    else{b.setAttribute("data-sure","1");b.textContent=tl("再点一次确认删除");setTimeout(function(){b.removeAttribute("data-sure");b.textContent=tl("删除这次")},3000)}
  }
}
function save(){
  var min=Number($("wkMin").value),msg=$("wkMsg");
  if(!(min>0)){msg.textContent=tl("请填时长（分钟）");$("wkMin").focus();return}
  var kmv=Number($("wkKm").value),x={int:form.int};
  if(kmv>0)x.km=Math.round(kmv*100)/100;
  var note=$("wkNote").value.trim();if(note)x.note=note.slice(0,120);
  var date=$("wkDate").value||today(),time=$("wkTime").value||"";
  var o={mod:"workout",text:form.type,val:min,date:date,time:time,extra:x},r;
  if(form.id){r=PL.rec.update(form.id,o)}else r=PL.rec.add(o);
  if(!r){msg.textContent=tl("保存失败，请检查日期和时间");return}
  closeSheet("P_wkForm");
  var st=stats(),warn="";
  if(!form.id&&st.weekMin>=st.goal&&st.weekMin-min<st.goal)warn=tl("🎉 本周目标达成：{0} 分钟",num(st.goal));
  toast(tl(form.id?"已保存修改":"{0} +{1} 分钟",type(form.type).name,num(min)),tl("本周共 {0} 分钟",num(st.weekMin)),warn);
}
function stopTimer(){
  var t=timer();if(!t)return;
  var d=new Date(t.t0),min=Math.max(1,Math.round((Date.now()-t.t0)/60000));
  setTimer(null);PL.emit("data");
  openForm({type:t.type,min:min,date:d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()),time:pad(d.getHours())+":"+pad(d.getMinutes())});
}

/* ---- clicks on the home card and the page ---- */
function click(e){
  var b=e.target.closest&&e.target.closest("button");if(!b)return;
  if(b.hasAttribute("data-wkadd"))openForm({type:b.getAttribute("data-wkadd")||"run"});
  else if(b.hasAttribute("data-wkstop"))stopTimer();
  else if(b.hasAttribute("data-wkdrop")){setTimer(null);PL.emit("data")}
  else if(b.hasAttribute("data-wkedit"))openForm({id:+b.getAttribute("data-wkedit")});
  else if(b.id==="wkAll")tab("workout");
  else if(b.id==="wkMore"){limit+=30;$("wkPage")._h="";drawPage()}
  else if(b.id==="wkGoalSave"){var g=Number($("wkGoal").value);if(g>0){saveGoal(Math.round(g));toast(tl("已保存"),tl("每周目标 {0} 分钟",num(Math.round(g))))}}
}

PL.module({
  id:"workout",
  title:"运动",
  page:{group:"time",label:"运动",html:'<div id="wkPage"></div>'},
  show:function(){drawPage()},
  home:{id:"wkHome",html:"",render:drawHome,label:"运动"},
  init:function(){
    ensureTick();
    PL.on("data",function(){var pg=$("p-workout");if(pg&&!pg.hidden)drawPage()});
    $("wkHome").addEventListener("click",click);
    $("p-workout").addEventListener("click",click);
  },
  en:{
    exact:{"运动":"Workout","跑步":"Run","步行":"Walk","健身":"Gym","骑车":"Cycling","游泳":"Swim","羽毛球":"Badminton","足球":"Football","拉伸":"Stretching","其他":"Other",
      "轻松":"Easy","适中":"Moderate","吃力":"Hard","本周运动":"This week","全部 ›":"All ›","进行中":"In progress","结束":"Finish","放弃":"Discard","本周次数":"Sessions","连续天数":"Streak","本月分钟":"Month min",
      "＋ 记运动":"+ Log workout","记运动":"Log workout","修改运动":"Edit workout","时长（分钟）":"Duration (minutes)","距离 km（可不填）":"Distance km (optional)","强度":"Intensity","备注（可不填）":"Note (optional)",
      "改日期 / 时间":"Change date / time","日期":"Date","开始时间":"Start time","保存":"Save","保存修改":"Save changes","▶ 开始计时":"▶ Start timer","删除这次":"Delete this one","再点一次确认删除":"Tap again to delete","已删除":"Deleted",
      "请填时长（分钟）":"Enter the duration in minutes","保存失败，请检查日期和时间":"Could not save - check the date and time","开始计时":"Timer started","已保存修改":"Changes saved","已保存":"Saved",
      "本周分钟 / 目标":"Minutes this week / goal","本周":"This week","本月":"This month","次数":"Sessions","总时长":"Total time","总距离":"Distance","个人纪录":"Personal records","最长一次":"Longest","最远距离":"Farthest","最多的一周":"Best week",
      "历史":"History","还没有运动记录。点上面的按钮记一次，或者开始计时。":"No workouts yet. Tap a button above to log one, or start the timer.","显示更多":"Show more","每周目标":"Weekly goal","每周目标（分钟）":"Weekly goal (minutes)",
      "每周运动多少分钟，圆环按这个算。世界卫生组织建议成年人每周至少 150 分钟中等强度运动。":"Minutes of exercise per week - the ring follows this. The WHO suggests at least 150 minutes of moderate activity a week for adults.","今天":"Today","昨天":"Yesterday"},
    tpl:{"{0} 分钟":"{0} min","{0} 小时":"{0} h","{0} 小时 {1} 分":"{0} h {1} min","{0}月{1}日":"{0}/{1}","{0} 次 · {1}":"{0}× · {1}","{0} +{1} 分钟":"{0} +{1} min","本周共 {0} 分钟":"{0} min this week","🎉 本周目标达成：{0} 分钟":"🎉 Weekly goal reached: {0} min","每周目标 {0} 分钟":"Weekly goal {0} min"}
  }
});
PL.workout={stats:stats,sessions:sessions,timer:timer};
})();
