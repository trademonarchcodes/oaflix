const nav = document.querySelector(".landing-actions");
if (nav) {
  nav.innerHTML = '<a class="signin" href="auth.html?mode=signin">Sign in</a><a class="signup" href="auth.html?mode=signup">Create account</a><a class="signup" href="download.html">Download App</a>';
}

