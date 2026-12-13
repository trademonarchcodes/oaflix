const menuToggle=document.querySelector("#menu-toggle");
const nav=document.querySelector(".main-nav");
menuToggle?.addEventListener("click",()=>nav.classList.toggle("open"));
nav?.querySelectorAll("a").forEach(link=>link.addEventListener("click",()=>nav.classList.remove("open")));
document.querySelector("#search-toggle")?.addEventListener("click",()=>{
  const panel=document.querySelector("#search-panel");
  panel.hidden=!panel.hidden;
  if(!panel.hidden) document.querySelector("#movie-search").focus();
});
document.querySelector("#year").textContent=new Date().getFullYear();
const search=document.querySelector("#movie-search");
const cards=[...document.querySelectorAll(".movie-card")];
search?.addEventListener("input",()=>{
  const query=search.value.trim().toLowerCase();
  cards.forEach(card=>card.hidden=!card.dataset.title.toLowerCase().includes(query)&&!card.dataset.genre.toLowerCase().includes(query));
});
document.querySelectorAll(".genre-chip").forEach(chip=>chip.addEventListener("click",()=>{
  document.querySelectorAll(".genre-chip").forEach(item=>item.classList.remove("selected"));
  chip.classList.add("selected");
  const genre=chip.dataset.genre;
  cards.forEach(card=>card.hidden=genre!=="All"&&card.dataset.genre!==genre);
}));