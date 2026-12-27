/* core.js
   Pocket Ledger core: state + storage, helpers, toasts, pop-out windows, sync, tabs, settings page frame, language engine. Loaded before the feature files; no feature-specific code belongs here. */
/* PL: the small platform every feature plugs into.
   events  PL.on(name, fn) / PL.emit(name, arg): "init" "show:<page>" "settings" "synced" "online" "visible" "data" "sheet:close" "pop:open"
   rows    PL.sub(name, fn): the grey summary text on a settings/overview row
   modules PL.module({id, title, page, home, settings, init, en}) adds a page + bottom tab, a home card and settings rows (see below) */
var PL={_ev:{},_sub:{},_mods:{},ready:false,_home:[{id:"homeCard",label:"钱：余额和记账"}]};
PL.on=function(e,f){(PL._ev[e]=PL._ev[e]||[]).push(f)};
PL.emit=function(e,a){(PL._ev[e]||[]).slice().forEach(function(f){try{f(a)}catch(x){if(window.console)console.error("PL "+e,x)}})};
PL.sub=function(name,fn){PL._sub[name]=fn};
var KEY="pocketledger.v1";
var CKEY="pocketledger.cfg";
var S={expenses:[],records:[],set:{wage:0,ded:13.46,infl:3,rate:5,years:10},pending:[],setDirty:false};
var C={url:"",token:""};
var T={years:10};
/* the bottom bar has four groups; a group with several pages shows them as a switch under the header.
   Pages keep their old ids; modules add theirs with PL.module({page:{group:"time",label:"..."}}). */
var GROUPS=[{id:"home",pages:["log"]},{id:"money",pages:["sum","debt","save","think"]},{id:"time",pages:[]},{id:"more",pages:["set"]}];
var PAGE_LABEL={sum:"总览",debt:"欠款",save:"省下",think:"先别买"};
var PAGES=["log","think","save","debt","sum","set"];   /* every page id (sections p-<id>); modules add theirs */
function groupOf(page){for(var i=0;i<GROUPS.length;i++)if(GROUPS[i].pages.indexOf(page)>=0)return GROUPS[i];return GROUPS[0]}
var lastIn={};   /* the page last visited in each group */
var cur="log",syncing=false,timer=null,lastErr="",lastOk="",recBackend=null;   /* recBackend: does the sheet backend know Records? (null = not asked yet) */

function load(){try{var r=localStorage.getItem(KEY);if(r){var o=JSON.parse(r);if(o&&o.expenses)S.expenses=o.expenses;if(o&&Array.isArray(o.records))S.records=o.records;if(o&&o.set)for(var k in o.set)S.set[k]=o.set[k];if(o&&o.pending)S.pending=o.pending;S.setDirty=!!(o&&o.setDirty);}}catch(e){}
  try{var c=localStorage.getItem(CKEY);if(c){var p=JSON.parse(c);C.url=p.url||"";C.token=p.token||"";}}catch(e){}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}}
function saveCfg(){try{localStorage.setItem(CKEY,JSON.stringify(C));}catch(e){}}


/* ---- feedback: toast after saving, celebration after a skipped purchase ---- */
var toastTimer=null,celeTimer=null;
function reduceMotion(){try{return window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches}catch(e){return false}}
/* fx (optional) changes how the message looks:
     {tone:"bad"}                         a warning: red mark, the capsule shakes (a habit you want less of)
     {tone:"good", pct0, pct, icon, done} encouragement: a ring that fills from pct0 to pct (percent of today's target), bubbles rise
     {tone:"good"}                        the same without a ring (no target set) */
var toastSeq=0;
function toast(title,sub,warn,bad,fx){
  var el=$("toast"),tone=(fx&&fx.tone)||"",ic='<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',extra="";
  if(tone==="bad")ic='<span class="tfx tbad" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 6.4v7.2"/><path d="M12 17.3v.2"/></svg></span>';
  else if(tone==="good"){
    if(fx.pct!==undefined){
      var p0=Math.max(0,Math.min(100,+fx.pct0||0)),p1=Math.max(0,Math.min(100,+fx.pct||0));
      ic='<span class="tfx tgood'+(fx.done?" done":"")+'" aria-hidden="true"><svg viewBox="0 0 36 36"><circle class="tr0" cx="18" cy="18" r="15"/><circle class="tr1" cx="18" cy="18" r="15" pathLength="100" style="--o0:'+(100-p0).toFixed(1)+';--o:'+(100-p1).toFixed(1)+'"/></svg><span class="tfi">'+(fx.done?'<svg class="ic" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>':(fx.icon?PL.icon(fx.icon):""))+'</span></span>';
    }
    if(!reduceMotion()){extra='<span class="tbub" aria-hidden="true">';for(var i=0;i<7;i++)extra+='<i style="--x:'+(6+Math.round(Math.random()*88))+'%;--d:'+(i*0.11).toFixed(2)+'s;--s:'+(4+Math.round(Math.random()*5))+'px"></i>';extra+='</span>'}
  }
  el.innerHTML=extra+ic+'<div><b>'+esc(title)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+(warn?'<small class="tw'+(bad?" bad":"")+(fx&&fx.cheer?" cheer":"")+'">'+esc(warn).replace(/\n/g,"<br>")+'</small>':'')+'</div>';
  el.setAttribute("data-tone",tone);el.setAttribute("data-seq",++toastSeq);
  el.classList.remove("show");void el.offsetWidth;el.classList.add("show");
  clearTimeout(toastTimer);toastTimer=setTimeout(function(){el.classList.remove("show")},warn?5200:tone==="bad"?3600:tone==="good"?2800:2100);
}
/* a short shower of paper pieces over the page (a target reached); it never takes a tap */
function sprinkle(){
  if(reduceMotion())return;
  var c=document.createElement("div");c.className="confetti lite";c.setAttribute("aria-hidden","true");
  var cols=["#ff3b30","#ff9500","#ffcc00","#34c759","#0a84ff","#af52de","#ff2d55"];
  for(var i=0;i<26;i++){var p=document.createElement("i");
    p.style.cssText="--x:"+Math.round(Math.random()*100)+"vw;--dx:"+Math.round(Math.random()*160-80)+"px;--r:"+Math.round(Math.random()*900-450)+"deg;--t:"+(1.7+Math.random()*1.1).toFixed(2)+"s;--d:"+(Math.random()*.35).toFixed(2)+"s;--c:"+cols[i%cols.length];
    c.appendChild(p)}
  document.body.appendChild(c);setTimeout(function(){if(c.parentNode)c.parentNode.removeChild(c)},3400);
}
function buzz(p){try{if(navigator.vibrate)navigator.vibrate(p||15)}catch(e){}}
var CHEERS=["每一次忍住，都是在给未来的自己存钱。","意志力 +1！","今天的你，比昨天更自由。","小小的坚持，会变成大大的复利。","钱留住了，未来更轻松。","你做到了，继续保持！","忍住的不是钱，是主动权。"];
var MILESTONES=[100,200,500,1000,2000,5000,10000,20000];
function endCelebrate(){
  var el=document.getElementById("celebrate");clearTimeout(celeTimer);
  if(!el)return;el.removeAttribute("id");el.classList.add("out");setTimeout(function(){if(el.parentNode)el.parentNode.removeChild(el)},260);
}
function celebrate(amt,before,after,count,goalLine,goalHit){
  endCelebrate();
  var ms="";
  if(count===1)ms="第一次忍住，好的开始！";
  else MILESTONES.forEach(function(m){if(before<m&&after>=m)ms=tl("累计省下突破 {0}！",rm0(m))});
  var el=document.createElement("div");el.id="celebrate";el.className="celebrate";el.setAttribute("role","status");
  el.innerHTML='<div class="card2"><div class="big2">🎉</div><h3>太棒了，忍住了！</h3><div class="amt2">'+rm(amt)+'</div><p>'+CHEERS[Math.floor(Math.random()*CHEERS.length)]+'</p><p>'+tl('累计已省 <b>{0}</b>（{1} 次）',rm(after),count)+'</p>'+(ms?'<div class="ms">'+ms+'</div>':'')+(goalLine?'<div class="goal'+(goalHit?' hit':'')+'">'+goalLine+'</div>':'')+'<div class="tip">点任意位置继续</div></div>';
  if(!reduceMotion()){
    var c=document.createElement("div");c.className="confetti";var cols=["#ff3b30","#ff9500","#ffcc00","#34c759","#0a84ff","#af52de","#ff2d55"];
    for(var i=0;i<34;i++){var p=document.createElement("i");
      p.style.cssText="--x:"+Math.round(Math.random()*100)+"vw;--dx:"+Math.round(Math.random()*160-80)+"px;--r:"+Math.round(Math.random()*900-450)+"deg;--t:"+(1.9+Math.random()*1.3).toFixed(2)+"s;--d:"+(Math.random()*.5).toFixed(2)+"s;--c:"+cols[i%cols.length];
      c.appendChild(p)}
    el.insertBefore(c,el.firstChild);   /* behind the card so it never covers the text */
  }
  document.body.appendChild(el);
  celeTimer=setTimeout(endCelebrate,3600);
}
/* any tap or key press dismisses the celebration, and still reaches whatever is underneath */
document.addEventListener("pointerdown",function(){if(document.getElementById("celebrate"))endCelebrate()},true);
document.addEventListener("keydown",function(){if(document.getElementById("celebrate"))endCelebrate()},true);

