/* island.js
   The island: one black capsule at the top of the screen that changes shape. The top is for looking, the bottom is for tapping:
     - a message ("记账成功") grows out of it and shrinks back (this is the old toast: same #toast element, same toast() call).
       A message can have a look: toast(...,{tone:"bad"}) shakes the capsule with a red edge, {tone:"good"} gives it a soft blue edge and a small hop
     - something that is running (the countdown to leaving work, a workout timer) stays in it as a small capsule.
       Tap it and a card comes up from the BOTTOM of the screen (just above the bottom bar, in reach of the thumb) with the details and one or two buttons
   A feature adds a running thing with
     PL.island.live("id", function(){ return null                      // nothing running
        || {icon:"⏱", text:"2:15:08", tone:""|"good"|"warn",            // the small capsule
            title:"距离下班", rows:[["上班","10:49"],...],                // the card
            actions:[{label:"下班打卡", run:function(){...}, tone:"warn"}, {label:"打开", go:"timecard"}]} })
   The function is asked again every second while the app is on screen. (A web app cannot draw into the phone's own Dynamic Island;
   this one sits just under the status bar.) */
(function(){
  var isl=document.createElement("div");isl.className="island";isl.id="island";isl.setAttribute("data-state","idle");
  var liveEl=document.createElement("button");liveEl.type="button";liveEl.className="di-v di-live";liveEl.id="diLive";liveEl.setAttribute("aria-expanded","false");
  var panel=document.createElement("div");panel.className="di-v di-panel";panel.id="diPanel";panel.setAttribute("role","group");
  var toastEl=$("toast");
  toastEl.classList.add("di-v");
  var scrim=document.createElement("div");scrim.className="di-scrim";scrim.id="diScrim";
  isl.appendChild(liveEl);isl.appendChild(toastEl);
  document.body.appendChild(isl);document.body.appendChild(scrim);document.body.appendChild(panel);

  var provs=[],acts=[],open=false,lastLive="",lastPanel="",closeT=null,lastSeq="";
  function gather(){
    acts=[];
    provs.forEach(function(p){var a=null;try{a=p.fn()}catch(e){}if(a){a.id=p.id;acts.push(a)}});
  }
  function liveHtml(){
    var a=acts[0];
    return '<span class="di-ic">'+PL.icon(a.icon)+'</span><span class="di-tx'+(a.tone?" "+a.tone:"")+'">'+esc(a.text)+'</span>'+(acts.length>1?'<span class="di-more">+'+(acts.length-1)+'</span>':"");
  }
  function panelHtml(){
    return acts.map(function(a,i){
      return '<div class="di-act"><div class="di-h"><span class="di-ic">'+PL.icon(a.icon)+'</span><div class="di-t"><small>'+esc(a.title||"")+'</small><b class="di-big'+(a.tone?" "+a.tone:"")+'" data-di-big="'+i+'">'+esc(a.text)+'</b></div></div>'+
        ((a.rows||[]).length?'<div class="di-rows">'+a.rows.map(function(r){return '<div><small>'+esc(r[0])+'</small><b>'+esc(r[1])+'</b></div>'}).join("")+'</div>':"")+
        ((a.actions||[]).length?'<div class="di-btns">'+a.actions.map(function(b,j){return '<button type="button" class="'+(b.tone||"")+'" data-di-a="'+i+":"+j+'">'+esc(b.label)+'</button>'}).join("")+'</div>':"")+'</div>';
    }).join("");
  }
  /* the frame of the panel (titles, rows, buttons) without the ticking numbers: it is only rebuilt when that changes */
  function panelKey(){return acts.map(function(a){return [a.id,a.icon,a.title,a.tone,(a.rows||[]).join("|"),(a.actions||[]).map(function(b){return b.label}).join("|")].join("~")}).join("#")}
  function size(){
    var st=isl.getAttribute("data-state"),v=st==="msg"?toastEl:st==="live"||st==="panel"?liveEl:null;
    if(v){isl.style.width=v.offsetWidth+"px";isl.style.height=v.offsetHeight+"px"}
  }
  function sync(){
    var msg=toastEl.classList.contains("show");
    if(open&&!acts.length)setOpen(false,true);
    var st=msg?"msg":open?"panel":acts.length?"live":"idle";
    if(acts.length){
      var h=liveHtml();if(h!==lastLive){liveEl.innerHTML=h;lastLive=h}
      liveEl.setAttribute("aria-label",(acts[0].title||"")+" "+acts[0].text);
      if(open){
        var k=panelKey();
        if(k!==lastPanel){panel.innerHTML=panelHtml();lastPanel=k}
        else acts.forEach(function(a,i){var b=panel.querySelector('[data-di-big="'+i+'"]');if(b&&b.textContent!==a.text)b.textContent=a.text});
      }
    }else if(lastLive){liveEl.innerHTML="";lastLive=""}
    liveEl.disabled=!(st==="live"||st==="panel");
    isl.setAttribute("data-state",st);
    /* the look of a message (warning / encouragement); a new message starts its movement again */
    var tone=msg?(toastEl.getAttribute("data-tone")||""):"",seq=msg?(toastEl.getAttribute("data-seq")||""):"";
    if(seq!==lastSeq){lastSeq=seq;isl.removeAttribute("data-tone");void isl.offsetWidth}
    if(tone)isl.setAttribute("data-tone",tone);else isl.removeAttribute("data-tone");
    panel.classList.toggle("on",open);scrim.classList.toggle("on",open);
    document.body.classList.toggle("has-live",acts.length>0);
    size();
  }
  function setOpen(on,quiet){
    open=!!on&&acts.length>0;lastPanel="";
    liveEl.setAttribute("aria-expanded",String(open));
    clearTimeout(closeT);if(open)closeT=setTimeout(function(){setOpen(false)},12000);
    if(!quiet)sync();
  }
  function refresh(){gather();sync()}

  liveEl.addEventListener("click",function(){setOpen(!open)});
  scrim.addEventListener("click",function(){setOpen(false)});
  panel.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("[data-di-a]");if(!b)return;
    var ij=b.getAttribute("data-di-a").split(":"),a=acts[+ij[0]],act=a&&a.actions&&a.actions[+ij[1]];
    setOpen(false);
    if(!act)return;
    if(act.go){closeAllSheets();tab(act.go)}
    if(act.run)try{act.run()}catch(x){}
    refresh();
  });
  /* pull the card down to put it away */
  (function(){
    var y0=0,dy=0,on=false;
    panel.addEventListener("touchstart",function(e){if(e.touches.length!==1)return;on=true;y0=e.touches[0].clientY;dy=0;panel.style.transition="none"},{passive:true});
    panel.addEventListener("touchmove",function(e){if(!on)return;dy=Math.max(0,e.touches[0].clientY-y0);panel.style.transform="translateY("+dy+"px)"},{passive:true});
    function end(){if(!on)return;on=false;panel.style.transition="";panel.style.transform="";if(dy>60)setOpen(false)}
    panel.addEventListener("touchend",end);panel.addEventListener("touchcancel",end);
  })();
  document.addEventListener("keydown",function(e){if(open&&e.key==="Escape"){setOpen(false);e.stopPropagation()}},true);
  new MutationObserver(sync).observe(toastEl,{attributes:true,attributeFilter:["class"],childList:true});
  window.addEventListener("resize",size);

  EN["新版本准备好了"]="A new version is ready";EN["下次打开 app 就会用上"]="It starts the next time you open the app";EN["打开"]="Open";
  PL.island={
    live:function(id,fn){provs=provs.filter(function(p){return p.id!==id});provs.push({id:id,fn:fn});if(PL.ready)refresh()},
    refresh:refresh,
    open:function(){setOpen(true)},close:function(){setOpen(false)},
    state:function(){return isl.getAttribute("data-state")}
  };
  PL.on("init",function(){
    refresh();
    setInterval(function(){if(!document.hidden)refresh()},1000);
  });
  PL.on("data",refresh);PL.on("visible",refresh);
  /* a new version was downloaded while you were busy: say so, it starts the next time the app is opened */
  PL.on("update",function(){toast(tl("新版本准备好了"),tl("下次打开 app 就会用上"))});
})();
