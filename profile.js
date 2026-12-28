import { supabase } from "./supabase-client.js";

const $ = (s, root=document) => root.querySelector(s);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const isMember = !document.querySelector(".workspace-sidebar");
let user = null, profile = null, avatarUrl = "";
const avatarFallback = name => (String(name || "O").trim().charAt(0) || "O").toUpperCase();

function createModal(){
  if($("#oaflix-profile-dialog")) return;
  const dialog=document.createElement("dialog");
  dialog.id="oaflix-profile-dialog";
  dialog.className="profile-dialog";
  dialog.innerHTML=`
    <button class="profile-close" type="button" aria-label="Close">×</button>
    <div class="profile-dialog-head"><span>Manifest Cinema ACCOUNT</span><h2>Your profile.</h2><p>Make your space yours. Your email stays private and cannot be edited here.</p></div>
    <form id="oaflix-profile-form">
      <div class="profile-avatar-editor"><img id="profile-preview" alt="Profile picture"><label for="profile-avatar-file">Change picture<input id="profile-avatar-file" type="file" accept="image/png,image/jpeg,image/webp"></label><small>JPG, PNG or WebP · up to 5 MB</small></div>
      <div class="profile-form-grid">
        <label>FULL NAME<input id="profile-name" maxlength="80" autocomplete="name" placeholder="Your name" required></label>
        <label>EMAIL ADDRESS<input id="profile-email" type="email" disabled></label>
        <label>PHONE NUMBER<input id="profile-phone" type="tel" maxlength="30" autocomplete="tel" placeholder="Optional"></label>
        <label>LOCATION<input id="profile-location" maxlength="100" autocomplete="address-level2" placeholder="City or country"></label>
        <label class="profile-wide">ABOUT YOU<textarea id="profile-bio" maxlength="400" rows="3" placeholder="A little introduction…"></textarea></label>
        <label class="profile-wide">WEBSITE / SOCIAL LINK<input id="profile-website" type="url" maxlength="200" placeholder="https://…"></label>
      </div>
      <p class="profile-feedback" id="profile-feedback" role="status"></p>
      <button class="profile-save" id="profile-save" type="submit">Save profile changes ↗</button>
    </form>
    <div class="profile-password"><h3>Security</h3><p>Change your password securely. Your password is never displayed or stored by Manifest Cinema.</p><form id="profile-password-form"><label>NEW PASSWORD<input id="profile-new-password" type="password" minlength="8" autocomplete="new-password" placeholder="At least 8 characters" required></label><button type="submit">Update password</button></form><p class="profile-feedback" id="password-feedback" role="status"></p></div>`;
  document.body.append(dialog);
  $(".profile-close",dialog).addEventListener("click",()=>dialog.close());
  dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close();});
  $("#profile-avatar-file",dialog).addEventListener("change",previewAvatar);
  $("#oaflix-profile-form",dialog).addEventListener("submit",saveProfile);
  $("#profile-password-form",dialog).addEventListener("submit",changePassword);
}