/* ---- pop-out windows (bottom sheets): 记一笔 and 明细 ---- */
var sheetStack=[],sheetOpener=null;
function sheetOpen(name){return sheetStack.indexOf(name)>=0}
function openSheet(name,opener){
  var el=$("sheet"+name);if(!el)return;
  el.classList.remove("closing");
  if(!sheetOpen(name)){sheetStack.push(name);el.classList.add("on");sheetOpener=opener||document.activeElement}
  document.body.classList.add("sheet-open");applyInert();
  el.style.zIndex=50+sheetStack.length;
  var first=name==="Entry"?$("fa"):name==="Hist"?$("fq"):el.querySelector(".lkbtn");
  setTimeout(function(){if(sheetOpen(name)&&first&&first.focus)first.focus()},60);
}
function closeSheet(name){
  var i=sheetStack.indexOf(name);if(i<0)return;
  var el=$("sheet"+name);
  sheetStack.splice(i,1);el.classList.remove("on");
  /* it is closed at once (nothing in it can be tapped any more); only the picture slides away. A window that was pulled down is already off screen. */
  if(el.hasAttribute("data-noanim"))el.removeAttribute("data-noanim");
  else if(!reduceMotion()){el.classList.add("closing");setTimeout(function(){el.classList.remove("closing")},240)}
  PL.emit("sheet:close",name);
  if(!sheetStack.length)document.body.classList.remove("sheet-open");
  applyInert();
  refreshPops();
  var o=sheetOpener;if(!sheetStack.length&&o&&o.isConnected&&o.focus&&!locked)try{o.focus()}catch(e){}
}
/* info cards become pop-out windows: each [data-pop] button opens the element it names, which is moved into its own sheet (ids are kept) */
function openPop(id){if($("sheetP_"+id))openSheet("P_"+id,document.querySelector('[data-pop="'+id+'"]'))}
function closePop(id){closeSheet("P_"+id)}
function makePop(b){
  var id=b.getAttribute("data-pop");
  if($("sheetP_"+id))return;
  var tgt=$(id);if(!tgt)return;
  var sh=document.createElement("div");sh.className="sheet pop";sh.id="sheetP_"+id;sh.setAttribute("role","dialog");sh.setAttribute("aria-modal","true");sh.setAttribute("aria-labelledby","shT_"+id);
  var label=b.querySelector(".rbt").textContent.replace(/^＋\s*/,"");
  sh.innerHTML='<div class="shbg" data-close="P_'+id+'"></div><div class="shpanel"><div class="shbar"><h2 id="shT_'+id+'"></h2><button class="lkbtn" data-close="P_'+id+'" style="margin:0">完成</button></div><div class="shbody"></div></div>';
  sh.querySelector("h2").textContent=label;
  sh.querySelector(".shbody").appendChild(tgt);
  document.body.appendChild(sh);
  Array.prototype.forEach.call(sh.querySelectorAll("[data-close]"),function(x){x.addEventListener("click",function(){closeSheet("P_"+id)})});
}
function buildPops(){
  Array.prototype.forEach.call(document.querySelectorAll("[data-pop]"),makePop);
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-pop]");if(!b||b.hidden)return;
    var id=b.getAttribute("data-pop");
    PL.emit("pop:open",id);
    openPop(id);
  });
}
function refreshPops(){
  try{
    Array.prototype.forEach.call(document.querySelectorAll("[data-sub]"),function(el){var f=PL._sub[el.getAttribute("data-sub")];el.textContent=f?f():""});
    PL.emit("pops");
  }catch(e){}
}
PL.sub("lang",function(){return LANG==="en"?"English":"中文"});
PL.sub("sync",function(){return C.url&&C.token?(lastErr?"同步失败":"已连接"):"未连接"});
function closeAllSheets(){sheetStack.slice().reverse().forEach(closeSheet)}
Array.prototype.forEach.call(document.querySelectorAll("[data-close]"),function(b){b.addEventListener("click",function(){closeSheet(b.getAttribute("data-close"))})});
document.addEventListener("keydown",function(e){
  if(e.key==="Escape"&&sheetStack.length&&!padState){closeSheet(sheetStack[sheetStack.length-1]);e.preventDefault()}
});
/* keep Tab / Shift+Tab inside the top window, like a proper modal dialog */
function sheetFocusables(top){
  return Array.prototype.filter.call(top.querySelectorAll('button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])'),function(x){
    if(x.disabled||x.getClientRects().length===0)return false;
    for(var d=x.closest("details");d;d=d.parentElement&&d.parentElement.closest("details")){if(!d.open&&!(x.tagName==="SUMMARY"&&x.parentNode===d))return false}   /* inside a folded section */
    return true;
  });
}
var lastShift=false;
document.addEventListener("keydown",function(e){
  if(e.key!=="Tab")return;
  lastShift=e.shiftKey;
  if(!sheetStack.length||padState)return;
  var top=$("sheet"+sheetStack[sheetStack.length-1]),els=sheetFocusables(top);
  if(!els.length)return;
  var first=els[0],last=els[els.length-1],act=document.activeElement,inside=top.contains(act);
  if(e.shiftKey&&(act===first||!inside)){e.preventDefault();last.focus()}
  else if(!e.shiftKey&&(act===last||!inside)){e.preventDefault();first.focus()}
},true);
/* safety net for browsers whose Tab order differs (Safari skips buttons by default): focus may never leave the window */
document.addEventListener("focusout",function(){
  if(!sheetStack.length||padState)return;
  setTimeout(function(){
    if(!sheetStack.length||padState)return;
    var top=$("sheet"+sheetStack[sheetStack.length-1]);
    if(top.contains(document.activeElement))return;
    var els=sheetFocusables(top);if(els.length)(lastShift?els[els.length-1]:els[0]).focus();
  },0);
},true);

