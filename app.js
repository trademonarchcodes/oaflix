document.querySelector("#year").textContent=new Date().getFullYear();
const authDialog=document.querySelector("#auth-dialog");
document.querySelectorAll("[data-auth-action]").forEach(link=>link.addEventListener("click",event=>{
  event.preventDefault();
  document.querySelector("#auth-title").textContent=link.dataset.authAction==="Sign in"?"Welcome back.":"Your next world awaits.";
  authDialog?.showModal();
}));
document.querySelector("#auth-close")?.addEventListener("click",()=>authDialog?.close());
authDialog?.addEventListener("click",event=>{if(event.target===authDialog)authDialog.close()});

const cards=[...document.querySelectorAll(".movie-card, .hero-gallery-card")];
const search=document.querySelector("#movie-search");
const chips=[...document.querySelectorAll(".genre-chip")];
let activeGenre="All";
function filterCatalogue(){
  const query=(search?.value||"").trim().toLowerCase();
  let visible=0;
  cards.forEach(card=>{
    const matchesGenre=activeGenre==="All"||card.dataset.genre===activeGenre;
    const matchesQuery=!query||card.dataset.title.toLowerCase().includes(query)||card.dataset.genre.toLowerCase().includes(query);
    card.hidden=!(matchesGenre&&matchesQuery);
    if(!card.hidden) visible++;
  });
  const note=document.querySelector("#catalogue-note");
  if(note){note.hidden=visible>0;note.querySelector("h3").textContent=query||activeGenre!=="All"?"No matching titles yet.":"Your next favourite story is coming.";note.querySelector("p").textContent=visible?"": "We're preparing the first OAFLIX collection. Check back soon for premieres.";}
}
search?.addEventListener("input",filterCatalogue);
chips.forEach(chip=>chip.addEventListener("click",()=>{
  chips.forEach(item=>item.classList.remove("selected"));
  chip.classList.add("selected");
  activeGenre=chip.dataset.genre;
  filterCatalogue();
}));

const titleDetails={
  "Beyond the Stars":{genre:"Science Fiction",type:"Demo movie concept",year:"Coming soon",description:"A sample OAFLIX catalogue entry about an unexpected signal discovered beyond the edge of mapped space. This is placeholder content, not a released film.",art:"poster-space"},
  "Kingdom of Ash":{genre:"Fantasy",type:"Demo movie concept",year:"Coming soon",description:"A sample fantasy concept set in a kingdom rebuilding after a mysterious celestial fire. This is placeholder content, not a released film.",art:"poster-kingdom"},
  "Neon Horizon":{genre:"Thriller",type:"Demo short-film concept",year:"Coming soon",description:"A sample near-future thriller concept where one late-night transmission changes a city's fate. This is placeholder content, not a released film.",art:"poster-neon"},
  "The Last Guardian":{genre:"Adventure",type:"Demo movie concept",year:"Coming soon",description:"A sample adventure concept following the keeper of an ancient sanctuary on a final journey. This is placeholder content, not a released film.",art:"poster-guardian"},
  "Little Big Worlds":{genre:"Animation",type:"Demo series concept",year:"Coming soon",description:"A sample animated-series concept exploring extraordinary miniature worlds hidden in everyday places. This is placeholder content, not a released series.",art:"poster-animation"},
  "The Shadow Signal":{genre:"Science Fiction",type:"Demo movie concept",year:"Coming soon",description:"A mysterious signal begins appearing on devices across a neon-lit city, leading one investigator toward a hidden intelligence. This is placeholder content, not a released film.",art:"poster-shadow"}
};
const dialog=document.querySelector("#movie-dialog");
const saveButton=document.querySelector("#watchlist-toggle");
let activeTitle="";
function readWatchlist(){try{return JSON.parse(localStorage.getItem("oaflix-watchlist")||"[]")}catch{return[]}}
function updateSaveButton(){
  const saved=readWatchlist().includes(activeTitle);
  saveButton.textContent=saved?"✓ Saved to My List":"＋ Add to My List";
  saveButton.classList.toggle("saved",saved);
}
function openDetails(card){
  activeTitle=card.dataset.title;
  const detail=titleDetails[activeTitle];
  if(!detail||!dialog)return;
  document.querySelector("#dialog-title").textContent=activeTitle;
  document.querySelector("#dialog-type").textContent=detail.type.toUpperCase();
  document.querySelector("#dialog-meta").textContent=detail.genre+"  ·  "+detail.year;
  document.querySelector("#dialog-description").textContent=detail.description;
  const art=document.querySelector("#dialog-art");
  art.className="dialog-art";
  art.classList.add(detail.art);
  const sourceCard=document.querySelector(`.movie-card[data-title="${CSS.escape(activeTitle)}"] .poster-art`);
  if(sourceCard){art.style.backgroundImage=`linear-gradient(0deg,#10111d,transparent 70%),url("${sourceCard.src}")`;art.style.backgroundSize="cover";art.style.backgroundPosition="center";}
  updateSaveButton();
  dialog.showModal();
}
cards.forEach(card=>{
  card.addEventListener("click",()=>openDetails(card));
  card.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();openDetails(card)}});
});
document.querySelector("#dialog-close")?.addEventListener("click",()=>dialog.close());
dialog?.addEventListener("click",event=>{if(event.target===dialog)dialog.close()});
saveButton?.addEventListener("click",()=>{
  const saved=readWatchlist();
  const next=saved.includes(activeTitle)?saved.filter(title=>title!==activeTitle):[...saved,activeTitle];
  localStorage.setItem("oaflix-watchlist",JSON.stringify(next));
  updateSaveButton();
});
