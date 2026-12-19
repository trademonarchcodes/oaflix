// Keep the public website separate from the installed iPhone/iPad Viewer.
// This is experience routing only. Supabase remains responsible for identity and access.
export function isAppleMobile(navigator) {
  const agent = navigator.userAgent || "";
  return !/Android/i.test(agent) && (/iPhone|iPad|iPod/i.test(agent) ||
    (/Macintosh|MacIntel/i.test(agent + " " + (navigator.platform || "")) && navigator.maxTouchPoints > 1));
}
export function isInstalledViewer(navigator, matchMedia) {
  return isAppleMobile(navigator) && (navigator.standalone === true ||
    Boolean(matchMedia?.("(display-mode: standalone)")?.matches));
}
export function viewerRoute(pathname, navigator, matchMedia) {
  const installed = isInstalledViewer(navigator, matchMedia);
  const page = pathname.split("/").pop().replace(/\.html$/, "");
  const auth = page === "auth";
  const member = page === "dashboard" || /^member-(discover|top10|new-releases|coming-soon|reminders)$/.test(page);
  if (auth || member) {
    if (!installed) return { redirect: /Android/i.test(navigator.userAgent || "") ? "/download.html?platform=android" : isAppleMobile(navigator) ? "/download.html#iphone" : "/download.html" };
    return { load: auth ? "auth" : "member" };
  }
  if (installed && ["", "index", "download"].includes(page)) return { redirect: "/dashboard.html" };
  return {};
}
export async function launchViewer({ location, navigator, matchMedia, document, loadModule = path => import(path) }) {
  const route = viewerRoute(location.pathname, navigator, matchMedia);
  if (route.redirect) {
    location.replace(route.redirect);
    return;
  }
  if (route.load) {
    if (route.load === "member" && document.body?.dataset.viewerShell === "native") {
      document.documentElement.dataset.viewerRevealStartedAt = String(Date.now());
    }
    document.documentElement.classList.add("oaflix-app-ready");
    if (route.load === "auth") await loadModule("./auth.js?v=20261219-native-auth");
    else await Promise.all([loadModule("./profile.js?v=20261219-native-app"), loadModule("./dashboard.js?v=20261219-lettering")]);
  }
}
if (typeof window !== "undefined" && typeof document !== "undefined") {
  await launchViewer({ location: window.location, navigator: window.navigator, matchMedia: window.matchMedia?.bind(window), document });
}


