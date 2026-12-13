let audioContext=null,audioPrimed=false,introTimer=null,hasStarted=false;
export function primeOaflixAudio(){
  try{const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;audioContext=new Ctx();audioContext.resume().catch(()=>{});audioPrimed=true;}catch{audioContext=null;audioPrimed=false;}
}
export function cancelOaflixAudio(){if(audioContext){try{audioContext.close();}catch{}}audioContext=null;audioPrimed=false;}
function playOaflixSting(){
  const ctx=audioContext;if(!ctx||!audioPrimed||ctx.state!=="running")return;
  try{
    const now=ctx.currentTime,master=ctx.createGain();master.gain.setValueAtTime(.0001,now);master.gain.exponentialRampToValueAtTime(.19,now+.12);master.gain.exponentialRampToValueAtTime(.0001,now+1.75);master.connect(ctx.destination);
    const low=ctx.createOscillator(),lg=ctx.createGain();low.type="sine";low.frequency.setValueAtTime(55,now);low.frequency.exponentialRampToValueAtTime(41,now+.65);lg.gain.setValueAtTime(.001,now);lg.gain.exponentialRampToValueAtTime(.55,now+.08);lg.gain.exponentialRampToValueAtTime(.001,now+.9);low.connect(lg);lg.connect(master);low.start(now);low.stop(now+1);
    [392,523.25,659.25,783.99].forEach((hz,i)=>{const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type="triangle";osc.frequency.setValueAtTime(hz,now+.18+i*.08);gain.gain.setValueAtTime(.0001,now+.18+i*.08);gain.gain.exponentialRampToValueAtTime(.07,now+.34+i*.08);gain.gain.exponentialRampToValueAtTime(.0001,now+1.55);osc.connect(gain);gain.connect(master);osc.start(now+.18+i*.08);osc.stop(now+1.6);});
  }catch{/* The visual intro continues silently if audio is unavailable. */}
}
export function beginOaflixIntro(destination){
  if(hasStarted)return;hasStarted=true;const target=destination||"dashboard.html";
  const reduced=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const overlay=document.getElementById("oaflix-cinematic-intro");
  const finish=()=>{if(introTimer)clearTimeout(introTimer);location.replace(target);};
  if(!overlay||reduced){finish();return;}
  const logo=overlay.querySelector("img"),fallback=overlay.querySelector(".cinema-logo-fallback");
  if(logo){logo.addEventListener("error",()=>{logo.hidden=true;if(fallback)fallback.hidden=false;},{once:true});if(logo.complete&&logo.naturalWidth===0){logo.hidden=true;if(fallback)fallback.hidden=false;}}
  overlay.hidden=false;overlay.setAttribute("aria-hidden","false");overlay.classList.add("is-active");playOaflixSting();
  document.getElementById("cinema-skip")?.addEventListener("click",finish,{once:true});
  introTimer=window.setTimeout(finish,3600);
}