/* ---- sync: local-first, pending ops are replayed idempotently (add = upsert by id, del by id) ---- */
function isRecOp(op){return op.op==="radd"||op.op==="rdel"}
function applyOp(op){
  if(op.op==="add"){S.expenses=S.expenses.filter(function(x){return String(x.id)!==String(op.row.id)});S.expenses.push(op.row)}
  else if(op.op==="del"){S.expenses=S.expenses.filter(function(x){return String(x.id)!==String(op.id)})}
  else if(op.op==="radd"){S.records=S.records.filter(function(x){return String(x.id)!==String(op.row.id)});S.records.push(op.row)}
  else if(op.op==="rdel"){S.records=S.records.filter(function(x){return String(x.id)!==String(op.id)})}
}
function queue(op){if(op)S.pending.push(op);save();clearTimeout(timer);timer=setTimeout(syncNow,600)}
function syncUI(){
  refreshPops();
  var el=$("syncBar"),n=S.pending.length+(S.setDirty?1:0);
  if(!C.url||!C.token){el.textContent="未连接 Google Sheet（只存在本机）";el.className="sync";el.setAttribute("data-st","off");return}
  el.setAttribute("data-st",lastErr?"err":syncing?"busy":"ok");
  if(lastErr){el.textContent=tl("同步失败，已存本机{0}：稍后会自动重试",n?tl("（{0} 项待同步）",n):"");el.className="sync err";return}
  el.className="sync";
  var old=recBackend===false&&S.pending.some(isRecOp);     /* the sheet script does not know Records yet: say so, instead of waiting in silence */
  el.textContent=syncing?"同步中…":(n?tl("{0} 项待同步",n)+(old?tl("；Apps Script 还不是最新版本"):""):(lastOk?tl("已同步 {0}",lastOk):"已连接"));
}
function syncNow(){
  if(!C.url||!C.token||syncing||!navigator.onLine)return Promise.resolve();
  syncing=true;syncUI();
  var sent=S.pending.slice(),sendSet=S.setDirty,snap=JSON.stringify(S.set);
  var body={token:C.token,action:"sync",ops:sent};
  if(sendSet)body.settings=S.set;
  var ok=false;
  return fetch(C.url,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify(body),redirect:"follow"})
    .then(function(r){return r.json()})
    .then(function(res){
      if(!res||!res.ok)throw new Error(res&&res.error||"error");
      recBackend=Array.isArray(res.records);
      S.pending=S.pending.filter(function(o){return sent.indexOf(o)<0||(!recBackend&&isRecOp(o))});   /* a backend without the Records sheet keeps them waiting */
      S.expenses=res.expenses||[];
      if(recBackend)S.records=res.records;
      S.pending.forEach(applyOp);
      if(sendSet){if(JSON.stringify(S.set)===snap)S.setDirty=false}
      else if(!S.setDirty&&res.settings){for(var k in res.settings)S.set[k]=res.settings[k]}
      var d=new Date();lastOk=String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");
      lastErr="";ok=true;save();PL.emit("synced");PL.emit("data");refreshView();
    })
    .catch(function(e){lastErr=String(e&&e.message||e)})
    .then(function(){
      syncing=false;syncUI();
      var live=S.pending.filter(function(o){return !(recBackend===false&&isRecOp(o))}).length;
      if(ok&&(live||S.setDirty))queue();
      else if(!ok&&(S.pending.length||S.setDirty)){clearTimeout(timer);timer=setTimeout(syncNow,30000)}
    });
}
function $(id){return document.getElementById(id)}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function rm(n){return "RM "+Number(n).toLocaleString("en-MY",{minimumFractionDigits:2,maximumFractionDigits:2})}
function rm0(n){return "RM "+Math.round(n).toLocaleString("en-MY")}
function today(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}

/* ---- tabs ---- */
function drawSubnav(){
  var g=groupOf(cur),sn=$("subnav");
  if(g.pages.length>1){
    sn.hidden=false;
    sn.innerHTML=g.pages.map(function(p){return '<button role="tab" data-t="'+p+'" aria-selected="'+(p===cur)+'">'+esc(PAGE_LABEL[p]||p)+'</button>'}).join("");
    sn.classList.toggle("many",g.pages.length>=5);sn.style.setProperty("--n",g.pages.length);sn.style.setProperty("--i",Math.max(0,g.pages.indexOf(cur)));
  }else{sn.hidden=true;sn.innerHTML=""}
  dockSync();
}
/* the two switches (pages of a group, categories of the home page) sit in one row just above the bottom bar, where the thumb is */
function dockSync(){
  var hc=$("homeCats"),sn=$("subnav"),home=cur==="log";
  if(hc)hc.classList.toggle("away",!home);
  document.body.classList.toggle("on-home",home);
  document.body.classList.toggle("has-dock",!!((sn&&!sn.hidden)||(home&&hc&&!hc.hidden)));
}
function motion(el,cls){if(!el)return;el.classList.remove(cls);void el.offsetWidth;el.classList.add(cls);el.addEventListener("animationend",function f(e){if(e.target!==el)return;el.classList.remove(cls);el.removeEventListener("animationend",f)})}
function tab(t){
  var g=groupOf(t);
  cur=t;lastIn[g.id]=t;
  PAGES.forEach(function(k){$("p-"+k).hidden=k!==t});
  Array.prototype.forEach.call($("nav").querySelectorAll("button"),function(b){b.setAttribute("aria-selected",b.getAttribute("data-g")===g.id)});
  drawSubnav();
  PL.emit("show:"+t);if(t==="set")settingsView();
  window.scrollTo(0,0);
  motion($("p-"+t),"pg-in");if(slideDir){motion($("p-"+t),slideDir);slideDir=""}
}
var slideDir="";
/* swipe left / right on the money and time pages moves to the next / previous page of the same group (same pages as the switch under the header) */
(function(){
  var x0=0,y0=0,t0=0,ok=false;
  function blocked(el){
    for(var n=el;n&&n!==document.body;n=n.parentElement){
      if(n.matches&&n.matches("input,textarea,select,.qgrid.edit"))return true;
      if(n.scrollWidth>n.clientWidth+4){var o=getComputedStyle(n).overflowX;if(o==="auto"||o==="scroll")return true}
    }return false;
  }
  document.addEventListener("touchstart",function(e){
    var t=e.touches[0];x0=t.clientX;y0=t.clientY;t0=Date.now();
    ok=e.touches.length===1&&cur!=="log"&&!document.body.classList.contains("sheet-open")&&!blocked(e.target);
  },{passive:true});
  document.addEventListener("touchend",function(e){
    if(!ok)return;ok=false;var t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;
    if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.5||Date.now()-t0>800)return;
    var g=groupOf(cur);if(g.pages.length<2)return;
    var i=g.pages.indexOf(cur),j=i+(dx<0?1:-1);
    if(j<0||j>=g.pages.length)return;
    slideDir=dx<0?"pg-next":"pg-prev";tab(g.pages[j]);
  },{passive:true});
})();
/* after a sync: redraw what is on screen with the new data - never jump to the top, never reset a page that is in use.
   (opening a page, tab(), scrolls to the top and starts it afresh; that is for tapping a tab, not for a sync finishing a few seconds later.)
   The module pages (打卡, 计数器, 进度) redraw themselves on "data"; the money pages and the home page redraw on "show:". */
