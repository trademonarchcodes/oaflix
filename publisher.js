import { openContentEditor } from "./content-edit.js?v=20261218-trailer-review";
import { supabase } from "./supabase-client.js";
import * as tus from "https://esm.sh/tus-js-client@4.3.1";
const $=s=>document.querySelector(s), form=$("#submission-form"), feedback=$("#publisher-feedback");
const BUCKET="oaflix-media",PROJECT="ucmjkynbsuwvaqtfzrcq";
let user=null,editing=null,submissions=[],busy=false;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const split=s=>s.split(",").map(x=>x.trim()).filter(Boolean);
const statusText=s=>({draft:"DRAFT",pending:"IN REVIEW",approved:"APPROVED",rejected:"CHANGES REQUESTED"}[s]||s.toUpperCase());
function say(msg,state=""){feedback.textContent=msg;feedback.dataset.state=state;}
function dateInputMin(){const d=new Date();d.setDate(d.getDate()+8);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
$("#film-release").min=dateInputMin();
$("#film-title").addEventListener("input",e=>{const p=e.target.selectionStart;e.target.value=e.target.value.toUpperCase();e.target.setSelectionRange(p,p);});
for(const [id,name] of [["#film-poster","#poster-name"],["#film-video","#video-name"],["#film-trailer","#trailer-name"]])$(id).addEventListener("change",e=>$(name).textContent=e.target.files[0]?.name||"No file selected");
function setBusy(v){busy=v;$("#submit-film").disabled=v;$("#save-draft").disabled=v;$("#submit-film").textContent=v?"Working…":"Submit for review ↗";}
function resetForm(){form.reset();editing=null;$("#form-heading").textContent="Create a film submission";$("#film-release").min=dateInputMin();$("#poster-name").textContent="Choose cover artwork";$("#video-name").textContent="Choose movie file";$("#trailer-name").textContent="Choose trailer";}
async function uploadVideo(file,path,label){
 const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw new Error("Your session expired. Sign in again.");
 $("#upload-progress").hidden=false;$("#progress-label").textContent=label+" · "+file.name;$("#progress-value").textContent="0%";$("#progress-bar").style.width="0%";
 return new Promise((resolve,reject)=>{
  const upload=new tus.Upload(file,{endpoint:"https://"+PROJECT+".storage.supabase.co/storage/v1/upload/resumable",retryDelays:[0,3000,5000,10000,20000],headers:{authorization:"Bearer "+session.access_token,apikey:"sb_publishable_M-YFR6WlHVbmPQiq6GY3Yg_-6ec8GOP","x-upsert":"false"},uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,metadata:{bucketName:BUCKET,objectName:path,contentType:file.type||"application/octet-stream",cacheControl:"3600"},chunkSize:6*1024*1024,onError:reject,onProgress:(sent,total)=>{const pct=Math.min(100,Math.round(sent/total*100));$("#progress-value").textContent=pct+"%";$("#progress-bar").style.width=pct+"%";},onSuccess:()=>resolve(path)});
  upload.findPreviousUploads().then(prev=>{if(prev.length)upload.resumeFromPreviousUpload(prev[0]);upload.start();}).catch(reject);
 });
}
async function uploadImage(file,path){const {error}=await supabase.storage.from(BUCKET).upload(path,file,{upsert:false,contentType:file.type,cacheControl:"3600"});if(error)throw error;return path;}
async function submit(draft=false){
 if(busy)return;
 const title=$("#film-title").value.trim(),producer=$("#film-producer").value.trim();
 if(!title||!producer){say("Film title and producer are required.","error");return;}
 const poster=$("#film-poster").files[0],video=$("#film-video").files[0],trailer=$("#film-trailer").files[0];
 if(!draft&&(!poster&&!editing?.poster_path||!video&&!editing?.video_path)){say("A cover artwork and full movie file are required before review.","error");return;}
 const release=$("#film-release").value?new Date($("#film-release").value+"T23:59:00").toISOString():null;
 if(release&&new Date(release).getTime()<Date.now()+7*86400000){say("Choose a release date more than seven days from today, or leave it blank for admin scheduling.","error");return;}
 setBusy(true);say(draft?"Saving your draft…":"Preparing your secure submission…");
 try{
  const payload={publisher_id:user.id,title:title.toUpperCase(),producer,synopsis:$("#film-synopsis").value.trim(),description:$("#film-synopsis").value.trim(),genres:split($("#film-genres").value),runtime_minutes:$("#film-runtime").value?Number($("#film-runtime").value):null,content_rating:$("#film-rating").value||null,content_warnings:split($("#film-warnings").value),requested_release_at:release,status:draft?"draft":"pending"};
  let id=editing?.id;
  if(id){const {error}=await supabase.from("movie_submissions").update(payload).eq("id",id);if(error)throw error;}
  else{const {data,error}=await supabase.from("movie_submissions").insert(payload).select("id").single();if(error)throw error;id=data.id;}
  const root=user.id+"/"+id+"/",stamp=Date.now();
  let posterPath=editing?.poster_path||null,videoPath=editing?.video_path||null,trailerPath=editing?.trailer_path||null;
  if(poster){posterPath=await uploadImage(poster,root+"cover-"+stamp+"-"+poster.name.replace(/[^a-zA-Z0-9._-]/g,"_"));}
  if(video){videoPath=await uploadVideo(video,root+"film-"+stamp+"-"+video.name.replace(/[^a-zA-Z0-9._-]/g,"_"),"Uploading full film");}
  if(trailer){trailerPath=await uploadVideo(trailer,root+"trailer-"+stamp+"-"+trailer.name.replace(/[^a-zA-Z0-9._-]/g,"_"),"Uploading trailer");}
  const update={poster_path:posterPath,video_path:videoPath,trailer_path:trailerPath,status:draft?"draft":"pending",requested_release_at:release};
  const {error:updateError}=await supabase.from("movie_submissions").update(update).eq("id",id);if(updateError)throw updateError;
  $("#upload-progress").hidden=true;say(draft?"Draft saved. You can return and finish it later.":"Your film has been submitted securely for administrator review.","success");resetForm();await loadSubmissions();
 }catch(e){console.error(e);say(e.message||"Upload failed. Your submission is still saved as a draft where possible.","error");}
 finally{setBusy(false);if($("#progress-value").textContent==="100%")$("#upload-progress").hidden=true;}
}
$("#submit-film").addEventListener("click",e=>{e.preventDefault();if(form.reportValidity())submit(false);});
$("#save-draft").addEventListener("click",()=>submit(true));
form.addEventListener("submit",e=>e.preventDefault());
async function editSubmission(id){const s=submissions.find(x=>x.id===id);if(!s||s.archived_at||!["draft","rejected"].includes(s.status))return;editing=s;$("#form-heading").textContent=s.status==="rejected"?"Update requested changes":"Continue your draft";$("#film-title").value=s.title||"";$("#film-producer").value=s.producer||"";$("#film-synopsis").value=s.synopsis||s.description||"";$("#film-genres").value=(s.genres||[]).join(", ");$("#film-runtime").value=s.runtime_minutes||"";$("#film-rating").value=s.content_rating||"";$("#film-warnings").value=(s.content_warnings||[]).join(", ");$("#film-release").value=s.requested_release_at?new Date(s.requested_release_at).toISOString().slice(0,10):"";$("#film-poster").required=!s.poster_path;$("#film-video").required=!s.video_path;say(s.rejection_reason||s.admin_notes||"Update your details and submit again.");$("#new-submission").scrollIntoView({behavior:"smooth"});}
async function loadSubmissions(){
 const {data,error}=await supabase.from("movie_submissions").select("*").eq("publisher_id",user.id).order("created_at",{ascending:false});
 if(error){$("#submission-list").innerHTML='<div class="empty-state">Unable to load submissions. Please refresh.</div>';console.error(error);return;}
 submissions=(data||[]).filter(x=>!String(x.rejection_reason||"").toLowerCase().includes("content permanently deleted"));
 const active=submissions.filter(x=>!x.archived_at),trash=submissions.filter(x=>x.archived_at),count=s=>active.filter(x=>x.status===s).length;
 $("#pub-total").textContent=active.length.toString().padStart(2,"0");$("#pub-pending").textContent=count("pending").toString().padStart(2,"0");$("#pub-approved").textContent=count("approved").toString().padStart(2,"0");$("#pub-rejected").textContent=count("rejected").toString().padStart(2,"0");
 const node=$("#submission-list");
 const item=s=>'<article class="submission-item"><div class="submission-info"><div class="submission-thumb">✦</div><div><h3>'+esc(s.title)+'</h3><p>'+esc(s.producer)+' · '+new Date(s.created_at).toLocaleDateString()+(s.approved_release_at?' · Release '+new Date(s.approved_release_at).toLocaleDateString():"")+'</p><span class="submission-status '+esc(s.archived_at?'draft':s.status)+'">'+(s.archived_at?'IN TRASH':statusText(s.status))+'</span>'+(s.rejection_reason?'<p class="rejection-note">Admin note: '+esc(s.rejection_reason)+'</p>':'')+'</div></div><div class="submission-actions">'+(!s.archived_at?'<button type="button" data-edit-content="'+s.id+'">Edit details / replace media</button>':'')+(!s.archived_at&&["draft","rejected"].includes(s.status)?'<button type="button" data-edit="'+s.id+'">Edit & resubmit</button>':'')+'<button type="button" data-archive-submission="'+s.id+'">'+(s.archived_at?'Restore':'Move to Trash')+'</button><button type="button" class="submission-delete" data-delete-submission="'+s.id+'">Delete permanently</button></div></article>';
 node.innerHTML=(active.length?active.map(item).join(""):'<div class="empty-state">No active submissions.</div>')+'<section style="margin-top:24px"><h3>Trash ('+trash.length+')</h3><p>Temporarily deleted content can be restored. It stays here until you permanently delete it.</p>'+(trash.length?trash.map(item).join(""):'<div class="empty-state">Trash is empty.</div>')+'</section>';
 node.querySelectorAll("[data-edit-content]").forEach(b=>b.addEventListener("click",()=>openContentEditor(b.dataset.editContent,false,loadSubmissions)));
 node.querySelectorAll("[data-edit]").forEach(b=>b.addEventListener("click",()=>editSubmission(b.dataset.edit)));
 node.querySelectorAll("[data-delete-submission]").forEach(b=>b.addEventListener("click",()=>deleteOwnSubmission(b.dataset.deleteSubmission,b)));
 node.querySelectorAll("[data-archive-submission]").forEach(b=>b.addEventListener("click",()=>archiveOwnSubmission(b.dataset.archiveSubmission,b)));
 const {data:reviews,error:trailerError}=await supabase.from("studio_trailer_reviews").select("title,status,created_at").eq("creator_id",user.id).order("created_at",{ascending:false});
 const trailerSection=document.createElement("section");trailerSection.style.marginTop="24px";
 const trailerHeading=document.createElement("h3");trailerHeading.textContent="My trailer reviews";trailerSection.append(trailerHeading);
 const entries=document.createElement("div");if(trailerError||!reviews?.length){entries.textContent=trailerError?"Trailer reviews unavailable.":"Submit a trailer from Edit details / replace media to request approval.";}else for(const review of reviews){const row=document.createElement("p");row.textContent=review.title+" · "+review.status.toUpperCase();entries.append(row);}
 trailerSection.append(entries);node.append(trailerSection);
 if(editing&&!active.some(x=>x.id===editing.id))resetForm();
}
async function archiveOwnSubmission(id,button){
 const s=submissions.find(x=>x.id===id);if(!s)return;
 const restoring=!!s.archived_at,warning=restoring?"Restore this title and content moved to Trash with it?":"Move this title and all linked episodes or parts to Trash? You can restore them later.";
 if(!confirm(warning+' "'+s.title+'"'))return;
 const label=button.textContent;button.disabled=true;button.textContent=restoring?"Restoring…":"Moving…";
 try{
   const {error}=await supabase.rpc("studio_set_content_archived",{p_submission_id:id,p_archived:!restoring});if(error)throw error;
   say(restoring?"Content restored.":"Content moved to Trash.","success");await loadSubmissions();
 }catch(error){say(error.message||"Unable to update Trash.","error");button.disabled=false;button.textContent=label;}
}
async function deleteOwnSubmission(id,button){
 const s=submissions.find(x=>x.id===id);if(!s)return;
 if(!confirm('Permanently delete "'+s.title+'", including ALL linked published and unpublished episodes or parts, and unshared media? This cannot be undone.'))return;
 button.disabled=true;button.textContent="Deleting…";
 try{
   const {data:paths,error}=await supabase.rpc("studio_delete_submission_content",{p_submission_id:id});if(error)throw error;
   let cleanupError=null;
   if(Array.isArray(paths)&&paths.length){try{const result=await supabase.storage.from(BUCKET).remove(paths);cleanupError=result.error;}catch(e){cleanupError=e;}}
   say(cleanupError?"Content deleted from OAFLIX. Some media files need cleanup: "+cleanupError.message:"Content permanently deleted.","success");await loadSubmissions();
 }catch(error){console.error(error);say(error.message||"Unable to delete this content. Please try again.","error");button.disabled=false;button.textContent="Delete permanently";}
}
async function loadAnalytics(){
 const {data,error}=await supabase.rpc("publisher_dashboard_analytics");
 if(error){$("#pub-top-movies").textContent="Analytics could not load: "+error.message;return;}
 const fmt=n=>Number(n||0).toLocaleString();
 [["pub-analytics-views",data.total_views],["pub-analytics-likes",data.total_likes],["pub-analytics-reminders",data.total_reminders],["pub-analytics-viewers",data.unique_viewers]].forEach(([id,v])=>$("#"+id).textContent=fmt(v));
 const chart=$("#pub-daily-views"),days=data.daily_views||[],max=Math.max(1,...days.map(x=>Number(x.views)||0));
 chart.innerHTML=days.map(x=>'<div class="publisher-engagement-bar"><strong>'+fmt(x.views)+'</strong><span style="height:'+Math.max(3,Math.round((Number(x.views)||0)/max*100))+'%"></span><small>'+new Date(x.day+"T00:00:00").toLocaleDateString(undefined,{weekday:"short"})+'</small></div>').join("")||'<p class="empty-state">No watch activity recorded yet.</p>';
 const movies=data.top_movies||[],node=$("#pub-top-movies");
 node.innerHTML=movies.length?movies.map(m=>'<article class="publisher-performance-row"><strong>'+esc(m.title)+'</strong><span><b>'+fmt(m.views)+'</b><small>Watches</small></span><span><b>'+fmt(m.likes)+'</b><small>Likes</small></span><span><b>'+fmt(m.reminders)+'</b><small>Reminders</small></span></article>').join(""):'<p class="empty-state">Your approved films will appear here when they start receiving audience activity.</p>';
}
async function boot(){const {data:{session}}=await supabase.auth.getSession();if(!session?.user){location.replace("auth.html?mode=signin");return;}user=session.user;const {data:role,error}=await supabase.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();if(error||role?.role!=="publisher"){location.replace(role?.role==="admin"?"admin.html":"dashboard.html");return;}$("#publisher-email").textContent=user.email||"Publisher";await loadSubmissions();await loadAnalytics();}
$("#publisher-signout").addEventListener("click",async()=>{const {error}=await supabase.auth.signOut();if(error)say(error.message,"error");});
$("#nav-toggle").addEventListener("click",()=>{const open=!document.body.classList.contains("sidebar-open");document.body.classList.toggle("sidebar-open",open);$("#nav-toggle").setAttribute("aria-expanded",String(open));});$("#sidebar-scrim").addEventListener("click",()=>{document.body.classList.remove("sidebar-open");$("#nav-toggle").setAttribute("aria-expanded","false");});document.addEventListener("keydown",e=>{if(e.key==="Escape"){document.body.classList.remove("sidebar-open");$("#nav-toggle").setAttribute("aria-expanded","false");}});const currentPublisherPage=document.body.dataset.publisherPage||"overview";
document.querySelectorAll(".workspace-nav a").forEach(a=>{a.classList.toggle("active",a.dataset.publisherLink===currentPublisherPage);a.addEventListener("click",()=>document.body.classList.remove("sidebar-open"));});
supabase.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session?.user)location.replace("auth.html?mode=signin");});
boot();