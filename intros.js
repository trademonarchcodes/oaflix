import { supabase } from "./supabase-client.js";
import * as tus from "https://esm.sh/tus-js-client@4.3.1";
const $=s=>document.querySelector(s),BUCKET="oaflix-media",PROJECT="ucmjkynbsuwvaqtfzrcq";
let user=null,items=[],busy=false;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function say(message,error=false){$("#intro-feedback").textContent=message;$("#intro-feedback").style.color=error?"#ff9b9b":"#b8f2cf";}
async function upload(file,path){
 const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw new Error("Your session expired. Sign in again.");
 return new Promise((resolve,reject)=>{
  const task=new tus.Upload(file,{endpoint:"https://"+PROJECT+".storage.supabase.co/storage/v1/upload/resumable",retryDelays:[0,3000,5000,10000,20000],headers:{authorization:"Bearer "+session.access_token,apikey:"sb_publishable_M-YFR6WlHVbmPQiq6GY3Yg_-6ec8GOP","x-upsert":"false"},uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,metadata:{bucketName:BUCKET,objectName:path,contentType:file.type||"video/mp4",cacheControl:"3600"},chunkSize:6*1024*1024,onError:reject,onProgress:(sent,total)=>{$("#intro-progress").hidden=false;$("#intro-progress").textContent="Uploading · "+Math.round(sent/total*100)+"%";},onSuccess:()=>resolve(path)});
  task.findPreviousUploads().then(prev=>{if(prev.length)task.resumeFromPreviousUpload(prev[0]);task.start();}).catch(reject);
 });
}
async function load(){
 const {data,error}=await supabase.from("video_intros").select("*").order("created_at",{ascending:false});
 if(error){$("#intro-list").innerHTML='<tr><td colspan="6" class="empty-cell">Could not load intros: '+esc(error.message)+'</td></tr>';return;}
 items=data||[];render();
}
function render(){
 const node=$("#intro-list");if(!items.length){node.innerHTML='<tr><td colspan="6" class="empty-cell">No intro assets yet. Upload your first one above.</td></tr>';return;}
 node.innerHTML=items.map(x=>'<tr><td><strong>'+esc(x.title)+'</strong><div class="intro-help">'+esc(x.storage_path.split("/").pop())+'</div></td><td>'+esc(x.intro_kind)+'</td><td><span class="intro-state">'+(x.is_active?"ACTIVE":"INACTIVE")+'</span></td><td>'+(x.is_default?'<span class="intro-state default">DEFAULT</span>':"—")+'</td><td>'+new Date(x.created_at).toLocaleDateString()+'</td><td><div class="intro-row">'+(x.intro_kind==="brand"?'<button type="button" data-default="'+x.id+'">'+(x.is_default?"Official default ✓":"Set as Manifest Cinema default")+'</button>':'<span class="intro-help">Publisher · skippable</span>')+'<button type="button" data-toggle="'+x.id+'">'+(x.is_active?"Deactivate":"Activate")+'</button><button class="danger" type="button" data-delete="'+x.id+'">Delete</button></div></td></tr>').join("");
 node.querySelectorAll("[data-default]").forEach(b=>b.addEventListener("click",()=>setDefault(b.dataset.default)));
 node.querySelectorAll("[data-toggle]").forEach(b=>b.addEventListener("click",()=>toggle(b.dataset.toggle)));
 node.querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>remove(b.dataset.delete)));
}
async function setDefault(id){
 const target=items.find(x=>x.id===id);if(!target||!target.is_active||target.intro_kind!=="brand")return;
 const clear=await supabase.from("video_intros").update({is_default:false}).eq("is_default",true);if(clear.error){say(clear.error.message,true);return;}
 const {error}=await supabase.from("video_intros").update({is_default:true}).eq("id",id);if(error){say(error.message,true);return;}
 say("Official Manifest Cinema opening updated.");await load();
}
async function toggle(id){
 const x=items.find(v=>v.id===id);if(!x)return;
 if(x.is_default&&x.intro_kind==="brand"&&x.is_active){say("Choose a replacement official Manifest Cinema intro before deactivating this one.",true);return;}
 const {error}=await supabase.from("video_intros").update({is_active:!x.is_active,is_default:x.is_active?false:x.is_default}).eq("id",id);
 if(error){say(error.message,true);return;}await load();
}
async function remove(id){
 const x=items.find(v=>v.id===id);if(!x)return;
 if(x.is_default&&x.intro_kind==="brand"){say("The official Manifest Cinema opening is protected. Upload and select a replacement before deleting this asset.",true);return;}
 if(!confirm('Permanently delete "'+x.title+'"? Titles using it will simply play the Manifest Cinema opening.'))return;
 const {error}=await supabase.from("video_intros").delete().eq("id",id);if(error){say(error.message,true);return;}
 const storage=await supabase.storage.from(BUCKET).remove([x.storage_path]);if(storage.error)console.warn("Intro row removed but media cleanup failed:",storage.error);
 say("Intro removed.");await load();
}
$("#intro-form").addEventListener("submit",async e=>{
 e.preventDefault();if(busy)return;const title=$("#intro-title").value.trim(),file=$("#intro-file").files[0],kind=$("#intro-kind").value,isBrand=kind==="brand";
 if(!title||!file){say("Enter a name and choose a video file.",true);return;}
 if(!["video/mp4","video/webm","video/quicktime"].includes(file.type)){say("Choose an MP4, WebM or MOV video.",true);return;}
 busy=true;$("#intro-upload").disabled=true;$("#intro-upload").textContent="Uploading…";say("Preparing secure upload…");
 const path=user.id+"/studio/platform-intros/"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
 try{
  await upload(file,path);
  if(isBrand){const clear=await supabase.from("video_intros").update({is_default:false}).eq("is_default",true);if(clear.error)throw clear.error;}
  const {error}=await supabase.from("video_intros").insert({title,intro_kind:kind,storage_path:path,created_by:user.id,is_active:true,is_default:isBrand});
  if(error){await supabase.storage.from(BUCKET).remove([path]);throw error;}
  $("#intro-form").reset();$("#intro-file-name").textContent="No video selected · MP4 recommended";$("#intro-progress").hidden=true;say(isBrand?"Official Manifest Cinema opening uploaded and set as the permanent default.":"Publisher intro uploaded. It can be assigned to a title and skipped by viewers.");
  await load();
 }catch(error){say(error.message||"Upload failed.",true);}
 finally{busy=false;$("#intro-upload").disabled=false;$("#intro-upload").textContent="Upload to intro library ↗";}
});
$("#intro-file").addEventListener("change",e=>$("#intro-file-name").textContent=e.target.files[0]?.name||"No video selected");
$("#intro-refresh").addEventListener("click",load);
async function boot(){
 const {data:{session},error}=await supabase.auth.getSession();if(error||!session?.user){location.replace("auth.html?mode=signin");return;}
 user=session.user;const {data:role,error:roleError}=await supabase.from("user_roles").select("role").eq("user_id",user.id).maybeSingle();
 if(roleError||role?.role!=="admin"){location.replace(role?.role==="publisher"?"publisher.html":"dashboard.html");return;}
 $("#admin-email").textContent=user.email||"Administrator";
 $("#admin-signout").addEventListener("click",async()=>{await supabase.auth.signOut();});
 const toggle=$("#nav-toggle"),scrim=$("#sidebar-scrim");toggle.addEventListener("click",()=>{const open=!document.body.classList.contains("sidebar-open");document.body.classList.toggle("sidebar-open",open);toggle.setAttribute("aria-expanded",String(open));});scrim.addEventListener("click",()=>document.body.classList.remove("sidebar-open"));
 await load();
}
boot();
