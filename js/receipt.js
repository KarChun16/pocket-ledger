/* receipt.js
   「粘贴收据」 in 记一笔: another app (FM Chat on the Mac) reads a receipt and copies one piece of JSON; here it fills the form, and nothing is saved until 记下来 is tapped.
     {"type":"pocket-ledger.receipt","v":1,"date":"2026-01-15","time":"12:41","merchant":"Restoran ABC","amount":12.30,"currency":"MYR","category":"Food","payment":"DuitNow","receiptNo":"A-000123"}
     Optional: "items":[{"name":"Teh Ais","amount":"2.80"}, ...] or "items":"Teh Ais | 2.80\nNasi Lemak | 8.50" - the bought lines only (no tax, service, total). With two or more
     of them the form can take only the ticked ones; tax, service and discount (total minus the lines) are shared out in proportion.
     "itemsChecked":"1" = the other app checked that the lines add up to a number printed on the receipt. One unreadable price can shift all the prices below it by a line,
     so without that (or lines that add up to the total here) every price is marked to be checked and nothing is shared out.
     Only type, v and amount are needed; anything the other app could not read is left out or null, and the form says what is missing.
   The same receipt twice: the expense gets an id worked out from the receipt (merchant + number + date, or merchant + date + time + amount when there is no number),
     so a second paste finds the first one and is refused. A receipt with neither gets an ordinary id. The id comes from what was pasted, not from what was changed in the form afterwards.
     Ids are 1e14 .. 1.99e14: below the ids of the recurring expenses (2e14 and up, see isRecurId) and within the 15 digits a Google Sheet keeps.
   Everything here comes from the clipboard: it is only ever shown as text. */
