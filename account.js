// Public website account links lead to the app installation page.
const nav = document.querySelector(".landing-actions");
if (nav) {
  nav.querySelectorAll("a").forEach(link => { link.href = "download.html"; });
}
