import { supabase } from "./supabase-client.js";
import { primeOaflixAudio, cancelOaflixAudio, beginOaflixIntro } from "./cinematic-intro.js";

const form = document.querySelector("#auth-form");
const signInTab = document.querySelector("#signin-tab");
const signUpTab = document.querySelector("#signup-tab");
const heading = document.querySelector("#auth-heading");
const subheading = document.querySelector("#auth-subheading");
const submit = document.querySelector("#auth-submit");
const extra = document.querySelector("#auth-extra");
const password = document.querySelector("#auth-password");
const email = document.querySelector("#auth-email");
const emailLabel = document.querySelector("#auth-email-label");
const feedback = document.querySelector("#auth-feedback");
const authCard = document.querySelector(".auth-card");
const consentRow = document.querySelector("#consent-row");
const consentCheckbox = document.querySelector("#terms-consent");
const verifyPanel = document.querySelector("#email-verify-panel");
const authTabs = document.querySelector(".auth-tabs");
const resendButton = document.querySelector("#resend-verification");
const verifyStatus = document.querySelector("#verify-status");
let verificationEmail = "";
let mode = new URLSearchParams(location.search).get("mode") === "signup" ? "signup" : "signin";
let busy = false;
const publisherInvite = new URLSearchParams(location.search).get("publisher_invite") || "";\nlet inviteNotice;\nif (publisherInvite) { inviteNotice = document.createElement("p"); inviteNotice.className = "auth-subheading"; inviteNotice.textContent = "Publisher invitation detected. This link can only be used once and expires after 24 hours."; const consent = document.querySelector("#consent-row"); consent.parentNode.insertBefore(inviteNotice, consent); }

function showMessage(message, type = "success") {
  feedback.hidden = false;
  feedback.textContent = message;
  feedback.classList.add("is-visible");
  feedback.dataset.state = type;
}

function showVerification(address) {
  verificationEmail = address;
  document.querySelector("#verify-email-address").textContent = address;
  verifyStatus.textContent = "";
  form.hidden = true;
  authTabs.hidden = true;
  document.querySelector(".auth-card-logo").hidden = true;
  document.querySelector(".auth-card > .section-kicker").hidden = true;
  heading.hidden = true;
  subheading.hidden = true;
  verifyPanel.hidden = false;
}
resendButton.addEventListener("click", async () => {
  if (busy) return;
  resendButton.disabled = true;
  resendButton.textContent = "Sending…";
  verifyStatus.textContent = "";
  const { error } = await supabase.auth.resend({ type: "signup", email: verificationEmail });
  resendButton.disabled = false;
  resendButton.innerHTML = "Resend verification email <span>↗</span>";
  verifyStatus.textContent = error ? error.message : "A fresh verification link has been sent. Check your inbox and Spam folder.";
  verifyStatus.dataset.state = error ? "error" : "success";
});
document.querySelector("#verify-change-email").addEventListener("click", () => {
  verifyPanel.hidden = true;
  form.hidden = false;
  authTabs.hidden = false;
  document.querySelector(".auth-card-logo").hidden = false;
  document.querySelector(".auth-card > .section-kicker").hidden = false;
  heading.hidden = false;
  subheading.hidden = false;
  setMode("signin");
  email.value = verificationEmail;
});
function setMode(nextMode) {
  if (verifyPanel && !verifyPanel.hidden) {
    verifyPanel.hidden = true;
    form.hidden = false;
    authTabs.hidden = false;
    document.querySelector(".auth-card-logo").hidden = false;
    document.querySelector(".auth-card > .section-kicker").hidden = false;
    heading.hidden = false;
    subheading.hidden = false;
  }
  mode = nextMode;
  const signingUp = mode === "signup";
  const resetting = mode === "reset";
  signInTab.hidden = resetting;
  signUpTab.hidden = resetting;
  signInTab.classList.toggle("active", mode === "signin");
  signUpTab.classList.toggle("active", signingUp);
  signInTab.setAttribute("aria-selected", String(mode === "signin"));
  signUpTab.setAttribute("aria-selected", String(signingUp));
  heading.textContent = resetting ? "Choose a new password." : signingUp ? "Create your account." : "Welcome back.";
  subheading.textContent = resetting ? "Make it strong. Your next chapter starts here." : signingUp ? "Your next world is just around the corner." : "Sign in to continue your journey.";
  submit.innerHTML = resetting ? "Update password <span>↗</span>" : signingUp ? "Create free account <span>↗</span>" : "Sign in <span>↗</span>";
  password.autocomplete = signingUp || resetting ? "new-password" : "current-password";
  password.placeholder = resetting ? "Enter your new password (8+ characters)" : signingUp ? "Create a password (8+ characters)" : "Enter your password";
  extra.hidden = signingUp || resetting;
  email.disabled = resetting;
  email.required = !resetting;
  if (emailLabel) emailLabel.hidden = resetting;
  authCard.classList.toggle("is-signup", signingUp);
  consentRow.hidden = !signingUp;
  consentCheckbox.required = signingUp;
  feedback.hidden = true;
  feedback.classList.remove("is-visible");
}
signInTab.addEventListener("click", () => setMode("signin"));
signUpTab.addEventListener("click", () => setMode("signup"));