var REDRAW_ON_SYNC={log:1,sum:1,debt:1,save:1,think:1,set:1};
function refreshView(){
  var y=window.scrollY;
  if(REDRAW_ON_SYNC[cur]){PL.emit("show:"+cur);if(cur==="set")settingsView()}
  if(window.scrollY!==y)window.scrollTo(0,y);
}
$("nav").addEventListener("click",function(e){
  var b=e.target.closest&&e.target.closest("button[data-g]");if(!b)return;
  var g=GROUPS.filter(function(x){return x.id===b.getAttribute("data-g")})[0];
  if(g)tab(lastIn[g.id]&&g.pages.indexOf(lastIn[g.id])>=0?lastIn[g.id]:g.pages[0]);
});
$("subnav").addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button[data-t]");if(b)tab(b.getAttribute("data-t"))});

/* ---- settings page ---- */
function settingsView(){
  PL.emit("settings");syncUI();
}
function jumpTo(id){openPop(id)}
document.addEventListener("click",function(e){
  var g=e.target.closest&&e.target.closest("[data-go]");
  if(g){closeAllSheets();tab(g.getAttribute("data-go"));var j=g.getAttribute("data-jump");if(j)setTimeout(function(){jumpTo(j)},50);return}
});
function openSync(){closeAllSheets();tab("set");setTimeout(function(){jumpTo("syncCard")},50)}
$("syncBar").addEventListener("click",function(){if(!C.url||!C.token||lastErr)openSync()});
$("syncBar").addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();$("syncBar").click()}});

/* ---- sync settings ---- */
$("cs").addEventListener("click",function(){
  var u=$("cu").value.trim(),t=$("ct").value.trim();
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[^\s]+\/exec$/.test(u)||!t){$("syncMsg").textContent="请填 script.google.com 的 /exec 网址和密钥";return}
  C.url=u;C.token=t;saveCfg();lastErr="";$("syncMsg").textContent="正在同步…";
  syncNow().then(function(){$("syncMsg").textContent=lastErr?tl("失败：{0}",lastErr):"已连接并同步 ✓"});
});
$("cx").addEventListener("click",function(){C.url="";C.token="";saveCfg();$("cu").value="";$("ct").value="";lastErr="";lastOk="";$("syncMsg").textContent="已断开（本机数据保留）";syncUI()});

/* ---- language (中文 / English) ----
   The app is written in Chinese. English mode translates the page as it is drawn: exact phrases (EN), sentence patterns (EN_RX),
   for text nodes and for placeholder / title / aria-label. Switching language stores the choice and reloads, so zh is always the untouched source. */
var LANG=(function(){try{return localStorage.getItem("pocketledger.lang")==="en"?"en":"zh"}catch(e){return "zh"}})();
var CJK=/[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;

/* tl(template, ...args): a sentence with {0} {1} slots (and {0|one|many} plurals) - the Chinese text is the key, English comes from EN_T */
function tl(zh){
  var a=arguments,s=zh;
  if(LANG==="en")s=EN_T[zh]!==undefined?EN_T[zh]:(EN[zh]!==undefined?EN[zh]:zh);
  return s.replace(/\{(\d+)\|([^|}]*)\|([^}]*)\}/g,function(_,i,one,many){return +a[+i+1]===1?one:many}).replace(/\{(\d+):mon\}/g,function(_,i){return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+a[+i+1]-1]||a[+i+1]}).replace(/\{(\d+)\}/g,function(_,i){var v=a[+i+1];return (LANG==="en"&&typeof v==="string"&&CJK.test(v))?trText(v):v});
}
function trText(s){
  if(!CJK.test(s))return s;
  var m=/^(\s*)([\s\S]*?)(\s*)$/.exec(s),core=m[2],hit=EN[core];
  if(hit===undefined){
    for(var i=0;i<EN_RX.length;i++){var r=EN_RX[i][0].exec(core);if(r){hit=core.replace(EN_RX[i][0],EN_RX[i][1]);break}}
  }
  if(hit===undefined){try{if(window.__untr)window.__untr(s)}catch(e){}return s}
  return m[1]+hit+m[3];
}
var TR_ATTRS=["placeholder","title","aria-label"];
function trNode(n){
  if(n.nodeType===3){var v=n.nodeValue,t=trText(v);if(t!==v)n.nodeValue=t;return}
  if(n.nodeType!==1)return;
  var tag=n.tagName;if(tag==="SCRIPT"||tag==="STYLE")return;
  trAttrs(n);
  if(tag==="TEXTAREA")return;
  for(var c=n.firstChild;c;c=c.nextSibling)trNode(c);
}
function trAttrs(n){TR_ATTRS.forEach(function(a){if(n.hasAttribute(a)){var v=n.getAttribute(a),t=trText(v);if(t!==v)n.setAttribute(a,t)}})}
function startLang(){
  document.documentElement.lang=LANG==="en"?"en":"zh-CN";
  Array.prototype.forEach.call(document.querySelectorAll("[data-lang]"),function(b){b.setAttribute("aria-pressed",b.getAttribute("data-lang")===LANG)});
  $("langChips").addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-lang]");if(!b)return;
    var l=b.getAttribute("data-lang");if(l===LANG)return;
    try{localStorage.setItem("pocketledger.lang",l)}catch(x){}
    location.reload();
  });
  if(LANG!=="en")return;
  document.title=trText(document.title);
  trNode(document.body);
  new MutationObserver(function(ms){
    ms.forEach(function(m){
      if(m.type==="characterData")trNode(m.target);
      else if(m.type==="attributes")trAttrs(m.target);
      else Array.prototype.forEach.call(m.addedNodes,trNode);
    });
  }).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:TR_ATTRS});
}


