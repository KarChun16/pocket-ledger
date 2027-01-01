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
  {id:"football",name:"足球",icon:"⚽"},{id:"stretch",name:"拉伸",icon:"🧘"},{id:"lift",name:"力量训练",icon:"💪"},{id:"other",name:"其他",icon:"➕"}
];
var QUICK=["lift","run","gym","badminton","walk"];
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


/* ================= the week plan =================
   mod "plancfg"  {id: PLAN_ID, extra {d:["L","C","L","C","L","C","R"] (Monday..Sunday: L strength, C cardio, R rest), a: cardio minutes from, b: to}} */
var PLAN_ID=396000000000000;
var DEF_PLAN={d:["L","C","L","C","L","C","R"],a:30,b:40};
function plan(){
  var r=PL.rec.get(PLAN_ID),x=r?X(r):{},d=Array.isArray(x.d)&&x.d.length===7?x.d:DEF_PLAN.d;
  return {d:d.map(function(k){return k==="L"||k==="C"?k:"R"}),a:x.a>0?x.a:DEF_PLAN.a,b:x.b>0?x.b:DEF_PLAN.b};
}
function savePlan(pl){
  var r=PL.rec.get(PLAN_ID),x={d:pl.d,a:pl.a,b:pl.b};
  if(r)PL.rec.update(PLAN_ID,{extra:x});else PL.rec.add({id:PLAN_ID,mod:"plancfg",text:"plan",extra:x});
}
function dow(date){return (new Date(date+"T00:00:00").getDay()+6)%7}          /* Monday = 0 */
function kindOn(date,pl){return (pl||plan()).d[dow(date)]}
function doneOn(date,kind,m){
  var rows=(m||byDate())[date]||[];
  if(kind==="L")return rows.some(function(r){return r.text==="lift"});
  if(kind==="C")return rows.some(function(r){return r.text!=="lift"&&r.val>0});
  return false;
}
function planName(kind,pl){return kind==="L"?tl("力量训练"):kind==="C"?tl("有氧 {0}–{1} 分钟",pl.a,pl.b):tl("休息")}
function planIcon(kind){return kind==="L"?"💪":kind==="C"?"🏃":"😴"}
/* today: what the plan says, and whether it is done */
function todayHtml(m){
  var pl=plan(),t=today(),k=kindOn(t,pl),done=doneOn(t,k,m),name=planName(k,pl);
  if(k==="L"){
    var rows=(m[t]||[]).filter(function(r){return r.text==="lift"}),rt=rows.length?X(rows[rows.length-1]).t:nextT();
    if(rt)name+=" · "+tl("{0} 套",rt);
  }
  return '<div class="wkplan'+(done?" done":"")+(k==="R"?" rest":"")+'"><span class="wkpi">'+PL.icon(done?"✅":planIcon(k))+'</span><div class="wkpt"><small>'+esc(tl("今天的计划"))+'</small><b>'+esc(name)+'</b></div>'+
    (k==="R"?'':done?'<span class="wkok">'+esc(tl("已完成"))+'</span>':'<button class="btn small" data-wkplan="'+k+'">'+esc(tl("开始"))+'</button>')+'</div>';
}
function planCard(m){
  var pl=plan(),t=today(),w0=monday(t);
  return '<div class="card"><h2>'+esc(tl("一周计划"))+'</h2><div id="wkPlanRows">'+pl.d.map(function(k,i){
    var date=addDays(w0,i),done=doneOn(date,k,m),st=k==="R"?"":done?'<span class="wkok">✓</span>':date<t?'<span class="wkmiss">'+esc(tl("没练"))+'</span>':date===t?'<span class="wknow">'+esc(tl("今天"))+'</span>':'';
    return '<div class="wkprow"><b>'+(LANG==="en"?["Mon","Tue","Wed","Thu","Fri","Sat","Sun"][i]:"周"+DAYS_ZH[i])+'</b><div class="seg" data-wkpd="'+i+'">'+[["L","力量"],["C","有氧"],["R","休息"]].map(function(o){return '<button data-wkpk="'+o[0]+'" aria-pressed="'+(k===o[0])+'">'+esc(tl(o[1]))+'</button>'}).join("")+'</div><span class="wkps">'+st+'</span></div>';
  }).join("")+'</div><div class="grid" style="margin-top:12px"><div><label for="wkCa">'+esc(tl("有氧：最少（分钟）"))+'</label><input type="number" inputmode="numeric" min="5" id="wkCa" value="'+pl.a+'"></div><div><label for="wkCb">'+esc(tl("有氧：最多（分钟）"))+'</label><input type="number" inputmode="numeric" min="5" id="wkCb" value="'+pl.b+'"></div></div>'+
    '<p class="msg">'+esc(tl("力量日会按上一次做的是哪一套自动轮流 A / B。过了当天没做的会标灰色「没练」，没有关系，下次接着做就好。"))+'</p></div>';
}

