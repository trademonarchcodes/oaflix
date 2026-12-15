export function initOaflixPlayer(video){
 const $=id=>document.getElementById(id),shell=$("oa-player-shell"),shade=$("oa-player-shade"),controls=$("oa-player-controls");
 if(!video||!shell)return;
 let locked=false,lastTap=0,hideTimer=null,media={qualities:[],subtitles:[],audio:[]},activeQuality="",activeAudio="";
 const prefsKey="oaflix-player-preferences";
 let prefs={speed:1,quality:"auto",subtitle:"off",autoplay:true};
 try{prefs={...prefs,...JSON.parse(localStorage.getItem(prefsKey)||"{}")};}catch{}
 const save=()=>{try{localStorage.setItem(prefsKey,JSON.stringify(prefs));}catch{}};
 const fmt=s=>{if(!Number.isFinite(s))return "0:00";const n=Math.floor(s);return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
 const feedback=t=>{const n=$("oa-player-feedback");n.textContent=t;n.classList.add("show");setTimeout(()=>n.classList.remove("show"),850);};
 const show=()=>{if(locked)return;controls.classList.remove("is-hidden");$("oa-player-top").classList.remove("is-hidden");clearTimeout(hideTimer);hideTimer=setTimeout(()=>{if(!video.paused&&!locked){controls.classList.add("is-hidden");$("oa-player-top").classList.add("is-hidden");}},3000);};
 const seek=d=>{video.currentTime=Math.max(0,Math.min(video.duration||Infinity,video.currentTime+d));feedback((d<0?"−":"+")+Math.abs(d)+"s");show();};
 const toggle=()=>{if(video.paused)video.play().catch(()=>{});else video.pause();};
 const option=(value,label)=>{const o=document.createElement("option");o.value=value;o.textContent=label;return o;};
 const quality=$("oa-player-quality"),subtitle=$("oa-player-subtitles"),audio=$("oa-player-audio"),speed=$("oa-player-speed"),auto=$("oa-player-autoplay"),skip=$("oa-player-skip-intro");
 const resetSelect=(node,items,placeholder)=>node.replaceChildren(option("",placeholder),...items.map(x=>option(x.value,x.label)));
 function setMediaOptions(next){
  media=next||{qualities:[],subtitles:[],audio:[]};
  const qs=media.qualities||[];resetSelect(quality,qs.map(x=>({value:x.key,label:x.label})),"Quality unavailable");quality.disabled=!qs.length;
  let initialQuality=null;if(qs.length){initialQuality=qs.find(x=>x.key===prefs.quality)||qs.find(x=>x.default)||qs[0];quality.value=initialQuality.key;activeQuality=initialQuality.key;}
  const subs=media.subtitles||[];resetSelect(subtitle,subs.map(x=>({value:x.key,label:x.label})),"No subtitles");subtitle.disabled=!subs.length;subtitle.value=subs.some(x=>x.key===prefs.subtitle)?prefs.subtitle:"";applySubtitle(subtitle.value);
  const aud=media.audio||[];resetSelect(audio,aud.map(x=>({value:x.key,label:x.label})),"Original audio");audio.disabled=!aud.length;
  audio.value="";activeAudio="";
  speed.value=String(prefs.speed||1);auto.checked=prefs.autoplay!==false;skip.hidden=!(media.introEnd>0);return initialQuality;
 }
 function chooseQuality(qs){const net=navigator.connection||navigator.mozConnection||navigator.webkitConnection;const type=net?.effectiveType||"4g",down=Number(net?.downlink)||0;const cap=type==="slow-2g"||type==="2g"?360:type==="3g"?480:down>0&&down<2?480:down>0&&down<5?720:1080;return [...qs].filter(x=>(Number(x.height)||1080)<=cap).pop()||qs[0];}\n function applySubtitle(key){video.querySelectorAll("track[data-oaflix-track]").forEach(t=>{t.track.mode=t.dataset.trackKey===key?"showing":"disabled";});prefs.subtitle=key||"off";save();}
 $("oa-player-play").onclick=toggle;$("oa-player-back").onclick=()=>seek(-5);$("oa-player-forward").onclick=()=>seek(5);
 $("oa-player-prev").onclick=()=>video.dispatchEvent(new CustomEvent("oaflix:previous"));$("oa-player-next").onclick=()=>video.dispatchEvent(new CustomEvent("oaflix:next"));
 $("oa-player-close").textContent="‹";$("oa-player-close").setAttribute("aria-label","Back to movie details");$("oa-player-close").onclick=()=>document.getElementById("movie-dialog").close();
 $("oa-player-fullscreen").onclick=async()=>{try{if(!document.fullscreenElement){await shell.requestFullscreen?.();await screen.orientation?.lock?.("landscape").catch(()=>{});}else await document.exitFullscreen();}catch{feedback("Rotate your device to landscape");}};
 const unlockOrientation=()=>{try{screen.orientation?.unlock?.();}catch{}};
 const lockButton=$("oa-lock-button");lockButton.onclick=()=>{locked=!locked;shell.classList.toggle("is-locked",locked);lockButton.textContent=locked?"🔓":"🔒";lockButton.setAttribute("aria-label",locked?"Unlock screen":"Lock screen");if(!locked)show();};
 $("oa-player-brightness").oninput=e=>{shade.style.opacity=String((100-Number(e.target.value))/100*.72);};
 $("oa-player-volume").oninput=e=>{video.volume=Number(e.target.value)/100;video.muted=video.volume===0;};
 $("oa-player-seek").oninput=e=>{if(video.duration)video.currentTime=video.duration*Number(e.target.value)/1000;show();};
 quality.onchange=()=>{const item=quality.value==="auto"?chooseQuality(media.qualities||[]):media.qualities.find(x=>x.key===quality.value);if(!item?.url)return;const time=video.currentTime,playing=!video.paused;activeQuality=item.key;video.src=item.url;video.load();video.addEventListener("loadedmetadata",function restore(){video.removeEventListener("loadedmetadata",restore);video.currentTime=Math.min(time,video.duration||time);if(playing)video.play().catch(()=>{});},{once:true});prefs.quality=quality.value==="auto"?"auto":item.key;save();feedback(item.label);};
 subtitle.onchange=()=>applySubtitle(subtitle.value);
 audio.onchange=()=>{const item=media.audio.find(x=>x.key===audio.value);const source=item?.url||media.qualities.find(x=>x.key===activeQuality)?.url;if(!source)return;const time=video.currentTime,playing=!video.paused;activeAudio=item?.key||"";video.src=source;video.load();video.addEventListener("loadedmetadata",function restore(){video.removeEventListener("loadedmetadata",restore);video.currentTime=Math.min(time,video.duration||time);if(playing)video.play().catch(()=>{});},{once:true});feedback(item?.label||"Original audio");};
 speed.onchange=()=>{video.playbackRate=Number(speed.value)||1;prefs.speed=video.playbackRate;save();};auto.onchange=()=>{prefs.autoplay=auto.checked;save();};
 skip.onclick=()=>{if(media.introEnd>0)video.currentTime=media.introEnd;show();};
 video.addEventListener("timeupdate",()=>{if(video.duration){$("oa-player-seek").value=String(video.currentTime/video.duration*1000);$("oa-player-time").textContent=fmt(video.currentTime);$("oa-player-duration").textContent=fmt(video.duration);}skip.hidden=!(media.introEnd>0&&video.currentTime>=Math.max(0,(media.introStart||0)-1)&&video.currentTime<media.introEnd);});
 video.addEventListener("play",()=>{$("oa-player-play").textContent="Ⅱ";show();});video.addEventListener("pause",()=>{$("oa-player-play").textContent="▶";controls.classList.remove("is-hidden");$("oa-player-top").classList.remove("is-hidden");});
 video.addEventListener("error",()=>{if(quality.value!=="auto")return;const qs=[...(media.qualities||[])].sort((a,b)=>(Number(a.height)||0)-(Number(b.height)||0));const current=qs.findIndex(x=>x.key===activeQuality);const fallback=qs.slice(0,Math.max(0,current)).pop();if(fallback?.url){const time=video.currentTime,playing=!video.paused;activeQuality=fallback.key;video.src=fallback.url;video.load();video.addEventListener("loadedmetadata",function retry(){video.removeEventListener("loadedmetadata",retry);video.currentTime=Math.min(time,video.duration||time);if(playing)video.play().catch(()=>{});},{once:true});feedback("Switching to "+fallback.label);}});\n video.addEventListener("ended",()=>video.dispatchEvent(new CustomEvent("oaflix:ended")));
 video.addEventListener("click",e=>{if(locked)return;const now=Date.now();if(now-lastTap<320){const r=video.getBoundingClientRect();seek(e.clientX<r.left+r.width/2?-5:5);lastTap=0;}else{lastTap=now;show();}});video.addEventListener("touchstart",()=>show(),{passive:true});
 const dialog=document.getElementById("movie-dialog");dialog.addEventListener("close",()=>{locked=false;shell.classList.remove("is-locked");lockButton.textContent="🔒";unlockOrientation();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)unlockOrientation();});
 document.addEventListener("keydown",e=>{if(!dialog.open||["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName))return;if(e.code==="Space"){e.preventDefault();toggle();}else if(e.code==="ArrowRight")seek(5);else if(e.code==="ArrowLeft")seek(-5);else if(e.code==="ArrowUp")video.volume=Math.min(1,video.volume+.05);else if(e.code==="ArrowDown")video.volume=Math.max(0,video.volume-.05);});
 window.oaflixPlayer={enter:async()=>{try{if(!document.fullscreenElement)await shell.requestFullscreen();if(screen.orientation?.lock)await screen.orientation.lock("landscape");}catch(error){console.warn("OAFLIX landscape request blocked:",error);}},setTitle:(title,season,episode,episodeTitle)=>{$("oa-player-title").textContent=title||"";$("oa-player-episode").textContent=[season!=null?"Season "+season:null,episode!=null?"Episode "+episode:null,episodeTitle||null].filter(Boolean).join(" · ");},setMediaOptions};
 video.playbackRate=Number(prefs.speed)||1;auto.checked=prefs.autoplay!==false;
}