function buildSidebar(){
  if(document.body.dataset.viewerShell==="native"){
    document.querySelectorAll(".profile-open").forEach(b=>b.addEventListener("click",openProfile));
    document.querySelectorAll(".profile-signout").forEach(b=>b.addEventListener("click",signOut));
    return;
  }
  if(isMember){
    document.body.classList.add("member-shell");
    const aside=document.createElement("aside");
    aside.className="member-sidebar";
    aside.id="member-sidebar";
    aside.innerHTML=`<a class="member-brand" href="dashboard.html"><img src="/assets/brand/manifest-wordmark.svg?v=manifest-auth" alt="Manifest Cinema"><span>YOUR CINEMA, YOUR WORLD</span></a>
      <p class="member-nav-caption">YOUR Manifest Cinema</p><nav class="member-nav"><a href="dashboard.html" data-member-link="home">⌂ <span>Home</span></a><a href="member-discover.html" data-member-link="discover">⌕ <span>Discover & search</span></a><a href="member-top10.html" data-member-link="top10">✦ <span>Top 10</span></a><a href="member-new-releases.html" data-member-link="new-releases">▣ <span>New releases</span></a><a href="member-coming-soon.html" data-member-link="coming-soon">◷ <span>Coming soon</span></a><a href="member-reminders.html" data-member-link="my-reminders">♡ <span>My reminders</span></a></nav>
      <div class="profile-dock"><button class="profile-open" type="button"><img class="profile-mini-avatar" alt=""><span><strong class="profile-mini-name">Your profile</strong><small>Account settings</small></span><b>›</b></button><button class="profile-signout" type="button">↗ <span>Sign out</span></button></div>`;
    document.body.prepend(aside);
    const scrim=document.createElement("button");scrim.type="button";scrim.className="member-scrim";scrim.setAttribute("aria-label","Close navigation");document.body.append(scrim);
    const menu=document.createElement("button");menu.type="button";menu.className="member-menu-toggle";menu.textContent="☰";menu.setAttribute("aria-label","Open navigation");$(".dash-nav")?.prepend(menu);
    menu.setAttribute("aria-expanded","false");menu.addEventListener("click",()=>{const open=!document.body.classList.contains("member-nav-open");document.body.classList.toggle("member-nav-open",open);menu.setAttribute("aria-expanded",String(open));});
    scrim.addEventListener("click",()=>{document.body.classList.remove("member-nav-open");menu.setAttribute("aria-expanded","false");});
    const currentMemberPage=document.body.dataset.memberPage||"home";
    document.querySelectorAll(".member-nav a").forEach(a=>{a.classList.toggle("active",a.dataset.memberLink===currentMemberPage);a.addEventListener("click",()=>{document.body.classList.remove("member-nav-open");menu.setAttribute("aria-expanded","false");});});
    const memberSignout=$(".dash-account #signout");if(memberSignout)memberSignout.hidden=true;
    $(".dash-account #user-email")?.remove();
    $(".dash-account .account-avatar")?.remove();
    $(".dash-nav nav")?.remove();
  } else {
    const sidebar=$(".workspace-sidebar");
    if(!sidebar) return;
    const dock=document.createElement("div");
    dock.className="profile-dock";
    dock.innerHTML=`<button class="profile-open" type="button"><img class="profile-mini-avatar" alt=""><span><strong class="profile-mini-name">Your profile</strong><small>Account settings</small></span><b>›</b></button><button class="profile-signout" type="button">↗ <span>Sign out</span></button>`;
    sidebar.append(dock);
    const oldSignout=$("#admin-signout")||$("#publisher-signout");if(oldSignout)oldSignout.hidden=true;
  }
  document.addEventListener("keydown",e=>{if(e.key==="Escape"){document.body.classList.remove("member-nav-open");document.querySelector(".member-menu-toggle")?.setAttribute("aria-expanded","false");}});
  document.querySelectorAll(".profile-open").forEach(b=>b.addEventListener("click",openProfile));
  document.querySelectorAll(".profile-signout").forEach(b=>b.addEventListener("click",signOut));
}

