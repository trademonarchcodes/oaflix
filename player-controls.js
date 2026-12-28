export function initOaflixPlayer(video){
 const $=id=>document.getElementById(id),shell=$("oa-player-shell"),shade=$("oa-player-shade"),controls=$("oa-player-controls");
 if(!video||!shell)return;
 let locked=false,lastTap=0,hideTimer=null,media={qualities:[],subtitles:[],audio:[]},activeQuality="",activeAudio="",preRollStage="main",pendingMetadata=null;
 const prefsKey="oaflix-player-preferences";
 let prefs={speed:1,quality:"auto",subtitle:"auto",autoplay:true};
 try{prefs={...prefs,...JSON.parse(localStorage.getItem(prefsKey)||"{}")};}catch{}
 const save=()=>{try{localStorage.setItem(prefsKey,JSON.stringify(prefs));}catch{}};
 const fmt=s=>{if(!Number.isFinite(s))return "0:00";const n=Math.floor(s);return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");};
 const feedback=t=>{const n=$("oa-player-feedback");n.textContent=t;n.classList.add("show");setTimeout(()=>n.classList.remove("show"),850);};
 const show=()=>{if(locked)return;controls.classList.remove("is-hidden");$("oa-player-top").classList.remove("is-hidden");clearTimeout(hideTimer);hideTimer=setTimeout(()=>{if(!video.paused&&!locked){controls.classList.add("is-hidden");$("oa-player-top").classList.add("is-hidden");}},3000);};
 const seek=d=>{video.currentTime=Math.max(0,Math.min(video.duration||Infinity,video.currentTime+d));feedback((d<0?"−":"+")+Math.abs(d)+"s");show();};
 const toggle=()=>{if(!video.getAttribute("src"))return;if(video.paused)video.play().catch(()=>feedback("Tap play to start"));else video.pause();};
 const option=(value,label)=>{const o=document.createElement("option");o.value=value;o.textContent=label;return o;};
 const quality=$("oa-player-quality"),subtitle=$("oa-player-subtitles"),audio=$("oa-player-audio"),speed=$("oa-player-speed"),auto=$("oa-player-autoplay"),skip=$("oa-player-skip-intro"),download=$("oa-player-download");
 const resetSelect=(node,items,placeholder)=>node.replaceChildren(option("",placeholder),...items.map(x=>option(x.value,x.label)));
 function cancelMetadata(){if(pendingMetadata){video.removeEventListener("loadedmetadata",pendingMetadata);pendingMetadata=null;}}
 function onNextMetadata(action){cancelMetadata();pendingMetadata=()=>{pendingMetadata=null;action();};video.addEventListener("loadedmetadata",pendingMetadata,{once:true});}

 function startMainFromIntro(autoPlay=true){
  if(!media.mainVideoUrl)return;
  preRollStage="main";video.dataset.oaflixPreRoll="false";skip.hidden=!(media.introEnd>0);
  quality.disabled=!(media.qualities||[]).length;subtitle.disabled=!(media.subtitles||[]).length;audio.disabled=true;
  video.src=media.mainVideoUrl;video.load();
  onNextMetadata(()=>{video.dispatchEvent(new Event("oaflix:mainloadedmetadata"));if(autoPlay)video.play().catch(()=>{});});
 }
 function startPublisherIntro(autoPlay=true){
  if(!media.publisherIntroUrl){startMainFromIntro(autoPlay);return;}
  preRollStage="publisher";video.dataset.oaflixPreRoll="true";skip.hidden=false;
  quality.disabled=true;subtitle.disabled=true;audio.disabled=true;
  video.src=media.publisherIntroUrl;video.load();
  onNextMetadata(()=>{if(autoPlay)video.play().catch(()=>{});});
 }
 function startFirstIntro(autoPlay=true){
  if(media.brandIntroUrl){preRollStage="brand";video.dataset.oaflixPreRoll="true";skip.hidden=true;quality.disabled=true;subtitle.disabled=true;audio.disabled=true;video.src=media.brandIntroUrl;video.load();onNextMetadata(()=>{if(autoPlay)video.play().catch(()=>{});});}
  else if(media.publisherIntroUrl)startPublisherIntro(autoPlay);
  else startMainFromIntro(autoPlay);
 }
 function setMediaOptions(next){
  cancelMetadata();media=next||{qualities:[],subtitles:[],audio:[]};
  preRollStage=media.brandIntroUrl?"brand":media.publisherIntroUrl?"publisher":"main";video.dataset.oaflixPreRoll=preRollStage==="main"?"false":"true";
  const navigation=media.navigation||{};
  $("oa-player-prev").hidden=!navigation.hasPrevious;
  $("oa-player-next").hidden=!navigation.hasNext;
  const nextLabel=navigation.nextLabel||(media.contentType==="movie_part"?"Next part":"Next episode");
  const previousLabel=navigation.previousLabel||(media.contentType==="movie_part"?"Previous part":"Previous episode");
  $("oa-player-next").setAttribute("aria-label",nextLabel);
  $("oa-player-prev").setAttribute("aria-label",previousLabel);
  $("oa-player-next").title=nextLabel;
  $("oa-player-prev").title=previousLabel;
  const qs=media.qualities||[];resetSelect(quality,[{value:"auto",label:"Auto (recommended)"},...qs.map(x=>({value:x.key,label:x.label}))],"Quality unavailable");quality.disabled=!qs.length||preRollStage!=="main";download.disabled=!(media.downloadable||media.onDownload);
  let initialQuality=null;if(qs.length){initialQuality=prefs.quality==="auto"?chooseQuality(qs):(qs.find(x=>x.key===prefs.quality)||qs.find(x=>x.default)||qs[0]);quality.value=prefs.quality==="auto"?"auto":initialQuality.key;activeQuality=initialQuality.key;}
  const subs=media.subtitles||[];resetSelect(subtitle,subs.map(x=>({value:x.key,label:x.label})),"No subtitles");subtitle.disabled=!subs.length||preRollStage!=="main";const preferredLanguage=(navigator.language||"en").split("-")[0].toLowerCase();const autoTrack=subs.find(x=>(x.language||"").toLowerCase()===preferredLanguage);const subtitleOptions=[{value:"auto",label:"Auto (device language)"},{value:"off",label:"Off"},...subs.map(x=>({value:x.key,label:x.label}))];resetSelect(subtitle,subtitleOptions,"No subtitles");subtitle.disabled=!subs.length||preRollStage!=="main";const savedSubtitle=prefs.subtitle||"auto";subtitle.value=savedSubtitle==="off"?"off":savedSubtitle==="auto"?"auto":(subs.some(x=>x.key===savedSubtitle)?savedSubtitle:"auto");applySubtitle(subtitle.value);
  const aud=[];resetSelect(audio,[],"Original audio");audio.disabled=true;audio.title="Separate audio tracks are available in the native app when supplied.";
  audio.value="";activeAudio="";
  if(initialQuality?.url)media.mainVideoUrl=initialQuality.url;speed.value=String(prefs.speed||1);auto.checked=prefs.autoplay!==false;skip.hidden=!(preRollStage==="publisher"||preRollStage==="main"&&media.introEnd>0);return initialQuality;
 }
 function chooseQuality(qs){const net=navigator.connection||navigator.mozConnection||navigator.webkitConnection;const type=net?.effectiveType||"4g",down=Number(net?.downlink)||0;const cap=type==="slow-2g"||type==="2g"?360:type==="3g"?480:down>0&&down<2?480:down>0&&down<5?720:1080;return [...qs].filter(x=>(Number(x.height)||1080)<=cap).sort((a,b)=>(Number(a.height)||0)-(Number(b.height)||0)).pop()||[...qs].sort((a,b)=>(Number(a.height)||0)-(Number(b.height)||0))[0];}
 function applySubtitle(choice){const language=(navigator.language||"en").split("-")[0].toLowerCase();const resolved=choice==="auto"?(media.subtitles||[]).find(x=>(x.language||"").toLowerCase()===language)?.key||"":choice==="off"?"":choice;video.querySelectorAll("track[data-oaflix-track]").forEach(t=>{t.track.mode=t.dataset.trackKey===resolved?"showing":"disabled";});prefs.subtitle=choice||"auto";save();}
 $("oa-player-play").onclick=toggle;$("oa-player-back").onclick=()=>seek(-5);$("oa-player-forward").onclick=()=>seek(5);
 $("oa-player-prev").onclick=()=>video.dispatchEvent(new CustomEvent("oaflix:previous"));$("oa-player-next").onclick=()=>video.dispatchEvent(new CustomEvent("oaflix:next"));
 $("oa-player-close").textContent="‹";$("oa-player-close").setAttribute("aria-label","Back to movie details");$("oa-player-close").onclick=()=>document.getElementById("movie-dialog").close();
 $("oa-player-fullscreen").onclick=async()=>{
  try{
   if(document.fullscreenElement){await document.exitFullscreen();return;}
   if(document.fullscreenEnabled&&shell.requestFullscreen){await shell.requestFullscreen();try{await screen.orientation?.lock?.("landscape");}catch{}return;}
   if(typeof video.webkitEnterFullscreen==="function"&&video.readyState>=1){video.webkitEnterFullscreen();return;}
   feedback("Rotate your device for landscape playback");
  }catch{feedback("Fullscreen is unavailable. Rotate your device to watch in landscape.");}
 };
 const unlockOrientation=()=>{try{screen.orientation?.unlock?.();}catch{}};
 const lockButton=$("oa-lock-button");lockButton.onclick=()=>{locked=!locked;shell.classList.toggle("is-locked",locked);lockButton.textContent=locked?"🔓":"🔒";lockButton.setAttribute("aria-label",locked?"Unlock screen":"Lock screen");if(!locked)show();};
 $("oa-player-brightness").oninput=e=>{shade.style.opacity=String((100-Number(e.target.value))/100*.72);};
 $("oa-player-volume").oninput=e=>{
  const target=Number(e.target.value)/100;video.volume=target;video.muted=target===0;
  if(target>0&&Math.abs(video.volume-target)>.05){feedback("Use your device volume buttons");e.target.value=String(video.volume*100);}
 };
 $("oa-player-seek").oninput=e=>{if(video.duration)video.currentTime=video.duration*Number(e.target.value)/1000;show();};
 function switchQuality(item,quiet=false){if(!item?.url||item.key===activeQuality)return;const time=video.currentTime,playing=!video.paused;activeQuality=item.key;video.src=item.url;video.load();onNextMetadata(()=>{video.currentTime=Math.min(time,video.duration||time);if(playing)video.play().catch(()=>{});});if(!quiet)feedback(item.label);}
 quality.onchange=()=>{const item=quality.value==="auto"?chooseQuality(media.qualities||[]):media.qualities.find(x=>x.key===quality.value);if(!item?.url)return;switchQuality(item);prefs.quality=quality.value==="auto"?"auto":item.key;save();};
 const network=navigator.connection||navigator.mozConnection||navigator.webkitConnection;network?.addEventListener?.("change",()=>{if(prefs.quality==="auto"&&preRollStage==="main"&&media.qualities?.length){const item=chooseQuality(media.qualities||[]);if(item)switchQuality(item,true);}});
 subtitle.onchange=()=>applySubtitle(subtitle.value);
 audio.onchange=()=>{const item=media.audio.find(x=>x.key===audio.value);const source=item?.url||media.qualities.find(x=>x.key===activeQuality)?.url;if(!source)return;const time=video.currentTime,playing=!video.paused;activeAudio=item?.key||"";video.src=source;video.load();onNextMetadata(()=>{video.currentTime=Math.min(time,video.duration||time);if(playing)video.play().catch(()=>{});});feedback(item?.label||"Original audio");};
 speed.onchange=()=>{video.playbackRate=Number(speed.value)||1;prefs.speed=video.playbackRate;save();};auto.onchange=()=>{prefs.autoplay=auto.checked;save();};
 skip.onclick=()=>{if(preRollStage==="publisher"){startMainFromIntro(true);return;}if(preRollStage==="main"&&media.introEnd>0)video.currentTime=media.introEnd;show();};
 download.onclick=async()=>{if(!media.onDownload)return;download.disabled=true;download.textContent="Preparing…";try{await media.onDownload(activeQuality);download.textContent="Download started";}catch(error){download.textContent="Retry download";feedback(error?.message||"Download unavailable");}finally{download.disabled=false;setTimeout(()=>{download.textContent="↓ Download";},2500);}};
 video.addEventListener("loadedmetadata",()=>{video.playbackRate=Number(prefs.speed)||1;});
 video.addEventListener("timeupdate",()=>{if(video.duration){$("oa-player-seek").value=String(video.currentTime/video.duration*1000);$("oa-player-time").textContent=fmt(video.currentTime);$("oa-player-duration").textContent=fmt(video.duration);}skip.hidden=preRollStage==="brand"?true:preRollStage==="publisher"?false:!(media.introEnd>0&&video.currentTime>=Math.max(0,(media.introStart||0)-1)&&video.currentTime<media.introEnd);});
 video.addEventListener("play",()=>{$("oa-player-play").textContent="Ⅱ";$("oa-player-play").setAttribute("aria-label","Pause");show();});video.addEventListener("pause",()=>{$("oa-player-play").textContent="▶";$("oa-player-play").setAttribute("aria-label","Play");controls.classList.remove("is-hidden");$("oa-player-top").classList.remove("is-hidden");});
 video.addEventListener("error",()=>{if(!video.getAttribute("src")||!media.mainVideoUrl)return;if(preRollStage==="brand"){feedback("Manifest Cinema opening unavailable. Continuing…");startPublisherIntro(true);return;}if(preRollStage==="publisher"){feedback("Publisher intro unavailable. Starting film…");startMainFromIntro(true);return;}if(quality.value!=="auto")return;const qs=[...(media.qualities||[])].sort((a,b)=>(Number(a.height)||0)-(Number(b.height)||0));const current=qs.findIndex(x=>x.key===activeQuality);const fallback=qs.slice(0,Math.max(0,current)).pop();if(fallback?.url){const time=video.currentTime,playing=!video.paused;activeQuality=fallback.key;video.src=fallback.url;video.load();onNextMetadata(()=>{video.currentTime=Math.min(time,video.duration||time);if(playing)video.play().catch(()=>{});});feedback("Switching to "+fallback.label);}else feedback("Playback unavailable. Reopen this title to try again.");});
 video.addEventListener("ended",()=>{if(preRollStage==="brand"){startPublisherIntro(true);return;}if(preRollStage==="publisher"){startMainFromIntro(true);return;}video.dispatchEvent(new CustomEvent("oaflix:ended"));});
 video.addEventListener("click",e=>{if(locked)return;const now=Date.now();if(now-lastTap<320){const r=video.getBoundingClientRect();seek(e.clientX<r.left+r.width/2?-5:5);lastTap=0;}else{lastTap=now;show();}});video.addEventListener("touchstart",()=>show(),{passive:true});
 const dialog=document.getElementById("movie-dialog");dialog.addEventListener("close",()=>{locked=false;shell.classList.remove("is-locked");lockButton.textContent="🔒";unlockOrientation();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});});document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)unlockOrientation();});
 document.addEventListener("keydown",e=>{if(!dialog.open||["INPUT","SELECT","TEXTAREA"].includes(document.activeElement?.tagName))return;if(e.code==="Space"){e.preventDefault();toggle();}else if(e.code==="ArrowRight")seek(5);else if(e.code==="ArrowLeft")seek(-5);else if(e.code==="ArrowUp")video.volume=Math.min(1,video.volume+.05);else if(e.code==="ArrowDown")video.volume=Math.max(0,video.volume-.05);});
 function reset(){
  cancelMetadata();clearTimeout(hideTimer);media={qualities:[],subtitles:[],audio:[]};activeQuality="";activeAudio="";preRollStage="main";
  video.dataset.oaflixPreRoll="false";locked=false;shell.classList.remove("is-locked");lockButton.textContent="🔒";
  lockButton.setAttribute("aria-label","Lock screen");controls.classList.remove("is-hidden");$("oa-player-top").classList.remove("is-hidden");
  quality.disabled=subtitle.disabled=audio.disabled=download.disabled=true;skip.hidden=true;
  $("oa-player-seek").value="0";$("oa-player-time").textContent="0:00";$("oa-player-duration").textContent="0:00";
 }
 window.oaflixPlayer={reset,setTitle:(title,season,episode,episodeTitle,contentType,partNumber)=>{$("oa-player-title").textContent=title||"";$("oa-player-episode").textContent=[contentType==="movie_part"&&partNumber!=null?"Part "+partNumber:season!=null?"Season "+season:null,contentType==="episode"&&episode!=null?"Episode "+episode:null,episodeTitle||null].filter(Boolean).join(" · ");},setMediaOptions};
 video.playbackRate=Number(prefs.speed)||1;auto.checked=prefs.autoplay!==false;
}
