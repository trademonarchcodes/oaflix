document.querySelector("#year").textContent = new Date().getFullYear();

// Image resilience: replace failed remote/local artwork with a branded visual tile.
document.querySelectorAll("img").forEach(img => {
  const markFailed = () => {
    img.classList.add("image-fallback");
    img.setAttribute("aria-hidden", "true");
    const host = img.closest(".poster") || img.parentElement;
    if (host) {
      host.classList.add("image-unavailable");
      if (!host.querySelector(".image-fallback-label")) {
        const label = document.createElement("span");
        label.className = "image-fallback-label";
        label.textContent = "OAFLIX · ORIGINAL WORLDS";
        host.appendChild(label);
      }
    }
  };
  img.addEventListener("error", markFailed, { once: true });
  if (img.complete && img.naturalWidth === 0) markFailed();
});


const cards = [...document.querySelectorAll(".movie-card")];
const details = {
  "Beyond the Stars": {genre:"Science Fiction", description:"A cinematic glimpse into a distant future, where brave explorers search for the edge of the known universe.", image:"assets/brand/01_astronaut.jpg"},
  "Kingdom of Ash": {genre:"Fantasy", description:"A majestic world of ancient legends, untold power and guardians who protect more than a kingdom.", image:"assets/brand/02_lion.jpg"},
  "Little Big Worlds": {genre:"Animation", description:"A colourful invitation into imaginative worlds filled with wonder, friendship and possibility.", image:"assets/brand/03_girl.jpg"},
  "The Last Guardian": {genre:"Adventure", description:"A lone protector faces a changing world in this glimpse of an epic adventure.", image:"assets/brand/04_warrior.jpg"},
  "Neon Horizon": {genre:"Thriller", description:"A futuristic city hides secrets beneath its bright skyline. One discovery could change everything.", image:"assets/brand/05_futuristic_city.jpg"},
  "The Shadow Signal": {genre:"Science Fiction", description:"A mysterious presence emerges from the shadows in a world where nothing is quite as it seems.", image:"assets/brand/06_hooded_figure.jpg"}
};

// Search and genre filters work together and keep the artwork-only cards compact.
const searchInput = document.querySelector("#movie-search");
const filterButtons = [...document.querySelectorAll(".filter-chip")];
const resultCount = document.querySelector("#result-count");
const emptyResults = document.querySelector("#empty-results");
let activeFilter = "all";

function applyDiscoveryFilters() {
  const query = (searchInput?.value || "").trim().toLocaleLowerCase();
  let visible = 0;
  cards.forEach(card => {
    const title = (card.dataset.title || "").toLocaleLowerCase();
    const genre = (card.dataset.genre || "").toLocaleLowerCase();
    const matchesFilter = activeFilter === "all" || genre === activeFilter;
    const matchesQuery = !query || title.includes(query) || genre.includes(query);
    const show = matchesFilter && matchesQuery;
    card.hidden = !show;
    if (show) visible++;
  });
  if (resultCount) resultCount.textContent = query || activeFilter !== "all"
    ? `Showing ${visible} of ${cards.length} artwork previews`
    : `Showing all ${cards.length} artwork previews`;
  if (emptyResults) emptyResults.hidden = visible !== 0;
}

function chooseFilter(filter, scrollToGallery = false) {
  activeFilter = filter;
  filterButtons.forEach(button => {
    const selected = button.dataset.filter === filter;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  applyDiscoveryFilters();
  if (scrollToGallery) document.querySelector("#movies")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

filterButtons.forEach(button => button.addEventListener("click", () => chooseFilter(button.dataset.filter)));
searchInput?.addEventListener("input", applyDiscoveryFilters);

document.querySelectorAll(".genre-feature[data-filter-values]").forEach(tile => {
  const activate = () => {
    const values = tile.dataset.filterValues.split("|");
    chooseFilter(values[0], true);
    if (values.length > 1) {
      // For combined genre tiles, show all matching genres through the search field's
      // genre text while keeping the filter controls in a clear, predictable state.
      activeFilter = "all";
      cards.forEach(card => {
        const genre = (card.dataset.genre || "").toLocaleLowerCase();
        card.hidden = !values.includes(genre);
      });
      const visible = cards.filter(card => !card.hidden).length;
      if (resultCount) resultCount.textContent = `Showing ${visible} matching artwork previews`;
      if (emptyResults) emptyResults.hidden = visible !== 0;
      filterButtons.forEach(button => {
        const selected = button.dataset.filter === "all";
        button.classList.toggle("active", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    }
  };
  tile.addEventListener("click", activate);
  tile.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      activate();
    }
  });
});
applyDiscoveryFilters();

const dialog = document.querySelector("#movie-dialog");
function openDetails(card) {
  const title = card.dataset.title;
  const item = details[title];
  if (!item || !dialog) return;
  document.querySelector("#dialog-title").textContent = title;
  document.querySelector("#dialog-type").textContent = "FEATURED OAFLIX ARTWORK";
  document.querySelector("#dialog-meta").textContent = item.genre + "  ·  Preview artwork";
  document.querySelector("#dialog-description").textContent = item.description + " This image is a visual preview; the film itself has not yet been released on OAFLIX.";
  const art = document.querySelector("#dialog-art");
  art.style.backgroundImage = 'linear-gradient(0deg,#10111d,transparent 75%),url("' + item.image + '")';
  art.style.backgroundSize = "cover";
  art.style.backgroundPosition = "center";
  dialog.showModal();
}
cards.forEach(card => {
  card.addEventListener("click", () => openDetails(card));
  card.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openDetails(card);
    }
  });
});
document.querySelector("#dialog-close")?.addEventListener("click", () => dialog.close());
dialog?.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});

// Keep only one FAQ answer expanded at a time for a tidy mobile experience.
const faqItems = [...document.querySelectorAll(".faq-item")];
faqItems.forEach(item => item.addEventListener("toggle", () => {
  if (item.open) faqItems.forEach(other => { if (other !== item) other.open = false; });
}));

// Respect reduced-motion preferences for a comfortable experience.
if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.documentElement.classList.add("reduce-motion");
}
