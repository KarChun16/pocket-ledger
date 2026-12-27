/* receipt.js
   「粘贴收据」 in 记一笔: another app (FM Chat on the Mac) reads a receipt and copies one piece of JSON; here it fills the form, and nothing is saved until 记下来 is tapped.
     {"type":"pocket-ledger.receipt","v":1,"date":"2026-01-15","time":"12:41","merchant":"Restoran ABC","amount":12.30,"currency":"MYR","category":"Food","payment":"DuitNow","receiptNo":"A-000123"}
     Only type, v and amount are needed; anything the other app could not read is left out or null, and the form says what is missing.
   The same receipt twice: the expense gets an id worked out from the receipt (merchant + number + date, or merchant + date + time + amount when there is no number),
     so a second paste finds the first one and is refused. A receipt with neither gets an ordinary id. The id comes from what was pasted, not from what was changed in the form afterwards.
     Ids are 1e14 .. 1.99e14: below the ids of the recurring expenses (2e14 and up, see isRecurId) and within the 15 digits a Google Sheet keeps.
   Everything here comes from the clipboard: it is only ever shown as text. */
(function(){
var TYPE="pocket-ledger.receipt",now=null;                  /* now = the receipt in the form: {id, pay, cur, noCat, noDate, noItem, noAmt} */

function str(v){return v===null||v===undefined||typeof v==="object"?"":String(v).trim()}
function key(s){return str(s).normalize("NFKC").toLowerCase().replace(/\s+/g,"")}
function amount(v){
  if(typeof v==="string"){v=v.replace(/^\s*(RM|MYR)\s*/i,"").replace(/,/g,"").trim();if(!/^\d+(\.\d+)?$/.test(v))return 0}
  v=Number(v);return isFinite(v)&&v>0?Math.round(v*100)/100:0;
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
  if(now.noAmt)miss.push(tl("金额"));if(now.noItem)miss.push(tl("项目"));if(now.noDate)miss.push(tl("日期"));if(now.noCat)miss.push(tl("分类"));
  out.push(now.pay?tl("收据已填好（{0}），核对后点「记下来」。",now.pay):tl("收据已填好，核对后点「记下来」。"));
  if(now.cur){out.push(tl("收据是 {0}，请自己换成 RM 再填金额。",now.cur));warn=true}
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
  now={id:id,pay:str(r.payment).slice(0,40),cur:foreign?cur.slice(0,8):"",noAmt:!a&&!foreign,noItem:!item,noDate:!d,noCat:!cat};
  $("fa").value=a&&!foreign?a.toFixed(2):"";$("fi").value=item;$("fd").value=d||today();if(cat)$("fc").value=cat;
  $("addMsg").textContent="";msg("");box(false);$("skip").hidden=true;                 /* a receipt was paid: 我忍住了 makes no sense here */
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();   /* the number keypad goes away, so the whole form can be checked */
  hint();note();return true;
}
/* forget the receipt; with wipe also empty the form, so its numbers never stay behind for the next expense */
function clear(wipe){
  if(now&&wipe){$("fa").value="";$("fi").value="";$("fd").value=today();$("liveHint").hidden=true;$("addMsg").textContent=""}
  if(now&&editId===null&&convId===null)$("skip").hidden=false;
  now=null;note();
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
    $("fa").addEventListener("input",note);$("fd").addEventListener("change",note);
    PL.on("sheet:close",function(name){if(name==="Entry"){clear(true);box(false);msg("")}});
  },
  en:{
    exact:{"粘贴收据":"Paste receipt","金额":"Amount","收据内容":"Receipt text",
      "没有找到收据。先在 FM Chat 里复制收据，再回来粘贴。":"No receipt found. Copy the receipt in FM Chat first, then paste it here.",
      "这张收据的格式比较新，请先更新 app。":"This receipt uses a newer format. Update the app first.",
      "请把收据粘贴在这里。":"Paste the receipt here.",
      "收据已填好，核对后点「记下来」。":"Filled in from the receipt. Check it, then tap Save.",
      "日期在今天之后，请核对。":"The date is after today - please check.",
      "这是 PayLater 付的。月结单如果会记成欠款，这里再记就重复了。":"Paid with PayLater. If you also record the monthly statement as a debt, this would count twice."},
    tpl:{"收据已填好（{0}），核对后点「记下来」。":"Filled in from the receipt ({0}). Check it, then tap Save.",
      "这张收据已经记过了：{0} · {1} · {2}":"This receipt is already recorded: {0} · {1} · {2}",
      "收据是 {0}，请自己换成 RM 再填金额。":"The receipt is in {0}. Convert it to RM and type the amount.",
      "收据上没读到：{0}。请自己选或填。":"Not found on the receipt: {0}. Please fill it in.",
      "同一天已经有一笔 {0}：{1}。可能是同一笔。":"There is already {0} on that day: {1}. It may be the same one."}
  }
});
})();
