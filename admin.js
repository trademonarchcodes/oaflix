import { supabase } from "./supabase-client.js";
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtDate=value=>value?new Date(value).toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"}):"Not scheduled";
async function boot(){
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.user){location.replace("auth.html?mode=signin");return;}
 const {data:roleRecord,error:roleError}=await supabase.from("user_roles").select("role").eq("user_id",session.user.id).maybeSingle();
 if(roleError||roleRecord?.role!=="admin"){location.replace("dashboard.html");return;}
 $("#admin-email").textContent=session.user.email||"Administrator";
 $("#today-date").textContent=new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",year:"numeric"});
 $("#admin-year").textContent=new Date().getFullYear();
 const [moviesResult,rolesResult]=await Promise.all([supabase.from("movies").select("id,title,producer,release_date,status,is_published,created_at").eq("is_published",true).order("created_at",{ascending:false}),supabase.from("user_roles").select("role")]);
 if(moviesResult.error)console.error("Catalogue load:",moviesResult.error);
 if(rolesResult.error)console.error("Role summary load:",rolesResult.error);
 const movies=moviesResult.data||[],roles=rolesResult.data||[];
 const upcoming=movies.filter(m=>m.status==="upcoming"||(m.release_date&&new Date(m.release_date)>new Date()));
 const admins=roles.filter(r=>r.role==="admin").length,publishers=roles.filter(r=>r.role==="publisher").length;
 $("#stat-published").textContent=String(movies.length).padStart(2,"0");
 $("#stat-upcoming").textContent=String(upcoming.length).padStart(2,"0");
 $("#stat-admins").textContent=String(admins).padStart(2,"0");
 $("#stat-publishers").textContent=String(publishers).padStart(2,"0");
 $("#admin-count-label").textContent=admins+" assigned account"+(admins===1?"":"s");
 $("#publisher-count-label").textContent=publishers+" assigned account"+(publishers===1?"":"s");
 const table=$("#film-table");
 if(moviesResult.error)table.innerHTML='<tr><td colspan="4" class="empty-cell">Catalogue data could not be loaded. Refresh to try again.</td></tr>';
 else if(!movies.length)table.innerHTML='<tr><td colspan="4" class="empty-cell">No published titles yet. Films will appear here after they enter the publishing workflow.</td></tr>';
 else table.innerHTML=movies.map(m=>'<tr><td class="film-title">'+esc(m.title||"Untitled")+'</td><td>'+esc(m.producer||"—")+'</td><td>'+esc(fmtDate(m.release_date))+'</td><td><span class="status-pill">'+(m.status==="upcoming"?"UPCOMING":"PUBLISHED")+'</span></td></tr>').join("");
}
$("#admin-signout").addEventListener("click",async()=>{const b=$("#admin-signout");b.disabled=true;b.textContent="Signing out…";const {error}=await supabase.auth.signOut();if(error){b.disabled=false;b.textContent="Try again ↗";}});
supabase.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session?.user)location.replace("auth.html?mode=signin");});
boot();