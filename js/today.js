/* today.js
   The top of the home page: today at a glance. The cards sit at the bottom of the screen (where the thumb is), so the space above
   them is for looking, not tapping. Depending on how much room the category on screen leaves, it shows
     - the date                                   (core.js, always when there is room for it)
     - four small tiles                           spent today / work (time left, leave time) / up to two counters
     - today's log, newest first                  expenses, counter taps, clock in / out, workouts - a missed entry is easy to spot
   Nothing here is stored: it is all read from what the other features already keep. It is redrawn when data changes, when the app
   comes back on screen and every 30 seconds (the "time left" and "x min ago" texts). */
(function(){
var hero=$("homeHero");if(!hero)return;
var tiles=document.createElement("div");tiles.className="hhtiles";tiles.id="hhTiles";
var log=document.createElement("div");log.className="hhtl";log.id="hhLog";
hero.appendChild(tiles);hero.appendChild(log);
var lastT="",lastL="",vals={},keys={},first=true;

function pad(n){return String(n).padStart(2,"0")}
function num(n){return Number(n).toLocaleString("en-MY",{maximumFractionDigits:2})}
function nowMin(){var n=new Date();return n.getHours()*60+n.getMinutes()}
function since(time){
  var m=nowMin()-(+time.slice(0,2)*60+ +time.slice(3,5));
  if(m<0)return "";
  if(m<1)return tl("刚刚");
  if(m<60)return tl("{0} 分钟前",m);
  return tl("{0} 小时 {1} 分前",Math.floor(m/60),m%60);
}
function hmm(min){var neg=min<0;min=Math.abs(Math.round(min));return (neg?"+":"")+Math.floor(min/60)+":"+pad(min%60)}
function tile(k,icon,label,val,unit,sub,pct,tone){
  return '<div class="hhtile'+(tone?" "+tone:"")+'" data-k="'+k+'"><small class="hhl"><span aria-hidden="true">'+PL.icon(icon)+'</span> <span>'+esc(label)+'</span></small>'+
    '<b class="hhv" data-v="'+esc(val)+'">'+esc(val)+(unit?'<i>'+esc(unit)+'</i>':"")+'</b><small class="hhs">'+esc(sub||"")+'</small>'+
    (pct!==undefined?'<span class="hhbar" aria-hidden="true"><i style="width:'+Math.max(0,Math.min(100,pct))+'%"></i></span>':"")+'</div>';
}

function drawTiles(){
  var h="",t=today();
  /* money */
  if(PL.money&&PL.money.totals){var m=PL.money.totals();h+=tile("money","💰",tl("今天花费"),rm0(m.today),"",tl("本月 {0}",rm0(m.month)))}
  /* work */
  if(PL.timecard){
    var d=PL.timecard.day(t);
    if(!d.in)h+=tile("work","⏱",tl("工作"),"—","",tl("还没打卡"));
    else if(!d.out){
      var lt=PL.timecard.leaveToday(t),lv=lt?(lt.early?lt.leave:lt.normal):null,left=lv===null?0:lv-nowMin();
      h+=tile("work","⏱",tl(left>=0?"距离下班":"已经过了下班时间"),hmm(left),"",lv===null?"":tl("{0} 下班",PL.timecard.fromMin(lv)),undefined,left<0?"good":"");
    }else{
      var hr=PL.timecard.hours(d),w=hr?(PL.timecard.cfg().mode==="total"?hr.total:hr.pure):0;
      h+=tile("work","⏱",tl("今天工作"),hmm(w),"",tl("{0} 下班",d.out),undefined,"good");
    }
  }
  /* counters: the habit to cut down first, then the one with a daily target, then whatever is left - two at most */
  if(PL.counters){
    var D=PL.counters.defs().filter(function(x){return !x.hide}),ix=PL.counters.index(),pick=[];
    D.forEach(function(x){if(PL.counters.mood(x)==="bad")pick.push(x)});
    D.forEach(function(x){if(pick.indexOf(x)<0&&PL.counters.mood(x)==="good")pick.push(x)});
    D.forEach(function(x){if(pick.indexOf(x)<0)pick.push(x)});
    pick.slice(0,2).forEach(function(x){
      var rows=(ix[x.id]||{})[t]||[],v=0,last="";
      rows.forEach(function(r){v+=r.val;if(r.time&&r.time>last)last=r.time});
      v=Math.round(v*1000)/1000;
      var lim=x.limit>0&&x.kind!=="none",ago=last?since(last):"",mood=PL.counters.mood(x);
      var sub=mood==="bad"?(ago?tl("上一次 {0}",ago):tl("今天还没有")):lim?(x.kind==="goal"?(v>=x.limit?tl("目标达成"):tl("还差 {0}",PL.counters.qty(x,Math.round((x.limit-v)*1000)/1000))):tl("上限 {0}",PL.counters.qty(x,x.limit))):(ago?tl("上一次 {0}",ago):tl("今天还没有"));
      var tone=lim&&x.kind==="goal"&&v>=x.limit?"good":lim&&x.kind==="limit"&&v>x.limit?"bad":"";
      h+=tile("c_"+x.id,x.icon,x.name,num(v),x.unit,sub,lim?v/x.limit*100:undefined,tone);
    });
  }
  if(h===lastT)return;
  lastT=h;tiles.innerHTML=h;
  /* a number that changed gives a small bump */
  Array.prototype.forEach.call(tiles.querySelectorAll(".hhtile"),function(el){
    var k=el.getAttribute("data-k"),b=el.querySelector(".hhv"),v=b.getAttribute("data-v");
    if(!first&&k in vals&&vals[k]!==v&&k!=="work")motion(b,"bump");
    vals[k]=v;
  });
}

/* everything logged today, newest first */
function events(){
  var t=today(),ev=[];
  try{spent().forEach(function(x){
    if(x.date!==t)return;
    var tm="",dt=new Date(+x.id);
    if(+x.id>1e12&&+x.id<1e13&&dt.getFullYear()+"-"+pad(dt.getMonth()+1)+"-"+pad(dt.getDate())===t)tm=pad(dt.getHours())+":"+pad(dt.getMinutes());
    ev.push({k:"e"+x.id,time:tm,icon:"💰",text:x.item||x.cat,val:rm(x.amt)});
  })}catch(e){}
  if(PL.counters)PL.rec.list("counter",{from:t,to:t}).forEach(function(r){
    var d=PL.counters.def(r.text);
    ev.push({k:"c"+r.id,time:(r.time||"").slice(0,5),icon:d?d.icon:"🔢",text:d?d.name:r.text,val:"+"+(d?PL.counters.qty(d,r.val):num(r.val))});
  });
  if(PL.timecard){
    var d=PL.timecard.day(t);
    if(d.in)ev.push({k:"in",time:d.in,icon:"⏱",text:tl("上班打卡"),val:""});
    if(d.out)ev.push({k:"out",time:d.out,icon:"⏱",text:tl("下班打卡"),val:""});
  }
  PL.rec.list("workout",{from:t,to:t}).forEach(function(r){ev.push({k:"w"+r.id,time:(r.time||"").slice(0,5),icon:"🏃",text:tl("运动"),val:tl("{0} 分钟",num(r.val))})});
  ev.sort(function(a,b){return a.time===b.time?(a.k<b.k?1:-1):(!a.time?1:!b.time?-1:a.time<b.time?1:-1)});
  return ev;
}
function drawLog(){
  var ev=events(),h='<small class="hhh">'+esc(tl("今天的记录"))+(ev.length?' <i>'+ev.length+'</i>':"")+'</small>';
  if(!ev.length)h+='<div class="hhe">'+esc(tl("今天还没有记录"))+'</div>';
  else h+='<ul>'+ev.slice(0,5).map(function(e){
    return '<li data-k="'+esc(e.k)+'"'+(!first&&!keys[e.k]?' class="new"':"")+'><span class="hht">'+esc(e.time||"—")+'</span><span class="hhi" aria-hidden="true">'+PL.icon(e.icon)+'</span><span class="hhx">'+esc(e.text)+'</span><span class="hha">'+esc(e.val)+'</span></li>';
  }).join("")+'</ul>';
  var plain=h.replace(/ class="new"/g,"");
  if(plain===lastL)return;
  lastL=plain;log.innerHTML=h;
  keys={};ev.forEach(function(e){keys[e.k]=1});
}
function draw(){
  if(cur!=="log")return;
  try{drawTiles();drawLog()}catch(e){if(window.console)console.error("today",e)}
  first=false;
}

/* English: only the phrases no other feature has already given */
var TEN={
  exact:{"今天总览":"Today at a glance","今天花费":"Spent today","工作":"Work","还没打卡":"Not clocked in","今天工作":"Worked today","距离下班":"Time left","已经过了下班时间":"Past leave time","今天还没有":"None yet today","目标达成":"Target reached","今天的记录":"Today's log","今天还没有记录":"Nothing logged yet today","上班打卡":"Clock in","下班打卡":"Clock out","运动":"Workout","刚刚":"just now"},
  tpl:{"本月 {0}":"Month {0}","{0} 下班":"Leave {0}","上一次 {0}":"Last {0}","还差 {0}":"{0} to go","上限 {0}":"Limit {0}","{0} 分钟":"{0} min","{0} 分钟前":"{0} min ago","{0} 小时 {1} 分前":"{0} h {1} min ago"}
};
Object.keys(TEN.exact).forEach(function(k){if(EN[k]!==undefined)delete TEN.exact[k]});
Object.keys(TEN.tpl).forEach(function(k){if(EN_T[k]!==undefined)delete TEN.tpl[k]});
PL.module({
  id:"today",
  title:"今天总览",
  init:function(){
    draw();
    ["data","money","synced","visible","show:log"].forEach(function(e){PL.on(e,draw)});
    setInterval(function(){if(!document.hidden)draw()},30000);
  },
  en:TEN
});
PL.today={draw:draw,events:events};   /* for tests */
})();