document.querySelector("#toggle-password").addEventListener("click", event => {
  const reveal = password.type === "password";
  password.type = reveal ? "text" : "password";
  event.currentTarget.textContent = reveal ? "Hide" : "Show";
});

document.querySelector("#forgot-password").addEventListener("click", async event => {
  event.preventDefault();
  const address = email.value.trim();
  if (!address) {
    email.focus();
    showMessage("Enter your email address first, then choose Forgot password.", "error");
    return;
  }
  setBusy(true);
  const redirectTo = new URL("auth.html?mode=signin", location.href).toString();
  const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo });
  setBusy(false);
  if (error) showMessage(error.message, "error");
  else showMessage("Password reset email sent. Open the link in your email to choose a new password.");
});

function setBusy(value) {
  busy = value;
  submit.disabled = value;
  submit.setAttribute("aria-busy", String(value));
  submit.innerHTML = value ? "Please wait…" : mode === "reset" ? "Update password <span>↗</span>" : mode === "signup" ? "Create free account <span>↗</span>" : "Sign in <span>↗</span>";
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (busy || !form.reportValidity()) return;
  const address = email.value.trim();
  const secret = password.value;
  if (secret.length < 8) {
    showMessage("Please use a password with at least 8 characters.", "error");
    return;
  }
  setBusy(true);
  if (mode === "signin" || mode === "signup") primeOaflixAudio();
  try {
    if (mode === "signup") {
      if (publisherInvite) { const { data: validInvite, error: inviteError } = await supabase.rpc("validate_publisher_invitation", { p_token: publisherInvite }); if (inviteError || validInvite !== true) throw new Error("This publisher invitation is invalid, expired, revoked, or already used. Ask an OAFLIX administrator for a new link."); }
      const redirectTo = new URL("auth.html?mode=signin", location.href).toString();
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password: secret,
        options: { emailRedirectTo: redirectTo, data: publisherInvite ? { publisher_invite: publisherInvite } : {} }
      });
      if (error) throw error;
      if (data.session) {
        const { data: createdRole } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id).maybeSingle();
        beginOaflixIntro(createdRole?.role === "publisher" ? "publisher.html" : "dashboard.html");
      } else {
        cancelOaflixAudio();
        form.reset();
        email.value = address;
        showVerification(address);
      }
    } else if (mode === "reset") {
      const { error } = await supabase.auth.updateUser({ password: secret });
      if (error) throw error;
      password.value = "";
      setMode("signin");
      showMessage("Your password has been updated. You can now sign in.");
    } else {
      const { data: signInData, error } = await supabase.auth.signInWithPassword({ email: address, password: secret });
      if (error) throw error;
      showMessage("Welcome back. Opening your OAFLIX workspace…");
      const { data: roleRecord, error: roleError } = await supabase
        .from("user_roles").select("role").eq("user_id", signInData.user.id).maybeSingle();
      if (roleError) throw new Error("We couldn't verify your account access. Please try again.");
      const destination = roleRecord?.role === "admin" ? "admin.html" : roleRecord?.role === "publisher" ? "publisher.html" : "dashboard.html";
      beginOaflixIntro(destination);
    }
  } catch (error) {
    cancelOaflixAudio();
    showMessage(error.message || "We couldn't complete that request. Please try again.", "error");
  } finally {
    setBusy(false);
  }
});

supabase.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") {
    setMode("reset");
    showMessage("Email verified. Set your new password below.");
  }
});

setMode(mode);\nif (publisherInvite) setMode("signup");