PL.on("init",function(){$("cu").value=C.url;$("ct").value=C.token});

/* a pop-out window that has no row of its own (opened from code): PL.popup(id, title, html) then openPop(id); PL.popTitle(id, text) renames it */
PL.popup=function(id,title,html){
  if($("sheetP_"+id))return id;
  var card=document.createElement("div");card.innerHTML=html;var el=card.firstElementChild;el.id=el.id||id;
  $("setHold").appendChild(el);
  var fake=document.createElement("button");fake.setAttribute("data-pop",id);fake.innerHTML='<span class="rbt"></span>';fake.querySelector(".rbt").textContent=title;
  makePop(fake);
  return id;
};
/* one line-icon set. The stored value stays the emoji (so the Sheet and old records do not change);
   only the drawing changes. An emoji that is not listed here is shown as it is. */
var ICONS=(function(){
  var bell='<path d="M3 10v4M6.5 7v10M17.5 7v10M21 10v4M6.5 12h11"/>';
  return {
  "☕":'<path d="M4 9h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 11h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3"/>',
  "🥤":'<path d="M5 8h14M6.5 8l1.3 12h8.4l1.3-12M12 8l2-5h3"/>',
  "🚬":'<path d="M3 16h18v4H3zM15 16v4M17 12c0-2-4-2-4-5M21 12c0-3-4-3-4-6"/>',
  "💧":'<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
  "🍳":'<circle cx="10" cy="12" r="7"/><circle cx="10" cy="12" r="2.5"/><path d="M17 12h5"/>',
  "🍜":'<path d="M3 11h18a9 9 0 0 1-18 0zM9 21h6M9 8l9-5M9 8h11"/>',
  "🍽":'<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-2.5 1.500-3.500 4.500-3.500 9H17"/>',
  "⛽":'<path d="M5 21V4h9v17M3 21h13M5 10h9M14 8h3l2 2.500V17a1.500 1.500 0 0 1-3 0v-3h-2"/>',
  "🛣":'<path d="M8 3L4 21M16 3l4 18M12 5v2M12 11v2M12 17v2"/>',
  "🔢":'<path d="M9 3L7 21M17 3l-2 18M4 8.500h17M3 15.500h17"/>',
  "🏃":'<circle cx="15" cy="4.500" r="1.800"/><path d="M13 8l-3 5 4 3-2 5M13 8l3 4h4M10 13l-3 4H3M13 8l-5 1-2 3"/>',
  "🚶":'<circle cx="13" cy="4.500" r="1.800"/><path d="M12.500 8L11 14l3 3 1 4M11 14l-3 7M12.500 8l2.500 4h3M12.500 8L9 10v3"/>',
  "🏋":bell,
  "💪":bell,
  "🚴":'<circle cx="5.500" cy="17" r="3.500"/><circle cx="18.500" cy="17" r="3.500"/><path d="M5.500 17L9 10h7l2.500 7M9 10l3 7 4-7M8 7h3M16 10l-1-3h3"/>',
  "🏊":'<path d="M3 17c1.500-1.500 3-1.500 4.500 0s3 1.500 4.500 0 3-1.500 4.500 0 3 1.500 4.500 0M3 21c1.500-1.500 3-1.500 4.500 0s3 1.500 4.500 0 3-1.500 4.500 0 3 1.500 4.500 0M7 13l5-4-3-3h6"/><circle cx="17" cy="9" r="1.800"/>',
  "🏸":'<ellipse cx="15" cy="9" rx="5" ry="6" transform="rotate(45 15 9)"/><path d="M11 13l-8 8"/>',
  "⚽":'<circle cx="12" cy="12" r="9"/><path d="M12 8l4 3-1.500 4.500h-5L8 11zM12 8V3M16 11l4.500-1.500M14.500 15.500l3 3.500M9.500 15.500l-3 3.500M8 11L3.500 9.500"/>',
  "🧘":'<circle cx="12" cy="5" r="2"/><path d="M12 8v6M5 13l7-3 7 3M4 19l8-5 8 5M4 19h16"/>',
  "➕":'<path d="M12 5v14M5 12h14"/>',
  "😴":'<path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/>',
  "✅":'<circle cx="12" cy="12" r="9"/><path d="M8 12.500l3 3 5-6"/>',
  "🟢":'<path d="M14 4h5v16h-5M4 12h11M11 8l4 4-4 4"/>',
  "🔴":'<path d="M10 4H5v16h5M9 12h11M16 8l4 4-4 4"/>',
  "⚖":'<path d="M4 4h16v16H4zM8 11a4.500 4.500 0 0 1 8 0zM12 11l1.500-2.500"/>',
  "📅":'<path d="M4 5h16v16H4zM4 10h16M8 3v4M16 3v4"/>',
  "👁":'<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  "🙈":'<path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM4 20L20 4"/>',
  "⚡":'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  "⏱":'<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.500 2M9.500 3h5"/>',
  "💰":'<circle cx="12" cy="12" r="8.500"/><path d="M14.600 9.600c-.400-.900-1.400-1.400-2.600-1.400-1.500 0-2.600.800-2.600 1.900 0 2.400 5.200 1.300 5.200 3.800 0 1.100-1.100 1.900-2.600 1.900-1.300 0-2.300-.600-2.700-1.500M12 6.500v1.700M12 15.800v1.700"/>'
}})();
PL.icon=function(e){
  var p=ICONS[String(e||"").replace(/\uFE0F/g,"")];
  return p?'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">'+p+'</svg>':esc(e||"");
};
PL.popTitle=function(id,text,icon){
  var h=$("shT_"+id);if(!h)return;
  h.textContent="";
  if(icon){var ic=document.createElement("span");ic.className="tic";ic.innerHTML=PL.icon(icon);h.appendChild(ic)}
  var sp=document.createElement("span");sp.textContent=text;h.appendChild(sp);
};

/* ---- modules ----
   PL.module({
     id:"counter",                       // unique, lower-case letters/digits
     title:"计数",                        // name (Chinese source text; give an English one in en)
     page:{group:"time",label:"计数",html:"<div class='card'>…</div>"},           // optional: a page, shown in a bottom-bar group ("time" by default)
     home:{id:"counterHome",html:"…",render:function(el){…}},                   // optional: a card on the home page, re-rendered on "show:log" and "data"
     settings:[{id:"counterSet",label:"计数",sub:function(){…},html:"<div class='card' id='counterSet'>…</div>"}],  // optional rows in 设置, each opens its card as a pop-out window
     init:function(){…}, show:function(){…},                                    // optional hooks
     en:{exact:{"计数":"Counter"},tpl:{"今天 {0} 次":"{0} today"}}              // English text tables, merged before the page is drawn
   }) */
