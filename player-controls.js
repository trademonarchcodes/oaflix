export function initOaflixPlayer(video){
 const $=id=>document.getElementById(id), shell=$("oa-player-shell"), shade=$("oa-player-shade"), controls=$("oa-player-controls");
 if(!video||!shell)return;
 let locked=false,lastTap=0,hideTimer=null;
 const fmt=s=>{if(!Number.isFinite(s))return "0:00";const n=Math.floor(s);return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
 const feedback=t=>{const n=$("oa-player-feedback");n.textContent=t;n.classList.add("show");setTimeout(()=>n.classList.remove("show"),650);};
 const show=()=>{if(locked)return;controls.classList.remove("is-hidden");$("oa-player-top").classList.remove("is-hidden");clearTimeout(hideTimer);hideTimer=setTimeout(()=>{if(!video.paused&&!locked){controls.classList.add("is-hidden");$("oa-player-top").classList.add("is-hidden");}},2600);};
 const seek=d=>{video.currentTime=Math.max(0,Math.min(video.duration||Infinity,video.currentTime+d));feedback((d<0?"−":"+")+Math.abs(d)+"s");show();};
 const toggle=()=>{if(video.paused)video.play().catch(()=>{});else video.pause();};
 $("oa-player-play").onclick=toggle;
 $("oa-player-back").onclick=()=>seek(-5);$("oa-player-forward").onclick=()=>seek(5);
 $("oa-player-prev").onclick=()=>{video.dispatchEvent(new CustomEvent("oaflix:previous"));};
 $("oa-player-next").onclick=()=>{video.dispatchEvent(new CustomEvent("oaflix:next"));};
 $("oa-player-close").textContent="‹";
 $("oa-player-close").setAttribute("aria-label","Back to movie details");
 $("oa-player-close").onclick=()=>document.getElementById("movie-dialog").close();
 $("oa-player-fullscreen").onclick=async()=>{try{if(!document.fullscreenElement){await shell.requestFullscreen?.();await screen.orientation?.lock?.("landscape").catch(()=>{});}else{await document.exitFullscreen();}}catch(e){feedback("Rotate your device to landscape");}};
 const unlockOrientation=()=>{try{screen.orientation?.unlock?.();}catch(e){}};
 const lockButton=$("oa-lock-button");
 lockButton.onclick=()=>{locked=!locked;shell.classList.toggle("is-locked",locked);lockButton.textContent=locked?"🔓":"🔒";lockButton.setAttribute("aria-label",locked?"Unlock screen":"Lock screen");if(!locked)show();};
 $("oa-player-brightness").oninput=e=>{shade.style.opacity=String((100-Number(e.target.value))/100*.72);};
 $("oa-player-volume").oninput=e=>{video.volume=Number(e.target.value)/100;video.muted=video.volume===0;};
 $("oa-player-seek").oninput=e=>{if(video.duration)video.currentTime=video.duration*Number(e.target.value)/1000;show();};
 video.addEventListener("timeupdate",()=>{if(video.duration){$("oa-player-seek").value=String(video.currentTime/video.duration*1000);$("oa-player-time").textContent=fmt(video.currentTime);$("oa-player-duration").textContent=fmt(video.duration);}});
 async function enterLandscape(){
  try{
   if(!document.fullscreenElement) await shell.requestFullscreen();
   if(screen.orientation?.lock) await screen.orientation.lock("landscape");
  }catch(error){console.warn("OAFLIX landscape player request was blocked by the browser:",error);}
 }
 video.addEventListener("play",()=>{$("oa-player-play").textContent="Ⅱ";show();});
 video.addEventListener("pause",()=>{$("oa-player-play").textContent="▶";controls.classList.remove("is-hidden");$("oa-player-top").classList.remove("is-hidden");});
 video.addEventListener("ended",()=>video.dispatchEvent(new CustomEvent("oaflix:ended")));
 video.addEventListener("click",e=>{if(locked)return;const now=Date.now();if(now-lastTap<320){const r=video.getBoundingClientRect();seek(e.clientX<r.left+r.width/2?-5:5);lastTap=0;}else{lastTap=now;show();}});
 video.addEventListener("touchstart",()=>show(),{passive:true});
 $("oa-player-title").textContent="";
 const dialog=document.getElementById("movie-dialog");
 dialog.addEventListener("close",()=>{locked=false;shell.classList.remove("is-locked");lockButton.textContent="🔒";unlockOrientation();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});
 document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)unlockOrientation();});
 window.oaflixPlayer={enter:enterLandscape,setTitle:(title,season,episode,episodeTitle)=>{$("oa-player-title").textContent=title||"";const ep=[season!=null?"Season "+season:null,episode!=null?"Episode "+episode:null,episodeTitle||null].filter(Boolean).join(" · ");$("oa-player-episode").textContent=ep;}};
}