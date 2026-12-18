import { openContentEditor } from "./content-edit.js?v=20261218-trailer-review";
import { supabase } from "./supabase-client.js";
const $=s=>document.querySelector(s),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const page=location.pathname.split("/").pop()||"admin.html";
let submissions=[],movies=[],accounts=[],introAssets=[],activeSubmission=null,activeMovie=null;
const dateText=d=>d?new Date(d).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"}):"Not scheduled";
const dateTimeInput=d=>{const x=new Date(d);x.setMinutes(x.getMinutes()-x.getTimezoneOffset());return x.toISOString().slice(0,16);};
const status=s=>'<span class="status-chip '+esc(s)+'">'+({pending:"IN REVIEW",approved:"APPROVED",rejected:"CHANGES REQUESTED"}[s]||String(s||"").toUpperCase())+'</span>';
async function boot(){const {data:{session},error}=await supabase.auth.getSession();if(error||!session?.user){location.replace("auth.html?mode=signin");return;}const {data:role,error:roleError}=await supabase.from("user_roles").select("role").eq("user_id",session.user.id).maybeSingle();if(roleError||role?.role!=="admin"){location.replace(role?.role==="publisher"?"publisher.html":"dashboard.html");return;}if($("#admin-email"))$("#admin-email").textContent=session.user.email||"Administrator";const introResult=await supabase.from("video_intros").select("id,title,intro_kind,is_active").eq("is_active",true).neq("intro_kind","brand").order("title");introAssets=introResult.data||[];wireCommon();wirePage();await refresh();}
function wireCommon(){
 const body=document.body, toggle=$("#nav-toggle"), scrim=$("#sidebar-scrim");
 const closeNav=()=>{body.classList.remove("sidebar-open");toggle?.setAttribute("aria-expanded","false");};
 toggle?.addEventListener("click",()=>{const open=!body.classList.contains("sidebar-open");body.classList.toggle("sidebar-open",open);toggle.setAttribute("aria-expanded",String(open));});
 scrim?.addEventListener("click",closeNav);
 document.querySelectorAll(".workspace-nav a").forEach(link=>link.addEventListener("click",closeNav));
 document.addEventListener("keydown",e=>{if(e.key==="Escape")closeNav();});
 $("#admin-signout")?.addEventListener("click",async()=>{const {error}=await supabase.auth.signOut();if(error)alert(error.message);else location.replace("auth.html?mode=signin");});
 document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$("#"+b.dataset.close)?.close()));
 supabase.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session?.user)location.replace("auth.html?mode=signin");});
}
function wirePage(){for(const selector of ["#review-filter","#film-filter"]){const filter=$(selector);if(filter&&!Array.from(filter.options).some(o=>o.value==="trash"))filter.add(new Option("Trash","trash"));}if($("#review-filter")){$("#review-filter").addEventListener("change",renderQueue);$("#review-search").addEventListener("input",renderQueue);$("#approve-submission").addEventListener("click",()=>review("approved"));$("#reject-submission").addEventListener("click",()=>review("rejected"));$("#publish-immediately")?.addEventListener("change",e=>{$("#review-release").disabled=e.target.checked;});}
if($("#film-filter")){$("#film-filter").addEventListener("change",renderMovies);$("#film-search").addEventListener("input",renderMovies);}
$("#role-form")?.addEventListener("submit",assignRole);$("#account-search")?.addEventListener("input",renderAccounts);$("#movie-edit-form")?.addEventListener("submit",saveMovie);$("#create-publisher-invite")?.addEventListener("click",createPublisherInvite);$("#refresh-publisher-invites")?.addEventListener("click",loadPublisherInvites);$("#copy-publisher-invite")?.addEventListener("click",copyPublisherInvite);}
async function refresh(){
 const banner=ensureLoadBanner();banner.hidden=true;
 const [s,m,a,analytics]=await Promise.all([
  supabase.from("movie_submissions").select("*").order("created_at",{ascending:false}),
  supabase.from("movies").select("*").order("created_at",{ascending:false}),
  supabase.rpc("admin_list_accounts"),
  supabase.rpc("admin_dashboard_analytics")
 ]);
 submissions=(s.data||[]).filter(x=>!String(x.rejection_reason||"").toLowerCase().includes("content permanently deleted"));movies=m.data||[];accounts=a.data||[];
 const failures=[s.error&&("Submissions: "+s.error.message),m.error&&("Film library: "+m.error.message),a.error&&("Account directory: "+a.error.message),analytics.error&&("Engagement analytics: "+analytics.error.message)].filter(Boolean);
 if(failures.length){banner.hidden=false;banner.textContent="Some workspace data could not load. "+failures.join(" · ");}
 const roles=accounts,pending=submissions.filter(x=>!x.archived_at&&x.status==="pending");
 setText("stat-published",movies.filter(x=>x.is_published).length);setText("stat-pending",pending.length);
 setText("stat-upcoming",movies.filter(x=>x.is_published&&x.release_date&&new Date(x.release_date)>new Date()).length);
 setText("stat-publishers",roles.filter(x=>x.role==="publisher").length);
 setText("queue-nav-count",pending.length);setText("review-pending-count",pending.length);
 setText("review-approved-count",submissions.filter(x=>!x.archived_at&&x.status==="approved").length);
 setText("review-rejected-count",submissions.filter(x=>!x.archived_at&&x.status==="rejected").length);
 setText("films-total",movies.filter(x=>!x.archived_at).length);setText("films-live",movies.filter(x=>x.is_published&&(!x.release_date||new Date(x.release_date)<=new Date())).length);
 setText("films-upcoming",movies.filter(x=>x.is_published&&x.release_date&&new Date(x.release_date)>new Date()).length);
 setText("role-admin-count",roles.filter(x=>x.role==="admin").length);
 setText("role-publisher-count",roles.filter(x=>x.role==="publisher").length);
 setText("role-viewer-count",accounts.filter(x=>x.role==="viewer").length);
 renderQueue();renderMovies();renderAccounts();renderAnalytics(analytics.data);if($("#submission-table"))await renderTrailerReviews();if($("#publisher-invite-list"))await loadPublisherInvites();
}
function renderAnalytics(data){
 if(!data)return;
 const fmt=n=>Number(n||0).toLocaleString();
 [["analytics-views",data.total_views],["analytics-likes",data.total_likes],["analytics-reminders",data.total_reminders],["analytics-viewers",data.unique_viewers],["analytics-live-titles",data.published_titles],["analytics-submissions",data.submissions]].forEach(([id,v])=>setText(id,fmt(v)));
 const chart=$("#analytics-daily-views");
 if(chart){const days=data.daily_views||[],max=Math.max(1,...days.map(x=>Number(x.views)||0));chart.innerHTML=days.map(x=>'<div class="engagement-bar"><strong>'+fmt(x.views)+'</strong><span style="height:'+Math.max(3,Math.round((Number(x.views)||0)/max*100))+'%"></span><small>'+new Date(x.day+"T00:00:00").toLocaleDateString(undefined,{weekday:"short"})+'</small></div>').join("")||'<p class="empty-cell">No viewing activity recorded yet.</p>';}
 const table=$("#analytics-top-movies");
 if(table){const rows=data.top_movies||[];table.innerHTML=rows.length?rows.map(m=>'<tr><td><strong>'+esc(m.title)+'</strong><small>'+esc(m.producer||"OAFLIX")+'</small></td><td>'+fmt(m.views)+'</td><td>'+fmt(m.likes)+'</td><td>'+fmt(m.reminders)+'</td></tr>').join(""):'<tr><td colspan="4" class="empty-cell">No published titles to measure yet.</td></tr>';}
}
function ensureLoadBanner(){let n=$("#workspace-load-error");if(!n){n=document.createElement("div");n.id="workspace-load-error";n.setAttribute("role","alert");n.style.cssText="margin:0 0 18px;padding:13px 15px;border:1px solid #ff9da555;border-radius:7px;background:#8d273522;color:#ffc0c5;font:10px/1.6 'DM Sans',sans-serif";const main=$(".workspace-content");main?.prepend(n);}return n;}
function setText(id,value){const n=$("#"+id);if(n)n.textContent=String(value).padStart(id.startsWith("stat-")?2:1,"0");}
function contentActions(kind,item,normal=""){
 const id=esc(item.id);
 return (item.archived_at?"":normal+' <button class="table-action" data-edit-content-kind="'+kind+'" data-edit-content-id="'+id+'">Edit details / media</button>')+' <button class="table-action" data-trash-kind="'+kind+'" data-trash-id="'+id+'">'+(item.archived_at?"Restore":"Move to Trash")+'</button> <button class="table-action delete-action" data-permanent-kind="'+kind+'" data-permanent-id="'+id+'">Delete permanently</button>';
}
function wireContentActions(node){
 if(!node)return;
 node.querySelectorAll("[data-edit-content-kind]").forEach(b=>b.addEventListener("click",()=>openContentEditor(b.dataset.editContentId,b.dataset.editContentKind==="movie",refresh)));
 node.querySelectorAll("[data-trash-kind]").forEach(b=>b.addEventListener("click",()=>manageArchive(b.dataset.trashKind,b.dataset.trashId,b)));
 node.querySelectorAll("[data-permanent-kind]").forEach(b=>b.addEventListener("click",()=>deleteContent(b.dataset.permanentKind,b.dataset.permanentId,b)));
}
async function renderTrailerReviews(){
 const table=$("#submission-table");if(!table)return;
 let section=$("#trailer-review-section");
 if(!section){section=document.createElement("section");section.id="trailer-review-section";section.style.cssText="margin:24px 0;display:grid;gap:12px";table.closest(".admin-table-wrap")?.after(section);}
 section.replaceChildren();const heading=document.createElement("h2");heading.textContent="Trailers awaiting approval";section.append(heading);
 const {data,error}=await supabase.from("studio_trailer_reviews").select("id,title,trailer_path,status,created_at").eq("status","pending").order("created_at",{ascending:false});
 if(error||!data?.length){const empty=document.createElement("p");empty.textContent=error?"Could not load trailer reviews: "+error.message:"No trailers awaiting approval.";section.append(empty);return;}
 for(const trailer of data){
  const card=document.createElement("article");card.style.cssText="padding:14px;border:1px solid #50424b;border-radius:10px;display:grid;gap:8px";
  const title=document.createElement("h3");title.textContent=trailer.title;card.append(title);
  const actions=document.createElement("div");actions.style.cssText="display:flex;gap:8px;flex-wrap:wrap";
  const button=(label,action)=>{const b=document.createElement("button");b.type="button";b.className="table-action";b.textContent=label;b.addEventListener("click",action);actions.append(b);return b;};
  button("Preview trailer",async()=>{const {data,error}=await supabase.storage.from("oaflix-media").createSignedUrl(trailer.trailer_path,1800);if(error){alert(error.message);return;}let video=card.querySelector("video");if(!video){video=document.createElement("video");video.controls=true;video.playsInline=true;video.style.cssText="width:min(100%,600px);background:#000";card.append(video);}video.src=data.signedUrl;video.load();});
  for(const decision of ["approved","rejected"])button(decision==="approved"?"Approve trailer":"Reject trailer",async()=>{
   if(!confirm(decision==="approved"?"Approve this trailer without changing the film release date?":"Reject this trailer and retain any existing approved trailer?"))return;
   const {error}=await supabase.rpc("studio_review_trailer",{p_review_id:trailer.id,p_decision:decision});if(error){alert(error.message);return;}await refresh();
  });
  card.append(actions);section.append(card);
 }
}
function renderQueue(){
 const table=$("#submission-table"),overview=$("#overview-queue"),filter=$("#review-filter")?.value||"pending",query=($("#review-search")?.value||"").toLowerCase();
 const list=submissions.filter(s=>(filter==="trash"?!!s.archived_at:!s.archived_at&&(filter==="all"||s.status===filter))&&(!query||[s.title,s.producer].some(v=>String(v||"").toLowerCase().includes(query))));
 if(table){
   table.innerHTML=list.length?list.map(s=>'<tr><td><div class="table-title">'+esc(s.title)+'</div><div class="table-sub">'+esc(s.producer||"")+'</div></td><td>'+esc(String(s.publisher_id||"").slice(0,8))+'…</td><td>'+dateText(s.created_at)+'</td><td>'+dateText(s.requested_release_at)+'</td><td>'+status(s.archived_at?"Trash":s.status)+'</td><td>'+contentActions("submission",s,'<button class="table-action" data-review="'+esc(s.id)+'">Review ↗</button>')+'</td></tr>').join(""):'<tr><td colspan="6" class="empty-cell">No submissions match this view.</td></tr>';
   table.querySelectorAll("[data-review]").forEach(b=>b.addEventListener("click",()=>openReview(b.dataset.review)));wireContentActions(table);
 }
 if(overview){const latest=submissions.filter(s=>!s.archived_at).slice(0,5);overview.innerHTML=latest.length?latest.map(s=>'<tr><td><div class="table-title">'+esc(s.title)+'</div><div class="table-sub">'+esc(s.producer||"")+'</div></td><td>'+dateText(s.created_at)+'</td><td>'+dateText(s.requested_release_at)+'</td><td>'+status(s.status)+'</td><td><a class="table-action" href="review.html">Open ↗</a></td></tr>').join(""):'<tr><td colspan="5" class="empty-cell">No submissions yet. Your review queue is clear.</td></tr>';}
}
function renderMovies(){
 const table=$("#film-table"),grid=$("#film-grid"),filter=$("#film-filter")?.value||"all",query=($("#film-search")?.value||"").toLowerCase();
 const list=movies.filter(m=>(filter==="trash"?!!m.archived_at:!m.archived_at&&(filter==="all"||(filter==="live"&&m.is_published&&(!m.release_date||new Date(m.release_date)<=new Date()))||(filter==="upcoming"&&m.is_published&&m.release_date&&new Date(m.release_date)>new Date())||(filter==="draft"&&!m.is_published)))&&(!query||[m.title,m.producer].some(v=>String(v||"").toLowerCase().includes(query))));
 const state=m=>status(m.archived_at?"Trash":m.is_published?(m.release_date&&new Date(m.release_date)>new Date()?"upcoming":"approved"):"draft");
 const feature=m=>m.archived_at?"":'<button class="table-action '+(m.is_featured?"featured":"")+'" data-feature="'+esc(m.id)+'">'+(m.is_featured?"★ Featured":"☆ Feature")+'</button>';
 const edit=m=>'<button class="table-action" data-edit-movie="'+esc(m.id)+'">Release settings</button>';
 if(table)table.innerHTML=list.length?list.map(m=>'<tr><td><div class="table-title">'+esc(m.title)+'</div><div class="table-sub">'+esc((m.genres||[]).join(" · "))+'</div></td><td>'+esc(m.producer||"—")+'</td><td>'+dateText(m.release_date)+'</td><td>'+state(m)+'</td><td>'+feature(m)+'</td><td>'+contentActions("movie",m,edit(m))+'</td></tr>').join(""):'<tr><td colspan="6" class="empty-cell">No titles match this filter.</td></tr>';
 if(grid)grid.innerHTML=list.length?list.map(m=>'<article class="film-tile"><div class="film-tile-art">'+esc((m.title||"OAFLIX").slice(0,2).toUpperCase())+'</div><div class="film-tile-body"><h3>'+esc(m.title)+'</h3><p>'+esc(m.producer||"OAFLIX ORIGINAL")+' · '+dateText(m.release_date)+'</p>'+state(m)+'<div class="film-tile-actions">'+contentActions("movie",m,edit(m)+" "+feature(m))+'</div></div></article>').join(""):'<div class="empty-state"><strong>No titles match this filter.</strong></div>';
 for(const node of [table,grid])if(node){node.querySelectorAll("[data-feature]").forEach(b=>b.addEventListener("click",()=>toggleFeatured(b.dataset.feature)));node.querySelectorAll("[data-edit-movie]").forEach(b=>b.addEventListener("click",()=>openMovieEdit(b.dataset.editMovie)));wireContentActions(node);}
}
async function toggleFeatured(id){const m=movies.find(x=>x.id===id);if(!m||m.archived_at)return;const {error}=await supabase.from("movies").update({is_featured:!m.is_featured}).eq("id",id);if(error)alert(error.message);else await refresh();}
async function manageArchive(kind,id,button){
 const item=(kind==="movie"?movies:submissions).find(x=>x.id===id);if(!item)return;
 const restoring=!!item.archived_at;
 if(!confirm((restoring?"Restore this title and content moved to Trash with it?":"Temporarily delete this title and all linked episodes or parts? You can restore them from Trash.")+' "'+item.title+'"'))return;
 const label=button.textContent;button.disabled=true;button.textContent=restoring?"Restoring…":"Moving…";
 try{const args=kind==="movie"?{p_movie_id:id,p_archived:!restoring}:{p_submission_id:id,p_archived:!restoring};const {error}=await supabase.rpc("studio_set_content_archived",args);if(error)throw error;await refresh();alert(restoring?"Content restored.":"Content moved to Trash.");}
 catch(error){alert("Could not update Trash: "+error.message);button.disabled=false;button.textContent=label;}
}
async function deleteContent(kind,id,button){
 const item=(kind==="movie"?movies:submissions).find(x=>x.id===id);if(!item)return;
 if(!confirm('Permanently delete "'+item.title+'" from OAFLIX, including ALL linked published and unpublished episodes or parts, and unshared media? This cannot be undone.'))return;
 const label=button.textContent;button.disabled=true;button.textContent="Deleting…";
 try{
   const {data:paths,error}=kind==="movie"?await supabase.rpc("studio_delete_movie_content_tree",{p_movie_id:id}):await supabase.rpc("studio_delete_submission_content",{p_submission_id:id});
   if(error)throw error;
   let cleanupError=null;if(Array.isArray(paths)&&paths.length){try{const result=await supabase.storage.from("oaflix-media").remove(paths);cleanupError=result.error;}catch(e){cleanupError=e;}}
   if($("#edit-dialog")?.open)$("#edit-dialog").close();if($("#review-dialog")?.open)$("#review-dialog").close();
   await refresh();alert(cleanupError?"Content deleted from OAFLIX. Some media files need cleanup: "+cleanupError.message:"Content permanently deleted.");
 }catch(error){alert("Could not delete this content: "+error.message);button.disabled=false;button.textContent=label;}
}
function renderAccounts(){const table=$("#account-table");if(!table)return;const q=($("#account-search")?.value||"").toLowerCase(),list=accounts.filter(a=>String(a.email||"").toLowerCase().includes(q));table.innerHTML=list.length?list.map(a=>'<tr><td><div class="table-title">'+esc(a.email||"Unverified account")+'</div><div class="table-sub">'+esc(a.user_id)+'</div></td><td><span class="role-label">'+esc(a.role.toUpperCase())+'</span></td><td>'+dateText(a.created_at)+'</td><td><select class="role-select" data-account-role="'+a.user_id+'"><option value="viewer" '+(a.role==="viewer"?"selected":"")+'>Member</option><option value="publisher" '+(a.role==="publisher"?"selected":"")+'>Publisher</option><option value="admin" '+(a.role==="admin"?"selected":"")+'>Admin</option></select></td></tr>').join(""):'<tr><td colspan="4" class="empty-cell">No accounts found.</td></tr>';table.querySelectorAll("[data-account-role]").forEach(sel=>sel.addEventListener("change",async()=>{const account=accounts.find(a=>a.user_id===sel.dataset.accountRole);if(!account?.email)return;const {error}=await supabase.rpc("admin_assign_role",{target_email:account.email,target_role:sel.value});if(error){alert(error.message);renderAccounts();}else await refresh();}));}
async function assignRole(e){e.preventDefault();const btn=$("#role-submit"),feedback=$("#role-feedback");btn.disabled=true;feedback.textContent="Assigning access…";const {error}=await supabase.rpc("admin_assign_role",{target_email:$("#role-email").value.trim(),target_role:$("#role-value").value});btn.disabled=false;if(error){feedback.style.color="#ff9da5";feedback.textContent=error.message;}else{feedback.style.color="#9de5bd";feedback.textContent="Role assigned. The account will enter its workspace at next sign-in.";$("#role-email").value="";await refresh();}}