PL.module=function(spec){
  if(!spec||!/^[a-z][a-z0-9]*$/.test(spec.id||"")||PL._mods[spec.id])return null;
  PL._mods[spec.id]=spec;
  var draws=[];
  if(spec.en){for(var k in (spec.en.exact||{}))EN[k]=spec.en.exact[k];for(var t in (spec.en.tpl||{}))EN_T[t]=spec.en.tpl[t]}
  if(spec.page){
    var sec=document.createElement("section");sec.id="p-"+spec.id;sec.hidden=true;sec.innerHTML=spec.page.html||"";
    $("p-set").parentNode.insertBefore(sec,$("p-set"));
    PAGES.splice(PAGES.indexOf("set"),0,spec.id);
    var grp=GROUPS.filter(function(x){return x.id===(spec.page.group||"time")})[0]||GROUPS[2];
    grp.pages.push(spec.id);PAGE_LABEL[spec.id]=spec.page.label||spec.title||spec.id;
    if(groupOf(cur)===grp)drawSubnav();                                          /* the switch under the header may need a new button */
    if(spec.show)PL.on("show:"+spec.id,spec.show);
  }
  if(spec.home){
    var hc=document.createElement("div");hc.className="card";hc.id=spec.home.id||("home_"+spec.id);hc.innerHTML=spec.home.html||"";
    $("modCards").appendChild(hc);
    var draw=function(){if(spec.home.render)spec.home.render(hc)};
    PL.on("show:log",draw);PL.on("data",draw);draws.push(draw);
    PL._home.push({id:hc.id,label:spec.home.label||spec.title});applyHome();drawHomeSet();
  }
  (spec.settings||[]).forEach(function(r){
    var card=document.createElement("div");card.innerHTML=r.html||"";card.firstElementChild.id=card.firstElementChild.id||r.id;
    $("setHold").appendChild(card.firstElementChild);
    var btn=document.createElement("button");btn.className="rowbtn";btn.setAttribute("data-pop",r.id);
    btn.innerHTML='<span class="rbt"></span><span class="rbsub" data-sub="'+esc("mod_"+r.id)+'"></span><span class="rbc" aria-hidden="true">›</span>';
    btn.querySelector(".rbt").textContent=r.label;
    $("setRows").appendChild(btn);
    if(r.sub)PL.sub("mod_"+r.id,r.sub);
    makePop(btn);
  });
  /* the module's own set-up and first drawing wait until the saved data has been loaded ("init"); a module added later starts at once */
  var start=function(){draws.forEach(function(f){f()});if(spec.init)spec.init();refreshPops();if(LANG==="en")trNode(document.body)};
  if(PL.ready)start();else PL.on("init",start);
  return spec;
};

/* ---- the home page: which cards show and in what order (kept on this device) ----
   every card is a flex item of #p-log; its place is its CSS order. */