(function(){
var TYPE="pocket-ledger.receipt",now=null;                  /* now = the receipt in the form: {id, pay, cur, noCat, noDate, noItem, noAmt, total, seen: itemsChecked, items:[{n: name, p: price or null, on}]} */

function str(v){return v===null||v===undefined||typeof v==="object"?"":String(v).trim()}
function key(s){return str(s).normalize("NFKC").toLowerCase().replace(/\s+/g,"")}
function amount(v){
  if(typeof v==="string"){v=v.replace(/^\s*(RM|MYR)\s*/i,"").replace(/,/g,"").trim();if(!/^\d+(\.\d+)?$/.test(v))return 0}
  v=Number(v);return isFinite(v)&&v>0?Math.round(v*100)/100:0;
}
/* the lines of the receipt; p = null when the price could not be read (0 is a real price: a free item) */
function lines(v){
  if(typeof v==="string")v=v.split(/\r?\n/);
  if(!Array.isArray(v))return [];
  return v.slice(0,200).map(function(x){
    var n,a;
    if(x&&typeof x==="object"){n=str(x.name);a=x.amount}
    else{x=str(x);var i=x.lastIndexOf("|");n=i<0?x:x.slice(0,i).trim();a=i<0?"":x.slice(i+1)}
    var t=str(a).replace(/^(RM|MYR)\s*/i,"").replace(/,/g,"");
    return {n:n.replace(/\s+/g," ").slice(0,80),p:/^\d+(\.\d+)?$/.test(t)?Math.round(t*100)/100:null,on:true};
  }).filter(function(x){return x.n||x.p});
}
/* what the ticked lines cost: {amt, how} - how: "all" everything, "exact" the lines add up to the total, "share" tax / service / discount shared out,
   "sum" only added up, because the rest cannot be worked out (no total, prices not checked, or the lines are too far from the total to be complete);
   ok = the prices belong to their lines */
function part(){
  var on=0,sum=0,mine=0,gap=false;
  now.items.forEach(function(x){if(x.p===null)gap=true;else sum+=x.p;if(x.on){on++;mine+=x.p||0}});
  var T=now.total,k=T&&sum?T/sum:0,o={on:on,far:T>0&&sum>0&&(k<0.5||k>1.21),ok:!gap&&(now.seen||(T>0&&Math.abs(T-sum)<0.005)),sum:Math.round(sum*100)/100};
  if(on===now.items.length&&T){o.amt=T;o.how="all"}
  else if(!T||!o.ok||o.far){o.amt=mine;o.how="sum"}
  else{o.amt=mine*k;o.how=Math.abs(T-sum)<0.005?"exact":"share"}
  o.amt=Math.round(o.amt*100)/100;return o;
}
function money(n){return now.cur?now.cur+" "+n.toFixed(2):rm(n)}
function drawItems(){
  var el=$("rcItems"),L=now&&now.items.length>1?now.items:[];
  el.hidden=!L.length;el.open=false;$("rcList").textContent="";if(!L.length)return;
  $("rcList").className=part().ok?"":"ask";
  L.forEach(function(x,i){
    var l=document.createElement("label"),c=document.createElement("input"),n=document.createElement("span"),p=document.createElement("b");
    l.className="chk rcit";c.type="checkbox";c.checked=x.on;c.setAttribute("data-i",i);n.textContent=x.n||"—";
    p.textContent=x.p===null?tl("价钱没读到"):x.p.toFixed(2);if(x.p===null)p.className="no";
    l.appendChild(c);l.appendChild(n);l.appendChild(p);$("rcList").appendChild(l);
  });
  itemSum();
}
function itemSum(){
  var o=part(),all=o.on===now.items.length,t=[],w=!o.ok;
  $("rcSum").textContent=all?tl("只有一部分是我的（共 {0} 项）",now.items.length):tl("我的：{0} / {1} 项 · {2}",o.on,now.items.length,money(o.amt));
  $("rcAll").textContent=all?tl("全不选"):tl("全选");
  if(!o.ok)t.push(tl("价钱可能对错了行，请对着收据核对，金额可以自己改。"));
  if(o.on&&o.how==="share")t.push(tl("税、服务费和折扣已按比例算进去。"));
  else if(o.on&&o.how==="sum")t.push(tl("这里只加了选中的，不含税和服务费。"));
  $("rcHow").textContent=t.join(" ");$("rcHow").className="msg"+(w?" rcwarn":"");
}
/* a tick changes the amount in the form (never for another currency: that one has to be converted first) */
function picked(){
  itemSum();
  if(!now.cur){var o=part();$("fa").value=o.amt>0?o.amt.toFixed(2):""}
  hint();note();
}
function realDate(s){
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(str(s));if(!m)return "";
  var d=new Date(+m[1],+m[2]-1,+m[3]);return d.getFullYear()===+m[1]&&d.getMonth()===+m[2]-1&&d.getDate()===+m[3]?m[0]:"";
}
/* cyrb53: a 53-bit number from a text, the same on every device */
function hash(s){
  var a=0xdeadbeef,b=0x41c6ce57;
  for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
  a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);
  return 4294967296*(2097151&b)+(a>>>0);
}
function idOf(r){
  var m=key(r.merchant),no=key(r.receiptNo),d=realDate(r.date),t=key(r.time),a=amount(r.amount),k="";
  if(m&&no)k=[m,no,d].join("|");
  else if(m&&d&&t&&a)k=[m,d,t,a.toFixed(2)].join("|");
  return k?1e14+hash(k)%99e12:0;
}
/* the text on the clipboard -> the receipt, or a message that says what is wrong */
function parse(text){
  var s=String(text||""),i=s.indexOf("{"),j=s.lastIndexOf("}"),r=null;
  if(i>=0&&j>i)try{r=JSON.parse(s.slice(i,j+1))}catch(e){}
  if(!r||r.type!==TYPE)return {err:tl("没有找到收据。先在 FM Chat 里复制收据，再回来粘贴。")};
  if(Number(r.v)!==1)return {err:tl("这张收据的格式比较新，请先更新 app。")};
  return {r:r};
}
function recorded(id){return id?S.expenses.filter(function(x){return Number(x.id)===id})[0]:null}
function dupText(x){return tl("这张收据已经记过了：{0} · {1} · {2}",x.date,x.item,rm(x.amt))}

function msg(t){$("rcMsg").textContent=t||"";$("rcMsg").hidden=!t}
function box(on){$("rcBox").hidden=!on;if(on)$("rcText").value=""}
/* what to check before saving; drawn again when the amount or the date is changed */
function note(){
  var n=$("rcNote");if(!now){n.hidden=true;n.textContent="";return}
  var out=[],warn=false,a=parseFloat($("fa").value),d=$("fd").value,miss=[];
  if(now.noAmt&&!(a>0))miss.push(tl("金额"));if(now.noItem)miss.push(tl("项目"));if(now.noDate)miss.push(tl("日期"));if(now.noCat)miss.push(tl("分类"));
  out.push(now.pay?tl("收据已填好（{0}），核对后点「记下来」。",now.pay):tl("收据已填好，核对后点「记下来」。"));
  if(now.cur){out.push(tl("收据是 {0}，请自己换成 RM 再填金额。",now.cur));warn=true}
  /* the lines add up to a printed number but the total is far from them: the total itself is often the misread one (cash, change, the first price) */
  var pt=now.items.length>1?part():null;
  if(pt&&pt.ok&&pt.far){out.push(tl("明细加起来是 {0}，跟总额 {1} 差很多，总额可能读错了，请对着收据核对。",money(pt.sum),money(now.total)));warn=true}
  if(miss.length){out.push(tl("收据上没读到：{0}。请自己选或填。",miss.join(tl("、"))));warn=true}
  if(d&&d>today()){out.push(tl("日期在今天之后，请核对。"));warn=true}
  var same=a>0?spent().filter(function(x){return x.date===d&&Math.abs(x.amt-a)<0.005}):[];
  if(same.length){out.push(tl("同一天已经有一笔 {0}：{1}。可能是同一笔。",rm(a),same.map(function(x){return x.item}).join(tl("、"))));warn=true}
  if(/pay\s*later/i.test(now.pay)){out.push(tl("这是 PayLater 付的。月结单如果会记成欠款，这里再记就重复了。"));warn=true}
  n.className="hint"+(warn?"":" good");n.textContent="";
  out.forEach(function(t){var p=document.createElement("div");p.textContent=t;n.appendChild(p)});
  n.hidden=false;
}
function take(text){
  var p=parse(text);if(p.err){msg(p.err);return false}
  var r=p.r,id=idOf(r),old=recorded(id);
  if(old){clear();box(false);msg(dupText(old));return true}
  var cur=str(r.currency).toUpperCase(),foreign=cur&&cur!=="MYR"&&cur!=="RM",a=amount(r.amount),d=realDate(r.date),c=key(r.category),
      cat=CATS.filter(function(x){return key(x)===c})[0]||"",item=str(r.merchant).replace(/\s+/g," ").slice(0,60);
  now={id:id,pay:str(r.payment).slice(0,40),cur:foreign?cur.slice(0,8):"",noAmt:!a&&!foreign,noItem:!item,noDate:!d,noCat:!cat,total:a,seen:r.itemsChecked===true||str(r.itemsChecked)==="1",items:lines(r.items)};
  $("fa").value=a&&!foreign?a.toFixed(2):"";$("fi").value=item;$("fd").value=d||today();if(cat)$("fc").value=cat;
  $("addMsg").textContent="";msg("");box(false);$("skip").hidden=true;                 /* a receipt was paid: 我忍住了 makes no sense here */
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();   /* the number keypad goes away, so the whole form can be checked */
  drawItems();hint();note();return true;
}
/* forget the receipt; with wipe also empty the form, so its numbers never stay behind for the next expense */
function clear(wipe){
  if(now&&wipe){$("fa").value="";$("fi").value="";$("fd").value=today();$("liveHint").hidden=true;$("addMsg").textContent=""}
  if(now&&editId===null&&convId===null)$("skip").hidden=false;
  now=null;drawItems();note();
}
function paste(){
  msg("");
  var ask=function(){box(true);msg(tl("请把收据粘贴在这里。"));$("rcText").focus()};
  if(!navigator.clipboard||!navigator.clipboard.readText){ask();return}
  try{navigator.clipboard.readText().then(function(t){if(sheetOpen("Entry")&&editId===null&&convId===null&&!take(t))box(true)},ask)}catch(e){ask()}
}

PL.receipt={
  id:function(){return now?now.id:0},
  recorded:function(){var x=now?recorded(now.id):null;return x?dupText(x):""},      /* it may have arrived from another device while the form was open */
  done:function(){clear()},
  take:take,idOf:idOf
};
PL.module({
  id:"receipt",
  title:"粘贴收据",
  init:function(){
    $("rcPaste").addEventListener("mousedown",function(e){e.preventDefault()});       /* the amount keeps the focus: otherwise the keypad closes under the finger, the window drops and the tap misses */
    $("rcPaste").addEventListener("click",paste);
    $("rcText").addEventListener("input",function(){if(this.value.trim())take(this.value)});
    $("rcList").addEventListener("change",function(e){var i=e.target.getAttribute("data-i");if(now&&i!==null){now.items[+i].on=e.target.checked;picked()}});
    $("rcAll").addEventListener("click",function(){
      if(!now)return;
      var v=!now.items.every(function(x){return x.on});now.items.forEach(function(x){x.on=v});
      Array.prototype.forEach.call($("rcList").querySelectorAll("input"),function(c){c.checked=v});picked();
    });
    /* typed by hand while everything is ticked: that is the corrected total, so a later tick shares out the right one */
    $("fa").addEventListener("input",function(){
      if(now&&!now.cur&&now.items.length>1&&now.items.every(function(x){return x.on})){now.total=amount(this.value);$("rcList").className=part().ok?"":"ask";itemSum()}
      note();
    });
    $("fd").addEventListener("change",note);
    PL.on("sheet:close",function(name){if(name==="Entry"){clear(true);box(false);msg("")}});
  },
  en:{
    exact:{"粘贴收据":"Paste receipt","金额":"Amount","全选":"Select all","全不选":"Clear all","价钱没读到":"no price",
      "税、服务费和折扣已按比例算进去。":"Tax, service charge and discount are shared out in proportion.",
      "价钱可能对错了行，请对着收据核对，金额可以自己改。":"Prices may be on the wrong lines. Check them against the receipt; you can change the amount.",
      "这里只加了选中的，不含税和服务费。":"This only adds up the ticked items, without tax or service charge.","收据内容":"Receipt text",
      "没有找到收据。先在 FM Chat 里复制收据，再回来粘贴。":"No receipt found. Copy the receipt in FM Chat first, then paste it here.",
      "这张收据的格式比较新，请先更新 app。":"This receipt uses a newer format. Update the app first.",
      "请把收据粘贴在这里。":"Paste the receipt here.",
      "收据已填好，核对后点「记下来」。":"Filled in from the receipt. Check it, then tap Save.",
      "日期在今天之后，请核对。":"The date is after today - please check.",
      "这是 PayLater 付的。月结单如果会记成欠款，这里再记就重复了。":"Paid with PayLater. If you also record the monthly statement as a debt, this would count twice."},
    tpl:{"只有一部分是我的（共 {0} 项）":"Only part of it is mine ({0} items)","我的：{0} / {1} 项 · {2}":"Mine: {0} of {1} items · {2}",
      "明细加起来是 {0}，跟总额 {1} 差很多，总额可能读错了，请对着收据核对。":"The items add up to {0}, far from the total of {1}. The total may be misread - please check the receipt.",
      "收据已填好（{0}），核对后点「记下来」。":"Filled in from the receipt ({0}). Check it, then tap Save.",
      "这张收据已经记过了：{0} · {1} · {2}":"This receipt is already recorded: {0} · {1} · {2}",
      "收据是 {0}，请自己换成 RM 再填金额。":"The receipt is in {0}. Convert it to RM and type the amount.",
      "收据上没读到：{0}。请自己选或填。":"Not found on the receipt: {0}. Please fill it in.",
      "同一天已经有一笔 {0}：{1}。可能是同一笔。":"There is already {0} on that day: {1}. It may be the same one."}
  }
});
})();
