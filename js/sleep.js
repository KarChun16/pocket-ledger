/* sleep.js
   Sleep: when you went to bed, when you woke up, how many hours that is (also across midnight).
   Data lives in Records:
     mod "sleep"  one row per wake-up date {id: BASE + yyyymmdd, date: the day you woke up, val: hours, extra: JSON {b: "23:30", w: "06:45"}}
                  (a row that only has hours - for example written by the Apple Health shortcut - has no b / w)
   Nights under 7 hours are marked (grey-orange, never red); the average is over the last 7 days that have an entry. */
(function(){
var BASE=397000000000000,GOAL=7;

function pad(n){return String(n).padStart(2,"0")}
function num(n){return Number(n).toLocaleString("en-MY",{maximumFractionDigits:1})}
function addDays(date,n){var d=new Date(date+"T00:00:00");d.setDate(d.getDate()+n);return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function days(a,b){return Math.round((new Date(b+"T00:00:00")-new Date(a+"T00:00:00"))/86400000)}
function X(r){return PL.rec.data(r)}
function idOf(date){return BASE+Number(date.replace(/-/g,""))}
function rows(){return PL.rec.list("sleep").filter(function(r){return r.val>0})}
function mins(t){return /^\d\d:\d\d$/.test(t||"")?Number(t.slice(0,2))*60+Number(t.slice(3,5)):null}
/* hours from bed to wake, over midnight when the wake time is "before" the bed time; null when they are the same minute */
function hoursBetween(b,w){
  var x=mins(b),y=mins(w);if(x===null||y===null||x===y)return null;
  return Math.round(((y-x+1440)%1440)/60*100)/100;
}
function hm(h){
  var m=Math.round(h*60),a=Math.floor(m/60),b=m%60;
  return b?tl("{0} 小时 {1} 分",a,b):tl("{0} 小时",a);
}
function stats(){
  var t=today(),all=rows(),o={n:all.length};
  if(!all.length)return o;
  o.last=all[all.length-1];
  var wk=all.filter(function(r){return r.date<=t&&days(r.date,t)<7});
  o.week=wk;o.avg=wk.length?wk.reduce(function(a,r){return a+r.val},0)/wk.length:null;
  o.low=wk.filter(function(r){return r.val<GOAL}).length;
  o.all=all;
  return o;
}
function bars(from,n){
  var m={};rows().forEach(function(r){m[r.date]=r});
  var out=[];for(var i=n-1;i>=0;i--){var d=addDays(from,-i);out.push({date:d,r:m[d]||null})}
  return out;
}
/* the chart of the page: every day is a button with its date - tap a bar to change that night, tap a gap to add it.
   A gap between two nights (or up to today) shows a +, the days before the first entry do not */
function dayBars(list,mx){
  var first=rows()[0];
  return '<div class="wchart sldays">'+list.map(function(x){
    var v=x.r?x.r.val:0,low=v>0&&v<GOAL,dd=new Date(x.date+"T00:00:00").getDay(),miss=!v&&first&&x.date>first.date;
    return '<button type="button" class="wc'+(x.date===today()?" now":"")+'" data-slday="'+x.date+'" aria-label="'+esc(v?tl("{0}：{1}，点来修改",x.date.slice(5),hm(v)):tl("{0}：没有记录，点来补记",x.date.slice(5)))+'"><small class="wv'+(miss?" miss":"")+'">'+(v?num(v):miss?"+":"")+'</small><span class="wb"><i class="'+(low?"low":"")+'" style="height:'+(v/mx*100)+'%"></i></span><small>'+(LANG==="en"?["S","M","T","W","T","F","S"][dd]:["日","一","二","三","四","五","六"][dd])+'</small><small class="wd">'+Number(x.date.slice(8))+'</small></button>';
  }).join("")+'</div>';
}
function barsHtml(list,mx){
  return '<div class="wchart">'+list.map(function(x){
    var v=x.r?x.r.val:0,low=v>0&&v<GOAL,dd=new Date(x.date+"T00:00:00").getDay();
    return '<div class="wc'+(x.date===today()?" now":"")+'"><small class="wv">'+(v?num(v):"")+'</small><div class="wb"><i class="'+(low?"low":"")+'" style="height:'+(v/mx*100)+'%"></i></div><small>'+(LANG==="en"?["S","M","T","W","T","F","S"][dd]:["日","一","二","三","四","五","六"][dd])+'</small></div>';
  }).join("")+'</div>';
}

/* ---- home card ---- */
function drawHome(el){
  var st=stats(),t=today();
  var h='<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px"><h2 style="margin:0;font-size:13px;font-weight:600;color:var(--muted)">'+esc(tl("睡眠"))+'</h2><button class="lkbtn" id="slAll" style="margin:0">'+esc(tl("全部 ›"))+'</button></div>';
  if(!st.n){
    h+='<p class="msg" style="margin:0 0 12px">'+esc(tl("还没有睡眠记录。"))+'</p><button class="btn" data-sladd style="width:100%">'+esc(tl("＋ 记睡眠"))+'</button>';
  }else{
    var l=st.last,low=l.val<GOAL;
    h+='<div class="slhero"><div><b class="slbig'+(low?" low":"")+'">'+esc(hm(l.val))+'</b><div class="msg" style="margin:2px 0 0">'+esc(tl(l.date===t?"今天醒来":"{0} 醒来",l.date.slice(5)))+(X(l).b?' · '+esc(X(l).b)+' → '+esc(X(l).w):'')+'</div></div></div>';
    if(st.avg!==null)h+='<div class="stat" style="margin-top:10px"><div><small>'+esc(tl("7 天平均"))+'</small><strong class="'+(st.avg<GOAL?"low":"")+'">'+esc(hm(st.avg))+'</strong></div><div><small>'+esc(tl("不到 7 小时"))+'</small><strong>'+esc(tl("{0} 晚",st.low))+'</strong></div></div>';
    h+=barsHtml(bars(t,7),10);
    h+='<div class="row" style="margin-top:12px"><button class="btn grow" data-sladd>'+esc(tl(l.date===t?"改今天的睡眠":"＋ 记睡眠"))+'</button></div>';
  }
  if(el._h!==h||!el.firstChild){var y=window.scrollY;el.innerHTML=h;el._h=h;if(window.scrollY!==y)window.scrollTo(0,y)}
}

/* ---- the page ---- */
function drawPage(){
  var el=$("slPage");if(!el)return;
  var st=stats(),t=today(),h='<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">'+esc(tl("睡眠"))+'</h2><button class="btn small" data-sladd>'+esc(tl("＋ 记睡眠"))+'</button></div>';
  if(!st.n)h+='<p class="msg">'+esc(tl("还没有睡眠记录。睡前记下几点睡，起床后记几点起，app 会算出睡了几小时。"))+'</p>';
  else{
    var l=st.last;
    h+='<div class="slhero" style="margin-top:12px"><div><b class="slbig'+(l.val<GOAL?" low":"")+'">'+esc(hm(l.val))+'</b><div class="msg" style="margin:2px 0 0">'+esc(tl(l.date===t?"今天醒来":"{0} 醒来",l.date.slice(5)))+'</div></div></div>';
    h+='<div class="stat" style="margin-top:12px"><div><small>'+esc(tl("7 天平均"))+'</small><strong class="'+(st.avg!==null&&st.avg<GOAL?"low":"")+'">'+(st.avg===null?"—":esc(hm(st.avg)))+'</strong></div><div><small>'+esc(tl("不到 7 小时"))+'</small><strong>'+esc(tl("{0} 晚",st.low))+'</strong></div><div><small>'+esc(tl("记录天数"))+'</small><strong>'+st.n+'</strong></div></div>';
  }
  h+='</div>';
  if(st.n){
    var b=bars(t,14),mx=Math.max(10,b.reduce(function(m,x){return Math.max(m,x.r?x.r.val:0)},0));
    h+='<div class="card"><h2>'+esc(tl("最近 14 天"))+'</h2>'+dayBars(b,mx)+'<p class="msg">'+esc(tl("点一天就能修改；有「+」的是漏记的，点了补记。"))+'</p><p class="msg">'+esc(tl("橙色 = 不到 7 小时。成年人一般建议睡 7 小时以上；偶尔少睡没关系，看一周平均。"))+'</p></div>';
  }
  h+='<div class="card"><h2>'+esc(tl("历史"))+'</h2>';
  var all=rows().slice().reverse();
  if(!all.length)h+='<p class="msg">'+esc(tl("还没有记录。"))+'</p>';
  all.slice(0,60).forEach(function(r){
    var x=X(r),sub=[hm(r.val)];if(x.b&&x.w)sub.push(x.b+" → "+x.w);
    h+='<button class="rowbtn" data-sledit="'+r.id+'"><span class="rbt">'+esc(r.date.slice(5))+(r.val<GOAL?' <small class="lowtag">'+esc(tl("不到 7 小时"))+'</small>':'')+'</span><span class="rbsub">'+esc(sub.join(" · "))+'</span><span class="rbc" aria-hidden="true">›</span></button>';
  });
  h+='</div>';
  if(el._h!==h||!el.firstChild){var y=window.scrollY;el.innerHTML=h;el._h=h;if(window.scrollY!==y)window.scrollTo(0,y)}
}

/* ---- the form ---- */
var FORM_HTML='<div class="card" id="slForm"><div class="grid"><div><label for="slB">几点睡</label><input type="time" id="slB"></div><div><label for="slW">几点起</label><input type="time" id="slW"></div><div class="full"><label for="slD">起床那天的日期</label><input type="date" id="slD"></div></div>'+
  '<div class="sldur" id="slDur" aria-live="polite"></div>'+
  '<div class="row" style="margin-top:14px"><button class="btn grow" id="slSave">保存</button></div><button class="btn ghost" id="slDel" hidden style="margin-top:10px;width:100%;color:var(--bad)">删除这天</button><div class="msg" id="slMsg"></div></div>';
var editing=null;
function showDur(){
  var h=hoursBetween($("slB").value,$("slW").value),el=$("slDur");
  el.textContent=h===null?"":hm(h)+(h<GOAL?" · "+tl("不到 7 小时"):"");
  el.className="sldur"+(h!==null&&h<GOAL?" low":"");
}
function openForm(id,date){
  var r=id?PL.rec.get(id):null,x=r?X(r):{},all=rows(),last=all.length?X(all[all.length-1]):{};
  editing=r?r.id:null;
  PL.popup("slForm","记睡眠",FORM_HTML);PL.popTitle("slForm",tl(r?"修改记录":"记睡眠"),"😴");
  var f=$("slForm");if(!f.getAttribute("data-wired")){f.setAttribute("data-wired","1");f.addEventListener("click",formClick);f.addEventListener("input",showDur)}
  $("slB").value=r?(x.b||""):(last.b||"");$("slW").value=r?(x.w||""):(last.w||"");
  $("slD").value=r?r.date:date||today();$("slDel").hidden=!r;$("slMsg").textContent="";
  if(LANG==="en")trNode(f);
  showDur();openPop("slForm");
}
function formClick(e){
  var b=e.target.closest&&e.target.closest("button");if(!b)return;
  if(b.id==="slSave")save();
  else if(b.id==="slDel"&&editing){
    if(b.getAttribute("data-sure")){PL.rec.del(editing);closeSheet("P_slForm");toast(tl("已删除"),"")}
    else{b.setAttribute("data-sure","1");b.textContent=tl("再点一次确认删除");setTimeout(function(){b.removeAttribute("data-sure");b.textContent=tl("删除这天")},3000)}
  }
}
function save(){
  var b=$("slB").value,w=$("slW").value,date=$("slD").value||today(),msg=$("slMsg");
  var h=hoursBetween(b,w);
  if(h===null){msg.textContent=tl("请填几点睡、几点起（两个时间不能一样）");return}
  var r=PL.rec.add({id:idOf(date),mod:"sleep",date:date,time:"",val:h,extra:{b:b,w:w}});
  if(!r){msg.textContent=tl("保存失败，请检查日期");return}
  if(editing&&editing!==r.id)PL.rec.del(editing);
  closeSheet("P_slForm");
  var st=stats();
  toast(tl("睡了 {0}",hm(h)),h<GOAL?tl("不到 7 小时"):(st.avg!==null?tl("7 天平均 {0}",hm(st.avg)):""),"");
}
function click(e){
  var b=e.target.closest&&e.target.closest("button");if(!b)return;
  if(b.hasAttribute("data-sladd"))openForm();
  else if(b.hasAttribute("data-sledit"))openForm(+b.getAttribute("data-sledit"));
  else if(b.hasAttribute("data-slday")){var d=b.getAttribute("data-slday"),r=rows().filter(function(x){return x.date===d})[0];openForm(r?r.id:null,d)}
  else if(b.id==="slAll")tab("sleep");
}

PL.module({
  id:"sleep",
  title:"睡眠",
  page:{group:"time",label:"睡眠",html:'<div id="slPage"></div>'},
  show:function(){drawPage()},
  home:{id:"slHome",html:"",render:drawHome,label:"睡眠"},
  init:function(){
    PL.on("data",function(){var pg=$("p-sleep");if(pg&&!pg.hidden)drawPage()});
    $("slHome").addEventListener("click",click);
    $("p-sleep").addEventListener("click",click);
  },
  en:{
    exact:{"睡眠":"Sleep","全部 ›":"All ›","还没有睡眠记录。":"No sleep logged yet.","＋ 记睡眠":"+ Log sleep","改今天的睡眠":"Change today's sleep","记睡眠":"Log sleep","修改记录":"Edit entry","今天醒来":"Woke up today","7 天平均":"7-day average","不到 7 小时":"Under 7 hours",
      "记录天数":"Days logged","最近 14 天":"Last 14 days","历史":"History","还没有记录。":"Nothing yet.","几点睡":"Bedtime","几点起":"Wake-up time","起床那天的日期":"Date you woke up","保存":"Save","删除这天":"Delete this day","再点一次确认删除":"Tap again to delete","已删除":"Deleted",
      "还没有睡眠记录。睡前记下几点睡，起床后记几点起，app 会算出睡了几小时。":"No sleep yet. Note when you go to bed and when you wake up - the app works out the hours.",
      "橙色 = 不到 7 小时。成年人一般建议睡 7 小时以上；偶尔少睡没关系，看一周平均。":"Orange = under 7 hours. Adults are generally advised to sleep 7 hours or more; an odd short night is fine - look at the weekly average.",
      "点一天就能修改；有「+」的是漏记的，点了补记。":"Tap a day to change it. A + is a missed night - tap to add it.",
      "请填几点睡、几点起（两个时间不能一样）":"Enter bedtime and wake-up time (they cannot be the same)","保存失败，请检查日期":"Could not save - check the date"},
    tpl:{"{0} 小时 {1} 分":"{0} h {1} min","{0} 小时":"{0} h","{0} 醒来":"Woke up {0}","{0}：{1}，点来修改":"{0}: {1}, tap to change","{0}：没有记录，点来补记":"{0}: nothing logged, tap to add","{0} 晚":"{0} nights","睡了 {0}":"Slept {0}","7 天平均 {0}":"7-day average {0}"}
  }
});
PL.sleep={stats:stats,idOf:idOf,hoursBetween:hoursBetween};
})();
