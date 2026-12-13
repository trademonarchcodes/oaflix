import { supabase } from "./supabase-client.js";
const emailNode=document.querySelector("#user-email");
const signout=document.querySelector("#signout");
const search=document.querySelector("#catalog-search");
const cards=[...document.querySelectorAll(".title-card")];
const chips=[...document.querySelectorAll("[data-genre]")];
const status=document.querySelector("#catalog-status");
const empty=document.querySelector("#empty-state");
let activeGenre="all";
function filterCatalog(){const q=(search.value||"").trim().toLowerCase();let count=0;cards.forEach(card=>{const matchGenre=activeGenre==="all"||card.dataset.genre===activeGenre;const matchText=!q||card.dataset.title.toLowerCase().includes(q)||card.dataset.genre.includes(q);const visible=matchGenre&&matchText;card.hidden=!visible;if(visible)count++;});status.textContent=q||activeGenre!=="all"?`Showing ${count} of ${cards.length} featured worlds`:"Explore featured worlds";empty.hidden=count!==0;}
chips.forEach(chip=>chip.addEventListener("click",()=>{activeGenre=chip.dataset.genre;chips.forEach(item=>item.classList.toggle("selected",item===chip));filterCatalog();}));\ndocument.querySelectorAll("[data-filter]").forEach(tile=>tile.addEventListener("click",()=>{activeGenre=tile.dataset.filter;chips.forEach(chip=>chip.classList.toggle("selected",chip.dataset.genre===activeGenre));filterCatalog();}));
search.addEventListener("input",filterCatalog);
document.querySelector("#year").textContent=new Date().getFullYear();
async function requireSession(){const {data:{session},error}=await supabase.auth.getSession();if(error||!session?.user){location.replace("auth.html?mode=signin");return false;}emailNode.textContent=session.user.email||"My OAFLIX";return true;}
await requireSession();
supabase.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session?.user)location.replace("auth.html?mode=signin");});
signout.addEventListener("click",async()=>{signout.disabled=true;signout.textContent="Signing out…";const {error}=await supabase.auth.signOut();if(error){signout.disabled=false;signout.textContent="Try again";}});
filterCatalog();