function renderIdentity(){
  const name=profile?.display_name || user?.email?.split("@")[0] || "Your profile";
  document.querySelectorAll(".profile-mini-name").forEach(n=>n.textContent=name);
  document.querySelectorAll(".profile-mini-avatar").forEach(img=>{
    img.alt=name+" profile picture";
    img.classList.toggle("has-avatar",!!avatarUrl);
    img.src=avatarUrl || ("data:image/svg+xml;charset=UTF-8,"+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="#30203f"/><text x="40" y="52" font-size="34" text-anchor="middle" fill="#e7d5ff" font-family="Arial" font-weight="700">${esc(avatarFallback(name))}</text></svg>`));
  });
  const topName=$("#user-email")||$("#publisher-email")||$("#admin-email");if(topName)topName.textContent=name;
  const topAvatar=$(".dash-account .account-avatar");if(topAvatar){topAvatar.textContent=avatarFallback(name);if(avatarUrl){topAvatar.textContent="";topAvatar.style.backgroundImage="url('"+avatarUrl+"')";}}
}

async function loadProfile(){
  const {data,error}=await supabase.from("profiles").select("*").eq("user_id",user.id).maybeSingle();
  if(error) throw error;
  profile=data || {user_id:user.id,display_name:user.user_metadata?.full_name || user.email?.split("@")[0] || "",bio:"",phone:"",location:"",website:"",avatar_url:null};
  if(!data){const {data:created,error:createError}=await supabase.from("profiles").insert(profile).select().single();if(createError)throw createError;profile=created;}
  avatarUrl=profile.avatar_url || "";
  renderIdentity();
}

function openProfile(){
  createModal();
  $("#profile-name").value=profile?.display_name||"";
  $("#profile-email").value=user?.email||"";
  $("#profile-phone").value=profile?.phone||"";
  $("#profile-location").value=profile?.location||"";
  $("#profile-bio").value=profile?.bio||"";
  $("#profile-website").value=profile?.website||"";
  $("#profile-preview").src=avatarUrl || "";
  $("#profile-preview").classList.toggle("has-image",!!avatarUrl);
  $("#profile-feedback").textContent="";
  $("#password-feedback").textContent="";
  $("#profile-new-password").value="";
  $("#oaflix-profile-dialog").showModal();
}
function previewAvatar(e){
  const file=e.target.files?.[0];if(!file)return;
  if(file.size>5*1024*1024){$("#profile-feedback").textContent="Choose an image smaller than 5 MB.";e.target.value="";return;}
  const local=URL.createObjectURL(file);$("#profile-preview").src=local;$("#profile-preview").classList.add("has-image");
}
async function saveProfile(e){
  e.preventDefault();const button=$("#profile-save"),feedback=$("#profile-feedback"),file=$("#profile-avatar-file").files?.[0];
  button.disabled=true;button.textContent="Saving…";feedback.textContent="Saving your profile…";
  try{
    let nextAvatar=avatarUrl;
    if(file){
      const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
      const path=user.id+"/"+crypto.randomUUID()+"."+ext;
      const {error:uploadError}=await supabase.storage.from("profile-avatars").upload(path,file,{upsert:false,contentType:file.type,cacheControl:"3600"});
      if(uploadError)throw uploadError;
      nextAvatar=supabase.storage.from("profile-avatars").getPublicUrl(path).data.publicUrl;
    }
    const payload={user_id:user.id,display_name:$("#profile-name").value.trim(),phone:$("#profile-phone").value.trim()||null,location:$("#profile-location").value.trim()||null,bio:$("#profile-bio").value.trim(),website:$("#profile-website").value.trim()||null,avatar_url:nextAvatar,updated_at:new Date().toISOString()};
    const {data,error}=await supabase.from("profiles").upsert(payload,{onConflict:"user_id"}).select().single();
    if(error)throw error;
    profile=data;avatarUrl=nextAvatar;renderIdentity();feedback.textContent="Your profile has been updated.";$("#profile-avatar-file").value="";
  }catch(err){feedback.textContent=err.message||"We couldn't save your profile. Please try again.";}
  finally{button.disabled=false;button.textContent="Save profile changes ↗";}
}
async function changePassword(e){
  e.preventDefault();const button=$("#profile-password-form button"),feedback=$("#password-feedback"),password=$("#profile-new-password").value;
  button.disabled=true;button.textContent="Updating…";
  const {error}=await supabase.auth.updateUser({password});
  feedback.textContent=error?error.message:"Password updated successfully.";
  if(!error)$("#profile-new-password").value="";
  button.disabled=false;button.textContent="Update password";
}
async function signOut(){
  const buttons=document.querySelectorAll(".profile-signout");buttons.forEach(b=>{b.disabled=true;b.textContent="Signing out…";});
  const {error}=await supabase.auth.signOut({scope:"local"});
  if(error){buttons.forEach(b=>{b.disabled=false;b.innerHTML='↗ <span>Sign out</span>';});alert(error.message);}
  else location.replace("auth.html?mode=signin");
}

async function init(){
  const {data:{session},error}=await supabase.auth.getSession();
  if(error||!session?.user)return;
  const {data:identity,error:identityError}=await supabase.auth.getUser();if(identityError||!identity?.user)return;user=identity.user;buildSidebar();createModal();
  try{await loadProfile();}catch(e){console.error("Manifest Cinema profile:",e);document.querySelectorAll(".profile-mini-name").forEach(n=>n.textContent="Profile unavailable");}
  supabase.auth.onAuthStateChange((event,s)=>{if(event==="SIGNED_OUT"||!s?.user)location.replace("auth.html?mode=signin");});
}
init();