/* ---- timer ---- */
function timer(){try{var x=JSON.parse(localStorage.getItem(TKEY)||"null");return x&&x.t0?x:null}catch(e){return null}}
function setTimer(x){try{if(x)localStorage.setItem(TKEY,JSON.stringify(x));else localStorage.removeItem(TKEY)}catch(e){}}
function clock(ms){var s=Math.max(0,Math.floor(ms/1000));return pad(Math.floor(s/3600))+":"+pad(Math.floor(s/60)%60)+":"+pad(s%60)}
function timerHtml(){
  var t=timer();if(!t)return "";
  var ty=type(t.type);
  return '<div class="wktimer"><span class="wkti">'+PL.icon(ty.icon)+'</span><div class="wktx"><small>'+esc(tl("进行中"))+' · '+esc(tl(ty.name))+'</small><b data-wktick>'+clock(Date.now()-t.t0)+'</b></div><button class="btn small" data-wkstop>'+esc(tl("结束"))+'</button><button class="x" data-wkdrop aria-label="'+esc(tl("放弃"))+'">×</button></div>';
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
  var t=today(),pl=plan();
  return '<div class="wkweek">'+st.week.map(function(d,i){
    var k=pl.d[i],miss=!d.min&&k!=="R"&&d.date<t&&!doneOn(d.date,k,st.m);
    return '<div class="wkd'+(d.min?" on":"")+(d.date===t?" now":"")+(d.date>t?" fut":"")+(miss?" miss":"")+(k==="R"&&!d.min?" restd":"")+'"><small>'+(LANG==="en"?DAYS_EN[i]:DAYS_ZH[i])+'</small><i>'+(d.min?(d.min>=100?"✓":Math.round(d.min)):miss?esc(tl("没练")):"")+'</i></div>';
  }).join("")+'</div>';
}
function statRow(st){
  return '<div class="wkstats"><div><small>'+esc(tl("本周次数"))+'</small><b>'+st.weekN+'</b></div><div><small>'+esc(tl("连续天数"))+'</small><b>'+st.streak+'</b></div><div><small>'+esc(tl("本月分钟"))+'</small><b>'+num(st.moMin)+'</b></div></div>';
}
function tilesHtml(){
  return '<div class="wkq">'+QUICK.map(function(id){var t=type(id);return '<button class="qtile" data-wkadd="'+id+'"><span class="qr"><span class="qi">'+PL.icon(t.icon)+'</span></span><span class="qn">'+esc(tl(t.name))+'</span></button>'}).join("")+'<button class="qtile qother" data-wkadd="">'+esc(tl("＋ 记运动"))+'</button></div>';
}

