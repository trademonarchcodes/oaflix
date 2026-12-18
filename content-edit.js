import { supabase } from "./supabase-client.js";
import * as tus from "https://esm.sh/tus-js-client@4.3.1";
const bucket="oaflix-media";
const project="ucmjkynbsuwvaqtfzrcq";
const split=value=>value.split(/[,\n]/).map(v=>v.trim()).filter(Boolean);
async function uploadReplacement(file,path,isImage,progress){
 if(isImage){
  const {error}=await supabase.storage.from(bucket).upload(path,file,{upsert:false,contentType:file.type,cacheControl:"3600"});
  if(error)throw error;
  return;
 }
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.access_token)throw new Error("Sign in again before uploading.");
 await new Promise((resolve,reject)=>{
  new tus.Upload(file,{endpoint:"https://"+project+".storage.supabase.co/storage/v1/upload/resumable",retryDelays:[0,1000,3000,5000,10000],headers:{authorization:"Bearer "+session.access_token,apikey:"sb_publishable_M-YFR6WlHVbmPQiq6GY3Yg_-6ec8GOP","x-upsert":"false"},uploadDataDuringCreation:true,removeFingerprintOnSuccess:true,metadata:{bucketName:bucket,objectName:path,contentType:file.type,cacheControl:"3600"},chunkSize:6*1024*1024,onError:reject,onProgress:(sent,total)=>progress.textContent="Uploading "+file.name+" · "+Math.round(sent/total*100)+"%",onSuccess:resolve}).start();
 });
}
export async function openContentEditor(id,isMovie,onSaved){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.user){alert("Sign in again.");return;}
 async function get(table,key){
  const {data,error}=await supabase.from(table).select("*").eq("id",key).single();
  if(error)throw error;
  if(data.archived_at)throw new Error("Restore the title from Trash before editing.");
  return data;
 }
 let item,folder;
 try{
  const original=await get(isMovie?"movies":"movie_submissions",id);
  item=!isMovie&&original.movie_id?await get("movies",original.movie_id):original;
  folder=isMovie?(original.submission_id||id):id;
 }catch(e){alert("Could not load content: "+e.message);return;}
 const dialog=document.createElement("dialog");
 dialog.style.cssText="width:min(560px,94vw);max-height:90vh;overflow:auto;padding:24px;border:1px solid #55454b;border-radius:12px;color:#f5f2f4;background:#18171b;";
 dialog.setAttribute("aria-label","Edit content");
 const form=document.createElement("form");
 form.style.cssText="display:grid;gap:12px";
 const title=document.createElement("h2");title.textContent="Edit content";form.append(title);
 const intro=document.createElement("p");intro.textContent="Save edits to this existing title. Review status and release schedule will not change.";form.append(intro);
 const inputs={};
 function field(key,label,options={}){
  const box=document.createElement("label");box.style.cssText="display:grid;gap:5px;font-size:13px;";
  const name=document.createElement("span");name.textContent=label;box.append(name);
  const input=document.createElement(options.multi?"textarea":"input");
  if(!options.multi)input.type=options.type||"text";
  if(options.multi)input.rows=3;
  input.style.cssText="width:100%;box-sizing:border-box;padding:10px;color:#fff;background:#232228;border:1px solid #55454b;border-radius:6px;";
  if(options.type==="file"){
   input.accept=options.accept;const hint=document.createElement("small");hint.textContent=item[key]?"Current file will be kept unless you choose a replacement.":"No file uploaded.";box.append(hint);
  }else input.value=Array.isArray(item[key])?item[key].join(", "):(item[key]??"");
  if(options.required)input.required=true;
  if(options.type==="number"){input.min="1";input.step="1";}
  box.append(input);form.append(box);inputs[key]=input;
 }
 field("title","Title",{required:true});field("producer","Producer / studio",{required:true});
 field("synopsis","Synopsis",{multi:true});field("director","Director");field("cast_names","Cast (comma-separated)");
 field("genres","Genres (comma-separated)");field("content_rating","Content rating");
 field("content_warnings","Content advisories / viewer guidance",{multi:true});field("runtime_minutes","Runtime (minutes)",{type:"number"});
 if(["episode","movie_part"].includes(item.content_type))field("episode_title","Episode / part title");
 field("poster_path","Replace titled poster",{type:"file",accept:"image/jpeg,image/png,image/webp"});
 field("backdrop_path","Replace featured artwork (without title)",{type:"file",accept:"image/jpeg,image/png,image/webp"});
 if(item.content_type!=="series")field("video_path","Replace main video",{type:"file",accept:"video/mp4,video/webm,video/quicktime"});
 field("trailer_path","Upload / replace trailer (creator uploads await approval)",{type:"file",accept:"video/mp4,video/webm,video/quicktime"});
 const warning=document.createElement("small");warning.textContent="Replacing the main video resets old quality versions and alternate audio tracks. Existing subtitles are kept.";form.append(warning);
 const progress=document.createElement("p");progress.setAttribute("role","status");progress.style.cssText="color:#ffc0c5;min-height:1em";form.append(progress);
 const actions=document.createElement("div");actions.style.cssText="display:flex;gap:10px;justify-content:flex-end";
 const cancel=document.createElement("button");cancel.type="button";cancel.className="table-action";cancel.textContent="Cancel";
 const save=document.createElement("button");save.type="submit";save.className="table-action";save.textContent="Save changes";actions.append(cancel,save);form.append(actions);
 dialog.append(form);document.body.append(dialog);
 let busy=false;
 cancel.addEventListener("click",()=>dialog.close());
 dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
 dialog.addEventListener("close",()=>dialog.remove(),{once:true});
 form.addEventListener("submit",async e=>{
  e.preventDefault();if(busy)return;
  const patch={};
  for(const [key,input] of Object.entries(inputs)){
   if(input.type==="file")continue;
   const value=input.value.trim();
   patch[key]=["genres","cast_names","content_warnings"].includes(key)?split(value):key==="runtime_minutes"?(value?Number(value):null):["director","content_rating","episode_title"].includes(key)?(value||null):value;
  }
  if(!patch.title||!patch.producer){progress.textContent="Title and producer are required.";return;}
  const replacements=Object.entries(inputs).filter(([,input])=>input.type==="file"&&input.files[0]).map(([key,input])=>[key,input.files[0]]);
  for(const [key,file] of replacements){
   const isImage=key==="poster_path"||key==="backdrop_path";
   const allowed=isImage?["image/jpeg","image/png","image/webp"]:["video/mp4","video/webm","video/quicktime"];
   if(!allowed.includes(file.type)||file.size>(isImage?10*1024*1024:2*1024*1024*1024)){progress.textContent=isImage?"Artwork must be JPG, PNG or WebP, up to 10 MB.":"Video must be MP4, WebM or MOV, up to 2 GB.";return;}
  }
  busy=true;save.disabled=true;cancel.disabled=true;Object.values(inputs).forEach(input=>input.disabled=true);
  try{
   for(const [key,file] of replacements){
    const isImage=key==="poster_path"||key==="backdrop_path";
    const ext=file.type.split("/")[1].replace("jpeg","jpg").replace("quicktime","mov");
    const path=session.user.id+"/studio/"+folder+"/"+key.replace("_path","")+"-edit-"+crypto.randomUUID()+"."+ext;
    progress.textContent="Uploading "+file.name+"…";
    await uploadReplacement(file,path,isImage,progress);
    patch[key]=path;
   }
   progress.textContent="Saving changes…";
   const {data,error}=await supabase.rpc("studio_edit_existing_content",{p_submission_id:isMovie?null:id,p_movie_id:isMovie?id:null,p_changes:patch});
   if(error)throw error;
   if(!data?.saved)throw new Error("The server did not confirm the update.");
   dialog.close();await onSaved?.();alert(data.trailer_review_id?"Changes saved. Trailer submitted for administrator approval.":"Changes saved.");
  }catch(e){progress.textContent=e.message||"Could not save changes.";busy=false;save.disabled=false;cancel.disabled=false;Object.values(inputs).forEach(input=>input.disabled=false);}
 });
 dialog.showModal();
}
