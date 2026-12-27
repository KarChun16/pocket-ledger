/* body.js
   Body measurements: weight (kg) every day or whenever you step on the scale, and the waist (cm) now and then.
   Data lives in Records:
     mod "body"  one row per date {id: BASE + yyyymmdd, date, val: weight kg (0 if no weight that day), extra: JSON {waist: cm, fat: %, muscle: %, visc: level}}
                 (the id is made from the date, so logging twice on one day changes that day's row - on every device alike)
                 fat / muscle / visc are the numbers a body-composition scale shows: body fat %, skeletal muscle %, visceral fat level. All optional.
     mod "bodycfg"  {id: CFG_ID, extra: JSON {height: cm}}   the height, entered once; BMI = latest weight / height squared
   The line on the chart is the average of the last 28 days, which hides the day-to-day ups and downs (water, salt, a big dinner). */
(function(){
var BASE=395000000000000,CFG_ID=398000000000000,HKEY="pocketledger.bodyhide";
var range=90,form={date:""},pick="fat";
var COMP=[{k:"fat",el:"bdF",name:"体脂",short:"体脂",unit:"%",min:3,max:70,label:"体脂折线图"},
          {k:"muscle",el:"bdMu",name:"骨骼肌",short:"肌肉",unit:"%",min:10,max:70,label:"骨骼肌折线图"},
          {k:"visc",el:"bdV",name:"内脏脂肪",short:"内脏",unit:"",min:1,max:30,label:"内脏脂肪折线图"}];

function num(n,d){return Number(n).toLocaleString("en-MY",{minimumFractionDigits:d||0,maximumFractionDigits:d===undefined?1:d})}
function pad(n){return String(n).padStart(2,"0")}
function addDays(date,n){var d=new Date(date+"T00:00:00");d.setDate(d.getDate()+n);return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate())}
function days(a,b){return Math.round((new Date(b+"T00:00:00")-new Date(a+"T00:00:00"))/86400000)}
function X(r){return PL.rec.data(r)}
function idOf(date){return BASE+Number(date.replace(/-/g,""))}
function rows(){return PL.rec.list("body")}
function weights(){return rows().filter(function(r){return r.val>0})}
function waists(){return rows().filter(function(r){return Number(X(r).waist)>0})}
function series(k){return rows().filter(function(r){return Number(X(r)[k])>0}).map(function(r){return {date:r.date,v:Number(X(r)[k])}})}
function height(){var r=PL.rec.get(CFG_ID),x=r?X(r):{};return Number(x.height)>0?Number(x.height):0}
function bmi(w){var h=height();return h&&w>0?w/Math.pow(h/100,2):0}
function hidden(){try{return localStorage.getItem(HKEY)==="1"}catch(e){return false}}
function setHidden(v){try{if(v)localStorage.setItem(HKEY,"1");else localStorage.removeItem(HKEY)}catch(e){}}
function kg(v){return hidden()?"•••":num(v,1)}
function sign(v){return (v>0?"+":v<0?"−":"")+num(Math.abs(v),1)}
/* average of the weights in the 28 days up to and including each date */
function movingAvg(list){
  return list.map(function(r){
    var a=0,n=0;list.forEach(function(q){if(q.date<=r.date&&days(q.date,r.date)<28){a+=q.val;n++}});
    return {date:r.date,v:a/n};
  });
}
function stats(){
  var w=weights(),t=today(),o={n:w.length};
  if(!w.length)return o;
  var last=w[w.length-1],prev=w.length>1?w[w.length-2]:null,ma=movingAvg(w);
  o.last=last;o.prev=prev;o.avg=ma[ma.length-1].v;o.first=w[0];
  o.min=w.reduce(function(m,r){return Math.min(m,r.val)},Infinity);
  var wk=null;w.forEach(function(r){var d=days(r.date,last.date);if(d>=7&&(!wk||d<days(wk.date,last.date)))wk=r});   /* the entry about a week before the last one */
  o.weekAgo=wk;o.ma=ma;o.ago=days(last.date,t);
  return o;
}

/* ---- chart ---- */
function chart(list,ma,opt){
  if(list.length<2)return '<p class="msg">'+esc(tl(opt.few))+'</p>';
  var W=320,H=150,P=14,t0=list[0].date,t1=list[list.length-1].date,span=Math.max(1,days(t0,t1));
  var vs=list.map(function(r){return r.v}).concat(ma?ma.map(function(m){return m.v}):[]),mn=Math.min.apply(null,vs),mx=Math.max.apply(null,vs);
  if(mx-mn<1){mx+=.5;mn-=.5}
  var pad2=(mx-mn)*.12;mn-=pad2;mx+=pad2;
  var X1=function(d){return P+days(t0,d)/span*(W-2*P)},Y1=function(v){return H-P-(v-mn)/(mx-mn)*(H-2*P)};
  var s='<svg class="bdchart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(tl(opt.label))+'">';
  for(var g=0;g<3;g++){var gy=P+g*(H-2*P)/2;s+='<line x1="'+P+'" x2="'+(W-P)+'" y1="'+gy.toFixed(1)+'" y2="'+gy.toFixed(1)+'" stroke="var(--line)" stroke-width=".6"/>'}
  s+=list.map(function(r){return '<circle cx="'+X1(r.date).toFixed(1)+'" cy="'+Y1(r.v).toFixed(1)+'" r="'+(list.length>60?2:3)+'" fill="'+(ma?"var(--muted)":"var(--accent)")+'" opacity="'+(ma?".5":"1")+'"/>'}).join("");
  if(ma&&ma.length>1)s+='<polyline fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="'+ma.map(function(m){return X1(m.date).toFixed(1)+","+Y1(m.v).toFixed(1)}).join(" ")+'"/>';
  else if(!ma)s+='<polyline fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" points="'+list.map(function(r){return X1(r.date).toFixed(1)+","+Y1(r.v).toFixed(1)}).join(" ")+'"/>';
  s+='</svg><div class="bdax"><small>'+esc(t0.slice(5))+'</small><small>'+num(mn+pad2,1)+' – '+num(mx-pad2,1)+' '+opt.unit+'</small><small>'+esc(t1.slice(5))+'</small></div>';
  return s;
}

/* ---- home card ---- */
function eye(){return '<button class="lkbtn" data-bdeye aria-label="'+esc(tl(hidden()?"显示数字":"隐藏数字"))+'" style="margin:0">'+PL.icon(hidden()?"🙈":"👁")+'</button>'}
function drawHome(el){
  var st=stats(),h='<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px"><h2 style="margin:0;font-size:13px;font-weight:600;color:var(--muted)">'+esc(tl("体重"))+'</h2><span class="qbtns">'+eye()+'<button class="lkbtn" id="bdAll" style="margin:0">'+esc(tl("全部 ›"))+'</button></span></div>';
  if(!st.n){
    h+='<p class="msg" style="margin:0 0 12px">'+esc(tl("还没有体重记录。"))+'</p><button class="btn" data-bdadd style="width:100%">'+esc(tl("＋ 记体重"))+'</button>';
  }else{
    var d=st.prev?st.last.val-st.prev.val:0;
    h+='<div class="bdhero"><div><b class="bdbig">'+kg(st.last.val)+'</b><small> kg</small></div><div class="bdside"><small>'+esc(tl("4 周平均"))+'</small><b>'+kg(st.avg)+'</b></div>'+
      (st.prev?'<div class="bdside"><small>'+esc(tl("比上次"))+'</small><b>'+(hidden()?"•••":sign(d))+'</b></div>':'')+'</div>';
    if(!hidden()&&st.ma.length>1)h+=spark(st.ma.slice(-30));
    h+='<div class="row" style="margin-top:12px"><button class="btn grow" data-bdadd>'+esc(tl(st.last.date===today()?"改今天的体重":"＋ 记体重"))+'</button></div>';
    if(st.ago>=3)h+='<p class="msg" style="margin:8px 0 0">'+esc(tl("上次记录是 {0} 天前",st.ago))+'</p>';
  }
  if(el._h!==h||!el.firstChild){var y=window.scrollY;el.innerHTML=h;el._h=h;if(window.scrollY!==y)window.scrollTo(0,y)}
}
function spark(ma){
  var W=300,H=44,mn=Math.min.apply(null,ma.map(function(m){return m.v})),mx=Math.max.apply(null,ma.map(function(m){return m.v}));if(mx-mn<.5){mx+=.25;mn-=.25}
  return '<svg class="bdspark" viewBox="0 0 '+W+' '+H+'" aria-hidden="true"><polyline fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" points="'+ma.map(function(m,i){return (4+i*(W-8)/(ma.length-1)).toFixed(1)+","+(H-4-(m.v-mn)/(mx-mn)*(H-8)).toFixed(1)}).join(" ")+'"/></svg>';
}

/* ---- the page ---- */
function drawPage(){
  var el=$("bdPage");if(!el)return;
  var st=stats(),h="";
  h+='<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">'+esc(tl("体重"))+'</h2><span class="qbtns">'+eye()+'<button class="btn small" data-bdadd>'+esc(tl("＋ 记体重"))+'</button></span></div>';
  if(!st.n)h+='<p class="msg">'+esc(tl("还没有体重记录。每天早上起床后、上厕所后称一次，数字最准。"))+'</p>';
  else{
    var tot=st.last.val-st.first.val,wk=st.weekAgo?st.last.val-st.weekAgo.val:null;
    h+='<div class="bdhero" style="margin-top:12px"><div><b class="bdbig">'+kg(st.last.val)+'</b><small> kg</small><div class="msg" style="margin:2px 0 0">'+esc(st.last.date.slice(5))+'</div></div><div class="bdside"><small>'+esc(tl("4 周平均"))+'</small><b>'+kg(st.avg)+'</b></div></div>';
    h+='<div class="seg" id="bdRange" style="margin:14px 0 6px">'+[[30,"30 天"],[90,"90 天"],[0,"全部"]].map(function(r){return '<button data-bdr="'+r[0]+'" aria-pressed="'+(range===r[0])+'">'+esc(tl(r[1]))+'</button>'}).join("")+'</div>';
    if(hidden())h+='<p class="msg">'+esc(tl("数字已隐藏。点上面的 🙈 显示。"))+'</p>';
    else{
      var from=range?addDays(st.last.date,-range):"",ws=weights().filter(function(r){return !from||r.date>=from});
      var pts=ws.map(function(r){return {date:r.date,v:r.val}}),ma=st.ma.filter(function(m){return !from||m.date>=from});
      h+=chart(pts,ma,{unit:"kg",label:"体重折线图",few:"记录两次以上才会画出折线图。"})+'<p class="msg">'+esc(tl("灰点是每天的体重，蓝线是 4 周平均（看趋势用这条，不要被一天的上下吓到）。"))+'</p>';
    }
    h+='<div class="stat" style="margin-top:10px"><div><small>'+esc(tl("最低"))+'</small><strong>'+kg(st.min)+'</strong></div><div><small>'+esc(tl("近 7 天变化"))+'</small><strong>'+(wk===null||hidden()?"—":sign(wk))+'</strong></div><div><small>'+esc(tl("总变化"))+'</small><strong>'+(st.n<2||hidden()?"—":sign(tot))+'</strong></div></div>';
  }
  h+='</div>';
  /* body composition: the scale's numbers, and the BMI worked out from the height */
  var sets=COMP.map(function(c){return series(c.k)}),anyc=sets.some(function(l){return l.length}),ht=height();
  if(!sets[COMP.map(function(c){return c.k}).indexOf(pick)].length)COMP.some(function(c,i){if(sets[i].length){pick=c.k;return true}});
  h+='<div class="card" id="bdComp"><h2>'+esc(tl("身体组成"))+'</h2>';
  if(!anyc)h+='<p class="msg">'+esc(tl("有体脂秤的话，记体重时可以顺便填体脂、骨骼肌和内脏脂肪，一个星期量一次就够了。"))+'</p>';
  h+='<div class="bdtiles">';
  COMP.forEach(function(c,i){
    var l=sets[i],a=l.length?l[l.length-1]:null,b=l.length>1?l[l.length-2]:null;
    h+='<button class="bdtile" data-bdc="'+c.k+'" aria-pressed="'+(anyc&&pick===c.k)+'"'+(a?'':' disabled')+'><small>'+esc(tl(c.name))+'</small><b>'+(a?(hidden()?"•••":num(a.v,1)):"—")+(a&&c.unit?'<i>'+c.unit+'</i>':'')+'</b><span>'+(a?esc((b&&!hidden()?sign(a.v-b.v)+" · ":"")+a.date.slice(5)):esc(tl("还没记")))+'</span></button>';
  });
  var bm=st.n?bmi(st.last.val):0;
  h+='<button class="bdtile" data-bdh><small>BMI</small><b>'+(bm?(hidden()?"•••":num(bm,1)):"—")+'</b><span>'+esc(ht?tl("身高 {0} cm ›",hidden()?"•••":num(ht)):tl("填身高 ›"))+'</span></button></div>';
  if(anyc&&!hidden()){
    var pc=COMP.filter(function(c){return c.k===pick})[0];
    h+=chart(series(pick),null,{unit:pc.unit,label:pc.label,few:"记录两次以上才会画出折线图。"});
  }
  if(anyc)h+='<p class="msg">'+esc(tl("体脂秤的数字是估算，看走势就好。每次在同一个时间量，才好比较。"))+'</p>';
  h+='</div>';
  /* waist */
  var wl=waists();
  h+='<div class="card" id="bdWaist"><h2>'+esc(tl("腰围"))+'</h2>';
  if(!wl.length)h+='<p class="msg">'+esc(tl("记体重时可以顺便填腰围（cm），一个月量一次就够了。"))+'</p>';
  else{
    var lw=wl[wl.length-1],pw=wl.length>1?wl[wl.length-2]:null;
    h+='<div class="bdhero"><div><b class="bdbig">'+(hidden()?"•••":num(X(lw).waist,1))+'</b><small> cm</small><div class="msg" style="margin:2px 0 0">'+esc(lw.date.slice(5))+'</div></div>'+(pw?'<div class="bdside"><small>'+esc(tl("比上次"))+'</small><b>'+(hidden()?"•••":sign(X(lw).waist-X(pw).waist))+'</b></div>':'')+'</div>';
    if(!hidden())h+=chart(wl.map(function(r){return {date:r.date,v:Number(X(r).waist)}}),null,{unit:"cm",label:"腰围折线图",few:"记录两次以上才会画出折线图。"});
  }
  h+='</div>';
  /* history */
  var all=rows().slice().reverse();
  h+='<div class="card"><h2>'+esc(tl("历史"))+'</h2>';
  if(!all.length)h+='<p class="msg">'+esc(tl("还没有记录。"))+'</p>';
  all.slice(0,60).forEach(function(r){
    var x=X(r),sub=[];if(r.val>0)sub.push(kg(r.val)+" kg");if(Number(x.waist)>0)sub.push(tl("腰围")+" "+(hidden()?"•••":num(x.waist,1))+" cm");
    COMP.forEach(function(c){if(Number(x[c.k])>0)sub.push(tl(c.short)+" "+(hidden()?"•••":num(x[c.k],1))+c.unit)});
    h+='<button class="rowbtn" data-bdedit="'+r.id+'"><span class="rbt">'+esc(r.date.slice(5))+'</span><span class="rbsub">'+esc(sub.join(" · "))+'</span><span class="rbc" aria-hidden="true">›</span></button>';
  });
  h+='</div>';
  if(el._h!==h||!el.firstChild){var y=window.scrollY;el.innerHTML=h;el._h=h;if(window.scrollY!==y)window.scrollTo(0,y)}
}

/* ---- the form ---- */
var FORM_HTML='<div class="card" id="bdForm"><label for="bdW">体重（kg）</label><div class="wkdur"><button class="x" data-bdm aria-label="−0.1">−</button><input type="number" inputmode="decimal" step="0.1" min="20" max="300" id="bdW"><button class="x" data-bdp aria-label="+0.1">+</button></div>'+
  '<div class="grid" style="margin-top:12px"><div><label for="bdWa">腰围 cm（可不填）</label><input type="number" inputmode="decimal" step="0.1" min="30" max="200" id="bdWa"></div><div><label for="bdD">日期</label><input type="date" id="bdD"></div></div>'+
  '<p class="bdsec">体脂秤的数字（可不填）</p>'+
  '<div class="bdg3"><div><label for="bdF">体脂 %</label><input type="number" inputmode="decimal" step="0.1" min="3" max="70" id="bdF"></div><div><label for="bdMu">骨骼肌 %</label><input type="number" inputmode="decimal" step="0.1" min="10" max="70" id="bdMu"></div><div><label for="bdV">内脏脂肪</label><input type="number" inputmode="decimal" step="0.5" min="1" max="30" id="bdV"></div></div>'+
  '<p class="msg" style="margin-top:8px">同一天再记一次，会改掉那一天的记录。</p>'+
  '<div class="row" style="margin-top:14px"><button class="btn grow" id="bdSave">保存</button></div><button class="btn ghost" id="bdDel" hidden style="margin-top:10px;width:100%;color:var(--bad)">删除这天</button><div class="msg" id="bdMsg"></div></div>';
var editing=null;
function openForm(id){
  var r=id?PL.rec.get(id):null,x=r?X(r):{},w=weights(),last=w.length?w[w.length-1]:null;
  editing=r?r.id:null;form.date=r?r.date:today();
  PL.popup("bdForm","记体重",FORM_HTML);PL.popTitle("bdForm",tl(r?"修改记录":"记体重"),"⚖️");
  var f=$("bdForm");if(!f.getAttribute("data-wired")){f.setAttribute("data-wired","1");f.addEventListener("click",formClick)}
  var cur=PL.rec.get(idOf(form.date));
  $("bdW").value=r?(r.val>0?r.val:""):(cur&&cur.val>0?cur.val:(last?last.val:""));
  $("bdWa").value=r?(x.waist||""):"";
  COMP.forEach(function(c){$(c.el).value=r?(x[c.k]||""):""});
  $("bdD").value=form.date;$("bdDel").hidden=!r;$("bdMsg").textContent="";
  if(LANG==="en")trNode(f);
  openPop("bdForm");
}
function formClick(e){
  var b=e.target.closest&&e.target.closest("button");if(!b)return;
  var w=$("bdW");
  if(b.hasAttribute("data-bdm"))w.value=Math.round(((Number(w.value)||0)-.1)*10)/10;
  else if(b.hasAttribute("data-bdp"))w.value=Math.round(((Number(w.value)||0)+.1)*10)/10;
  else if(b.id==="bdSave")save();
  else if(b.id==="bdDel"&&editing){
    if(b.getAttribute("data-sure")){PL.rec.del(editing);closeSheet("P_bdForm");toast(tl("已删除"),"")}
    else{b.setAttribute("data-sure","1");b.textContent=tl("再点一次确认删除");setTimeout(function(){b.removeAttribute("data-sure");b.textContent=tl("删除这天")},3000)}
  }
}
function save(){
  var wv=Number($("bdW").value),wa=Number($("bdWa").value),date=$("bdD").value||today(),msg=$("bdMsg");
  var cv={},anyc=false,bad="";
  COMP.forEach(function(c){
    var raw=$(c.el).value,v=Number(raw),ok=v>=c.min&&v<=c.max;
    cv[c.k]=ok?Math.round(v*10)/10:0;if(ok)anyc=true;
    if(raw!==""&&!ok&&!bad)bad=tl("{0}要在 {1}–{2} 之间",c.name,c.min,c.max);
  });
  if(!(wv>=20&&wv<=300)&&!(wa>=30&&wa<=200)&&!anyc&&!bad){msg.textContent=tl("请填体重（20–300 kg），或者只填其他一项");return}
  if(wv&&!(wv>=20&&wv<=300)){msg.textContent=tl("体重要在 20–300 kg 之间");return}
  if(wa&&!(wa>=30&&wa<=200)){msg.textContent=tl("腰围要在 30–200 cm 之间");return}
  if(bad){msg.textContent=bad;return}
  var old=PL.rec.get(idOf(date)),ox=old?X(old):{},x={};
  var same=!!(editing&&old&&old.id===editing);                           /* this very row is open, filled in: an emptied field is taken out. Otherwise an empty field keeps what the day already has */
  var waist=wa>0?Math.round(wa*10)/10:(same?0:Number(ox.waist)||0);if(waist>0)x.waist=waist;
  COMP.forEach(function(c){var v=cv[c.k]||(same?0:Number(ox[c.k])||0);if(v>0)x[c.k]=v});
  var val=wv>0?Math.round(wv*10)/10:(old&&!same?old.val:0);
  var r=PL.rec.add({id:idOf(date),mod:"body",date:date,time:"",val:val,extra:x});
  if(!r){msg.textContent=tl("保存失败，请检查日期");return}
  if(editing&&editing!==r.id)PL.rec.del(editing);                       /* the date was changed: the old day's row goes */
  closeSheet("P_bdForm");
  var st=stats(),d=st.prev&&val>0?st.last.val-st.prev.val:null;
  if(val>0)toast(tl("体重 {0} kg",hidden()?"•••":num(val,1)),d===null||hidden()?"":tl("比上次 {0} kg",sign(d)));
  else toast(tl("已保存"),date.slice(5));
}

/* ---- the height (entered once) ---- */
var HT_HTML='<div class="card" id="bdHt"><label for="bdH">身高（cm）</label><input type="number" inputmode="decimal" step="0.1" min="100" max="230" id="bdH">'+
  '<p class="msg" style="margin-top:8px">填一次就好。BMI = 体重 ÷ 身高²，用最新的体重自动算。</p>'+
  '<div class="row" style="margin-top:14px"><button class="btn grow" id="bdHSave">保存</button></div><div class="msg" id="bdHMsg"></div></div>';
function openHeight(){
  PL.popup("bdHt","身高",HT_HTML);PL.popTitle("bdHt",tl("身高"),"⚖️");
  var f=$("bdHt");if(!f.getAttribute("data-wired")){f.setAttribute("data-wired","1");f.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("button");if(b&&b.id==="bdHSave")saveHeight()})}
  $("bdH").value=height()||"";$("bdHMsg").textContent="";
  if(LANG==="en")trNode(f);
  openPop("bdHt");
}
function saveHeight(){
  var v=Number($("bdH").value);
  if(!(v>=100&&v<=230)){$("bdHMsg").textContent=tl("身高要在 100–230 cm 之间");return}
  v=Math.round(v*10)/10;
  PL.rec.add({id:CFG_ID,mod:"bodycfg",date:"2000-01-01",extra:{height:v}});
  closeSheet("P_bdHt");toast(tl("已保存"),tl("身高 {0} cm",num(v)));
}

