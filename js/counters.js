/* counters.js
   Counters: tap to log things that happen during the day - a cigarette, a coffee, a glass of water, anything you add.
   Data lives in Records:
     mod "counter"  one tap       {text: counter id, val: amount, date, time}
     mod "ctrdef"   one counter's settings (only what you changed, plus every custom counter)
                    {text: counter id, extra: JSON {name, icon, unit, step, kind: "none"|"limit"|"goal", limit, price, cat, hide, mood}}
   mood = what a tap looks like: "bad" a warning (a habit you want less of: the capsule shakes, red), "good" encouragement (a ring fills, bubbles),
          "plain" the ordinary tick, "" automatic (a counter with a daily target is "good", the rest "plain"; 抽烟 starts as "bad") */
(function(){
var BUILT=[
  {id:"smoke",name:"抽烟",icon:"🚬",unit:"根",step:1,kind:"none",limit:0,price:0,cat:"Smoking",mood:"bad"},
  {id:"coffee",name:"咖啡",icon:"☕",unit:"杯",step:1,kind:"limit",limit:3,price:0,cat:""},
  {id:"water",name:"喝水",icon:"💧",unit:"ml",step:250,kind:"goal",limit:2000,price:0,cat:""}
];
var FIELDS=["name","icon","unit","step","kind","limit","price","cat","hide","mood"];
var detailId=null,editId=null,lastPct={};

function num(n){return Number(n).toLocaleString("en-MY",{maximumFractionDigits:2})}
function qty(d,v){return d.unit?tl("{0} {1}",num(v),d.unit):num(v)}
function per(d){return d.unit?tl("{0} {1}",1,d.unit):"1"}
function mergeDef(base,row){
  var x=row?PL.rec.data(row):{},o={};
  FIELDS.forEach(function(k){o[k]=x[k]!==undefined?x[k]:base[k]});
  if(!o.mood)o.mood=base.mood||"";
  o.id=base.id;o.custom=!!base.custom;o.row=row||null;return o;
}
function mood(d){return d.mood==="good"||d.mood==="bad"||d.mood==="plain"?d.mood:(d.kind==="goal"&&d.limit>0?"good":"plain")}
/* all counters: the three built-in ones (with your changes) followed by the ones you added */
function defs(){
  var over={};PL.rec.list("ctrdef").forEach(function(r){over[r.text]=r});
  var out=BUILT.map(function(b){return mergeDef(b,over[b.id])});
  Object.keys(over).forEach(function(id){
    if(BUILT.some(function(b){return b.id===id}))return;
    out.push(mergeDef({id:id,custom:true,name:id,icon:"🔢",unit:"",step:1,kind:"none",limit:0,price:0,cat:"",hide:false},over[id]));
  });
  return out;
}
function def(id){return defs().filter(function(d){return d.id===id})[0]||null}
/* taps grouped as {counterId: {date: [rows]}} */
function index(){
  return PL.rec.memo("counter.index",function(){var ix={};PL.rec.list("counter").forEach(function(r){var m=ix[r.text]=ix[r.text]||{};(m[r.date]=m[r.date]||[]).push(r)});return ix});
}
function sum(rows){var t=0;(rows||[]).forEach(function(r){t+=r.val});return Math.round(t*1000)/1000}
function addDays(date,n){var d=new Date(date+"T00:00:00");d.setDate(d.getDate()+n);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function state(d,v){
  if(d.kind==="limit"&&d.limit>0)return v>d.limit?"over":v>=d.limit*0.8?"near":"";
  if(d.kind==="goal"&&d.limit>0)return v>=d.limit?"done":"";
  return "";
}
function ago(date,time){
  if(date!==today()||!time)return "";
  var n=new Date(),m=n.getHours()*60+n.getMinutes()-(+time.slice(0,2)*60+ +time.slice(3,5));
  if(m<0)return "";
  if(m<60)return tl("{0} 分钟前",m);
  return tl("{0} 小时 {1} 分前",Math.floor(m/60),m%60);
}
function lastOf(rows){return rows&&rows.length?rows.slice().sort(function(a,b){return a.time<b.time?-1:a.time>b.time?1:a.id-b.id}).pop():null}

/* ---- tap to log ---- */
/* the usual amount of a day: the average of the days that have something, over the 7 days before today (0 = too little to say) */
function avg7(id){
  var m=index()[id]||{},t=today(),n=0,tot=0;
  for(var i=1;i<=7;i++){var s=sum(m[addDays(t,-i)]);if(s>0){n++;tot+=s}}
  return n>=3?Math.round(tot/n*10)/10:0;
}
/* the chip on the home page answers the tap too: a habit to cut down shakes, a good one gets a wash of colour and the amount floats up */
function fxChip(id,kind,txt){
  var c=null;Array.prototype.forEach.call(document.querySelectorAll(".cchip[data-cid]"),function(x){if(x.getAttribute("data-cid")===id)c=x});
  if(!c)return;
  c.classList.remove("fx-bad","fx-good");void c.offsetWidth;c.classList.add(kind==="bad"?"fx-bad":"fx-good");
  var f=document.createElement("span");f.className="cfloat"+(kind==="bad"?" bad":"");f.setAttribute("aria-hidden","true");f.textContent=txt;c.appendChild(f);
  setTimeout(function(){if(f.parentNode)f.parentNode.removeChild(f);c.classList.remove("fx-bad","fx-good")},950);
}
function log(id,amount,opts){
  var d=def(id);if(!d)return null;
  opts=opts||{};
  var rows0=(index()[id]||{})[today()]||[],before=sum(rows0),prev=lastOf(rows0);
  var r=PL.rec.add({mod:"counter",text:id,val:amount===undefined?d.step:amount,date:opts.date||today(),time:opts.time===undefined?"now":opts.time});
  if(!r)return null;
  if(opts.quiet)return r;
  var t=sum(index()[id]&&index()[id][today()]),st=state(d,t),m=mood(d),warn="",bad=st==="over",fx=null,sub=tl("今天共 {0}",qty(d,t));
  if(st==="over")warn=tl("⚠️ 超过今日上限 {0}",qty(d,d.limit));
  else if(st==="near")warn=tl("快到今日上限 {0}",qty(d,d.limit));
  if(m==="bad"){
    /* a habit to cut down: say how long it has been since the last one, and when today goes past the usual day */
    var hm=(function(){var n=new Date();return String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0")})();
    var gap=prev&&prev.time&&prev.time.slice(0,5)!==hm?ago(today(),prev.time):"",av=warn?0:avg7(id);
    if(gap)sub+=" · "+tl("上一次 {0}",gap);
    if(av>0&&before<=av&&t>av)warn=tl("已超过最近 7 天的平均（每天 {0}）",qty(d,av));
    fx={tone:"bad"};
  }else if(m==="good"){
    fx={tone:"good"};
    if(d.kind==="goal"&&d.limit>0){
      fx.pct0=before/d.limit*100;fx.pct=t/d.limit*100;fx.icon=d.icon;fx.done=t>=d.limit;fx.cheer=true;
      if(t<d.limit){
        sub+=" · "+tl("还差 {0}",qty(d,Math.round((d.limit-t)*1000)/1000));
        if(before<d.limit*0.8&&t>=d.limit*0.8)warn=tl("快到目标了！");
        else if(before<d.limit*0.5&&t>=d.limit*0.5)warn=tl("过半了，继续！");
      }else if(before<d.limit){warn=tl("🎉 今天的目标达成：{0}",qty(d,d.limit));sprinkle()}
    }
  }else{
    if(st==="done")warn=tl("🎉 今天的目标达成：{0}",qty(d,d.limit));
    if(st==="over")fx={tone:"bad"};
  }
  toast(tl("{0} +{1}",d.name,num(r.val)),sub,warn,bad,fx);
  var look=fx?fx.tone:"";
  if(look){buzz(look==="bad"?[35,60,35]:12);fxChip(id,look,"+"+num(r.val))}
  return r;
}
function undo(id){
  var last=lastOf((index()[id]||{})[today()]);
  if(!last)return false;
  PL.rec.del(last.id);
  var d=def(id);toast(tl("已撤销 {0}",d?d.name:id),tl("今天共 {0}",qty(d||{unit:""},sum((index()[id]||{})[today()]))));
  return true;
}

/* ---- home card: one chip per counter - the number, and a + whose touch area is the whole right side of the chip ---- */
function drawHome(el){
  var ix=index(),D=defs().filter(function(d){return !d.hide});
  if(!D.length){el.hidden=true;return}
  el.hidden=false;
  var t=today();
  el.querySelector("#ctrRows").innerHTML=D.map(function(d){
    var rows=(ix[d.id]||{})[t]||[],v=sum(rows),st=state(d,v);
    var goal=d.limit>0&&d.kind!=="none"?(d.unit?tl("/ {0} {1}",num(d.limit),d.unit):"/ "+num(d.limit)):(d.unit||"");
    var bar="";
    if(d.limit>0&&d.kind!=="none"){var pct=Math.min(100,Math.round(v/d.limit*1000)/10),p0=lastPct[d.id]===undefined?pct:lastPct[d.id];lastPct[d.id]=pct;bar='<span class="cbar '+st+'" aria-hidden="true"><i style="--w0:'+p0+'%;--w:'+pct+'%"></i></span>'}
    return '<div class="cchip" data-cid="'+esc(d.id)+'" data-mood="'+mood(d)+'"><button class="cinfo" data-copen="'+esc(d.id)+'" aria-label="'+esc(d.name)+'"><span class="cn"><span aria-hidden="true">'+PL.icon(d.icon)+'</span> <span>'+esc(d.name)+'</span></span><span class="cv '+st+'">'+num(v)+'</span><span class="cg">'+esc(goal)+'</span></button>'+
      '<button class="cadd" data-cplus="'+esc(d.id)+'" aria-label="'+esc(tl("记一次 {0}",d.name))+'"><span aria-hidden="true">+</span></button>'+bar+'</div>';
  }).join("");
}

/* ---- detail window ---- */
/* today's list: the latest first or the earliest first (this device remembers) */
var SORT="pocketledger.ctrsort";
function newestFirst(){try{return localStorage.getItem(SORT)==="new"}catch(e){return false}}
function dayRows(d,rows){
  return (newestFirst()?rows.slice().reverse():rows).map(function(r){return '<div class="rrow t3"><b>'+esc(r.time||"—")+'</b><div class="amt">'+qty(d,r.val)+'</div><div class="acts"><button class="x" data-ddel="'+r.id+'" aria-label="'+esc(tl("删除这笔"))+'">×</button></div></div>'}).join("");
}
function byTime(rows){return (rows||[]).slice().sort(function(a,b){return a.time<b.time?-1:a.time>b.time?1:a.id-b.id})}
function setSort(v){
  try{localStorage.setItem(SORT,v)}catch(e){}
  var d=def(detailId);if(!d)return;
  $("ctrDay").innerHTML=dayRows(d,byTime((index()[d.id]||{})[today()]));                 /* only the list: a half-typed 补记 stays */
  Array.prototype.forEach.call($("ctrSort").children,function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-dsort")===v))});
}
function drawDetail(){
  var d=def(detailId),body=$("ctrDetailBody");
  if(!d){body.innerHTML="";return}
  var ix=index()[d.id]||{},t=today(),rows=byTime(ix[t]);
  var v=sum(rows),st=state(d,v),pct=d.limit>0&&d.kind!=="none"?Math.min(100,v/d.limit*100):0;
  var last=lastOf(rows);
  var h='<div class="row" style="justify-content:space-between;align-items:flex-end"><div><div class="hero" style="margin:0;color:var(--'+(st==="over"?"bad":st==="near"?"warn":"good")+')">'+num(v)+'<small style="font-size:16px;color:var(--muted)"> '+esc(d.unit)+'</small></div><div class="msg" style="margin:2px 0 0">'+
    tl("今天")+(d.kind!=="none"&&d.limit>0?" · "+tl(d.kind==="limit"?"上限 {0}":"目标 {0}",qty(d,d.limit)):"")+(last&&ago(t,last.time)?" · "+tl("上一次 {0}",ago(t,last.time)):"")+'</div></div>'+
    '<div class="row"><button class="btn ghost small" data-dminus aria-label="'+esc(tl("撤销上一次"))+'"'+(rows.length?'':' disabled')+'>−</button><button class="btn small" data-dplus>+ '+esc(qty(d,d.step))+'</button></div></div>';
  if(pct>0)h+='<div class="bar" style="margin-top:10px"><i class="'+(st==="over"?"over":st==="near"?"near":"")+'" style="'+(st==="done"?"background:var(--good);":"")+'width:'+pct+'%"></i></div>';
  /* today's timeline */
  var nf=newestFirst();
  h+='<div class="row" style="justify-content:space-between;align-items:center;margin:16px 0 2px"><h3 style="margin:0;font-size:13px;color:var(--muted);font-weight:600">'+tl("今天的记录")+'</h3>'+
    (rows.length>1?'<div class="seg" id="ctrSort" role="group" aria-label="'+esc(tl("排序"))+'"><button data-dsort="new" aria-pressed="'+nf+'">'+tl("最新在前")+'</button><button data-dsort="old" aria-pressed="'+!nf+'">'+tl("最早在前")+'</button></div>':"")+'</div>';
  h+=rows.length?'<div id="ctrDay">'+dayRows(d,rows)+'</div>':'<div class="empty" style="padding:8px 0">'+tl("今天还没有")+'</div>';
  /* last 7 days */
  var days=[],mx=1;
  for(var i=6;i>=0;i--){var dt=addDays(t,-i),s=sum(ix[dt]);days.push([dt,s]);if(s>mx)mx=s}
  h+='<h3 style="margin:16px 0 0;font-size:13px;color:var(--muted);font-weight:600">'+tl("最近 7 天")+'</h3><div class="wchart">'+days.map(function(x){
    var over=d.kind==="limit"&&d.limit>0&&x[1]>d.limit;
    return '<div class="wc'+(x[0]===t?" now":"")+'"><small class="wv">'+(x[1]?num(x[1]):"")+'</small><div class="wb"><i class="'+(over?"hi":"")+'" style="height:'+(x[1]/mx*100)+'%"></i></div><small>'+tl("周{0}",["日","一","二","三","四","五","六"][new Date(x[0]+"T00:00:00").getDay()])+'</small></div>'}).join("")+'</div>';
  /* this month */
  var ym=t.slice(0,7),mt=0,md=0,best=null;
  Object.keys(ix).forEach(function(dt){if(dt.slice(0,7)===ym){var s=sum(ix[dt]);mt+=s;md++;if(!best||s>best[1])best=[dt,s]}});
  var elapsed=+t.slice(8,10);
  h+='<div class="stat" style="margin-top:12px"><div><small>'+tl("本月合计")+'</small><strong>'+num(mt)+'</strong></div><div><small>'+tl("每天平均")+'</small><strong>'+num(Math.round(mt/elapsed*10)/10)+'</strong></div><div><small>'+tl("最多的一天")+'</small><strong>'+(best?num(best[1]):"—")+'</strong></div></div>';
  if(d.price>0)h+='<p class="msg">'+tl("本月约花 {0}（每 {1} {2}）",rm(mt*d.price),per(d),rm(d.price))+'</p>';
  if(d.cat){var cs=0;spent().forEach(function(x){if(x.cat===d.cat&&x.date.slice(0,7)===ym)cs+=x.amt});h+='<p class="msg">'+tl("对照「{0}」分类本月已记 {1}",d.cat,rm(cs))+'</p>'}
  /* forgot to tap: add one for another time */
  h+='<details class="more" style="margin-top:10px"><summary>'+tl("补记一笔")+'</summary><div class="grid" style="margin-top:8px"><div><label>'+tl("日期")+'</label><input type="date" id="cdDate" value="'+t+'"></div><div><label>'+tl("时间")+'</label><input type="time" id="cdTime" value="'+(function(){var n=new Date();return String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0")})()+'"></div><div class="full"><label>'+esc(d.unit?tl("数量 ({0})",d.unit):tl("数量"))+'</label><input type="number" inputmode="decimal" step="any" min="0" id="cdAmt" value="'+d.step+'"></div></div><button class="btn small" data-dback style="margin-top:10px">'+tl("补记")+'</button><div class="msg" id="cdMsg"></div></details>';
  body.innerHTML=h;
}
function openDetail(id){
  var d=def(id);if(!d)return;
  detailId=id;
  PL.popup("ctrDetail","计数",'<div class="card" id="ctrDetail"><div id="ctrDetailBody"></div></div>');
  PL.popTitle("ctrDetail",d.name,d.icon);
  if(!$("ctrDetailBody").getAttribute("data-wired")){$("ctrDetailBody").setAttribute("data-wired","1");$("ctrDetailBody").addEventListener("click",detailClick)}
  drawDetail();openPop("ctrDetail");
}

function detailClick(e){
  var b=e.target.closest&&e.target.closest("button");if(!b||!detailId)return;
  if(b.hasAttribute("data-dplus"))log(detailId);
  else if(b.hasAttribute("data-dminus"))undo(detailId);
  else if(b.hasAttribute("data-dsort"))setSort(b.getAttribute("data-dsort"));
  else if(b.getAttribute("data-ddel")){PL.rec.del(+b.getAttribute("data-ddel"))}
  else if(b.hasAttribute("data-dback")){
    var date=$("cdDate").value,time=$("cdTime").value,amt=parseFloat($("cdAmt").value),d=def(detailId);
    if(!date||!time){$("cdMsg").textContent=tl("请填日期和时间");return}
    if(!(amt>0)){$("cdMsg").textContent=tl("数量要大于 0");return}
    if(!log(detailId,amt,{date:date,time:time,quiet:true})){$("cdMsg").textContent=tl("日期或时间不对");return}
    toast(tl("已补记 {0}",d.name),date+" "+time+" · "+qty(d,amt));
  }
}

/* ---- the 计数器 page (under 时间): every counter at a glance ---- */
function drawOverview(){
  var box=$("ctrOvRows");if(!box)return;
  var ix=index(),t=today(),ym=t.slice(0,7);
  box.innerHTML=defs().map(function(d){
    var m=ix[d.id]||{},v=sum(m[t]),days=[],mx=1,mt=0;
    for(var i=6;i>=0;i--){var dt=addDays(t,-i),s=sum(m[dt]);days.push(s);if(s>mx)mx=s}
    Object.keys(m).forEach(function(dt){if(dt.slice(0,7)===ym)mt+=sum(m[dt])});
    var st=state(d,v),goal=d.limit>0&&d.kind!=="none"?' / '+num(d.limit):"";
    return '<button class="ctrov" data-copen="'+esc(d.id)+'"><span class="ci" aria-hidden="true">'+PL.icon(d.icon)+'</span><span class="ct"><span class="cn">'+esc(d.name)+(d.hide?' <small>'+esc(tl("首页已隐藏"))+'</small>':"")+'</span><span class="cs">'+esc(tl("本月合计 {0}",num(mt)))+'</span></span>'+
      '<span class="mini" aria-hidden="true">'+days.map(function(x,i){return '<i class="'+(i===6?"now":"")+'" style="height:'+Math.max(2,x/mx*100)+'%"></i>'}).join("")+'</span>'+
      '<span class="cv '+st+'">'+num(v)+goal+(d.unit?'<small> '+esc(d.unit)+'</small>':"")+'</span></button>';
  }).join("");
}

/* ---- settings: manage the counters ---- */
function kindText(d){return d.kind==="limit"&&d.limit>0?tl("每天上限 {0}",qty(d,d.limit)):d.kind==="goal"&&d.limit>0?tl("每天目标 {0}",qty(d,d.limit)):tl("不设上限")}
function drawManage(){
  if(!$("ctrList"))return;
  $("ctrList").innerHTML=defs().map(function(d){
    return '<div class="rrow'+(d.hide?' off':'')+'"><b>'+PL.icon(d.icon)+' <span>'+esc(d.name)+'</span></b><div class="amt">+'+esc(qty(d,d.step))+'</div><div class="info">'+esc(kindText(d))+(d.price>0?" · "+tl("每 {0} {1}",per(d),rm(d.price)):"")+(d.hide?" · "+tl("首页已隐藏"):"")+'</div><div class="acts">'+
      '<button class="x" data-cedit="'+esc(d.id)+'" aria-label="'+esc(tl("修改"))+'">'+ICON_EDIT+'</button>'+
      '<button class="x" data-chide="'+esc(d.id)+'" aria-label="'+esc(tl(d.hide?"显示在首页":"从首页隐藏"))+'" title="'+esc(tl(d.hide?"显示在首页":"从首页隐藏"))+'">'+(d.hide?"👁":"🙈")+'</button>'+
      '<button class="x" data-cdel="'+esc(d.id)+'" aria-label="'+esc(tl(d.custom?"删除":"恢复默认"))+'">'+(d.custom?"×":"↺")+'</button></div></div>';
  }).join("");
}
function formFill(d){
  $("cfn").value=d?d.name:"";$("cfi").value=d?d.icon:"";$("cfu").value=d?d.unit:"";$("cfs").value=d?d.step:1;
  $("cfk").value=d?d.kind:"none";$("cfl").value=d&&d.limit>0?d.limit:"";$("cfp").value=d&&d.price>0?d.price:"";
  $("cfc").value=d?d.cat:"";$("cfm").value=d?(d.mood||""):"";
  $("cfsave").textContent=d?tl("保存修改"):tl("添加计数器");$("cfcancel").hidden=!d;
  $("cfTitle").textContent=d?tl("修改计数器"):tl("新增计数器");
  $("cfmsg").textContent="";
}
function saveForm(){
  var name=$("cfn").value.trim(),step=parseFloat($("cfs").value),limit=parseFloat($("cfl").value)||0,price=parseFloat($("cfp").value)||0,kind=$("cfk").value;
  if(!name){$("cfmsg").textContent=tl("请填名称");return}
  if(!(step>0)){$("cfmsg").textContent=tl("每次的数量要大于 0");return}
  if(kind!=="none"&&!(limit>0)){$("cfmsg").textContent=tl("请填每天的上限 / 目标数量");return}
  var cur=editId?def(editId):null;
  var id=editId||("x"+Date.now().toString(36));
  var x={name:name,icon:$("cfi").value.trim()||"🔢",unit:$("cfu").value.trim(),step:step,kind:kind,limit:kind==="none"?0:limit,price:price,cat:$("cfc").value,hide:cur?!!cur.hide:false,mood:$("cfm").value};
  var existing=cur&&cur.row;
  if(existing)PL.rec.update(existing.id,{extra:x});else PL.rec.add({mod:"ctrdef",text:id,extra:x});
  toast(tl(editId?"计数器已修改":"计数器已添加"),name);
  editId=null;formFill(null);drawManage();
}
function setHide(id){
  var d=def(id);if(!d)return;
  var x={};FIELDS.forEach(function(k){x[k]=d[k]});x.hide=!d.hide;
  if(d.row)PL.rec.update(d.row.id,{extra:x});else PL.rec.add({mod:"ctrdef",text:id,extra:x});
}
/* change some fields of a counter's settings (e.g. from another module's settings card) */
function patchDef(id,patch){
  var d=def(id);if(!d)return false;
  var x={};FIELDS.forEach(function(k){x[k]=d[k]});Object.keys(patch).forEach(function(k){x[k]=patch[k]});
  if(d.row)PL.rec.update(d.row.id,{extra:x});else PL.rec.add({mod:"ctrdef",text:id,extra:x});
  return true;
}
function removeDef(id,btn){
  var d=def(id);if(!d)return;
  if(btn.getAttribute("data-sure")!=="1"){btn.setAttribute("data-sure","1");btn.textContent=tl("再按确认");setTimeout(function(){if(btn.isConnected)drawManage()},3000);return}
  if(d.custom){
    PL.rec.list("counter").filter(function(r){return r.text===id}).forEach(function(r){PL.rec.del(r.id)});
    if(d.row)PL.rec.del(d.row.id);
    toast(tl("计数器已删除"),d.name);
  }else{
    if(d.row)PL.rec.del(d.row.id);
    toast(tl("已恢复默认"),d.name);
  }
  if(editId===id){editId=null;formFill(null)}
}

var MANAGE_HTML='<div class="card" id="ctrSet"><h2>计数器</h2><div id="ctrList"></div>'+
  '<h3 id="cfTitle" style="margin:16px 0 6px;font-size:13px;color:var(--muted);font-weight:600">新增计数器</h3>'+
  '<div class="grid"><div class="full"><label for="cfn">名称</label><input id="cfn" type="text" maxlength="30" placeholder="例如：吃药、运动、伏地挺身"></div>'+
  '<div><label for="cfi">图标（一个表情）</label><input id="cfi" type="text" maxlength="4" placeholder="🔢"></div><div><label for="cfu">单位</label><input id="cfu" type="text" maxlength="8" placeholder="例如：次、杯、ml"></div>'+
  '<div><label for="cfs">每点一下 +</label><input id="cfs" type="number" inputmode="decimal" step="any" min="0" value="1"></div>'+
  '<div><label for="cfk">每天的数量</label><select id="cfk"><option value="none">不设限制</option><option value="limit">设上限（不要超过）</option><option value="goal">设目标（要达到）</option></select></div>'+
  '<div><label for="cfl">上限 / 目标数量</label><input id="cfl" type="number" inputmode="decimal" step="any" min="0"></div><div><label for="cfp">每个的价钱 (RM，可不填)</label><input id="cfp" type="number" inputmode="decimal" step="0.01" min="0"></div>'+
  '<div class="full"><label for="cfm">点了之后的提示</label><select id="cfm"><option value="">自动（设了目标就鼓励）</option><option value="good">鼓励（想多做的好习惯）</option><option value="bad">警告（想少做的习惯）</option><option value="plain">普通</option></select></div>'+
  '<div class="full"><label for="cfc">对照哪个花费分类（可不填）</label><select id="cfc"></select></div></div>'+
  '<div class="row" style="margin-top:14px"><button class="btn grow" id="cfsave">添加计数器</button><button class="btn ghost grow" id="cfcancel" hidden>取消修改</button></div><div class="msg" id="cfmsg"></div>'+
  '<p class="msg">首页会显示每个计数器今天的数量，点「+」记一次，点数字看详情、撤销和补记。数据存在 Records 分页，所有设备同步。</p></div>';

PL.module({
  id:"counters",
  title:"计数器",
  page:{group:"time",label:"计数器",html:'<div class="card" id="ctrOverview"><div id="ctrOvRows"></div><p class="msg">每个计数器今天的数量，右边是最近 7 天。点一行看详情、补记和修改；新增或改设置在「更多 → 计数器」。</p></div>'},
  show:drawOverview,
  home:{id:"ctrHome",html:'<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px"><h2 style="margin:0;font-size:13px;font-weight:600;color:var(--muted)">今天</h2><button class="lkbtn" id="ctrAll" style="margin:0">全部 ›</button></div><div class="cchips" id="ctrRows"></div>',render:drawHome},
  settings:[{id:"ctrSet",label:"计数器",sub:function(){var n=defs().filter(function(d){return !d.hide}).length;return n?tl("{0} 个",n):"没有"},html:MANAGE_HTML}],
  init:function(){
    $("cfc").innerHTML='<option value="">不对照</option>'+CATS.map(function(c){return '<option>'+esc(c)+'</option>'}).join("");
    formFill(null);drawManage();
    PL.on("data",function(){drawManage();if($("sheetP_ctrDetail")&&sheetOpen("P_ctrDetail"))drawDetail();var pg=$("p-counters");if(pg&&!pg.hidden)drawOverview()});
    $("ctrOverview").addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-copen]");if(b)openDetail(b.getAttribute("data-copen"))});
    $("ctrHome").addEventListener("click",function(e){
      var b=e.target.closest&&e.target.closest("button");if(!b)return;
      var p=b.getAttribute("data-cplus"),m=b.getAttribute("data-cminus"),o=b.getAttribute("data-copen");
      if(p)log(p);else if(m)undo(m);else if(o)openDetail(o);else if(b.id==="ctrAll")tab("counters");
    });
    $("ctrSet").addEventListener("click",function(e){
      var b=e.target.closest&&e.target.closest("button");if(!b)return;
      var ed=b.getAttribute("data-cedit"),hd=b.getAttribute("data-chide"),dl=b.getAttribute("data-cdel");
      if(ed){var d=def(ed);if(d){editId=ed;formFill(d);$("cfn").focus()}}
      else if(hd)setHide(hd);
      else if(dl)removeDef(dl,b);
      else if(b.id==="cfsave")saveForm();
      else if(b.id==="cfcancel"){editId=null;formFill(null)}
    });
    $("cfk").addEventListener("change",function(){if(this.value!=="none"&&!$("cfl").value){var d=editId?def(editId):null;if(d&&d.limit>0)$("cfl").value=d.limit}});
  },
  en:{
    exact:{"计数器":"Counters","今天":"Today","抽烟":"Smoking","咖啡":"Coffee","喝水":"Water","根":"cigarettes","杯":"cups","今天还没有":"None yet today","今天的记录":"Today's log","最近 7 天":"Last 7 days","排序":"Sort","最新在前":"Newest first","最早在前":"Oldest first","本月合计":"This month","每天平均":"Daily avg","最多的一天":"Best day","补记一笔":"Add a missed one","日期":"Date","时间":"Time","补记":"Add","撤销上一次":"Undo the last one","删除这笔":"Delete this entry","修改":"Edit","删除":"Delete","恢复默认":"Reset to default","显示在首页":"Show on home","从首页隐藏":"Hide from home","再按确认":"Tap again to confirm","不设上限":"No limit","首页已隐藏":"hidden on home","保存修改":"Save changes","添加计数器":"Add counter","修改计数器":"Edit counter","新增计数器":"New counter","请填名称":"Please enter a name","每次的数量要大于 0":"The amount per tap must be above 0","请填每天的上限 / 目标数量":"Please enter the daily limit / target","计数器已修改":"Counter updated","计数器已添加":"Counter added","计数器已删除":"Counter deleted","已恢复默认":"Reset to default","名称":"Name","图标（一个表情）":"Icon (one emoji)","单位":"Unit","例如：次、杯、ml":"e.g. times, cups, ml","例如：吃药、运动、伏地挺身":"e.g. medicine, workout, push-ups","每点一下 +":"Each tap adds","每天的数量":"Daily amount","不设限制":"No limit","设上限（不要超过）":"Set a limit (stay under)","设目标（要达到）":"Set a target (reach it)","上限 / 目标数量":"Limit / target amount","每个的价钱 (RM，可不填)":"Price each (RM, optional)","对照哪个花费分类（可不填）":"Compare with which spending category (optional)","不对照":"Don't compare","首页会显示每个计数器今天的数量，点「+」记一次，点数字看详情、撤销和补记。数据存在 Records 分页，所有设备同步。":"The home page shows today's count for each counter. Tap “+” to log one, tap the number for details, undo and missed entries. Data lives in the Records sheet and syncs across all your devices.","没有":"None","每个计数器今天的数量，右边是最近 7 天。点一行看详情、补记和修改；新增或改设置在「更多 → 计数器」。":"Today's amount for each counter, with the last 7 days on the right. Tap a row for details, missed entries and edits; add or change counters under More → Counters.","数量":"Amount","请填日期和时间":"Please enter a date and time","数量要大于 0":"The amount must be above 0","日期或时间不对":"The date or time isn't valid","点了之后的提示":"Feedback after a tap","自动（设了目标就鼓励）":"Automatic (encouragement when a target is set)","鼓励（想多做的好习惯）":"Encouragement (a habit to do more)","警告（想少做的习惯）":"Warning (a habit to cut down)","普通":"Plain","快到目标了！":"Almost at your target!","过半了，继续！":"Halfway there, keep going!"},
    tpl:{"{0} {1}":"{0} {1}","{0} 分钟前":"{0} min ago","{0} 小时 {1} 分前":"{0} h {1} min ago","⚠️ 超过今日上限 {0}":"⚠️ Over today's limit of {0}","快到今日上限 {0}":"Close to today's limit of {0}","🎉 今天的目标达成：{0}":"🎉 Today's target reached: {0}","{0} +{1}":"{0} +{1}","今天共 {0}":"{0} today","已撤销 {0}":"Undid {0}","约 {0}":"≈ {0}","上一次 {0}":"Last {0}","记一次 {0}":"Log one {0}","上限 {0}":"Limit {0}","目标 {0}":"Target {0}","本月约花 {0}（每 {1} {2}）":"About {0} spent this month ({2} per {1})","对照「{0}」分类本月已记 {1}":"Compare: “{0}” category this month {1}","每天上限 {0}":"Daily limit {0}","每天目标 {0}":"Daily target {0}","每 {0} {1}":"{1} per {0}","本月合计 {0}":"This month {0}","{0} 个":"{0}","数量 ({0})":"Amount ({0})","已补记 {0}":"Added a missed {0}","还差 {0}":"{0} to go","已超过最近 7 天的平均（每天 {0}）":"Above your 7-day average ({0} a day)"}
  }
});
PL.counters={log:log,undo:undo,defs:defs,index:index,def:def,patch:patchDef,qty:qty,mood:mood};   /* for other modules and tests */
})();
