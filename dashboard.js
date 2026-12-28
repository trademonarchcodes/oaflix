import { supabase } from "./supabase-client.js";
import { initOaflixPlayer } from "./player-controls.js?v=20261219-web-viewer";
import { isApproved, isReleased, canStream, progressKey } from "./viewer-access.mjs";
const $=s=>document.querySelector(s);
const emailNode=$("#user-email"),signout=$("#signout");
const search=$("#catalog-search"),searchResults=$("#search-results");
const searchStatus=$("#search-status"),searchEmpty=$("#search-empty"),genreFilter=$("#genre-filter");
const heroImage=$("#hero-image"),heroTitle=$("#hero-title"),heroKicker=$("#hero-kicker"),heroDescription=$("#hero-description"),heroMeta=$("#hero-meta"),heroAction=$("#hero-action"),heroRemind=$("#hero-remind"),heroCounter=$("#hero-counter");
const topList=$("#top10-list"),newList=$("#new-release-list"),comingList=$("#coming-soon-list"),reminderList=$("#reminder-list");
const nativeShell=document.body.dataset.viewerShell==="native";let activeType="all",activeTab="home",historyRows=[],syncReady=false;const allMovies=[];let user=null,activeGenre="all",ranking="watched",heroMovies=[],heroIndex=0,currentMovie=null,userLikes=new Set(),userReminders=new Set();
// Start the 3.5-second Android-style reveal while the session/catalogue load.
// Reduced-motion viewers proceed without an artificial wait.
const revealStartedAt=Number(document.documentElement?.dataset?.viewerRevealStartedAt)||Date.now();
const revealRemaining=Math.max(0,3500-Math.max(0,Date.now()-revealStartedAt));
const revealReady=nativeShell&&!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches&&revealRemaining>0
 ?new Promise(resolve=>setTimeout(resolve,revealRemaining)):Promise.resolve();
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const genres=m=>(m.genres||[]).join(", ");
const dateText=d=>d?new Date(d).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"}):"Release date to be announced";
const art=m=>m.backdrop_url||null;
const poster=m=>m.poster_url||"assets/brand/oaflix-hero-collage.jpg";
const isUpcoming=m=>!isReleased(m,allMovies);
let playbackRequest=0, playbackState=null;
const playable=m=>canStream(m,allMovies);
function card(m,rank){const typeLabel=({movie:"MOVIE",series:"SERIES",episode:"EPISODE",documentary:"DOCUMENTARY",short_film:"SHORT FILM",movie_part:"MOVIE PART"})[m.content_type||"movie"];const tag=isUpcoming(m)?"COMING SOON":(typeLabel||genres(m)||"Manifest Cinema").toUpperCase();return `<article class="movie-card ${rank?"ranked-card":""}" data-id="${m.id}">${rank?'<span class="rank-number">'+rank+'</span>':''}<div class="card-art"><img src="${esc(poster(m))}" alt="${esc(m.title)} poster" loading="lazy"><span class="card-tag">${esc(tag)}</span></div><div class="card-info"><h3>${esc(m.title)}</h3><p>${esc(dateText(m.release_date))} ${m.runtime_minutes?' · '+m.runtime_minutes+' min':''}</p><div class="card-actions"><button type="button" data-open="${m.id}">Details</button>${isUpcoming(m)?'<button type="button" data-remind="'+m.id+'">'+(userReminders.has(m.id)?"Reminder set":"◷ Remind me")+'</button>':''}</div></div></article>`;}
function renderGrid(node,items,emptyNode){node.innerHTML=items.map(m=>card(m)).join("");emptyNode.hidden=items.length>0;}
function wireCards(root=document){root.querySelectorAll("[data-open]").forEach(b=>b.addEventListener("click",()=>openMovie(b.dataset.open)));root.querySelectorAll("[data-remind]").forEach(b=>b.addEventListener("click",()=>toggleReminder(b.dataset.remind)));root.querySelectorAll("[data-like]").forEach(b=>b.addEventListener("click",()=>toggleLike(b.dataset.like)));root.querySelectorAll(".movie-card").forEach(c=>{if(nativeShell){c.tabIndex=0;c.setAttribute("role","button");c.addEventListener("keydown",e=>{if(e.target===c&&(e.key==="Enter"||e.key===" ")){e.preventDefault();openMovie(c.dataset.id);}});}c.addEventListener("click",e=>{if(!e.target.closest("button"))openMovie(c.dataset.id);});});}
function renderSearch(){const q=search.value.trim().toLowerCase();const list=allMovies.filter(m=>{if(nativeShell&&(["episode","movie_part"].includes(m.content_type)||(activeType!=="all"&&m.content_type!==activeType)))return false;const fields=[m.title,m.synopsis,m.producer,...(m.genres||[])].join(" ").toLowerCase();return (!q||fields.includes(q))&&(activeGenre==="all"||(m.genres||[]).some(g=>g.toLowerCase()===activeGenre));});searchResults.innerHTML=list.map(m=>card(m)).join("");searchStatus.textContent=q||activeGenre!=="all"?`Found ${list.length} matching film${list.length===1?"":"s"}.`:`Showing all ${list.length} published titles.`;searchEmpty.hidden=list.length>0;wireCards(searchResults);}
function renderTop(){const key=ranking==="watched"?"views_count":ranking==="liked"?"likes_count":"reminders_count";const topLevel=allMovies.filter(m=>!["episode","movie_part"].includes(m.content_type));const ranked=topLevel.map(m=>{const children=allMovies.filter(x=>x.parent_content_id===m.id&&["episode","movie_part"].includes(x.content_type));return {...m,views_count:(Number(m.views_count)||0)+children.reduce((n,x)=>n+(Number(x.views_count)||0),0),likes_count:(Number(m.likes_count)||0)+children.reduce((n,x)=>n+(Number(x.likes_count)||0),0),reminders_count:(Number(m.reminders_count)||0)+children.reduce((n,x)=>n+(Number(x.reminders_count)||0),0)};});const list=ranked.filter(m=>ranking!=="anticipated"||isUpcoming(m)).sort((a,b)=>(Number(b[key])||0)-(Number(a[key])||0)).slice(0,10);topList.innerHTML=list.map((m,i)=>card(m,i+1)).join("");$("#top10-empty").hidden=list.length>0;wireCards(topList);}
function resumeInfo(m){let position=0,duration=0;try{if(user){position=Number(localStorage.getItem(progressKey(user.id,m.id)))||0;duration=Number(localStorage.getItem(progressKey(user.id,m.id,"duration")))||0;}}catch{}return {position,duration,percent:duration>0?position/duration:0,resumable:duration>0&&position>=20&&position/duration<0.95};}
function renderHero(){const section=$("#featured-film");heroMovies=allMovies.filter(m=>m.is_featured&&(!nativeShell||!["episode","movie_part"].includes(m.content_type))).sort((a,b)=>new Date(b.release_date||b.created_at)-new Date(a.release_date||a.created_at));if(!heroMovies.length&&nativeShell)heroMovies=allMovies.filter(m=>!isUpcoming(m)&&!["episode","movie_part"].includes(m.content_type)).slice(0,5);if(!heroMovies.length){section.hidden=true;return;}section.hidden=nativeShell&&activeTab!=="home";heroIndex=Math.min(heroIndex,heroMovies.length-1);const m=heroMovies[heroIndex];heroImage.style.backgroundImage=art(m)?'url("'+esc(art(m))+'")':"linear-gradient(135deg,#19191d,#080809)";if(nativeShell)heroTitle.textContent=m.title;else heroTitle.innerHTML=esc(m.title).replace(/\s+/g,"<br>");heroKicker.textContent=isUpcoming(m)?"COMING SOON · "+dateText(m.release_date).toUpperCase():"";heroDescription.textContent=m.synopsis||"";heroMeta.innerHTML='<span class="meta-feature">✦ FEATURED FILM</span><span>'+esc(genres(m)||"FILM").toUpperCase()+'</span>'+(m.runtime_minutes?'<span>'+m.runtime_minutes+' MIN</span>':"");heroAction.href="#new-releases";const resume=resumeInfo(m).resumable;heroAction.querySelector("span").textContent=isUpcoming(m)?"View film":resume?"Resume":"Play movie";heroRemind.hidden=!isUpcoming(m);heroRemind.textContent=userReminders.has(m.id)?"✓ Reminder set":"◷ Remind me";heroCounter.textContent=String(heroIndex+1).padStart(2,"0")+" / "+String(heroMovies.length).padStart(2,"0");$("#hero-prev").disabled=heroMovies.length<2;$("#hero-next").disabled=heroMovies.length<2;heroRemind.onclick=()=>toggleReminder(m.id);heroAction.onclick=e=>{e.preventDefault();openMovie(m.id);};}function renderReminders(){const list=allMovies.filter(m=>userReminders.has(m.id));reminderList.innerHTML=list.map(m=>'<article class="reminder-item"><img src="'+esc(poster(m))+'" alt=""><div><strong>'+esc(m.title)+'</strong><small>Release date: '+esc(dateText(m.release_date))+'</small></div><button type="button" data-cancel-reminder="'+m.id+'">Remove</button></article>').join("");$("#reminder-empty").hidden=list.length>0;reminderList.querySelectorAll("[data-cancel-reminder]").forEach(b=>b.addEventListener("click",()=>toggleReminder(b.dataset.cancelReminder)));}
async function toggleReminder(id){const exists=userReminders.has(id);const result=exists?await supabase.from("movie_reminders").delete().eq("movie_id",id).eq("user_id",user.id):await supabase.from("movie_reminders").insert({movie_id:id,user_id:user.id});if(result.error){alert("We couldn't update that reminder. Please try again.");return;}exists?userReminders.delete(id):userReminders.add(id);const movie=allMovies.find(m=>m.id===id);if(movie)movie.reminders_count=Math.max(0,(Number(movie.reminders_count)||0)+(exists?-1:1));renderAll();if(currentMovie?.id===id)$("#dialog-remind").textContent=userReminders.has(id)?"✓ Reminder set":"◷ Remind me";document.dispatchEvent(new CustomEvent("oaflix:reminder-saved",{detail:{id,enabled:userReminders.has(id)}}));}
async function toggleLike(id){const exists=userLikes.has(id);const result=exists?await supabase.from("movie_likes").delete().eq("movie_id",id).eq("user_id",user.id):await supabase.from("movie_likes").insert({movie_id:id,user_id:user.id});if(result.error){alert("We couldn't update your like. Please try again.");return;}exists?userLikes.delete(id):userLikes.add(id);const movie=allMovies.find(m=>m.id===id);if(movie)movie.likes_count=Math.max(0,(Number(movie.likes_count)||0)+(exists?-1:1));renderAll();if(currentMovie?.id===id)$("#dialog-like").textContent=userLikes.has(id)?"♥ Liked":"♡ Like";document.dispatchEvent(new CustomEvent("oaflix:like-saved",{detail:{id,enabled:userLikes.has(id)}}));}
function clearPlayback(){
 ++playbackRequest;playbackState=null;currentMovie=null;
 const player=$("#dialog-player");
 window.oaflixPlayer?.reset();
 player.pause();player.removeAttribute("src");
 player.querySelectorAll("track[data-oaflix-track]").forEach(t=>t.remove());
 player.load();player.hidden=true;player.dataset.viewRecorded="";
 $("#dialog-play").disabled=true;
}
async function openMovie(id,{autoplay=false}={}){
 const m=allMovies.find(x=>x.id===id);if(!user||!m||!isApproved(m))return;
 saveProgress(true);clearPlayback();
 const request=playbackRequest;
 currentMovie=m;const player=$("#dialog-player");
 const stillCurrent=()=>playbackRequest===request&&currentMovie?.id===id&&$("#movie-dialog").open;
 $("#dialog-art").hidden=false;$("#dialog-art").style.backgroundImage='url("'+esc(poster(m))+'")';
 $("#dialog-title").textContent=m.title;
 const playButton=$("#dialog-play");
 playButton.textContent="▶ "+(resumeInfo(m).resumable?"Resume":"Play");
 playButton.hidden=!playable(m);playButton.disabled=true;
 playButton.onclick=()=>{if(stillCurrent()&&playbackState&&playable(m)){player.play().catch(()=>{$("#dialog-note").textContent="Tap the player to begin playback.";});$("#oa-player-shell").scrollIntoView({block:"start"});}};
 window.oaflixPlayer?.setTitle(m.title,m.season_number,m.episode_number,m.episode_title,m.content_type,m.part_number);
 $("#dialog-meta").textContent=[({movie:"Movie",series:"Series",episode:"Episode",documentary:"Documentary",short_film:"Short film",movie_part:"Movie part"})[m.content_type||"movie"],m.content_type==="episode"?"Season "+(m.season_number||1)+" · Episode "+(m.episode_number||1):m.content_type==="movie_part"?"Part "+(m.part_number||1):null,genres(m),m.runtime_minutes?m.runtime_minutes+" min":"",m.content_rating||"",dateText(m.release_date)].filter(Boolean).join(" · ");
 $("#dialog-description").textContent=m.synopsis||"More information about this title will be available soon.";
 const factPairs=[["Director",m.director],["Producer",m.producer],["Cast",Array.isArray(m.cast_names)?m.cast_names.join(", "):m.cast_names],["Language",m.language],["Country",m.country],["Release date",dateText(m.release_date)],["Runtime",m.runtime_minutes?m.runtime_minutes+" minutes":""],["Rating",m.content_rating]];$("#dialog-facts").innerHTML=factPairs.filter(([,v])=>v).map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>').join("");
 const episodePanel=$("#dialog-episodes");
 const seriesEpisodes=m.content_type==="series"?allMovies.filter(x=>x.content_type==="episode"&&x.parent_content_id===m.id&&!isUpcoming(x)).sort((a,b)=>(Number(a.season_number)||0)-(Number(b.season_number)||0)||(Number(a.episode_number)||0)-(Number(b.episode_number)||0)):[];
 const movieParts=m.content_type==="movie"?allMovies.filter(x=>x.content_type==="movie_part"&&x.parent_content_id===m.id&&!isUpcoming(x)).sort((a,b)=>(Number(a.part_number)||0)-(Number(b.part_number)||0)):[];
 episodePanel.hidden=m.content_type!=="series"&&!(m.content_type==="movie"&&movieParts.length);
 const childItems=m.content_type==="series"?seriesEpisodes:movieParts;
 const childHeading=m.content_type==="series"?"Episodes":"Parts";
 episodePanel.innerHTML=(m.content_type==="series"||movieParts.length)?(childItems.length?'<h3>'+childHeading+'</h3>'+childItems.map(item=>'<button class="series-episode-row" type="button" data-open="'+item.id+'"><span>'+(item.content_type==="episode"?'S'+(item.season_number||1)+' · E'+(item.episode_number||1):'PART '+(item.part_number||1))+'</span><strong>'+esc(item.episode_title||item.title)+'</strong><b>▶</b></button>').join(""):'<h3>'+childHeading+'</h3><p>'+childHeading+' will appear here as they are published.</p>'):"";
 if(m.content_type==="series"||movieParts.length)wireCards(episodePanel);
 $("#dialog-like").hidden=isUpcoming(m);$("#dialog-like").textContent=userLikes.has(id)?"♥ Liked":"♡ Like";
 $("#dialog-remind").hidden=!isUpcoming(m);$("#dialog-remind").textContent=userReminders.has(id)?"✓ Reminder set":"◷ Remind me";
 $("#dialog-note").textContent=isUpcoming(m)?"Release date: "+dateText(m.release_date):m.content_type==="series"?"Choose an episode below to start watching.":(m.video_path?"Preparing secure playback…":"Streaming details will appear when playback is available.");
 $("#dialog-like").onclick=()=>toggleLike(id);$("#dialog-remind").onclick=()=>toggleReminder(id);
 if(!$("#movie-dialog").open)$("#movie-dialog").showModal();
 $("#movie-dialog").scrollTop=0;
 if(playable(m)){
  // This check uses the same server-side release/parent-series policy as native storage access.
  let allowed;try{allowed=await supabase.rpc("oaflix_movie_is_playable",{p_movie_id:id});}catch{allowed={data:false};}
  if(!stillCurrent())return;
  if(allowed.error||allowed.data!==true){$("#dialog-note").textContent="This title is not currently available to stream.";return;}
  const sourceList=Array.isArray(m.playback_sources)?m.playback_sources:[];
  const subtitleList=Array.isArray(m.subtitle_tracks)?m.subtitle_tracks:[];
  // External audio files cannot be mixed reliably by this browser player.
  const audioList=[];
  const paths=[m.video_path,m.brand_intro_path,m.publisher_intro_path,...sourceList.map(x=>x.path),...subtitleList.map(x=>x.path),...audioList.map(x=>x.path)].filter(Boolean);
  const uniquePaths=[...new Set(paths)];
  let signed,error;
  try{({data:signed,error}=await supabase.storage.from("oaflix-media").createSignedUrls(uniquePaths,14400));}
  catch(err){error=err;}
  if(!stillCurrent())return;
  const signedByPath=new Map((signed||[]).filter(x=>x.signedUrl).map(x=>[x.path,x.signedUrl]));
  if(error||!signedByPath.has(m.video_path)){ $("#dialog-note").textContent="Playback link unavailable right now. Please try again.";return;}
  const qualities=sourceList.filter(x=>x.path&&signedByPath.has(x.path)).map((x,i)=>({key:x.height?"quality-"+x.height:"original",label:x.label||(x.height?x.height+"p":"Original"),url:signedByPath.get(x.path),height:x.height,default:!!x.default}));
  if(!qualities.length)qualities.push({key:"original",label:"Original",url:signedByPath.get(m.video_path),default:true});
  const subtitles=subtitleList.filter(x=>x.path&&signedByPath.has(x.path)).map((x,i)=>({key:"subtitle-"+(x.language||i),label:x.label||x.language||"Subtitle",language:x.language||"und",url:signedByPath.get(x.path)}));
  const audios=audioList.filter(x=>x.path&&signedByPath.has(x.path)).map((x,i)=>({key:"audio-"+i,label:x.label||x.language||"Audio",language:x.language||"und",url:signedByPath.get(x.path),default:!!x.default}));
  subtitles.forEach(track=>{const el=document.createElement("track");el.dataset.oaflixTrack="true";el.dataset.trackKey=track.key;el.kind="subtitles";el.label=track.label;el.srclang=track.language;el.src=track.url;el.default=false;player.appendChild(el);});
  const resume=resumeInfo(m).position;
  playbackState={id,request,resume,restored:false};
  const contentType=m.content_type||"movie";
  const grouped=contentType==="episode"||contentType==="movie_part";
  const siblings=grouped?allMovies.filter(x=>x.content_type===contentType&&x.parent_content_id===m.parent_content_id&&!isUpcoming(x)).sort((a,b)=>contentType==="episode"?(Number(a.season_number)||0)-(Number(b.season_number)||0)||(Number(a.episode_number)||0)-(Number(b.episode_number)||0):(Number(a.part_number)||0)-(Number(b.part_number)||0)):[];
  const siblingIndex=siblings.findIndex(x=>x.id===m.id);
  const parentParts=contentType==="movie"?allMovies.filter(x=>x.content_type==="movie_part"&&x.parent_content_id===m.id&&!isUpcoming(x)).sort((a,b)=>(Number(a.part_number)||0)-(Number(b.part_number)||0)):[];
  const navigation={hasPrevious:siblingIndex>0,hasNext:grouped?siblingIndex>=0&&siblingIndex<siblings.length-1:parentParts.length>0,nextLabel:contentType==="movie_part"||parentParts.length?"Next part":"Next episode",previousLabel:contentType==="movie_part"?"Previous part":"Previous episode"};
  const mainVideoUrl=qualities.find(x=>x.default)?.url||qualities[0].url;
  const brandIntroUrl=resume>20?null:(m.brand_intro_path?signedByPath.get(m.brand_intro_path):null);
  const publisherIntroUrl=resume>20?null:(m.publisher_intro_path?signedByPath.get(m.publisher_intro_path):null);
  const initialQuality=window.oaflixPlayer?.setMediaOptions({qualities,subtitles,audio:audios,introStart:Number(m.intro_start_seconds)||0,introEnd:Number(m.intro_end_seconds)||0,brandIntroUrl,publisherIntroUrl,mainVideoUrl,downloadable:false,contentType,navigation});
  const selectedMainVideoUrl=initialQuality?.url||mainVideoUrl;
  player.dataset.oaflixPreRoll=brandIntroUrl||publisherIntroUrl?"true":"false";
  player.src=brandIntroUrl||publisherIntroUrl||selectedMainVideoUrl;
  player.hidden=false;player.load();playButton.disabled=false;
  $("#dialog-art").hidden=true;$("#dialog-note").textContent="Ready to stream. Press play to start.";
  $("#movie-dialog").scrollTop=0;
  if(autoplay)player.play().catch(()=>{$("#dialog-note").textContent="Tap play to start the next title.";});
 }
}
function renderAll(){renderHero();renderSearch();renderTop();const now=Date.now();renderGrid(newList,allMovies.filter(m=>(!nativeShell||!["episode","movie_part"].includes(m.content_type))&&m.status==="released"&&m.release_date&&new Date(m.release_date).getTime()<=now&&new Date(m.release_date).getTime()>=now-7*86400000).sort((a,b)=>new Date(b.release_date)-new Date(a.release_date)),$("#new-release-empty"));renderGrid(comingList,allMovies.filter(m=>isUpcoming(m)&&(!nativeShell||!["episode","movie_part"].includes(m.content_type))).sort((a,b)=>new Date(a.release_date||"2999-01-01")-new Date(b.release_date||"2999-01-01")),$("#coming-soon-empty"));wireCards(newList);wireCards(comingList);renderReminders();if(nativeShell)renderNative();}
async function load(){if(/Android/i.test(navigator.userAgent)){location.replace("download.html?platform=android");return;}const {data:{session},error:sessionError}=await supabase.auth.getSession();if(sessionError||!session?.user){await revealReady;location.replace("auth.html?mode=signin");return;}const {data:identity,error:identityError}=await supabase.auth.getUser();if(identityError||!identity?.user){$("#search-status").textContent="Could not verify your session. Please refresh and sign in again.";return;}user=identity.user;const {data:roleRecord,error:roleError}=await supabase.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();if(roleError){$("#search-status").textContent="Could not verify viewer access. Please refresh and try again.";return;}if(roleRecord?.role==="admin"){location.replace("admin.html");return;}if(roleRecord?.role==="publisher"){location.replace("publisher.html");return;}if(emailNode)emailNode.textContent=user.email||"My Manifest Cinema";const [movies,likes,reminders,genreRows,intros]=await Promise.all([supabase.from("movies").select("*").eq("is_published",true).eq("moderation_status","approved").is("archived_at",null).order("created_at",{ascending:false}),supabase.from("movie_likes").select("movie_id").eq("user_id",user.id),supabase.from("movie_reminders").select("movie_id").eq("user_id",user.id),supabase.from("content_genres").select("name").eq("is_active",true).order("sort_order").order("name"),supabase.from("video_intros").select("id,intro_kind,storage_path,is_default").eq("is_active",true)]);if(movies.error){console.error(movies.error);$("#search-status").textContent="We couldn't load the catalogue. Please refresh in a moment.";return;}if(genreFilter&&!genreRows.error){genreFilter.innerHTML='<option value="all">All genres</option>'+(genreRows.data||[]).map(g=>'<option value="'+esc(g.name.toLowerCase())+'">'+esc(g.name)+'</option>').join("");}const introRows=intros.error?[]:(intros.data||[]);
const introById=new Map(introRows.map(x=>[x.id,x]));
const defaultBrandIntro=introRows.find(x=>x.is_default&&x.intro_kind==="brand")||null;
const hydrated=(movies.data||[]).filter(isApproved).map(m=>({...m,status:(!m.release_date||new Date(m.release_date).getTime()<=Date.now())?"released":"upcoming",video_url:null,brand_intro_path:defaultBrandIntro?.storage_path||null,publisher_intro_path:(()=>{const chosen=introById.get(m.intro_id);return chosen&&chosen.intro_kind!=="brand"?chosen.storage_path:null;})()}));const imagePaths=[...new Set(hydrated.flatMap(m=>[m.poster_path,m.backdrop_path].filter(Boolean)))];if(imagePaths.length){const {data:signedImages,error:imageError}=await supabase.storage.from("oaflix-media").createSignedUrls(imagePaths,1800);if(imageError)console.warn("Some catalogue artwork could not be signed:",imageError);const signedByPath=new Map((signedImages||[]).filter(x=>x.signedUrl).map(x=>[x.path,x.signedUrl]));hydrated.forEach(movie=>{if(movie.poster_path&&signedByPath.has(movie.poster_path))movie.poster_url=signedByPath.get(movie.poster_path);if(movie.backdrop_path&&signedByPath.has(movie.backdrop_path))movie.backdrop_url=signedByPath.get(movie.backdrop_path);});}allMovies.push(...hydrated);for(const title of allMovies)title.status=isUpcoming(title)?"upcoming":"released";(likes.data||[]).forEach(x=>userLikes.add(x.movie_id));(reminders.data||[]).forEach(x=>userReminders.add(x.movie_id));if(nativeShell){await loadNativeData();$("#home").hidden=false;$("#viewer-tabs").hidden=false;selectTab("home");}renderAll();}
$("#year").textContent=new Date().getFullYear();$("#focus-search").addEventListener("click",()=>{if(nativeShell){selectTab("discover");search.focus();return;}if(document.body.dataset.memberPage!=="discover"){location.assign("member-discover.html");return;}search.focus();});search.addEventListener("input",renderSearch);genreFilter?.addEventListener("change",()=>{activeGenre=genreFilter.value;renderSearch();});document.querySelectorAll("[data-ranking]").forEach(b=>b.addEventListener("click",()=>{ranking=b.dataset.ranking;document.querySelectorAll("[data-ranking]").forEach(x=>x.classList.toggle("active",x===b));renderTop();}));$("#hero-prev").addEventListener("click",()=>{if(heroMovies.length){heroIndex=(heroIndex-1+heroMovies.length)%heroMovies.length;renderHero();}});$("#hero-next").addEventListener("click",()=>{if(heroMovies.length){heroIndex=(heroIndex+1)%heroMovies.length;renderHero();}});const dialogPlayer=$("#dialog-player");initOaflixPlayer(dialogPlayer);
function moveEpisode(direction){
 const type=currentMovie?.content_type||"movie";
 let next=null;
 if(type==="movie"&&direction>0){
  next=allMovies.filter(x=>x.content_type==="movie_part"&&x.parent_content_id===currentMovie.id&&!isUpcoming(x)).sort((a,b)=>(Number(a.part_number)||0)-(Number(b.part_number)||0))[0]||null;
 }else if(["episode","movie_part"].includes(type)&&currentMovie?.parent_content_id){
  const siblings=allMovies.filter(x=>x.content_type===type&&x.parent_content_id===currentMovie.parent_content_id&&!isUpcoming(x))
   .sort((a,b)=>type==="episode"?(Number(a.season_number)||0)-(Number(b.season_number)||0)||(Number(a.episode_number)||0)-(Number(b.episode_number)||0):(Number(a.part_number)||0)-(Number(b.part_number)||0));
  const at=siblings.findIndex(x=>x.id===currentMovie.id);next=siblings[at+direction]||null;
 }
 if(next){
  const shouldAutoPlay=direction>0&&$("#oa-player-autoplay").checked;
  openMovie(next.id,{autoplay:shouldAutoPlay});
 }
}
dialogPlayer.addEventListener("oaflix:next",()=>moveEpisode(1));
dialogPlayer.addEventListener("oaflix:previous",()=>moveEpisode(-1));
dialogPlayer.addEventListener("oaflix:ended",()=>{if($("#oa-player-autoplay").checked)moveEpisode(1);});
$("#oa-player-autoplay").addEventListener("change",e=>{window.oaflixPlayerAutoNext=e.target.checked;});

