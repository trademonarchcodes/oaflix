import { supabase } from "./supabase-client.js";
import { initOaflixPlayer } from "./player-controls.js?v=20261219-web-viewer";
import { isApproved, isReleased, canStream, progressKey } from "./viewer-access.mjs";
const $=s=>document.querySelector(s);
const emailNode=$("#user-email"),signout=$("#signout");
const search=$("#catalog-search"),searchResults=$("#search-results");
const searchStatus=$("#search-status"),searchEmpty=$("#search-empty"),genreFilter=$("#genre-filter");
const heroImage=$("#hero-image"),heroTitle=$("#hero-title"),heroKicker=$("#hero-kicker"),heroDescription=$("#hero-description"),heroMeta=$("#hero-meta"),heroAction=$("#hero-action"),heroRemind=$("#hero-remind"),heroCounter=$("#hero-counter");
const topList=$("#top10-list"),newList=$("#new-release-list"),comingList=$("#coming-soon-list"),reminderList=$("#reminder-list");
const allMovies=[];let user=null,activeGenre="all",ranking="watched",heroMovies=[],heroIndex=0,currentMovie=null,userLikes=new Set(),userReminders=new Set();
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const genres=m=>(m.genres||[]).join(", ");
const dateText=d=>d?new Date(d).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"}):"Release date to be announced";
const art=m=>m.backdrop_url||null;
const poster=m=>m.poster_url||"assets/brand/oaflix-hero-collage.jpg";
const isUpcoming=m=>!isReleased(m,allMovies);
let playbackRequest=0, playbackState=null;
const playable=m=>canStream(m,allMovies);
function card(m,rank){const typeLabel=({movie:"MOVIE",series:"SERIES",episode:"EPISODE",documentary:"DOCUMENTARY",short_film:"SHORT FILM",movie_part:"MOVIE PART"})[m.content_type||"movie"];const tag=isUpcoming(m)?"COMING SOON":(typeLabel||genres(m)||"OAFLIX").toUpperCase();return `<article class="movie-card ${rank?"ranked-card":""}" data-id="${m.id}">${rank?'<span class="rank-number">'+rank+'</span>':''}<div class="card-art"><img src="${esc(poster(m))}" alt="${esc(m.title)} poster" loading="lazy"><span class="card-tag">${esc(tag)}</span></div><div class="card-info"><h3>${esc(m.title)}</h3><p>${esc(dateText(m.release_date))} ${m.runtime_minutes?' · '+m.runtime_minutes+' min':''}</p><div class="card-actions"><button type="button" data-open="${m.id}">Details</button>${isUpcoming(m)?'<button type="button" data-remind="'+m.id+'">'+(userReminders.has(m.id)?"Reminder set":"◷ Remind me")+'</button>':''}</div></div></article>`;}
function renderGrid(node,items,emptyNode){node.innerHTML=items.map(m=>card(m)).join("");emptyNode.hidden=items.length>0;}
function wireCards(root=document){root.querySelectorAll("[data-open]").forEach(b=>b.addEventListener("click",()=>openMovie(b.dataset.open)));root.querySelectorAll("[data-remind]").forEach(b=>b.addEventListener("click",()=>toggleReminder(b.dataset.remind)));root.querySelectorAll("[data-like]").forEach(b=>b.addEventListener("click",()=>toggleLike(b.dataset.like)));root.querySelectorAll(".movie-card").forEach(c=>c.addEventListener("click",e=>{if(!e.target.closest("button"))openMovie(c.dataset.id);}));}
function renderSearch(){const q=search.value.trim().toLowerCase();const list=allMovies.filter(m=>{const fields=[m.title,m.synopsis,m.producer,...(m.genres||[])].join(" ").toLowerCase();return (!q||fields.includes(q))&&(activeGenre==="all"||(m.genres||[]).some(g=>g.toLowerCase()===activeGenre||g.toLowerCase().includes(activeGenre)));});searchResults.innerHTML=list.map(m=>card(m)).join("");searchStatus.textContent=q||activeGenre!=="all"?`Found ${list.length} matching film${list.length===1?"":"s"}.`:`Showing all ${list.length} published titles.`;searchEmpty.hidden=list.length>0;wireCards(searchResults);}
function renderTop(){const key=ranking==="watched"?"views_count":ranking==="liked"?"likes_count":"reminders_count";const topLevel=allMovies.filter(m=>!["episode","movie_part"].includes(m.content_type));const ranked=topLevel.map(m=>{const children=allMovies.filter(x=>x.parent_content_id===m.id&&["episode","movie_part"].includes(x.content_type));return {...m,views_count:(Number(m.views_count)||0)+children.reduce((n,x)=>n+(Number(x.views_count)||0),0),likes_count:(Number(m.likes_count)||0)+children.reduce((n,x)=>n+(Number(x.likes_count)||0),0),reminders_count:(Number(m.reminders_count)||0)+children.reduce((n,x)=>n+(Number(x.reminders_count)||0),0)};});const list=ranked.filter(m=>ranking!=="anticipated"||isUpcoming(m)).sort((a,b)=>(Number(b[key])||0)-(Number(a[key])||0)).slice(0,10);topList.innerHTML=list.map((m,i)=>card(m,i+1)).join("");$("#top10-empty").hidden=list.length>0;wireCards(topList);}
function resumeInfo(m){let position=0,duration=0;try{if(user){position=Number(localStorage.getItem(progressKey(user.id,m.id)))||0;duration=Number(localStorage.getItem(progressKey(user.id,m.id,"duration")))||0;}}catch{}return {position,duration,percent:duration>0?position/duration:0,resumable:duration>0&&position/duration>=0.5&&position/duration<0.95};}
function renderHero(){const section=$("#featured-film");heroMovies=allMovies.filter(m=>m.is_featured).sort((a,b)=>new Date(b.release_date||b.created_at)-new Date(a.release_date||a.created_at));if(!heroMovies.length){section.hidden=true;return;}section.hidden=false;heroIndex=Math.min(heroIndex,heroMovies.length-1);const m=heroMovies[heroIndex];heroImage.style.backgroundImage=art(m)?'url("'+esc(art(m))+'")':"linear-gradient(135deg,#19191d,#080809)";heroTitle.innerHTML=esc(m.title).replace(/\s+/g,"<br>");heroKicker.textContent=isUpcoming(m)?"COMING SOON · "+dateText(m.release_date).toUpperCase():"";heroDescription.textContent=m.synopsis||"";heroMeta.innerHTML='<span class="meta-feature">✦ FEATURED FILM</span><span>'+esc(genres(m)||"FILM").toUpperCase()+'</span>'+(m.runtime_minutes?'<span>'+m.runtime_minutes+' MIN</span>':"");heroAction.href="#new-releases";const resume=resumeInfo(m).resumable;heroAction.querySelector("span").textContent=isUpcoming(m)?"View film":resume?"Resume":"Play movie";heroRemind.hidden=!isUpcoming(m);heroRemind.textContent=userReminders.has(m.id)?"✓ Reminder set":"◷ Remind me";heroCounter.textContent=String(heroIndex+1).padStart(2,"0")+" / "+String(heroMovies.length).padStart(2,"0");$("#hero-prev").disabled=heroMovies.length<2;$("#hero-next").disabled=heroMovies.length<2;heroRemind.onclick=()=>toggleReminder(m.id);heroAction.onclick=e=>{e.preventDefault();openMovie(m.id);};}function renderReminders(){const list=allMovies.filter(m=>userReminders.has(m.id));reminderList.innerHTML=list.map(m=>'<article class="reminder-item"><img src="'+esc(poster(m))+'" alt=""><div><strong>'+esc(m.title)+'</strong><small>Release date: '+esc(dateText(m.release_date))+'</small></div><button type="button" data-cancel-reminder="'+m.id+'">Remove</button></article>').join("");$("#reminder-empty").hidden=list.length>0;reminderList.querySelectorAll("[data-cancel-reminder]").forEach(b=>b.addEventListener("click",()=>toggleReminder(b.dataset.cancelReminder)));}
async function toggleReminder(id){const exists=userReminders.has(id);const result=exists?await supabase.from("movie_reminders").delete().eq("movie_id",id).eq("user_id",user.id):await supabase.from("movie_reminders").insert({movie_id:id,user_id:user.id});if(result.error){alert("We couldn't update that reminder. Please try again.");return;}exists?userReminders.delete(id):userReminders.add(id);const movie=allMovies.find(m=>m.id===id);if(movie)movie.reminders_count=Math.max(0,(Number(movie.reminders_count)||0)+(exists?-1:1));renderAll();}
async function toggleLike(id){const exists=userLikes.has(id);const result=exists?await supabase.from("movie_likes").delete().eq("movie_id",id).eq("user_id",user.id):await supabase.from("movie_likes").insert({movie_id:id,user_id:user.id});if(result.error){alert("We couldn't update your like. Please try again.");return;}exists?userLikes.delete(id):userLikes.add(id);const movie=allMovies.find(m=>m.id===id);if(movie)movie.likes_count=Math.max(0,(Number(movie.likes_count)||0)+(exists?-1:1));renderAll();}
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
 saveProgress();clearPlayback();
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
function renderAll(){renderHero();renderSearch();renderTop();const now=Date.now();renderGrid(newList,allMovies.filter(m=>m.status==="released"&&m.release_date&&new Date(m.release_date).getTime()<=now&&new Date(m.release_date).getTime()>=now-7*86400000).sort((a,b)=>new Date(b.release_date)-new Date(a.release_date)),$("#new-release-empty"));renderGrid(comingList,allMovies.filter(isUpcoming).sort((a,b)=>new Date(a.release_date||"2999-01-01")-new Date(b.release_date||"2999-01-01")),$("#coming-soon-empty"));wireCards(newList);wireCards(comingList);renderReminders();}
async function load(){if(/Android/i.test(navigator.userAgent)){location.replace("download.html?platform=android");return;}const {data:{session},error:sessionError}=await supabase.auth.getSession();if(sessionError||!session?.user){location.replace("auth.html?mode=signin");return;}const {data:identity,error:identityError}=await supabase.auth.getUser();if(identityError||!identity?.user){$("#search-status").textContent="Could not verify your session. Please refresh and sign in again.";return;}user=identity.user;const {data:roleRecord,error:roleError}=await supabase.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();if(roleError){$("#search-status").textContent="Could not verify viewer access. Please refresh and try again.";return;}if(roleRecord?.role==="admin"){location.replace("admin.html");return;}if(roleRecord?.role==="publisher"){location.replace("publisher.html");return;}emailNode.textContent=user.email||"My OAFLIX";const [movies,likes,reminders,genreRows,intros]=await Promise.all([supabase.from("movies").select("*").eq("is_published",true).eq("moderation_status","approved").is("archived_at",null).order("created_at",{ascending:false}),supabase.from("movie_likes").select("movie_id").eq("user_id",user.id),supabase.from("movie_reminders").select("movie_id").eq("user_id",user.id),supabase.from("content_genres").select("name").eq("is_active",true).order("sort_order").order("name"),supabase.from("video_intros").select("id,intro_kind,storage_path,is_default").eq("is_active",true)]);if(movies.error){console.error(movies.error);$("#search-status").textContent="We couldn't load the catalogue. Please refresh in a moment.";return;}if(genreFilter&&!genreRows.error){genreFilter.innerHTML='<option value="all">All genres</option>'+(genreRows.data||[]).map(g=>'<option value="'+esc(g.name.toLowerCase())+'">'+esc(g.name)+'</option>').join("");}const introRows=intros.error?[]:(intros.data||[]);
const introById=new Map(introRows.map(x=>[x.id,x]));
const defaultBrandIntro=introRows.find(x=>x.is_default&&x.intro_kind==="brand")||null;
const hydrated=(movies.data||[]).filter(isApproved).map(m=>({...m,status:(!m.release_date||new Date(m.release_date).getTime()<=Date.now())?"released":"upcoming",video_url:null,brand_intro_path:defaultBrandIntro?.storage_path||null,publisher_intro_path:(()=>{const chosen=introById.get(m.intro_id);return chosen&&chosen.intro_kind!=="brand"?chosen.storage_path:null;})()}));const imagePaths=[...new Set(hydrated.flatMap(m=>[m.poster_path,m.backdrop_path].filter(Boolean)))];if(imagePaths.length){const {data:signedImages,error:imageError}=await supabase.storage.from("oaflix-media").createSignedUrls(imagePaths,1800);if(imageError)console.warn("Some catalogue artwork could not be signed:",imageError);const signedByPath=new Map((signedImages||[]).filter(x=>x.signedUrl).map(x=>[x.path,x.signedUrl]));hydrated.forEach(movie=>{if(movie.poster_path&&signedByPath.has(movie.poster_path))movie.poster_url=signedByPath.get(movie.poster_path);if(movie.backdrop_path&&signedByPath.has(movie.backdrop_path))movie.backdrop_url=signedByPath.get(movie.backdrop_path);});}allMovies.push(...hydrated);for(const title of allMovies)title.status=isUpcoming(title)?"upcoming":"released";(likes.data||[]).forEach(x=>userLikes.add(x.movie_id));(reminders.data||[]).forEach(x=>userReminders.add(x.movie_id));renderAll();}
$("#year").textContent=new Date().getFullYear();$("#focus-search").addEventListener("click",()=>{if(document.body.dataset.memberPage!=="discover"){location.assign("member-discover.html");return;}search.focus();});search.addEventListener("input",renderSearch);genreFilter?.addEventListener("change",()=>{activeGenre=genreFilter.value;renderSearch();});document.querySelectorAll("[data-ranking]").forEach(b=>b.addEventListener("click",()=>{ranking=b.dataset.ranking;document.querySelectorAll("[data-ranking]").forEach(x=>x.classList.toggle("active",x===b));renderTop();}));$("#hero-prev").addEventListener("click",()=>{if(heroMovies.length){heroIndex=(heroIndex-1+heroMovies.length)%heroMovies.length;renderHero();}});$("#hero-next").addEventListener("click",()=>{if(heroMovies.length){heroIndex=(heroIndex+1)%heroMovies.length;renderHero();}});const dialogPlayer=$("#dialog-player");initOaflixPlayer(dialogPlayer);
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

