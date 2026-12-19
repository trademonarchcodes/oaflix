import { supabase } from "./supabase-client.js";

const form = document.querySelector("#auth-form");
const email = document.querySelector("#auth-email");
const password = document.querySelector("#auth-password");
const submit = document.querySelector("#auth-submit");
const feedback = document.querySelector("#auth-feedback");
const verifyPanel = document.querySelector("#email-verify-panel");
const resendButton = document.querySelector("#resend-verification");
const verifyStatus = document.querySelector("#verify-status");
const consentCheckbox = document.querySelector("#terms-consent");
const isSignIn = new URLSearchParams(location.search).get("mode") === "signin";
// Android visitors use the official app; keep the existing iPhone/iPad web sign-in flow.
if (isSignIn && /Android/i.test(navigator.userAgent)) {
  location.replace("download.html?platform=android");
}
let verificationEmail = "";
let busy = false;

function showMessage(message, type = "success") {
  feedback.hidden = false;
  feedback.textContent = message;
  feedback.dataset.state = type;
}
function setBusy(value) {
  busy = value;
  submit.disabled = value;
  submit.setAttribute("aria-busy", String(value));
  submit.innerHTML = value ? (isSignIn ? "Signing in…" : "Creating your account…") : (isSignIn ? "Sign in <span>↗</span>" : "Create free account <span>↗</span>");
}
function showVerification(address) {
  verificationEmail = address;
  document.querySelector("#verify-email-address").textContent = address;
  verifyStatus.textContent = "";
  form.hidden = true;
  document.querySelector(".auth-card-logo").hidden = true;
  document.querySelector(".auth-card > .section-kicker").hidden = true;
  document.querySelector("#auth-heading").hidden = true;
  document.querySelector("#auth-subheading").hidden = true;
  verifyPanel.hidden = false;
}
resendButton.addEventListener("click", async () => {
  if (busy) return;
  resendButton.disabled = true;
  resendButton.textContent = "Sending…";
  verifyStatus.textContent = "";
  const { error } = await supabase.auth.resend({ type: "signup", email: verificationEmail, options: { emailRedirectTo: new URL("download.html?welcome=1", location.href).toString() } });
  resendButton.disabled = false;
  resendButton.innerHTML = "Resend verification email <span>↗</span>";
  verifyStatus.textContent = error ? error.message : "A fresh verification link has been sent. Check your inbox and Spam folder.";
  verifyStatus.dataset.state = error ? "error" : "success";
});
document.querySelector("#verify-change-email").addEventListener("click", () => {
  verifyPanel.hidden = true;
  form.hidden = false;
  document.querySelector(".auth-card-logo").hidden = false;
  document.querySelector(".auth-card > .section-kicker").hidden = false;
  document.querySelector("#auth-heading").hidden = false;
  document.querySelector("#auth-subheading").hidden = false;
  form.reset();
});
document.querySelector("#toggle-password").addEventListener("click", event => {
  const reveal = password.type === "password";
  password.type = reveal ? "text" : "password";
  event.currentTarget.textContent = reveal ? "Hide" : "Show";
});
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (busy || !form.reportValidity()) return;
  const address = email.value.trim();
  const secret = password.value;
  if (!isSignIn && secret.length < 8) {
    showMessage("Please use a password with at least 8 characters.", "error");
    return;
  }
  if (!isSignIn && !consentCheckbox.checked) {
    showMessage("Please agree to the Terms & Conditions and Privacy Policy to continue.", "error");
    return;
  }
  setBusy(true);
  try {
    if (isSignIn) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: address, password: secret });
      if (error) throw error;
      if (!data.session || !data.user) throw new Error("Sign-in could not finish. Please try again.");
      location.replace("dashboard.html");
      return;
    }
    const downloadUrl = new URL("download.html?welcome=1", location.href).toString();
    const { data, error } = await supabase.auth.signUp({
      email: address,
      password: secret,
      options: { emailRedirectTo: downloadUrl, data: {} }
    });
    if (error) throw error;
    if (data.session) location.replace("dashboard.html");
    else showVerification(address);
    return;
  } catch (error) {
    showMessage(error.message || (isSignIn ? "Sign-in failed. Please try again." : "We couldn't create your account. Please try again."), "error");
  } finally {
    setBusy(false);
  }
});
if (isSignIn) {
  document.title = "Sign in — OAFLIX";
  document.querySelector("#auth-heading").textContent = "Welcome back.";
  document.querySelector("#auth-subheading").textContent = "Sign in with your OAFLIX Viewer account.";
  document.querySelector('label[for="auth-password"]').textContent = "Password";
  password.autocomplete = "current-password";
  password.placeholder = "Your password";
  password.removeAttribute("minlength");
  document.querySelector("#consent-row").hidden = true;
  consentCheckbox.required = false;
  document.querySelector("#auth-switch").innerHTML = 'New to OAFLIX? <a href="auth.html?mode=signup">Create a free account</a>';
  setBusy(false);
}

