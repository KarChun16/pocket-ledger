/* quick.js
   One-tap expense buttons on the home page (the money card).
     tap          a button with an amount records it at once; a button without one asks for the amount
     press & hold opens 记一笔 with the name, category and amount already in, to change before saving
     undo         5 seconds after a tap, a bar at the bottom takes it back
     编辑         rename, change the amount (empty = ask every time), category, order, delete, add
   A tap goes the same way as 记一笔: saved on the device first, then queued for the sheet - so it works offline and
   an undo is just a delete of the same id. Each button is one Records row (mod "qtile": text = name, val = amount (0 = ask),
   extra = {icon, cat, o: position}), so it syncs like the rest and stays far below the 500-character limit of a Records row.
   Until you change something the default buttons are only in the code; the first edit turns them into rows (plus one "qtilecfg" marker row).
   Nothing here has an amount in it: every button starts with the amount empty. */
(function(){
var CFG_ID=392000000000000;                              /* marks "the list was changed, do not show the built-in one" */
var DEFAULTS=[
  {name:"Kopi",icon:"☕",cat:"Drinks"},{name:"Zus Coffee",icon:"🥤",cat:"Drinks"},{name:"Terea",icon:"🚬",cat:"Smoking"},
  {name:"Breakfast",icon:"🍳",cat:"Food"},{name:"Lunch",icon:"🍜",cat:"Food"},{name:"Dinner",icon:"🍽️",cat:"Food"},
  {name:"Gas",icon:"⛽",cat:"Car"},{name:"Toll",icon:"🛣️",cat:"Toll"}
];
var editMode=false,editIdx=-1,undoTimer=null,undoFn=null,heldTimer=null,held=false;

function tiles(){
  var rows=PL.rec.list("qtile").map(function(r){var x=PL.rec.data(r);return {id:r.id,name:r.text,icon:x.icon||"",cat:x.cat||"Food",amt:+r.val>0?r.val:"",o:+x.o||0}});
  if(!rows.length&&!PL.rec.get(CFG_ID))return DEFAULTS.map(function(d,i){return {id:"d"+i,name:d.name,icon:d.icon,cat:d.cat,amt:"",o:i,virtual:true}});
  return rows.sort(function(a,b){return a.o-b.o||a.id-b.id});
}
function put(t,id){return PL.rec.add({id:id,mod:"qtile",date:"2000-01-01",val:amtOf(t)||0,text:t.name,extra:{icon:t.icon,cat:t.cat,o:t.o}})}
function ensureReal(){                                   /* the first change turns the built-in list into rows */
  var l=tiles();if(!l.length||!l[0].virtual)return;
  PL.rec.add({id:CFG_ID,mod:"qtilecfg",date:"2000-01-01"});
  l.forEach(function(t,i){put({name:t.name,icon:t.icon,cat:t.cat,amt:"",o:i})});
}
function rm0c(n){return n%1===0?rm0(n):rm(n)}                /* RM 12 or RM 12.50 - short, it has to fit a small button */
function amtOf(t){return +t.amt>0?Math.round(+t.amt*100)/100:0}

/* ---- the card ---- */
function drawTotals(){
  var el=$("qTotals");if(!el||!PL.money)return;
  var t=PL.money.totals();
  var html=esc(tl("今天"))+' <b>'+esc(rm0(t.today))+'</b> · '+esc(tl("本月"))+' <b>'+esc(rm0(t.month))+'</b>';
  if(el._h!==html){el.innerHTML=html;el._h=html}
}
function draw(){
  var g=$("qGrid");if(!g)return;
  var l=tiles(),h="";
  l.forEach(function(t,i){
    h+='<button class="qtile" data-qi="'+i+'" aria-label="'+esc(t.name)+'" title="'+(amtOf(t)>0?"":esc(tl("每次问金额")))+'"><span class="qr"><span class="qi" aria-hidden="true">'+PL.icon(t.icon||"•")+'</span>'+(amtOf(t)>0?'<span class="qa">'+esc(rm0c(amtOf(t)))+'</span>':"")+'</span><span class="qn">'+esc(t.name)+'</span></button>';
  });
  h+=editMode?'<button class="qtile qother" id="qNew"><span class="qn">'+esc(tl("＋ 新增按钮"))+'</span></button>':'<button class="qtile qother" id="openEntry"><span class="qn">'+esc(tl("＋ 记一笔"))+'</span></button>';
  g.classList.toggle("edit",editMode);
  if(g._h!==h){g.innerHTML=h;g._h=h}
  $("qEdit").textContent=tl(editMode?"完成":"编辑");
  $("qFoot").hidden=!editMode;
  drawTotals();
}

/* ---- recording ---- */
function buzz(){try{if(navigator.vibrate)navigator.vibrate(15)}catch(e){}}
function flash(i){var b=document.querySelector('.qtile[data-qi="'+i+'"]');if(!b)return;b.classList.add("ok");setTimeout(function(){b.classList.remove("ok")},1000)}
function bar(){
  var b=$("undoBar");
  if(!b){
    b=document.createElement("div");b.id="undoBar";b.className="undobar";b.setAttribute("role","status");b.setAttribute("aria-live","polite");
    b.innerHTML='<div><span id="ubTxt"></span><small id="ubSub" hidden></small></div><button id="ubBtn"></button>';
    document.body.appendChild(b);
    $("ubBtn").addEventListener("click",function(){var f=undoFn;hideBar();if(f)f()});
  }
  return b;
}
function hideBar(){clearTimeout(undoTimer);undoFn=null;var b=$("undoBar");if(b)b.classList.remove("show")}
function showBar(text,sub,btn,fn,bad,ms){
  var b=bar();
  $("ubTxt").textContent=text;$("ubSub").textContent=sub||"";$("ubSub").hidden=!sub;$("ubBtn").textContent=btn;
  b.classList.toggle("bad",!!bad);undoFn=fn;
  b.classList.remove("show");void b.offsetWidth;b.classList.add("show");
  clearTimeout(undoTimer);undoTimer=setTimeout(hideBar,ms||5000);
}
function record(i,t,amt){
  var rec={id:Date.now(),date:today(),item:t.name,cat:t.cat,amt:Math.round(amt*100)/100};
  var r=PL.money.add(rec);
  flash(i);buzz();drawTotals();
  showBar(tl("已记 {0} · {1}",t.name,rm(rec.amt)),r.warn,tl("撤销"),function(){PL.money.remove(rec.id);drawTotals();toast(tl("已撤销"),t.name+" · "+rm(rec.amt))},r.bad,r.warn?7000:5000);
}
function press(i){
  var t=tiles()[i];if(!t)return;
  var a=amtOf(t);
  if(a>0)record(i,t,a);
  else PL.money.prefill({item:t.name,cat:t.cat});            /* no amount set: ask for it */
}
function hold(i){
  var t=tiles()[i];if(!t)return;
  PL.money.prefill({item:t.name,cat:t.cat,amt:amtOf(t)});
}

/* ---- edit window ---- */
function catOptions(sel){return PL.money.cats.map(function(c){return '<option value="'+esc(c)+'"'+(c===sel?" selected":"")+'>'+esc(c)+'</option>'}).join("")}
function openEdit(i){
  var l=tiles(),isNew=i<0,t=isNew?{icon:"🍽️",name:"",amt:"",cat:"Food"}:l[i];
  if(!isNew&&!t)return;
  editIdx=i;
  PL.popup("quickEdit","按钮",'<div class="card" id="quickEdit"><div id="quickEditBody"></div></div>');
  PL.popTitle("quickEdit","按钮","⚡");
  $("quickEditBody").innerHTML='<div class="grid"><div><label for="qeIcon">'+esc(tl("图标（一个表情）"))+'</label><input id="qeIcon" maxlength="4" value="'+esc(t.icon||"")+'"></div>'+
    '<div><label for="qeName">'+esc(tl("名称"))+'</label><input id="qeName" maxlength="24" value="'+esc(t.name)+'"></div>'+
    '<div><label for="qeAmt">'+esc(tl("金额 (RM)，留空 = 每次问"))+'</label><input id="qeAmt" type="text" inputmode="numeric" data-cents autocomplete="off" value="'+(amtOf(t)>0?amtOf(t):"")+'"></div>'+
    '<div><label for="qeCat">'+esc(tl("分类"))+'</label><select id="qeCat">'+catOptions(t.cat)+'</select></div></div>'+
    '<div class="row" style="margin-top:14px"><button class="btn grow" id="qeSave">'+esc(tl(isNew?"添加":"保存"))+'</button>'+(isNew?"":'<button class="btn ghost" id="qeLeft" aria-label="'+esc(tl("往前移"))+'"'+(i===0?" disabled":"")+'>←</button><button class="btn ghost" id="qeRight" aria-label="'+esc(tl("往后移"))+'"'+(i===l.length-1?" disabled":"")+'>→</button>')+'</div>'+
    (isNew?"":'<div class="row" style="margin-top:10px"><button class="btn ghost grow" id="qeDel">'+esc(tl("删除这个按钮"))+'</button></div>')+'<div class="msg" id="qeMsg"></div>';
  openPop("quickEdit");
}
function editClick(e){
  var b=e.target.closest&&e.target.closest("button");if(!b)return;
  var i=editIdx;
  if(b.id==="qeSave"){
    var name=$("qeName").value.trim(),a=parseFloat($("qeAmt").value);
    if(!name){$("qeMsg").textContent=tl("请填名称");return}
    if($("qeAmt").value.trim()!==""&&!(a>=0)){$("qeMsg").textContent=tl("金额请填 0 或更大的数字");return}
    ensureReal();
    var l=tiles(),t={name:name,icon:$("qeIcon").value.trim(),cat:$("qeCat").value,amt:$("qeAmt").value.trim()===""||a===0?"":Math.round(a*100)/100};
    if(i<0){t.o=l.length?l[l.length-1].o+1:0;put(t)}
    else{t.o=l[i].o;put(t,l[i].id)}
    closeSheet("P_quickEdit");
  }else if(b.id==="qeLeft"||b.id==="qeRight"){
    ensureReal();
    var l2=tiles(),j=i+(b.id==="qeLeft"?-1:1);
    if(j<0||j>=l2.length)return;
    var a1=l2[i],b1=l2[j];                                   /* swap the two positions */
    put({name:a1.name,icon:a1.icon,cat:a1.cat,amt:a1.amt,o:b1.o},a1.id);put({name:b1.name,icon:b1.icon,cat:b1.cat,amt:b1.amt,o:a1.o},b1.id);
    editIdx=j;closeSheet("P_quickEdit");
  }else if(b.id==="qeDel"){
    ensureReal();
    var l3=tiles(),gone=l3[i];
    PL.rec.del(gone.id);closeSheet("P_quickEdit");
    showBar(tl("已删除 {0}",gone.name),"",tl("撤销"),function(){put(gone,gone.id);draw()},false,6000);
  }else return;
  draw();
}

/* ---- wiring ---- */
function init(){
  var g=$("qGrid");
  g.addEventListener("pointerdown",function(e){
    var b=e.target.closest&&e.target.closest(".qtile[data-qi]");if(!b||editMode)return;
    held=false;clearTimeout(heldTimer);
    heldTimer=setTimeout(function(){held=true;buzz();hold(+b.getAttribute("data-qi"))},500);
  });
  ["pointerup","pointerleave","pointercancel","pointermove"].forEach(function(ev){g.addEventListener(ev,function(){clearTimeout(heldTimer)})});
  g.addEventListener("contextmenu",function(e){e.preventDefault()});
  g.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest(".qtile");if(!b)return;
    if(held){held=false;e.preventDefault();return}                          /* the press that opened the window is not also a tap */
    if(b.id==="qNew"){openEdit(-1);return}
    var i=b.getAttribute("data-qi");if(i===null)return;
    if(editMode)openEdit(+i);else press(+i);
  });
  $("qEdit").addEventListener("click",function(){editMode=!editMode;draw()});
  $("qReset").addEventListener("click",function(){
    var b=$("qReset");
    if(b.getAttribute("data-sure")!=="1"){b.setAttribute("data-sure","1");b.textContent=tl("再按确认");setTimeout(function(){if(b.isConnected){b.removeAttribute("data-sure");b.textContent=tl("恢复默认按钮")}},3000);return}
    PL.rec.list("qtile").forEach(function(r){PL.rec.del(r.id)});PL.rec.del(CFG_ID);b.removeAttribute("data-sure");b.textContent=tl("恢复默认按钮");draw();
  });
  document.addEventListener("click",function(e){if(e.target.closest&&e.target.closest("#quickEditBody"))editClick(e)});
  PL.on("money",drawTotals);PL.on("data",draw);PL.on("show:log",draw);PL.on("synced",draw);
  draw();
}

PL.module({
  id:"quick",
  title:"一键记账",
  init:init,
  en:{
    exact:{"每次问金额":"Ask each time","＋ 记一笔":"+ Add entry","＋ 新增按钮":"+ New button","编辑":"Edit","完成":"Done","撤销":"Undo","已撤销":"Undone","图标（一个表情）":"Icon (one emoji)","名称":"Name","金额 (RM)，留空 = 每次问":"Amount (RM), empty = ask each time","分类":"Category","添加":"Add","保存":"Save","往前移":"Move earlier","往后移":"Move later","删除这个按钮":"Delete this button","请填名称":"Please enter a name","金额请填 0 或更大的数字":"Amount must be 0 or more","恢复默认按钮":"Reset buttons","再按确认":"Tap again to confirm","按钮":"Button","今天":"Today","本月":"This month"},
    tpl:{"已记 {0} · {1}":"Added {0} · {1}","已删除 {0}":"Deleted {0}"}
  }
});
PL.quick={tiles:tiles};   /* for tests */
})();