var HOME_KEY="pocketledger.home";
function homePrefs(){try{return JSON.parse(localStorage.getItem(HOME_KEY)||"{}")||{}}catch(e){return {}}}
function saveHomePrefs(p){try{localStorage.setItem(HOME_KEY,JSON.stringify(p))}catch(e){}}
function homeOrder(){
  var ids=PL._home.map(function(c){return c.id}),o=(homePrefs().order||[]).filter(function(i){return ids.indexOf(i)>=0});
  ids.forEach(function(i){if(o.indexOf(i)<0)o.push(i)});return o;
}
/* the home page shows one category at a time (钱 / 时间 / 计数); swipe left or right, or tap the switch above the bottom bar */
var HOME_CATS=[{id:"money",label:"钱"},{id:"time",label:"时间"},{id:"count",label:"计数器"},{id:"fit",label:"运动"}];
var HOME_CAT_OF={tcHome:"time",ctrHome:"count",wkHome:"fit",bdHome:"fit",slHome:"fit"};
function homeCatOf(id){return HOME_CAT_OF[id]||"money"}
function homeCat(){return localStorage.getItem("pocketledger.homecat")||"money"}
function applyHome(){
  var p=homePrefs(),have={};
  homeOrder().forEach(function(id,i){var el=$(id);if(!el)return;el.style.order=i;var off=!!(p.hide&&p.hide[id]);el.classList.toggle("home-off",off);if(!off)have[homeCatOf(id)]=1});
  var cats=HOME_CATS.filter(function(c){return have[c.id]});
  var cur=homeCat();if(!have[cur])cur=cats.length?cats[0].id:"money";
  homeOrder().forEach(function(id){var el=$(id);if(el)el.classList.toggle("home-cat-off",cats.length>1&&homeCatOf(id)!==cur)});
  ["weekBanner","debtAlert"].forEach(function(id){var el=$(id);if(el)el.classList.toggle("home-cat-off",cats.length>1&&cur!=="money")});
  var bar=$("homeCats");
  if(bar){bar.style.setProperty("--n",Math.max(1,cats.length));bar.style.setProperty("--i",Math.max(0,cats.map(function(c){return c.id}).indexOf(cur)));bar.hidden=cats.length<2;bar.innerHTML=cats.map(function(c){return '<button data-hcat="'+c.id+'" aria-pressed="'+(c.id===cur)+'">'+esc(tl(c.label))+'</button>'}).join("");if(LANG==="en")trNode(bar)}
  PL._homeCats=cats.map(function(c){return c.id});PL._homeCur=cur;
  dockSync();
}
function setHomeCat(id){
  var c=PL._homeCats||[],dir=c.indexOf(id)>=c.indexOf(PL._homeCur)?"cat-next":"cat-prev";
  try{localStorage.setItem("pocketledger.homecat",id)}catch(e){}
  applyHome();window.scrollTo(0,0);
  homeOrder().forEach(function(i){var el=$(i);if(el&&el.offsetParent!==null)motion(el,dir)});
}
(function(){
  var sec=$("p-log"),bar=document.createElement("div");bar.className="seg";bar.id="homeCats";bar.hidden=true;
  var dock=document.createElement("div");dock.className="dock";dock.id="dock";
  dock.appendChild($("subnav"));dock.appendChild(bar);
  document.body.insertBefore(dock,$("nav"));
  /* the free space above the cards (they sit at the bottom of the screen): the date, only when there is room for it */
  var hero=document.createElement("div");hero.className="hhero";hero.id="homeHero";
  hero.innerHTML='<div class="hhin"><small id="hhDate"></small><b id="hhTitle"></b></div>';
  sec.insertBefore(hero,sec.firstChild);
  EN["今天"]="Today";
  function drawHero(){
    var d=$("hhDate"),b=$("hhTitle");if(!d)return;
    var t=new Date().toLocaleDateString(LANG==="en"?"en-GB":"zh-CN",{weekday:"long",month:"long",day:"numeric"}),h=tl("今天");
    if(d.textContent!==t)d.textContent=t;if(b.textContent!==h)b.textContent=h;
  }
  PL.on("init",drawHero);PL.on("show:log",drawHero);PL.on("visible",drawHero);
  bar.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-hcat]");if(b)setHomeCat(b.getAttribute("data-hcat"))});
  var x0=0,y0=0,t0=0,ok=false;
  sec.addEventListener("touchstart",function(e){
    var t=e.touches[0];x0=t.clientX;y0=t.clientY;t0=Date.now();
    ok=e.touches.length===1&&!(e.target.closest&&e.target.closest("input,textarea,select,.qgrid.edit"));
  },{passive:true});
  sec.addEventListener("touchend",function(e){
    if(!ok)return;ok=false;var t=e.changedTouches[0],dx=t.clientX-x0,dy=t.clientY-y0;
    if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.5||Date.now()-t0>800)return;
    var c=PL._homeCats||[],i=c.indexOf(PL._homeCur),j=i+(dx<0?1:-1);
    if(i>=0&&j>=0&&j<c.length)setHomeCat(c[j]);
  },{passive:true});
  window.addEventListener("keydown",function(e){
    if(!$("p-log")||$("p-log").hidden||(e.target.matches&&e.target.matches("input,textarea,select"))||document.querySelector(".sheet.on"))return;
    var c=PL._homeCats||[],i=c.indexOf(PL._homeCur),j=i+(e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0);
    if(j!==i&&i>=0&&j>=0&&j<c.length)setHomeCat(c[j]);
  });
})();
function drawHomeSet(){
  var box=$("homeList");if(!box)return;
  var p=homePrefs(),o=homeOrder(),lab={};PL._home.forEach(function(c){lab[c.id]=c.label});
  box.innerHTML=o.map(function(id,i){
    var off=!!(p.hide&&p.hide[id]);
    return '<div class="rrow'+(off?' off':'')+'"><b>'+esc(lab[id]||id)+'</b><div class="acts"><button class="x" data-hup="'+esc(id)+'" aria-label="'+esc(tl("上移"))+'"'+(i===0?" disabled":"")+'>▲</button><button class="x" data-hdn="'+esc(id)+'" aria-label="'+esc(tl("下移"))+'"'+(i===o.length-1?" disabled":"")+'>▼</button>'+
      '<label class="chk" style="margin:0 0 0 8px"><input type="checkbox" data-hv="'+esc(id)+'" aria-label="'+esc(tl("显示"))+'"'+(off?"":" checked")+'></label></div></div>';
  }).join("");
}
(function(){
  var card=document.createElement("div");
  card.innerHTML='<div class="card" id="homeSet"><h2>首页卡片</h2><div id="homeList"></div><p class="msg">决定首页显示哪些卡片、先后顺序。只影响这台设备。</p></div>';
  $("setHold").appendChild(card.firstElementChild);
  var btn=document.createElement("button");btn.className="rowbtn";btn.setAttribute("data-pop","homeSet");
  btn.innerHTML='<span class="rbt"></span><span class="rbsub" data-sub="homecards"></span><span class="rbc" aria-hidden="true">›</span>';
  btn.querySelector(".rbt").textContent="首页卡片";
  var lang=$("setRows").querySelector('[data-pop="langCard"]');
  if(lang&&lang.nextSibling)$("setRows").insertBefore(btn,lang.nextSibling);else $("setRows").appendChild(btn);
  PL.sub("homecards",function(){var p=homePrefs(),n=PL._home.filter(function(c){return !(p.hide&&p.hide[c.id])}).length;return tl("{0} 张",n)});
  $("homeSet").addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("button");if(!b)return;
    var id=b.getAttribute("data-hup")||b.getAttribute("data-hdn");if(!id)return;
    var o=homeOrder(),i=o.indexOf(id),j=b.hasAttribute("data-hup")?i-1:i+1;
    if(i<0||j<0||j>=o.length)return;
    var t=o[i];o[i]=o[j];o[j]=t;
    var p=homePrefs();p.order=o;saveHomePrefs(p);applyHome();drawHomeSet();refreshPops();
  });
  $("homeSet").addEventListener("change",function(e){
    var id=e.target.getAttribute&&e.target.getAttribute("data-hv");if(!id)return;
    var p=homePrefs();p.hide=p.hide||{};if(e.target.checked)delete p.hide[id];else p.hide[id]=1;
    saveHomePrefs(p);applyHome();drawHomeSet();refreshPops();
  });
  PL.on("init",function(){applyHome();drawHomeSet()});
})();


/* a number that changes gives a small bump (counter values, the quick-entry totals) */
(function(){
  var last={};
  function scan(){
    var els=document.querySelectorAll("#qTotals b,[data-cid] .cv,[data-copen] .cv");
    Array.prototype.forEach.call(els,function(el,i){
      var host=el.closest("[data-cid],[data-copen]"),k=(el.closest("#ctrHome")?"h":el.closest("#ctrOvRows")?"o":"q")+":"+(host?(host.getAttribute("data-cid")||host.getAttribute("data-copen")):i),v=el.textContent;
      if(k in last&&last[k]!==v)motion(el,"bump");last[k]=v;
    });
  }
  var t=null;function later(){clearTimeout(t);t=setTimeout(scan,30)}
  PL.on("init",function(){
    scan();
    ["qTotals","ctrHome","ctrOvRows"].forEach(function(id){var n=$(id);if(n)new MutationObserver(later).observe(n,{childList:true,subtree:true,characterData:true})});
  });
})();


/* RM amounts are typed to the cent: type 1120 and it reads 11.20 (no decimal point to find on the keypad).
   Fields marked data-cents do this while someone types. It can be switched off in 更多 → 金额输入 (then the keypad has a point again). */