function saveProgress(force=false){
 const state=playbackState;
 if(!state||state.request!==playbackRequest||currentMovie?.id!==state.id||!user||dialogPlayer.dataset.oaflixPreRoll==="true"||!state.restored||!Number.isFinite(dialogPlayer.currentTime)||!Number.isFinite(dialogPlayer.duration))return;
 try{localStorage.setItem(progressKey(user.id,state.id),String(dialogPlayer.currentTime));localStorage.setItem(progressKey(user.id,state.id,"duration"),String(dialogPlayer.duration));}catch{}
 if(nativeShell&&syncReady&&dialogPlayer.duration>0&&(force===true||Date.now()-(state.lastSync||0)>15000)){state.lastSync=Date.now();const row={user_id:user.id,movie_id:state.id,position_ms:Math.round(dialogPlayer.currentTime*1000),duration_ms:Math.round(dialogPlayer.duration*1000),updated_at:new Date().toISOString()};historyRows=[row,...historyRows.filter(x=>x.movie_id!==row.movie_id)];queueProgress(row);}
}
function restoreProgress(){
 const state=playbackState;
 if(!state||state.request!==playbackRequest||dialogPlayer.dataset.oaflixPreRoll==="true"||state.restored||!Number.isFinite(dialogPlayer.duration))return;
 state.restored=true;
 if(state.resume>=20&&state.resume<dialogPlayer.duration-30)dialogPlayer.currentTime=state.resume;
 saveProgress();
}
dialogPlayer.addEventListener("loadedmetadata",restoreProgress);
dialogPlayer.addEventListener("oaflix:mainloadedmetadata",restoreProgress);
dialogPlayer.addEventListener("timeupdate",saveProgress);
dialogPlayer.addEventListener("play",async()=>{if(!currentMovie||!user||!playbackState||dialogPlayer.dataset.oaflixPreRoll==="true"||dialogPlayer.dataset.viewRecorded===currentMovie.id)return;const recordedId=currentMovie.id;dialogPlayer.dataset.viewRecorded=recordedId;const {data,error}=await supabase.from("movie_views").upsert({movie_id:recordedId,user_id:user.id,viewed_on:new Date().toISOString().slice(0,10)},{onConflict:"movie_id,user_id,viewed_on",ignoreDuplicates:true}).select("id");if(!error&&data?.length){const watched=allMovies.find(x=>x.id===recordedId);if(watched){watched.views_count=(Number(watched.views_count)||0)+1;renderTop();}}});$("#dialog-close").addEventListener("click",()=>$("#movie-dialog").close());$("#movie-dialog").addEventListener("close",()=>{saveProgress(true);clearPlayback();renderHero();if(nativeShell)renderNative();});$("#movie-dialog").addEventListener("click",e=>{if(e.target===$("#movie-dialog"))$("#movie-dialog").close();});signout.addEventListener("click",async()=>{signout.disabled=true;signout.textContent="Signing out…";clearPlayback();const {error}=await supabase.auth.signOut({scope:"local"});if(error){signout.disabled=false;signout.textContent="Try again";}});supabase.auth.onAuthStateChange((event,session)=>{if(nativeShell&&event==="INITIAL_SESSION"&&!session?.user)return;if(event==="SIGNED_OUT"||!session?.user){clearPlayback();location.replace("auth.html?mode=signin");}});
const nativeTypes=[["movie","Movies"],["series","Series"],["short_clip","Manifest Cinema Shorts"],["animation","Manifest Cinema Animation"],["documentary","Documentaries"],["short_film","Short Films"],["sermon","Sermons"],["course","Courses"]];
let progressQueue=Promise.resolve();
function queueProgress(row){
 progressQueue=progressQueue.catch(()=>{}).then(async()=>{if(user?.id!==row.user_id)return;const {error}=await supabase.from("watch_progress").upsert(row,{onConflict:"user_id,movie_id"});if(error)console.warn("Watch progress sync unavailable",error.message);});
}
async function loadNativeData(){
 const [progress,inbox]=await Promise.all([
 supabase.from("watch_progress").select("movie_id,position_ms,duration_ms,updated_at").eq("user_id",user.id).order("updated_at",{ascending:false}),
 supabase.from("viewer_notifications").select("id,read_at").eq("user_id",user.id).is("read_at",null)]);
 if(!progress.error){syncReady=true;historyRows=progress.data||[];for(const row of historyRows){try{localStorage.setItem(progressKey(user.id,row.movie_id),String(row.position_ms/1000));localStorage.setItem(progressKey(user.id,row.movie_id,"duration"),String(row.duration_ms/1000));}catch{}}}
 if(!inbox.error)$("#viewer-unread").textContent=inbox.data?.length?String(inbox.data.length)+" unread ›":"›";
}
function renderNative(){
 const top=allMovies.filter(m=>!["episode","movie_part"].includes(m.content_type));
 const available=top.filter(m=>!isUpcoming(m));
 const genreNames=[...new Set(top.flatMap(m=>m.genres||[]))].sort((a,b)=>a.localeCompare(b));
 for(const g of genreNames){if(!Array.from(genreFilter.options).some(o=>o.value===g.toLowerCase()))genreFilter.add(new Option(g,g.toLowerCase()));}$("#viewer-genres").innerHTML='<button type="button" data-genre="all">All</button>'+genreNames.map(g=>'<button type="button" data-genre="'+esc(g.toLowerCase())+'">'+esc(g)+'</button>').join("");
 $("#viewer-genres").querySelectorAll("button").forEach(b=>b.onclick=()=>{activeGenre=b.dataset.genre;activeType="all";genreFilter.value=activeGenre;search.value="";selectTab("discover");renderSearch();});
 const continuing=allMovies.filter(m=>!isUpcoming(m)&&resumeInfo(m).resumable).sort((a,b)=>{const at=historyRows.findIndex(x=>x.movie_id===a.id),bt=historyRows.findIndex(x=>x.movie_id===b.id);return (at<0?9999:at)-(bt<0?9999:bt);});
 $("#continue-watching").dataset.empty=String(!continuing.length);
 $("#continue-list").innerHTML=continuing.slice(0,12).map(m=>card(m).replace("</article>",'<progress class="viewer-progress" max="1" value="'+Math.min(1,resumeInfo(m).percent)+'" aria-label="Watch progress"></progress></article>')).join("");wireCards($("#continue-list"));
 $("#viewer-rails").innerHTML=nativeTypes.map(([type,label])=>{const list=available.filter(m=>m.content_type===type);return list.length?'<section class="catalog-section viewer-rail"><h2>'+label+'</h2><div class="catalog-grid">'+list.slice(0,12).map(m=>card(m)).join("")+'</div><button class="viewer-see-all" type="button" data-browse="'+type+'">See all '+label+' ›</button></section>':"";}).join("");
 wireCards($("#viewer-rails"));$("#viewer-rails").querySelectorAll("[data-browse]").forEach(b=>b.onclick=()=>{activeType=b.dataset.browse;activeGenre="all";genreFilter.value="all";search.value="";selectTab("discover");renderSearch();});
 renderGrid($("#shorts-list"),available.filter(m=>m.content_type==="short_clip"),$("#shorts-empty"));wireCards($("#shorts-list"));
 renderGrid($("#favorites-list"),allMovies.filter(m=>userLikes.has(m.id)),$("#favorites-empty"));wireCards($("#favorites-list"));
 if(activeTab==="home")$("#continue-watching").hidden=!continuing.length;
}
const tabSections={home:["viewer-genres","featured-film","continue-watching","top10","new-releases","coming-soon","viewer-rails"],shorts:["shorts-panel"],discover:["discover"],favorites:["favorites-panel"],profile:["profile-panel"],reminders:["my-reminders"],inbox:["viewer-inbox"]};
function selectTab(tab){
 activeTab=tab;const active=tabSections[tab]||tabSections.home;
 for(const id of new Set(Object.values(tabSections).flat())){const el=$("#"+id);el.hidden=!active.includes(id)||(id==="featured-film"&&!heroMovies.length)||(id==="continue-watching"&&el.dataset.empty==="true");}
 document.querySelectorAll("[data-tab]").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.tab===(["reminders","inbox"].includes(tab)?"profile":tab))));
 document.querySelectorAll("[data-type]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.type===activeType)));
 window.scrollTo(0,0);
}
async function showInbox(kind){
 if(!user)return;selectTab("inbox");const box=$("#viewer-inbox-body");box.textContent="Loading…";$("#viewer-inbox-title").textContent=kind==="history"?"Watch history":kind==="preferences"?"Notification preferences":"Notifications";
 if(kind==="preferences"){
  const {data,error}=await supabase.from("push_notification_preferences").select("category,enabled").eq("user_id",user.id).eq("app_id","viewer");
  if(error){box.textContent="Could not load preferences. Try again.";return;}
  box.innerHTML=[["new_releases","Release reminders"],["account","Account updates"],["downloads","Download alerts (native app)"]].map(([key,label])=>'<label>'+label+'<input type="checkbox" data-preference="'+key+'" '+((data||[]).find(x=>x.category===key)?.enabled!==false?"checked":"")+'></label>').join("")+"<p>Notifications appear in your Manifest Cinema inbox. Background push is not available in this web version.</p>";
  box.querySelectorAll("[data-preference]").forEach(b=>b.onchange=async()=>{b.disabled=true;const {error}=await supabase.from("push_notification_preferences").upsert({user_id:user.id,app_id:"viewer",category:b.dataset.preference,enabled:b.checked,updated_at:new Date().toISOString()},{onConflict:"user_id,app_id,category"});if(error){b.checked=!b.checked;alert("Could not save preference.");}b.disabled=false;});return;
 }
 if(kind==="history"){
  const {data,error}=await supabase.from("movie_views").select("movie_id,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
  if(error){box.textContent="Could not load watch history.";return;}
  const ids=[...new Set([...historyRows,...(data||[])].map(x=>x.movie_id))];const items=ids.map(id=>allMovies.find(m=>m.id===id)).filter(Boolean);
  box.innerHTML=items.length?'<div class="catalog-grid">'+items.map(m=>card(m)).join("")+'</div>':"No watch history yet.";wireCards(box);return;
 }
 const {data,error}=await supabase.from("viewer_notifications").select("id,movie_id,title,body,created_at,read_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
 if(error){box.textContent="Could not load notifications.";return;}
 box.innerHTML=(data||[]).map(n=>'<article><strong>'+esc(n.title)+'</strong><p>'+esc(n.body)+'</p><small>'+esc(dateText(n.created_at))+'</small><div>'+(!n.read_at?'<button data-notification="'+esc(n.id)+'">Mark read</button>':'')+(allMovies.some(m=>m.id===n.movie_id)?'<button data-open="'+esc(n.movie_id)+'">View title</button>':'')+'</div></article>').join("")||"No notifications yet.";
 wireCards(box);box.querySelectorAll("[data-notification]").forEach(b=>b.onclick=async()=>{const {error}=await supabase.from("viewer_notifications").update({read_at:new Date().toISOString()}).eq("id",b.dataset.notification).eq("user_id",user.id);if(error){alert("Could not mark notification read.");return;}await showInbox("notifications");});$("#viewer-unread").textContent=(data||[]).filter(n=>!n.read_at).length?String((data||[]).filter(n=>!n.read_at).length)+" unread ›":"›";
}
function bindNative(){
 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>selectTab(b.dataset.tab));
 document.querySelectorAll("[data-type]").forEach(b=>b.onclick=()=>{activeType=b.dataset.type;selectTab("discover");renderSearch();});
 $("#viewer-history").onclick=()=>showInbox("history");$("#viewer-notifications").onclick=()=>showInbox("notifications");$("#viewer-preferences").onclick=()=>showInbox("preferences");$("#viewer-reminders").onclick=()=>selectTab("reminders");$("#viewer-inbox-back").onclick=()=>selectTab("profile");
 window.addEventListener("pagehide",()=>saveProgress(true));dialogPlayer.addEventListener("pause",()=>saveProgress(true));
}

const loader=$("#dashboard-loader");if(nativeShell)bindNative();try{await load();if(heroMovies.length>1){setInterval(()=>{heroIndex=(heroIndex+1)%heroMovies.length;renderHero();},8500);}}catch(error){console.error("Manifest Cinema home failed to load:",error);const copy=$("#loader-copy");if(copy)copy.textContent="We couldn't finish loading. Please refresh to try again.";$("#search-status").textContent="We couldn't finish loading. Please refresh to try again.";}finally{if(nativeShell&&$("#home").hidden&&user){$("#home").hidden=false;selectTab("discover");}if(loader){await revealReady;loader.classList.add("is-hidden");setTimeout(()=>loader.remove(),300);}}



