import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { isInstalledViewer, viewerRoute, launchViewer } from "../viewer-entry.mjs";
const phone = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", maxTouchPoints: 5 };
const ipad = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", platform: "MacIntel", maxTouchPoints: 5 };
const android = { userAgent: "Mozilla/5.0 (Linux; Android 14)" };
const desktop = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)", maxTouchPoints: 0 };
const normal = () => ({ matches: false });
const standalone = () => ({ matches: true });
const protectedPages = ["auth","dashboard","member-discover","member-top10","member-new-releases","member-coming-soon","member-reminders"];
test("only installed iPhone and iPad enter Viewer; standalone Android and desktop cannot", () => {
  assert.equal(isInstalledViewer({...phone, standalone:true},normal),true);
  assert.equal(isInstalledViewer(ipad,standalone),true);
  assert.equal(isInstalledViewer(phone,normal),false);
  assert.equal(isInstalledViewer(ipad,normal),false);
  assert.equal(isInstalledViewer(android,standalone),false);
  assert.equal(isInstalledViewer(desktop,standalone),false);
  for (const page of protectedPages) {
    assert.deepEqual(viewerRoute("/"+page+".html",phone,normal),{redirect:"/download.html#iphone"});
    assert.deepEqual(viewerRoute("/"+page,android,normal),{redirect:"/download.html?platform=android"});
    assert.deepEqual(viewerRoute("/"+page+".html",desktop,normal),{redirect:"/download.html"});
    assert.deepEqual(viewerRoute("/"+page+".html",ipad,standalone),{load:page==="auth"?"auth":"member"});
  }
});
test("old Home Screen icons and public install pages launch the same dashboard only in installed mode", () => {
  for (const page of ["/","/index.html","/download.html","/download"]) {
    assert.deepEqual(viewerRoute(page,phone,standalone),{redirect:"/dashboard.html"});
    assert.deepEqual(viewerRoute(page,phone,normal),{});
  }
});
test("blocked browsers never load Supabase auth/profile/catalogue modules", async () => {
  for (const path of protectedPages) {
    const calls=[];
    await launchViewer({location:{pathname:"/"+path+".html",replace:x=>calls.push(x)},navigator:phone,matchMedia:normal,document:{},loadModule:x=>{throw Error("Unexpected module: "+x);}});
    assert.deepEqual(calls,["/download.html#iphone"]);
  }
});
test("installed app loads the existing authentication and viewer interface", async () => {
  const modules=[];
  const doc={documentElement:{classList:{add(x){assert.equal(x,"oaflix-app-ready");}}}};
  for (const path of ["/auth.html","/dashboard.html"]) {
    await launchViewer({location:{pathname:path,replace(){throw Error("Unexpected redirect");}},navigator:phone,matchMedia:standalone,document:doc,loadModule:x=>modules.push(x)});
  }
  assert.deepEqual(modules,["./auth.js?v=20261219-native-auth","./profile.js?v=approved-glossy-o","./dashboard.js?v=20261219-lettering"]);
});
test("protected pages use installed-mode bootstrap and public links do not open login", () => {
  const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
  for (const page of protectedPages) {
    const source=read(page+".html");
    assert.match(source,/src="\/viewer-entry\.mjs\?v=/);
    assert.doesNotMatch(source,/src="(?:auth|profile|dashboard)\.js/);
  }
  const index=read("index.html"),download=read("download.html");
  assert.doesNotMatch(index,/href="(?:auth|dashboard)\.html/);
  assert.doesNotMatch(download,/href="(?:auth|dashboard)\.html/);
  assert.match(download,/<button class="download-btn" id="android-download" type="button" disabled aria-describedby="android-version">Coming Soon on Google Play<\/button>/);
  assert.doesNotMatch(download,/\.apk\b|github\.com\/.*\/releases|api\.github\.com|play\.google\.com|release-page|download="[^"]*"/i);
  assert.match(download,/Install on Android when available/);
  assert.match(index,/coming soon exclusively to Google Play/);
  assert.match(download,/Add to Home Screen/);
  assert.equal(JSON.parse(read("manifest.webmanifest")).start_url,"/dashboard.html");
});

test("installed login uses the SwiftUI-inspired screen, not public website styles", () => {
  const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
  const source=read("auth.html"),css=read("auth-native.css");
  assert.match(source,/class="native-auth"/);
  assert.match(source,/src="\/assets\/brand\/ios-viewer-brand\.png\?v=approved-glossy-o"/);
  assert.match(source,/class="native-auth-wordmark">OAFLIX/);
  assert.match(source,/viewport-fit=cover/);
  assert.match(source,/id="toggle-password" aria-label="Show password"/);
  assert.match(source,/id="auth-submit" type="submit" disabled/);
  assert.doesNotMatch(source,/auth-art-panel|auth-topbar|auth-animation\.css|href="styles\.css/);
  for (const value of ["#080808","#181818","#e50914","font-size: 40px","font-size: 34px","border-radius: 10px","env(safe-area-inset-top"]) assert.ok(css.includes(value),value);
  assert.ok(readFileSync(new URL("../assets/brand/ios-viewer-brand.png",import.meta.url)).length>1000);
});




test("Viewer screens consistently reference the approved glossy red O and keep launcher separate", () => {
 const read=f=>readFileSync(new URL("../"+f,import.meta.url),"utf8");
 for (const name of ["auth","dashboard","member-discover","member-top10","member-new-releases","member-coming-soon","member-reminders","index","download","films","privacy","terms","team"]) {
   const source=read(name+".html"); assert.match(source,/\/assets\/brand\/ios-viewer-brand\.png\?v=approved-glossy-o/);
   assert.doesNotMatch(source,/assets\/brand\/(?:oaflix-red-o\.jpg|oaflix-logo\.png)/);
 }
 assert.match(read("download.html"),/class="app-mark"><img src="\/assets\/install\/launcher-android-180\.png"/);
 assert.match(read("profile.js"),/\/assets\/brand\/ios-viewer-brand\.png\?v=approved-glossy-o/);
});


test("website exposes no direct native APK or Viewer release fallback while Play approval is pending", () => {
  const root=new URL("../",import.meta.url);
  for (const file of readdirSync(root).filter(f=>/\.(?:html|js|mjs)$/.test(f)||f==="_redirects")) {
    const source=readFileSync(new URL(file,root),"utf8");
    assert.doesNotMatch(source,/\.apk\b|apkUrl|oaflix-android\/releases|api\.github\.com\/repos\/trademonarchcodes\/oaflix-android/i,file);
  }
});