function click(e){
  var b=e.target.closest&&e.target.closest("button");if(!b)return;
  if(b.hasAttribute("data-bdadd"))openForm();
  else if(b.hasAttribute("data-bdedit"))openForm(+b.getAttribute("data-bdedit"));
  else if(b.hasAttribute("data-bdeye")){setHidden(!hidden());$("bdHome")._h="";$("bdPage")._h="";PL.emit("data")}
  else if(b.hasAttribute("data-bdr")){range=Number(b.getAttribute("data-bdr"));$("bdPage")._h="";drawPage()}
  else if(b.hasAttribute("data-bdc")){pick=b.getAttribute("data-bdc");$("bdPage")._h="";drawPage()}
  else if(b.hasAttribute("data-bdh"))openHeight();
  else if(b.id==="bdAll")tab("body");
}

PL.module({
  id:"body",
  title:"身体",
  page:{group:"time",label:"身体",html:'<div id="bdPage"></div>'},
  show:function(){drawPage()},
  home:{id:"bdHome",html:"",render:drawHome,label:"体重"},
  init:function(){
    PL.on("data",function(){var pg=$("p-body");if(pg&&!pg.hidden)drawPage()});
    $("bdHome").addEventListener("click",click);
    $("p-body").addEventListener("click",click);
  },
  en:{
    exact:{"身体":"Body","体重":"Weight","还没有体重记录。":"No weight yet.","＋ 记体重":"+ Log weight","改今天的体重":"Change today's weight","记体重":"Log weight","修改记录":"Edit entry","4 周平均":"4-week average","比上次":"Since last",
      "还没有体重记录。每天早上起床后、上厕所后称一次，数字最准。":"No weight yet. Weigh yourself once in the morning, after the toilet - that is the most comparable number.","30 天":"30 days","90 天":"90 days","全部":"All","数字已隐藏。点上面的 🙈 显示。":"Numbers are hidden. Tap 🙈 above to show them.",
      "显示数字":"Show numbers","隐藏数字":"Hide numbers","体重折线图":"Weight chart","腰围折线图":"Waist chart","记录两次以上才会画出折线图。":"The chart appears after two or more entries.",
      "灰点是每天的体重，蓝线是 4 周平均（看趋势用这条，不要被一天的上下吓到）。":"Grey dots are each day's weight; the blue line is the 4-week average. Follow that line, not a single day.",
      "最低":"Lowest","近 7 天变化":"Last 7 days","总变化":"Total change","腰围":"Waist","记体重时可以顺便填腰围（cm），一个月量一次就够了。":"You can add your waist (cm) when logging weight - once a month is enough.","历史":"History","还没有记录。":"Nothing yet.",
      "体重（kg）":"Weight (kg)","腰围 cm（可不填）":"Waist cm (optional)","日期":"Date","同一天再记一次，会改掉那一天的记录。":"Logging again on the same day changes that day's entry.","保存":"Save","删除这天":"Delete this day","再点一次确认删除":"Tap again to delete","已删除":"Deleted",
      "请填体重（20–300 kg），或者只填其他一项":"Enter a weight (20–300 kg), or just one of the others",
      "身体组成":"Body composition","体脂":"Body fat","骨骼肌":"Skeletal muscle","内脏脂肪":"Visceral fat","肌肉":"Muscle","内脏":"Visceral","还没记":"Not logged","填身高 ›":"Add height ›","身高":"Height","身高（cm）":"Height (cm)",
      "体脂折线图":"Body fat chart","骨骼肌折线图":"Skeletal muscle chart","内脏脂肪折线图":"Visceral fat chart","体脂 %":"Body fat %","骨骼肌 %":"Muscle %","体脂秤的数字（可不填）":"From a body-composition scale (optional)",
      "有体脂秤的话，记体重时可以顺便填体脂、骨骼肌和内脏脂肪，一个星期量一次就够了。":"If your scale shows them, add body fat, skeletal muscle and visceral fat when logging weight - once a week is enough.",
      "体脂秤的数字是估算，看走势就好。每次在同一个时间量，才好比较。":"A scale's numbers are estimates - follow the trend. Measure at the same time of day so they compare.",
      "填一次就好。BMI = 体重 ÷ 身高²，用最新的体重自动算。":"Enter it once. BMI = weight ÷ height², worked out from your latest weight.","身高要在 100–230 cm 之间":"Height must be 100–230 cm","已保存":"Saved","体重要在 20–300 kg 之间":"Weight must be 20–300 kg","腰围要在 30–200 cm 之间":"Waist must be 30–200 cm","保存失败，请检查日期":"Could not save - check the date","全部 ›":"All ›"},
    tpl:{"上次记录是 {0} 天前":"Last entry was {0} days ago","体重 {0} kg":"Weight {0} kg","比上次 {0} kg":"{0} kg since last","身高 {0} cm ›":"Height {0} cm ›","身高 {0} cm":"Height {0} cm","{0}要在 {1}–{2} 之间":"{0} must be {1}–{2}"}
  }
});
PL.body={stats:stats,idOf:idOf,height:height,bmi:bmi};
})();
