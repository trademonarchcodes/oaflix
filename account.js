import { supabase } from "./supabase-client.js";

const nav = document.querySelector(".landing-actions");
if (nav) {
  const renderAccount = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user) { location.replace("dashboard.html"); return; }
    if (!session?.user) {
      nav.innerHTML = '<a class="signin" href="auth.html?mode=signin">Sign in</a><a class="signup" href="auth.html?mode=signup">Sign up</a>';
      return;
    }
    const label = session.user.email || "My account";
    nav.innerHTML = '<span class="signin account-email" title="' + label.replace(/["&<>]/g, "") + '">' + label.replace(/[&<>]/g, "") + '</span><button class="signup" id="account-signout" type="button">Sign out</button>';
    document.querySelector("#account-signout")?.addEventListener("click", async () => {
      const button = document.querySelector("#account-signout");
      button.disabled = true;
      const { error } = await supabase.auth.signOut();
      if (error) {
        button.disabled = false;
        button.textContent = "Try again";
      } else renderAccount();
    });
  };
  renderAccount();
  supabase.auth.onAuthStateChange(() => renderAccount());
}