function saveProgress(){
 const state=playbackState;
 if(!state||state.request!==playbackRequest||currentMovie?.id!==state.id||!user||dialogPlayer.dataset.oaflixPreRoll==="true"||!state.restored||!Number.isFinite(dialogPlayer.currentTime)||!Number.isFinite(dialogPlayer.duration))return;
 try{localStorage.setItem(progressKey(user.id,state.id),String(dialogPlayer.currentTime));localStorage.setItem(progressKey(user.id,state.id,"duration"),String(dialogPlayer.duration));}catch{}
}
function restoreProgress(){
 const state=playbackState;
 if(!state||state.request!==playbackRequest||dialogPlayer.dataset.oaflixPreRoll==="true"||state.restored||!Number.isFinite(dialogPlayer.duration))return;
 state.restored=true;
 if(state.resume>20&&state.resume<dialogPlayer.duration-30)dialogPlayer.currentTime=state.resume;
 saveProgress();
}
dialogPlayer.addEventListener("loadedmetadata",restoreProgress);
dialogPlayer.addEventListener("oaflix:mainloadedmetadata",restoreProgress);
dialogPlayer.addEventListener("timeupdate",saveProgress);
dialogPlayer.addEventListener("play",async()=>{if(!currentMovie||!user||!playbackState||dialogPlayer.dataset.oaflixPreRoll==="true"||dialogPlayer.dataset.viewRecorded===currentMovie.id)return;const recordedId=currentMovie.id;dialogPlayer.dataset.viewRecorded=recordedId;const {data,error}=await supabase.from("movie_views").upsert({movie_id:recordedId,user_id:user.id,viewed_on:new Date().toISOString().slice(0,10)},{onConflict:"movie_id,user_id,viewed_on",ignoreDuplicates:true}).select("id");if(!error&&data?.length){const watched=allMovies.find(x=>x.id===recordedId);if(watched){watched.views_count=(Number(watched.views_count)||0)+1;renderTop();}}});$("#dialog-close").addEventListener("click",()=>$("#movie-dialog").close());$("#movie-dialog").addEventListener("close",()=>{saveProgress();clearPlayback();renderHero();});$("#movie-dialog").addEventListener("click",e=>{if(e.target===$("#movie-dialog"))$("#movie-dialog").close();});signout.addEventListener("click",async()=>{signout.disabled=true;signout.textContent="Signing out…";clearPlayback();const {error}=await supabase.auth.signOut({scope:"local"});if(error){signout.disabled=false;signout.textContent="Try again";}});supabase.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session?.user){clearPlayback();location.replace("auth.html?mode=signin");}});const loader=$("#dashboard-loader");try{await load();if(heroMovies.length>1){setInterval(()=>{heroIndex=(heroIndex+1)%heroMovies.length;renderHero();},8500);}}catch(error){console.error("OAFLIX home failed to load:",error);const copy=$("#loader-copy");if(copy)copy.textContent="We couldn't finish loading. Please refresh to try again.";$("#search-status").textContent="We couldn't finish loading. Please refresh to try again.";}finally{if(loader){loader.classList.add("is-hidden");setTimeout(()=>loader.remove(),300);}}