function centsOn(){try{return localStorage.getItem("pocketledger.cents")!=="off"}catch(e){return true}}
(function(){
  document.addEventListener("input",function(e){
    var t=e.target;if(!t||!t.hasAttribute||!t.hasAttribute("data-cents")||!e.inputType||e.inputType.indexOf("Paste")>=0||!centsOn())return;
    var d=String(t.value).replace(/\D/g,"").replace(/^0+/,"").slice(0,10);
    if(!d){t.value="";return}
    while(d.length<3)d="0"+d;
    t.value=d.slice(0,-2)+"."+d.slice(-2);
  });
  document.addEventListener("focusin",function(e){
    var t=e.target;if(!t||!t.hasAttribute||!t.hasAttribute("data-cents"))return;
    var on=centsOn();if(!t.hasAttribute("data-kp"))t.setAttribute("inputmode",on?"numeric":"decimal");
    if(on&&t.value!==""){var n=Number(t.value);if(isFinite(n)&&n>=0)t.value=n.toFixed(2)}     /* a value filled in for you (an old expense) shows its two decimals, so backspace works on cents */
  });
})();
PL.module({
  id:"inputset",
  title:"金额输入",
  settings:[{id:"inputSet",label:"金额输入",sub:function(){return tl(centsOn()?"按分输入":"用小数点")},
    html:'<div class="card" id="inputSet"><h2>金额输入</h2><label class="chk"><input type="checkbox" id="centsOn">按分输入：打 1120 就是 11.20，键盘上不用找小数点</label><p class="msg">用在记账、一键按钮的金额、还款和固定支出的金额。关掉后金额栏恢复成带小数点的键盘。</p><label class="chk" style="margin-top:12px"><input type="checkbox" id="kpadOn">用 app 里的数字键盘</label><p class="msg">关掉后用手机自带的键盘。打字的栏位一直用手机键盘。</p></div>'}],
  init:function(){
    var c=$("centsOn");c.checked=centsOn();
    c.addEventListener("change",function(){try{if(c.checked)localStorage.removeItem("pocketledger.cents");else localStorage.setItem("pocketledger.cents","off")}catch(e){}refreshPops()});
  },
  en:{exact:{"金额输入":"Amount entry","按分输入":"Cents","用小数点":"Decimal point","按分输入：打 1120 就是 11.20，键盘上不用找小数点":"Type to the cent: 1120 reads 11.20 - no decimal point on the keypad","用在记账、一键按钮的金额、还款和固定支出的金额。关掉后金额栏恢复成带小数点的键盘。":"Used for expense, quick-button, repayment and recurring amounts. Switched off, the amount fields go back to a keypad with a decimal point.","用 app 里的数字键盘":"Use the app's number keypad","关掉后用手机自带的键盘。打字的栏位一直用手机键盘。":"Switched off, the phone's keyboard is used. Text fields always use the phone's keyboard."}}
});

/* the look: "soft" (raised and pressed-in surfaces, the default) or "classic" (the flat look), and light / dark (follows the phone unless chosen).
   Kept on this device only. index.html sets the two attributes before the first paint; this keeps the status-bar colour in step and draws the setting. */
function lookNow(){try{return localStorage.getItem("pocketledger.look")==="classic"?"classic":"soft"}catch(e){return "soft"}}
function themeNow(){try{var t=localStorage.getItem("pocketledger.theme");return t==="light"||t==="dark"?t:""}catch(e){return ""}}
function applyLook(){
  var d=document.documentElement,l=lookNow(),t=themeNow();
  d.setAttribute("data-look",l);if(t)d.setAttribute("data-theme",t);else d.removeAttribute("data-theme");
  var m=document.querySelectorAll('meta[name="theme-color"]'),c=l==="soft"?["#e8ebf1","#25282e"]:["#f2f2f7","#000000"];
  if(m[0])m[0].setAttribute("content",t==="dark"?c[1]:c[0]);if(m[1])m[1].setAttribute("content",t==="light"?c[0]:c[1]);
}
applyLook();
PL.module({
  id:"lookset",
  title:"外观",
  settings:[{id:"lookSet",label:"外观",sub:function(){return tl(lookNow()==="soft"?"柔和":"经典")+" · "+tl({"":"跟随手机",light:"浅色",dark:"深色"}[themeNow()])},
    html:'<div class="card" id="lookSet"><h2>外观</h2><label>主题</label><div class="seg" id="lookSeg"><button data-lk="soft">柔和</button><button data-lk="classic">经典</button></div><label style="margin-top:14px">明暗</label><div class="seg" id="themeSeg"><button data-th="">跟随手机</button><button data-th="light">浅色</button><button data-th="dark">深色</button></div><p class="msg">柔和：一种颜色的底，卡片凸起来，输入框凹下去。经典：原来的样子。这个选择只存在这台设备上。</p></div>'}],
  init:function(){
    function draw(){
      Array.prototype.forEach.call($("lookSeg").children,function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-lk")===lookNow()))});
      Array.prototype.forEach.call($("themeSeg").children,function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-th")===themeNow()))});
    }
    $("lookSet").addEventListener("click",function(e){
      var b=e.target.closest&&e.target.closest("button");if(!b)return;
      try{
        if(b.hasAttribute("data-lk"))localStorage.setItem("pocketledger.look",b.getAttribute("data-lk"));
        else if(b.hasAttribute("data-th")){var t=b.getAttribute("data-th");if(t)localStorage.setItem("pocketledger.theme",t);else localStorage.removeItem("pocketledger.theme")}
        else return;
      }catch(er){}
      applyLook();draw();refreshPops();
    });
    draw();
  },
  en:{exact:{"外观":"Appearance","主题":"Theme","柔和":"Soft","经典":"Classic","明暗":"Light or dark","跟随手机":"Follow the phone","浅色":"Light","深色":"Dark","柔和：一种颜色的底，卡片凸起来，输入框凹下去。经典：原来的样子。这个选择只存在这台设备上。":"Soft: one colour, cards stand up, fields are pressed in. Classic: the look from before. This choice is kept on this device only."}}
});

/* pull a pop-out window down to close it (the same as its 完成 / 取消 button). The pull starts on the title bar, or anywhere while the content is scrolled to the top. */
(function(){
  var panel=null,sheet=null,x0=0,y0=0,t0=0,dy=0,dragging=false,dead=false;
  function scrolled(el){for(;el&&el!==panel;el=el.parentElement)if(el.scrollTop>0)return true;return false}
  function reset(){if(panel){panel.style.transform="";panel.style.transition=""}panel=sheet=null;dragging=false}
  document.addEventListener("touchstart",function(e){
    if(panel)return;
    var t=e.target,p=t.closest&&t.closest(".sheet.on .shpanel");
    if(!p||e.touches.length!==1||t.closest("input,textarea,select"))return;
    panel=p;sheet=p.parentElement;x0=e.touches[0].clientX;y0=e.touches[0].clientY;t0=Date.now();dy=0;dead=scrolled(t);
  },{passive:true});
  document.addEventListener("touchmove",function(e){
    if(!panel||dead)return;
    var x=e.touches[0].clientX-x0;dy=e.touches[0].clientY-y0;
    if(!dragging){
      if(Math.abs(x)<8&&Math.abs(dy)<8)return;
      if(dy<=0||Math.abs(x)>Math.abs(dy)){dead=true;return}   /* scrolling up or sideways: leave it alone */
      dragging=true;panel.style.transition="none";
    }
    if(e.cancelable)e.preventDefault();
    panel.style.transform="translateY("+Math.max(0,dy)+"px)";
  },{passive:false});
  function end(e){
    if(!panel)return;
    if(!dragging){reset();return}
    var p=panel,s=sheet,go=e.type==="touchend"&&(dy>110||(dy>40&&dy/Math.max(1,Date.now()-t0)>0.5));
    p.style.transition="transform .2s ease-out";p.style.transform=go?"translateY(100%)":"";
    dragging=false;
    setTimeout(function(){
      if(go){var b=s.querySelector(".shbar [data-close]");if(b){s.setAttribute("data-noanim","1");b.click();s.removeAttribute("data-noanim")}}
      reset();
    },200);
  }
  document.addEventListener("touchend",end);
  document.addEventListener("touchcancel",end);
})();