async function createPublisherInvite(){
 const btn=$("#create-publisher-invite"),feedback=$("#publisher-invite-feedback"),output=$("#publisher-invite-result");
 btn.disabled=true;feedback.textContent="Generating secure one-time link…";output.hidden=true;
 const {data,error}=await supabase.rpc("admin_create_publisher_invitation");
 btn.disabled=false;
 if(error){feedback.textContent=error.message;feedback.dataset.state="error";return;}
 const invite=data?.[0];if(!invite?.invitation_token){feedback.textContent="The invitation was not returned. Please try again.";feedback.dataset.state="error";return;}
 const url=new URL("auth.html?mode=signup&publisher_invite="+encodeURIComponent(invite.invitation_token),location.href).toString();
 $("#publisher-invite-url").value=url;output.hidden=false;
 feedback.textContent="Invitation created. It expires in 24 hours and can be redeemed once.";feedback.dataset.state="success";
 await loadPublisherInvites();
}
async function copyPublisherInvite(){const value=$("#publisher-invite-url")?.value;if(!value)return;const button=$("#copy-publisher-invite");try{await navigator.clipboard.writeText(value);button.textContent="Copied!";}catch{button.textContent="Select link to copy";$("#publisher-invite-url").focus();$("#publisher-invite-url").select();}}
async function loadPublisherInvites(){
 const node=$("#publisher-invite-list");if(!node)return;
 node.innerHTML='<tr><td colspan="5" class="empty-cell">Loading invitations…</td></tr>';
 const {data,error}=await supabase.rpc("admin_list_publisher_invitations");
 if(error){node.innerHTML='<tr><td colspan="5" class="empty-cell">'+esc(error.message)+'</td></tr>';return;}
 if(!data?.length){node.innerHTML='<tr><td colspan="5" class="empty-cell">No publisher invitations generated yet.</td></tr>';return;}
 node.innerHTML=data.map(i=>{const state=i.status||"pending";return '<tr><td>'+dateText(i.created_at)+'</td><td>'+dateText(i.expires_at)+'</td><td>'+esc(state.toUpperCase())+'</td><td>'+esc(i.redeemed_email||"—")+'</td><td>'+(state==="pending"?'<button class="table-action" data-revoke-invite="'+i.id+'">Revoke</button>':'—')+'</td></tr>';}).join("");
 node.querySelectorAll("[data-revoke-invite]").forEach(b=>b.addEventListener("click",async()=>{b.disabled=true;const {data,error}=await supabase.rpc("admin_revoke_publisher_invitation",{p_invitation_id:b.dataset.revokeInvite});if(error)alert(error.message);else if(!data)alert("This invitation can no longer be revoked.");await loadPublisherInvites();}));
}

