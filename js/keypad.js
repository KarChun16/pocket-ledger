/* keypad.js
   The app's own number keypad, used on touch screens for every number field, so it looks the same everywhere.
   Text fields keep the phone's keyboard. Switched off in 更多 → 金额输入 (localStorage "pocketledger.kpad" = "off").
   A field is prepared before it is ever touched (type=text + inputmode=none), so the phone's keyboard never flashes up.
   Keys always add and remove at the end of the value, and fire the same "input" events typing would,
   so cents mode and the live hints keep working. */
(function(){
var pad=null,cur=null,before="";
function enabled(){
  try{if(localStorage.getItem("pocketledger.kpad")==="off")return false}catch(e){}
  return window.matchMedia("(pointer: coarse)").matches;
}
function isNum(el){return el.tagName==="INPUT"&&(el.type==="number"||/^(decimal|numeric)$/.test(el.getAttribute("inputmode")||""))}
/* "cents": digits and 00; "dec": digits and a point; "int": digits only */
function kindOf(el){
  if(el.hasAttribute("data-cents"))return centsOn()?"cents":"dec";
  return el.getAttribute("data-kpim")==="numeric"?"int":"dec";
}
function prepare(el){
  if(el.hasAttribute("data-kp")||!isNum(el))return;
  el.setAttribute("data-kp","");
  el.setAttribute("data-kptype",el.getAttribute("type")||"text");
  el.setAttribute("data-kpim",el.getAttribute("inputmode")||"decimal");
  el.type="text";el.setAttribute("inputmode","none");el.setAttribute("autocomplete","off");
}
function restore(el){
  el.type=el.getAttribute("data-kptype");el.setAttribute("inputmode",el.getAttribute("data-kpim"));
  ["data-kp","data-kptype","data-kpim"].forEach(function(a){el.removeAttribute(a)});
}
function prepareAll(root){
  if(!enabled())return;
  if(root.tagName==="INPUT")prepare(root);
  else if(root.querySelectorAll)Array.prototype.forEach.call(root.querySelectorAll("input"),prepare);
}

function build(){
  pad=document.createElement("div");pad.id="kpad";pad.hidden=true;
  var keys=["1","2","3","4","5","6","7","8","9","x","0","del"];
  pad.innerHTML='<div class="kpin"><div class="kpbar"><button type="button" data-k="ok"></button></div><div class="kpkeys">'+keys.map(function(k){
    return '<button type="button" data-k="'+k+'">'+(k==="del"?'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11v12H9l-6-6zM12 9.5l5 5M17 9.5l-5 5"/></svg>':k==="x"?"":k)+'</button>';
  }).join("")+'</div></div>';
  document.body.appendChild(pad);
  /* act on touch down and cancel the default, so the field keeps the focus and fast typing is not lost */
  function press(e){
    var b=e.target.closest&&e.target.closest("button");
    e.preventDefault();e.stopPropagation();
    if(b&&!b.disabled)key(b.getAttribute("data-k"),b);
  }
  pad.addEventListener("touchstart",press,{passive:false});
  pad.addEventListener("mousedown",press);
}
function key(k,btn){
  if(!cur)return;
  if(k==="ok"){cur.blur();close();return}
  var v=cur.value,type="insertText";
  if(k==="del"){v=v.slice(0,-1);type="deleteContentBackward"}
  else{
    var add=k==="x"?btn.textContent:k;
    if(add==="."){if(v.indexOf(".")>=0)return;if(!v)add="0."}
    else if(v==="0"&&add!=="00")v="";
    v+=add;
    if(cur.maxLength>0&&v.length>cur.maxLength)return;
  }
  cur.value=v;
  cur.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:type}));
  btn.classList.add("on");setTimeout(function(){btn.classList.remove("on")},90);
}
function open(el){
  if(!pad)build();
  if(cur&&cur!==el)commit();
  if(cur!==el){cur=el;before=el.value}
  var kind=kindOf(el),x=pad.querySelector('[data-k="x"]');
  x.textContent=kind==="cents"?"00":kind==="dec"?".":"";x.disabled=kind==="int";
  pad.querySelector('[data-k="ok"]').textContent=tl("完成");
  pad.hidden=false;document.body.classList.add("kp-on");
  setTimeout(function(){
    if(cur!==el)return;
    try{el.setSelectionRange(el.value.length,el.value.length)}catch(e){}
    var r=el.getBoundingClientRect(),top=pad.getBoundingClientRect().top;
    if(r.bottom>top-8||r.top<0)el.scrollIntoView({block:"center"});
  },60);
}
/* a value changed by the pad does not fire "change" by itself */
function commit(){if(cur&&cur.value!==before){before=cur.value;cur.dispatchEvent(new Event("change",{bubbles:true}))}}
function close(){
  if(!cur&&(!pad||pad.hidden))return;
  commit();cur=null;
  if(pad)pad.hidden=true;document.body.classList.remove("kp-on");
}

document.addEventListener("focusin",function(e){var t=e.target;if(t&&t.hasAttribute&&t.hasAttribute("data-kp"))open(t);else close()});
document.addEventListener("focusout",function(){setTimeout(function(){if(cur&&document.activeElement!==cur)close()},0)});
/* the field can be hidden without losing the focus (a window closes, another page is shown, the app locks) */
function gone(){setTimeout(function(){if(cur&&(!cur.isConnected||!cur.getClientRects().length||document.documentElement.classList.contains("locked"))){cur.blur();close()}},0)}
document.addEventListener("click",gone);
document.addEventListener("visibilitychange",function(){if(document.hidden&&cur){cur.blur();close()}});
PL.on("sheet:close",gone);

/* the switch in 更多 → 金额输入 */
PL.keypad={
  on:function(){try{return localStorage.getItem("pocketledger.kpad")!=="off"}catch(e){return true}},
  set:function(v){
    try{if(v)localStorage.removeItem("pocketledger.kpad");else localStorage.setItem("pocketledger.kpad","off")}catch(e){}
    if(v)prepareAll(document.body);else{close();Array.prototype.forEach.call(document.querySelectorAll("input[data-kp]"),restore)}
  }
};
PL.on("init",function(){
  var c=$("kpadOn");if(c){c.checked=PL.keypad.on();c.addEventListener("change",function(){PL.keypad.set(c.checked)})}
  prepareAll(document.body);
  new MutationObserver(function(list){list.forEach(function(m){Array.prototype.forEach.call(m.addedNodes,function(n){if(n.nodeType===1)prepareAll(n)})})}).observe(document.body,{childList:true,subtree:true});
});
})();
