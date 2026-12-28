/* init.js
   Start-up sequence. Loaded last. The features do their own set-up on the "init" event. */
load();buildPops();
PL.emit("init");PL.ready=true;
syncUI();
startLang();
syncNow();
window.addEventListener("online",function(){PL.emit("online");syncNow()});
document.addEventListener("visibilitychange",function(){if(!document.hidden){PL.emit("visible");syncNow()}});

/* the start screen: its animation takes 0.76 s, then it stays a moment before it fades. A tap skips it (and does nothing else: the button under it cannot be seen).
   localStorage "pocketledger.splash" = "off" leaves at once (the tests use it) */
(function(){
  var sp=document.getElementById("splash"),gone=false,hold=1600;if(!sp)return;
  try{if(localStorage.getItem("pocketledger.splash")==="off")hold=0}catch(e){}
  function leave(){
    if(gone)return;gone=true;
    sp.classList.add("out");document.documentElement.classList.add("started");
    setTimeout(function(){if(sp.parentNode)sp.parentNode.removeChild(sp)},420);
  }
  sp.addEventListener("click",leave);
  if(hold)setTimeout(leave,hold);else leave();
})();

/* the app is served from the phone's own copy; a new version downloads in the background and then takes over.
   When that happens the page reloads once by itself, but never while you are in the middle of something. */
if("serviceWorker" in navigator&&location.protocol.indexOf("http")===0){
  var swHad=!!navigator.serviceWorker.controller,swT0=Date.now(),swWaiting=false;
  var swBusy=function(){
    var a=document.activeElement;
    return !!(document.querySelector(".sheet.on")||document.querySelector("#lkDots i.on")||document.body.classList.contains("kp-on")||(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)));
  };
  var swReload=function(){
    try{var k="pocketledger.swreload",last=+sessionStorage.getItem(k)||0;if(Date.now()-last<15000)return false;sessionStorage.setItem(k,String(Date.now()))}catch(e){}
    location.reload();return true;
  };
  navigator.serviceWorker.addEventListener("controllerchange",function(){
    if(!swHad){swHad=true;return}                                   /* the very first install: nothing to replace */
    if(!swBusy()&&(document.hidden||Date.now()-swT0<6000)&&swReload())return;
    swWaiting=true;PL.emit("update");
  });
  document.addEventListener("visibilitychange",function(){if(document.hidden&&swWaiting&&!swBusy())swReload()});
  navigator.serviceWorker.register("sw.js").then(function(reg){
    document.addEventListener("visibilitychange",function(){if(!document.hidden)try{reg.update().catch(function(){})}catch(e){}});
  }).catch(function(){});
}