async function signedPoster(path){if(!path)return null;const {data}=await supabase.storage.from("oaflix-media").createSignedUrl(path,1800);return data?.signedUrl||null;}
async function configureReviewVideo(submission) {
 const poster=$("#review-poster");
 let area=$("#review-main-video");
 if(!area){area=document.createElement("div");area.id="review-main-video";area.style.cssText="margin:12px 0";poster.after(area);}
 area.replaceChildren();area.hidden=!submission.video_path;
 if(!submission.video_path)return;
 const video=document.createElement("video");video.controls=true;video.playsInline=true;video.preload="none";video.style.cssText="width:100%;max-height:360px;background:#000";
 const preview=document.createElement("button");preview.type="button";preview.className="table-action";preview.textContent="Preview uploaded video";
 const download=document.createElement("button");download.type="button";download.className="table-action";download.textContent="Download video for private review";
 const message=document.createElement("p");message.setAttribute("aria-live","polite");
 area.append(preview,download,message,video);video.hidden=true;
 preview.onclick=async()=>{preview.disabled=true;try{const result=await supabase.storage.from("oaflix-media").createSignedUrl(submission.video_path,900);if(result.error||!result.data?.signedUrl)throw new Error("Could not authorize preview.");if(activeSubmission?.id!==submission.id)return;video.src=result.data.signedUrl;video.hidden=false;message.textContent="";await video.play().catch(()=>{});}catch(e){message.textContent=e.message;}finally{preview.disabled=false;}};
 download.onclick=async()=>{if(!confirm("Download this private creator video for authorized review? Keep it confidential and delete it after review."))return;download.disabled=true;message.textContent="Authorizing download…";try{const ext=(submission.video_path.split(".").pop()||"mp4").replace(/[^a-z0-9]/gi,"").slice(0,6)||"mp4";const filename="OAFLIX-review-"+(String(submission.title||"submission").replace(/[^a-z0-9._-]/gi,"_").slice(0,64)||"submission")+"."+ext;const result=await supabase.storage.from("oaflix-media").createSignedUrl(submission.video_path,3600,{download:filename});if(result.error||!result.data?.signedUrl)throw new Error("Could not authorize download.");if(activeSubmission?.id!==submission.id)return;const link=document.createElement("a");link.href=result.data.signedUrl;link.download=filename;link.rel="noopener";document.body.append(link);link.click();link.remove();message.textContent="Download requested. Check your browser’s download manager.";}catch(e){message.textContent=e.message;}finally{download.disabled=false;}};
}
async function openReview(id){const s=submissions.find(x=>x.id===id);if(!s||s.archived_at)return;activeSubmission=s;$("#review-title").textContent=s.title;$("#review-meta").textContent=[s.producer,s.director?"Directed by "+s.director:"",s.runtime_minutes?s.runtime_minutes+" min":"",s.content_rating||"",dateText(s.created_at)].filter(Boolean).join(" · ");$("#review-synopsis").textContent=s.synopsis||s.description||"No synopsis supplied.";$("#review-warnings").textContent=(s.content_warnings||[]).length?"Content advisories: "+s.content_warnings.join(", "):"No content advisories supplied.";const poster=await signedPoster(s.poster_path);$("#review-poster").hidden=!poster;if(poster)$("#review-poster").src=poster;await configureReviewVideo(s);let trailerPreview=$("#review-trailer-preview");if(!trailerPreview){trailerPreview=document.createElement("video");trailerPreview.id="review-trailer-preview";trailerPreview.controls=true;trailerPreview.playsInline=true;trailerPreview.style.cssText="width:100%;max-height:300px;background:#000";$("#review-poster").after(trailerPreview);}trailerPreview.pause();trailerPreview.removeAttribute("src");trailerPreview.load();trailerPreview.hidden=true;if(s.trailer_path){const signed=await supabase.storage.from("oaflix-media").createSignedUrl(s.trailer_path,1800);if(signed.data?.signedUrl){trailerPreview.src=signed.data.signedUrl;trailerPreview.hidden=false;}}$("#publish-immediately").checked=false;$("#review-release").disabled=false;$("#review-release").value=s.requested_release_at?dateTimeInput(s.requested_release_at):"";$("#review-notes").value=s.admin_notes||"";$("#review-feedback").textContent="";$("#review-dialog").showModal();}
async function review(decision){if(!activeSubmission)return;let release=null;if(decision==="approved"){const immediate=$("#publish-immediately")?.checked;if(immediate)release=new Date().toISOString();else{const v=$("#review-release").value;if(v)release=new Date(v).toISOString();if(release&&new Date(release).getTime()<Date.now()+7*86400000){$("#review-feedback").textContent="Scheduled releases must be at least seven days ahead. Or select Publish immediately.";return;}}}const buttons=[$("#approve-submission"),$("#reject-submission")];buttons.forEach(b=>b.disabled=true);$("#review-feedback").textContent="Saving your decision…";const {error}=await supabase.rpc("admin_review_movie_submission",{p_submission_id:activeSubmission.id,p_decision:decision,p_release_at:release,p_admin_notes:$("#review-notes").value.trim()});buttons.forEach(b=>b.disabled=false);if(error){$("#review-feedback").textContent=error.message;return;}$("#review-feedback").textContent=decision==="approved"?(release&&new Date(release).getTime()<=Date.now()+60000?"Approved and published immediately.":"Approved and scheduled."):"Returned to publisher for changes.";await refresh();setTimeout(()=>$("#review-dialog").close(),700);}
function openMovieEdit(id){activeMovie=movies.find(x=>x.id===id);if(!activeMovie||activeMovie.archived_at)return;$("#edit-title").value=activeMovie.title||"";$("#edit-producer").value=activeMovie.producer||"";$("#edit-synopsis").value=activeMovie.synopsis||"";$("#edit-release").value=activeMovie.release_date?dateTimeInput(activeMovie.release_date):"";const intro=$("#edit-intro");if(intro)intro.innerHTML='<option value="">No publisher intro · OAFLIX opening still plays</option>'+introAssets.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title)+' · '+esc(x.intro_kind)+'</option>').join("");if(intro)intro.value=activeMovie.intro_id||"";$("#edit-featured").checked=!!activeMovie.is_featured;$("#edit-feedback").textContent="";$("#edit-dialog").showModal();}
async function saveMovie(e){e.preventDefault();if(!activeMovie)return;const release=$("#edit-release").value?new Date($("#edit-release").value).toISOString():null;const update={title:$("#edit-title").value.trim().toUpperCase(),producer:$("#edit-producer").value.trim(),synopsis:$("#edit-synopsis").value.trim(),release_date:release,status:release&&new Date(release)>new Date()?"upcoming":"released",is_featured:$("#edit-featured").checked,intro_id:$("#edit-intro")?.value||null};const {error}=await supabase.from("movies").update(update).eq("id",activeMovie.id);if(error){$("#edit-feedback").textContent=error.message;return;}$("#edit-feedback").textContent="Film details updated.";await refresh();setTimeout(()=>$("#edit-dialog").close(),500);}
document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$("#"+b.dataset.close)?.close()));
boot();