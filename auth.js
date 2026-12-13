const form = document.querySelector("#auth-form");
const signInTab = document.querySelector("#signin-tab");
const signUpTab = document.querySelector("#signup-tab");
const heading = document.querySelector("#auth-heading");
const subheading = document.querySelector("#auth-subheading");
const submit = document.querySelector("#auth-submit");
const extra = document.querySelector("#auth-extra");
const password = document.querySelector("#auth-password");
const feedback = document.querySelector("#auth-feedback");
const authCard = document.querySelector(".auth-card");
let mode = new URLSearchParams(location.search).get("mode") === "signup" ? "signup" : "signin";

function setMode(nextMode) {
  mode = nextMode;
  const signingUp = mode === "signup";
  signInTab.classList.toggle("active", !signingUp);
  signUpTab.classList.toggle("active", signingUp);
  signInTab.setAttribute("aria-selected", String(!signingUp));
  signUpTab.setAttribute("aria-selected", String(signingUp));
  heading.textContent = signingUp ? "Create your account." : "Welcome back.";
  subheading.textContent = signingUp ? "Your next world is just around the corner." : "Sign in to continue your journey.";
  submit.innerHTML = signingUp ? "Create free account <span>↗</span>" : "Sign in <span>↗</span>";
  password.autocomplete = signingUp ? "new-password" : "current-password";
  password.placeholder = signingUp ? "Create a password (8+ characters)" : "Enter your password";
  extra.hidden = signingUp;
  authCard.classList.toggle("is-signup", signingUp);
  feedback.hidden = true;
}
signInTab.addEventListener("click", () => setMode("signin"));
signUpTab.addEventListener("click", () => setMode("signup"));
document.querySelector("#toggle-password").addEventListener("click", event => {
  const reveal = password.type === "password";
  password.type = reveal ? "text" : "password";
  event.currentTarget.textContent = reveal ? "Hide" : "Show";
});
document.querySelector("#forgot-password").addEventListener("click", event => {
  event.preventDefault();
  feedback.hidden = false;
  feedback.textContent = "Password reset is not available yet. Please check back soon.";
  feedback.classList.add("is-visible");
});
form.addEventListener("submit", event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  feedback.hidden = false;
  feedback.textContent = "Account access is not available just yet. You can still explore OAFLIX for free without signing in.";
  feedback.classList.add("is-visible");
});
setMode(mode);