/* ---- home card ---- */
function drawHome(el){
  var st=stats();
  var html='<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px"><h2 style="margin:0;font-size:13px;font-weight:600;color:var(--muted)">'+esc(tl("本周运动"))+'</h2><button class="lkbtn" id="wkAll" style="margin:0">'+esc(tl("全部 ›"))+'</button></div>'+
    timerHtml()+todayHtml(st.m)+'<div class="wkhero">'+ring(st,92)+'<div class="wkside">'+statRow(st)+'</div></div>'+weekStrip(st)+tilesHtml();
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
  var ae=document.activeElement;                                      /* never redraw under a field that is being typed in: wait until the focus leaves the fields */
  if(ae&&ae.tagName==="INPUT"&&el.contains(ae)){el._pend=1;return}
  el._pend=0;
  var st=stats(),all=sessions(),h="";
  h+='<div class="card wkpagehero">'+timerHtml()+todayHtml(st.m)+'<div class="wkhero big">'+ring(st,128)+'<div class="wkside"><small class="wkcap">'+esc(tl("本周分钟 / 目标"))+'</small>'+statRow(st)+'</div></div>'+weekStrip(st)+'</div>';
  h+='<div class="card">'+tilesHtml()+'</div>';
  /* last 7 days */
  var mx=1;st.week.forEach(function(d){if(d.min>mx)mx=d.min});
  h+='<div class="card"><h2>'+esc(tl("本周"))+'</h2><div class="wchart">'+st.week.map(function(d,i){
    return '<div class="wc'+(d.date===today()?" now":"")+'"><small class="wv">'+(d.min?num(Math.round(d.min)):"")+'</small><div class="wb"><i style="height:'+(d.min/mx*100)+'%"></i></div><small>'+(LANG==="en"?DAYS_EN[i]:DAYS_ZH[i])+'</small></div>';
  }).join("")+'</div></div>';
  /* this month */
  h+='<div class="card"><h2>'+esc(tl("本月"))+'</h2><div class="stat"><div><small>'+esc(tl("次数"))+'</small><strong>'+st.moN+'</strong></div><div><small>'+esc(tl("总时长"))+'</small><strong>'+esc(hm(st.moMin))+'</strong></div><div><small>'+esc(tl("总距离"))+'</small><strong>'+num(st.moKm)+' km</strong></div></div>';
  var by={};st.mo.forEach(function(r){var b=by[r.text]=by[r.text]||{n:0,min:0};b.n++;b.min+=r.val});
  var ids=Object.keys(by).sort(function(a,b){return by[b].min-by[a].min}),top=ids.length?by[ids[0]].min:1;
  if(ids.length)h+='<div class="wkby">'+ids.map(function(id){var t=type(id),b=by[id];
    return '<div class="wkbr"><span>'+PL.icon(t.icon)+' '+esc(tl(t.name))+'</span><div class="bar"><i style="width:'+Math.max(4,b.min/top*100)+'%"></i></div><small>'+esc(tl("{0} 次 · {1}",b.n,hm(b.min)))+'</small></div>';
  }).join("")+'</div>';
  h+='</div>';
  /* records */
  if(all.length)h+='<div class="card"><h2>'+esc(tl("个人纪录"))+'</h2>'+recordsHtml(all)+'</div>';
  h+=planCard(st.m);
  h+=liftSection();
  /* history */
  var rows=all.slice().reverse(),shown=rows.slice(0,limit),lastD="";
  h+='<div class="card"><h2>'+esc(tl("历史"))+'</h2>';
  if(!rows.length)h+='<p class="msg">'+esc(tl("还没有运动记录。点上面的按钮记一次，或者开始计时。"))+'</p>';
  shown.forEach(function(r){
    var x=X(r),t=type(r.text),sub=[hm(r.val)];
    if(Number(x.km)>0)sub.push(num(x.km)+" km");
    if(r.text==="lift"&&x.t)sub.push(tl("{0} 套",x.t)+(x.n?" · "+tl("{0} 组",x.n):""));
    if(x.int!==undefined&&x.int!==""&&INTS[x.int])sub.push(tl(INTS[x.int]));
    if(r.date!==lastD){lastD=r.date;h+='<h3 class="wkday">'+esc(dayLabel(r.date))+'</h3>'}
    h+='<button class="rowbtn" data-wkedit="'+r.id+'"><span class="rbt">'+PL.icon(t.icon)+' '+esc(tl(t.name))+(r.time?' <small style="color:var(--muted)">'+esc(r.time)+'</small>':'')+'</span><span class="rbsub">'+esc(sub.join(" · "))+'</span><span class="rbc" aria-hidden="true">›</span></button>';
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
  $("wkTypes").innerHTML=TYPES.map(function(t){return '<button data-wkt="'+t.id+'" aria-pressed="'+(t.id===form.type)+'"><span>'+PL.icon(t.icon)+'</span><small>'+esc(tl(t.name))+'</small></button>'}).join("");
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
    if(b.getAttribute("data-sure")){dropLift(form.id);PL.rec.del(form.id);closeSheet("P_wkForm");toast(tl("已删除"),"")}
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


/* ================= strength training =================
   mod "workout"  one row per training (text "lift", val minutes, extra {t:"A", n: sets done}) - so the weekly ring counts it
   mod "lift"     one row per exercise in a training {text: exercise, val: heaviest kg (0 = bodyweight; kg = a backpack with books), extra {s: workout id, t, sets:[[reps or seconds, kg],...], u:"s" if seconds, v: variation}}
   mod "liftcfg"  one row per template (id LIFT_CFG+1 = A, +2 = B) {text:"A", extra {x:[{n,s,r,u}]}}  n name, s sets, r reps text, u "s" = seconds, v list of variations */
var LIFT_CFG=394000000000000;
var DEF_LIFT={
  A:[{n:"背包深蹲",s:3,r:"12-15"},{n:"俯卧撑",s:3,r:"8-12",v:["桌子","地上","脚放椅子"]},{n:"背包单手划船（每边）",s:3,r:"10-12"},{n:"背包罗马尼亚硬拉",s:3,r:"12"},{n:"平板支撑",s:3,r:"30",u:"s"}],
  B:[{n:"分腿蹲（每边）",s:3,r:"8-10",v:["普通","后脚放椅子"]},{n:"派克俯卧撑",s:3,r:"6-10"},{n:"背包双手划船",s:3,r:"12"},{n:"臀桥",s:3,r:"15",v:["双腿","单腿"]},{n:"死虫式（每边）",s:3,r:"10"}]
};
var lift=null;   /* the training being filled in: {t, start, date, ex:[{n,s,r,u,sets:[{r,k,d}]}], editing} */
function liftId(t){return LIFT_CFG+(t==="B"?2:1)}
function template(t){
  var r=PL.rec.get(liftId(t)),x=r?X(r):{};
  return Array.isArray(x.x)&&x.x.length?x.x:DEF_LIFT[t].map(function(e){return Object.assign({},e)});
}
function saveTemplate(t,list){
  var r=PL.rec.get(liftId(t)),x={x:list};
  if(JSON.stringify(x).length>480)return false;
  if(r)PL.rec.update(r.id,{extra:x});else PL.rec.add({id:liftId(t),mod:"liftcfg",text:t,extra:x});
  return true;
}
function lines(list){return list.map(function(e){return e.n+" "+e.s+"×"+e.r+(e.u==="s"?" 秒":"")+(e.v&&e.v.length?" ["+e.v.join("/")+"]":"")}).join("\n")}
function parseLines(txt){
  var out=[],bad=null;
  txt.split(/\n/).forEach(function(l){
    l=l.trim();if(!l||bad)return;
    var m=l.match(/^(.+?)\s+(\d+)\s*[x×*]\s*(\d+(?:\s*[-–]\s*\d+)?)\s*(秒|s|sec)?\s*(?:[\[［]([^\]］]+)[\]］])?$/i);
    if(!m||+m[2]<1||+m[2]>8){bad=l;return}
    var e={n:m[1].trim().slice(0,30),s:+m[2],r:m[3].replace(/\s/g,"").replace("–","-")};if(m[4])e.u="s";if(m[5]){var vs=m[5].split(/[\/，,、]/).map(function(z){return z.trim().slice(0,10)}).filter(Boolean).slice(0,4);if(vs.length)e.v=vs}out.push(e);
  });
  return bad?{bad:bad}:{list:out.slice(0,10)};
}
function topReps(r){var n=String(r).split("-");return Number(n[n.length-1])||0}
function liftRows(){return PL.rec.list("lift")}
function lastOf(name){var a=liftRows().filter(function(r){return r.text===name});return a.length?a[a.length-1]:null}
function nextT(){
  var w=sessions().filter(function(r){return r.text==="lift"});
  var last=w.length?X(w[w.length-1]).t:"";return last==="A"?"B":"A";
}
function tipFor(e){
  var l=lastOf(e.n);if(!l)return "";
  var x=X(l),sets=x.sets||[],top=topReps(e.r);
  if(!sets.length||!top||sets.length<e.s)return "";
  if(!sets.every(function(z){return z[0]>=top}))return "";
  return tl("上次每组都做到了 {0}，可以加难度：背包多放几本书，或换难一点的变化式",top);
}
function startLift(t,editing){
  var tpl=template(t);
  lift={t:t,start:Date.now(),date:today(),editing:!!editing,ex:tpl.map(function(e){
    var l=lastOf(e.n),ls=l?(X(l).sets||[]):[],top=topReps(e.r),sets=[];
    for(var j=0;j<e.s;j++){var p=ls[j]||ls[ls.length-1];sets.push({r:top||"",k:e.u==="s"?"":(p?p[1]:(l&&l.val?l.val:"")),d:false})}
    var lv=l?X(l).v:"",vs=e.v&&e.v.length?(e.v.indexOf(lv)>=0?lv:e.v[0]):"";
    return {n:e.n,s:e.s,r:e.r,u:e.u,v:e.v||null,vs:vs,sets:sets,tip:tipFor(e)};
  })};
}
var LIFT_HTML='<div class="card" id="wkLift"><div class="seg" id="lfT"></div><div id="lfBody"></div><div class="msg" id="lfMsg"></div></div>';
function exHtml(e,i){
  var sec=e.u==="s";
  return '<div class="lfex"><div class="lfhead"><b>'+esc(tl(e.n))+'</b><small>'+esc(e.s+"×"+e.r+(sec?" "+tl("秒"):""))+'</small></div>'+(e.tip?'<div class="lftip">'+esc(e.tip)+'</div>':'')+(e.v?'<div class="seg lfvar">'+e.v.map(function(z,k){return '<button data-lfv="'+i+'.'+k+'" aria-pressed="'+(z===e.vs)+'">'+esc(tl(z))+'</button>'}).join("")+'</div>':'')+
    '<div class="lfcols" aria-hidden="true"><span></span><span>'+esc(tl(sec?"秒":"每组次数"))+'</span><span>'+(sec?"":"kg")+'</span><span></span></div>'+
    e.sets.map(function(z,j){
      return '<div class="lfset"><span class="lfn">'+(j+1)+'</span><input type="number" inputmode="numeric" min="0" data-lr="'+i+'.'+j+'" value="'+esc(z.r)+'" placeholder="'+esc(tl(sec?"秒":"每组次数"))+'" aria-label="'+esc(tl(sec?"秒":"每组次数"))+'">'+
        (sec?'<span></span>':'<input type="number" inputmode="decimal" min="0" step="any" data-lk="'+i+'.'+j+'" value="'+esc(z.k)+'" placeholder="'+esc(tl("kg（可空）"))+'" aria-label="'+esc(tl("kg（可空）"))+'">')+
        '<button class="lfdone" data-lfd="'+i+'.'+j+'" aria-pressed="'+z.d+'" aria-label="'+esc(tl("完成这一组"))+'">✓</button></div>';
    }).join("")+'<button class="lkbtn lfadd" data-lfadd="'+i+'">'+esc(tl("＋ 加一组"))+'</button></div>';
}
function drawLift(){
  if(!lift)return;
  $("lfT").innerHTML=["A","B"].map(function(t){return '<button data-lft="'+t+'" aria-pressed="'+(lift.t===t)+'">'+esc(tl("{0} 套",t))+'</button>'}).join("");
  if(lift.editing){
    $("lfBody").innerHTML='<label for="lfTxt">'+esc(tl("模板（每行一个动作：名称 组数×次数，计时的动作后面加 秒，变化式写 [a/b]）"))+'</label><textarea id="lfTxt" rows="8" style="width:100%">'+esc(lines(template(lift.t)))+'</textarea>'+
      '<div class="row" style="margin-top:12px"><button class="btn grow" data-lfsavetpl>'+esc(tl("保存模板"))+'</button><button class="btn ghost grow" data-lfdeftpl>'+esc(tl("恢复默认"))+'</button></div><button class="btn ghost" data-lfback style="margin-top:8px;width:100%">'+esc(tl("返回训练"))+'</button>';
  }else{
    $("lfBody").innerHTML=lift.ex.map(exHtml).join("")+
      '<div class="grid" style="margin-top:14px"><div><label for="lfMin">'+esc(tl("时长（分钟）"))+'</label><input type="number" inputmode="numeric" min="1" id="lfMin" value="'+Math.max(1,Math.round((Date.now()-lift.start)/60000))+'"></div><div><label for="lfDate">'+esc(tl("日期"))+'</label><input type="date" id="lfDate" value="'+lift.date+'"></div></div>'+
      '<div class="row" style="margin-top:14px"><button class="btn grow" data-lfsave>'+esc(tl("完成训练"))+'</button></div><button class="btn ghost" data-lfedit style="margin-top:8px;width:100%">'+esc(tl("改模板"))+'</button>';
  }
  $("lfMsg").textContent="";
  if(LANG==="en")trNode($("wkLift"));
}
function openLift(t){
  startLift(t||nextT());
  PL.popup("wkLift","力量训练",LIFT_HTML);PL.popTitle("wkLift",tl("力量训练"),"💪");
  var el=$("wkLift");
  if(!el.getAttribute("data-wired")){el.setAttribute("data-wired","1");el.addEventListener("click",liftClick);el.addEventListener("input",liftInput)}
  drawLift();openPop("wkLift");
}
function liftInput(e){
  var t=e.target,a=t.getAttribute("data-lr"),b=t.getAttribute("data-lk");
  if(a){var p=a.split(".");lift.ex[p[0]].sets[p[1]].r=t.value}
  if(b){var q=b.split(".");lift.ex[q[0]].sets[q[1]].k=t.value}
}
function liftClick(e){
  var b=e.target.closest&&e.target.closest("button");if(!b||!lift)return;
  var d=b.getAttribute("data-lfd"),ad=b.getAttribute("data-lfadd"),tt=b.getAttribute("data-lft");
  if(d){var p=d.split("."),z=lift.ex[p[0]].sets[p[1]];z.d=!z.d;b.setAttribute("aria-pressed",z.d)}
  else if(b.hasAttribute("data-lfv")){var vp=b.getAttribute("data-lfv").split("."),ve=lift.ex[vp[0]];ve.vs=ve.v[vp[1]];Array.prototype.forEach.call(b.parentNode.children,function(c){c.setAttribute("aria-pressed",c===b)})}
  else if(ad!==null){var ex=lift.ex[ad],last=ex.sets[ex.sets.length-1];if(ex.sets.length<8){ex.sets.push({r:last?last.r:"",k:last?last.k:"",d:false});drawLift()}}
  else if(tt){startLift(tt);drawLift()}
  else if(b.hasAttribute("data-lfedit")){lift.editing=true;drawLift()}
  else if(b.hasAttribute("data-lfback")){startLift(lift.t);drawLift()}
  else if(b.hasAttribute("data-lfdeftpl")){saveTemplate(lift.t,DEF_LIFT[lift.t].map(function(e){return Object.assign({},e)}));$("lfTxt").value=lines(DEF_LIFT[lift.t])}
  else if(b.hasAttribute("data-lfsavetpl")){
    var r=parseLines($("lfTxt").value);
    if(r.bad){$("lfMsg").textContent=tl("看不懂这一行：{0}",r.bad);return}
    if(!r.list.length){$("lfMsg").textContent=tl("至少要有一个动作");return}
    if(!saveTemplate(lift.t,r.list)){$("lfMsg").textContent=tl("模板太长了，减少动作或变化式");return}startLift(lift.t);drawLift();toast(tl("已保存模板"),tl("{0} 套",lift.t));
  }
  else if(b.hasAttribute("data-lfsave"))saveLift();
}
function saveLift(){
  var done=[],n=0,prs=[];
  lift.ex.forEach(function(e){
    var sets=e.sets.filter(function(z){return z.d&&Number(z.r)>0}).map(function(z){return [Number(z.r),e.u==="s"?0:(Number(z.k)||0)]});
    if(sets.length){done.push({e:e,sets:sets});n+=sets.length}
  });
  if(!n){$("lfMsg").textContent=tl("先点 ✓ 勾上做完的组");return}
  var min=Math.max(1,Math.round(Number($("lfMin").value)||1)),date=$("lfDate").value||lift.date;
  var hmv=new Date(lift.start);hmv=pad(hmv.getHours())+":"+pad(hmv.getMinutes());
  done.forEach(function(d){
    var mx=Math.max.apply(null,d.sets.map(function(z){return z[1]})),old=liftRows().filter(function(r){return r.text===d.e.n}).reduce(function(m,r){return Math.max(m,Number(r.val)||0)},0);
    if(mx>0&&old>0&&mx>old)prs.push(tl(d.e.n)+" "+num(mx)+" kg");
  });
  var w=PL.rec.add({mod:"workout",text:"lift",val:min,date:date,time:hmv,extra:{t:lift.t,n:n}});
  if(!w){$("lfMsg").textContent=tl("保存失败，请检查日期和时间");return}
  done.forEach(function(d){
    var x={s:w.id,t:lift.t,sets:d.sets.slice(0,8)};if(d.e.u==="s")x.u="s";if(d.e.vs)x.v=d.e.vs;
    PL.rec.add({mod:"lift",text:d.e.n,val:Math.max.apply(null,d.sets.map(function(z){return z[1]})),date:date,time:hmv,extra:x});
  });
  var tname=lift.t;closeSheet("P_wkLift");lift=null;
  var st=stats();
  toast(tl("力量训练 {0} 套完成",tname),tl("{0} 组 · 本周共 {1} 分钟",n,num(st.weekMin)),prs.length?tl("🎉 新纪录：{0}",prs.join("、")):"");
}
function dropLift(id){liftRows().forEach(function(r){if(String(X(r).s)===String(id))PL.rec.del(r.id)})}

/* one exercise: weight over time, records, last sessions */
function exList(){
  var m={};liftRows().forEach(function(r){var a=m[r.text]=m[r.text]||[];a.push(r)});
  return Object.keys(m).sort(function(a,b){var x=m[a][m[a].length-1],y=m[b][m[b].length-1];return x.date<y.date?1:x.date>y.date?-1:0}).map(function(k){return {n:k,rows:m[k]}});
}
function chartSvg(rows){
  var pts=rows.map(function(r){return [r.date,Number(r.val)||0]}).filter(function(p){return p[1]>0});
  if(pts.length<2)return '<p class="msg">'+esc(tl("记录两次以上才会画出折线图。"))+'</p>';
  var W=300,H=110,mn=Math.min.apply(null,pts.map(function(p){return p[1]})),mx=Math.max.apply(null,pts.map(function(p){return p[1]}));
  if(mx===mn){mx+=1;mn=Math.max(0,mn-1)}
  var xy=pts.map(function(p,i){return [10+i*(W-20)/(pts.length-1),H-12-(p[1]-mn)/(mx-mn)*(H-30)]});
  return '<svg class="lfchart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(tl("重量折线图"))+'"><polyline points="'+xy.map(function(p){return p[0].toFixed(1)+","+p[1].toFixed(1)}).join(" ")+'" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>'+xy.map(function(p){return '<circle cx="'+p[0].toFixed(1)+'" cy="'+p[1].toFixed(1)+'" r="3.5" fill="var(--accent)"/>'}).join("")+'</svg><div class="lfax"><small>'+esc(pts[0][0].slice(5))+'</small><small>'+num(mn)+' – '+num(mx)+' kg</small><small>'+esc(pts[pts.length-1][0].slice(5))+'</small></div>';
}
function openEx(name){
  var rows=liftRows().filter(function(r){return r.text===name});if(!rows.length)return;
  var sec=X(rows[0]).u==="s",mx=0,bestReps=0;
  rows.forEach(function(r){mx=Math.max(mx,Number(r.val)||0);(X(r).sets||[]).forEach(function(z){bestReps=Math.max(bestReps,z[0])})});
  var h='<div class="card" id="wkEx">'+chartSvg(rows)+'<div class="stat" style="margin-top:12px"><div><small>'+esc(tl("最重"))+'</small><strong>'+(mx>0?num(mx)+" kg":"—")+'</strong></div><div><small>'+esc(tl(sec?"最长（秒）":"单组最多"))+'</small><strong>'+bestReps+'</strong></div><div><small>'+esc(tl("训练次数"))+'</small><strong>'+rows.length+'</strong></div></div><h3 class="wkday">'+esc(tl("最近几次"))+'</h3>'+
    rows.slice(-8).reverse().map(function(r){return '<div class="rrow"><b>'+esc(r.date.slice(5))+'</b><div class="amt" style="flex:1;text-align:right">'+(X(r).v?'<small style="color:var(--muted)">'+esc(tl(X(r).v))+'</small> ':'')+esc((X(r).sets||[]).map(function(z){return z[1]>0?z[0]+"×"+num(z[1]):String(z[0])}).join("  "))+'</div></div>'}).join("")+'</div>';
  var old=$("sheetP_wkEx");if(old){var c=$("wkEx");if(c)c.outerHTML=h}else PL.popup("wkEx","力量训练",h);
  PL.popTitle("wkEx",tl(name),"💪");openPop("wkEx");
  if(LANG==="en")trNode($("wkEx"));
}
function liftSection(){
  var l=exList();
  if(!l.length)return '';
  return '<div class="card"><h2>'+esc(tl("力量训练"))+'</h2>'+l.map(function(e){
    var mx=e.rows.reduce(function(m,r){return Math.max(m,Number(r.val)||0)},0),last=e.rows[e.rows.length-1];
    return '<button class="rowbtn" data-lfex="'+esc(e.n)+'"><span class="rbt">'+esc(tl(e.n))+'</span><span class="rbsub">'+(mx>0?esc(tl("最近 {0} kg · 纪录 {1} kg",num(last.val),num(mx))):esc(tl("{0} 次",e.rows.length)))+'</span><span class="rbc" aria-hidden="true">›</span></button>';
  }).join("")+'</div>';
}

/* ---- clicks on the home card and the page ---- */
function click(e){
  var b=e.target.closest&&e.target.closest("button");if(!b)return;
  if(b.hasAttribute("data-wkadd")){var ty=b.getAttribute("data-wkadd")||"run";if(ty==="lift")openLift();else openForm({type:ty})}
  else if(b.hasAttribute("data-wkplan")){if(b.getAttribute("data-wkplan")==="L")openLift();else openForm({type:"run"})}
  else if(b.hasAttribute("data-wkpk")){var pd=b.parentNode.getAttribute("data-wkpd"),pl2=plan();pl2.d[pd]=b.getAttribute("data-wkpk");savePlan(pl2)}
  else if(b.hasAttribute("data-lfex"))openEx(b.getAttribute("data-lfex"));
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
    $("wkPage").addEventListener("focusout",function(e){var n=e.relatedTarget;if(n&&n.tagName==="INPUT"&&this.contains(n))return;if(this._pend)setTimeout(drawPage,0)});
    $("p-workout").addEventListener("change",function(e){
      if(e.target.id!=="wkCa"&&e.target.id!=="wkCb")return;
      var a=Math.round(Number($("wkCa").value)),b=Math.round(Number($("wkCb").value)),pl=plan();
      if(a>=5)pl.a=a;if(b>=5)pl.b=b;if(pl.b<pl.a)pl.b=pl.a;
      setTimeout(function(){savePlan(pl)},0);                       /* after the focus has moved on, so the page is not redrawn under the next field */
    });
  },
  en:{
    exact:{"今天的计划": "Today's plan", "已完成": "Done", "开始": "Start", "休息": "Rest", "一周计划": "Week plan", "没练": "Skipped", "力量": "Strength", "有氧": "Cardio", "有氧：最少（分钟）": "Cardio: from (minutes)", "有氧：最多（分钟）": "Cardio: to (minutes)", "力量日会按上一次做的是哪一套自动轮流 A / B。过了当天没做的会标灰色「没练」，没有关系，下次接着做就好。": "Strength days alternate A / B automatically, following the last one you did. A planned day that passed without a session is greyed as \"Skipped\" - no problem, just carry on.","背包深蹲": "Backpack squat", "背包单手划船（每边）": "One-arm backpack row (each side)", "背包罗马尼亚硬拉": "Backpack Romanian deadlift", "派克俯卧撑": "Pike push-up", "背包双手划船": "Two-hand backpack row", "桌子": "Table", "地上": "Floor", "脚放椅子": "Feet on chair", "双腿": "Both legs", "单腿": "Single leg", "普通": "Normal", "后脚放椅子": "Rear foot on chair", "kg（可空）": "kg (optional)", "每组次数": "Reps", "模板太长了，减少动作或变化式": "Template too long - fewer exercises or variations","力量训练": "Strength", "高脚杯深蹲": "Goblet squat", "俯卧撑": "Push-ups", "单手哑铃划船（每边）": "One-arm dumbbell row (each side)", "哑铃罗马尼亚硬拉": "Dumbbell Romanian deadlift", "平板支撑": "Plank", "分腿蹲（每边）": "Split squat (each side)", "哑铃肩推": "Dumbbell shoulder press", "高位下拉或弹力带划船": "Lat pulldown or band row", "臀桥": "Glute bridge", "死虫式（每边）": "Dead bug (each side)", "秒": "sec", "次数": "Reps", "完成这一组": "Mark set done", "＋ 加一组": "+ Add set", "模板（每行一个动作：名称 组数×次数，计时的动作后面加 秒，变化式写 [a/b]）": "Template (one exercise per line: name sets×reps, add s or sec after a timed exercise, variations in [a/b])", "保存模板": "Save template", "恢复默认": "Restore default", "返回训练": "Back to workout", "改模板": "Edit template", "完成训练": "Finish workout", "至少要有一个动作": "Add at least one exercise", "已保存模板": "Template saved", "先点 ✓ 勾上做完的组": "Tick ✓ the sets you finished", "记录两次以上才会画出折线图。": "The chart appears after two or more sessions.", "重量折线图": "Weight chart", "最重": "Heaviest", "最长（秒）": "Longest (sec)", "单组最多": "Most in a set", "训练次数": "Sessions", "最近几次": "Recent sessions","运动":"Workout","跑步":"Run","步行":"Walk","健身":"Gym","骑车":"Cycling","游泳":"Swim","羽毛球":"Badminton","足球":"Football","拉伸":"Stretching","其他":"Other",
      "轻松":"Easy","适中":"Moderate","吃力":"Hard","本周运动":"This week","全部 ›":"All ›","进行中":"In progress","结束":"Finish","放弃":"Discard","本周次数":"Sessions","连续天数":"Streak","本月分钟":"Month min",
      "＋ 记运动":"+ Log workout","记运动":"Log workout","修改运动":"Edit workout","时长（分钟）":"Duration (minutes)","距离 km（可不填）":"Distance km (optional)","强度":"Intensity","备注（可不填）":"Note (optional)",
      "改日期 / 时间":"Change date / time","日期":"Date","开始时间":"Start time","保存":"Save","保存修改":"Save changes","▶ 开始计时":"▶ Start timer","删除这次":"Delete this one","再点一次确认删除":"Tap again to delete","已删除":"Deleted",
      "请填时长（分钟）":"Enter the duration in minutes","保存失败，请检查日期和时间":"Could not save - check the date and time","开始计时":"Timer started","已保存修改":"Changes saved","已保存":"Saved",
      "本周分钟 / 目标":"Minutes this week / goal","本周":"This week","本月":"This month","次数":"Sessions","总时长":"Total time","总距离":"Distance","个人纪录":"Personal records","最长一次":"Longest","最远距离":"Farthest","最多的一周":"Best week",
      "历史":"History","还没有运动记录。点上面的按钮记一次，或者开始计时。":"No workouts yet. Tap a button above to log one, or start the timer.","显示更多":"Show more","每周目标":"Weekly goal","每周目标（分钟）":"Weekly goal (minutes)",
      "每周运动多少分钟，圆环按这个算。世界卫生组织建议成年人每周至少 150 分钟中等强度运动。":"Minutes of exercise per week - the ring follows this. The WHO suggests at least 150 minutes of moderate activity a week for adults.","今天":"Today","昨天":"Yesterday"},
    tpl:{"有氧 {0}–{1} 分钟":"Cardio {0}–{1} min","{0} 套": "Routine {0}", "{0} 组": "{0} sets", "上次每组都做到了 {0}，这次可以加一点重量": "Every set last time reached {0} - try a little more weight", "上次每组都做到了 {0}，可以试试更难的版本": "Every set last time reached {0} - try a harder version", "看不懂这一行：{0}": "Can't read this line: {0}", "力量训练 {0} 套完成": "Strength - routine {0} done", "{0} 组 · 本周共 {1} 分钟": "{0} sets · {1} min this week", "🎉 新纪录：{0}": "🎉 New record: {0}", "最近 {0} kg · 纪录 {1} kg": "Latest {0} kg · record {1} kg", "{0} 次": "{0}×","{0} 分钟":"{0} min","{0} 小时":"{0} h","{0} 小时 {1} 分":"{0} h {1} min","{0}月{1}日":"{0}/{1}","{0} 次 · {1}":"{0}× · {1}","{0} +{1} 分钟":"{0} +{1} min","本周共 {0} 分钟":"{0} min this week","🎉 本周目标达成：{0} 分钟":"🎉 Weekly goal reached: {0} min","每周目标 {0} 分钟":"Weekly goal {0} min"}
  }
});
/* a running workout timer stays in the island at the top of every page */
if(PL.island)PL.island.live("workout",function(){
  var t=timer();if(!t)return null;
  var ty=type(t.type);
  return {icon:ty.icon,text:clock(Date.now()-t.t0),title:tl("进行中")+" · "+tl(ty.name),
    actions:[{label:tl("结束"),run:function(){tab("workout");stopTimer()}},{label:tl("打开"),go:"workout"}]};
});
PL.workout={stats:stats,sessions:sessions,timer:timer};
})();
