import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import * as access from "../viewer-access.mjs";
const root=new URL("../",import.meta.url);
const read=path=>readFileSync(new URL(path,root),"utf8");
class Element {
  constructor(){this.dataset={};this.style={};this.value="";this.hidden=false;this.open=false;this.paused=true;this.listeners={};this.children=[];this.options=[];this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),toggle(){}};}
  querySelector(){return new Element();}
  querySelectorAll(){return [];}
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
  dispatch(name){for(const handler of this.listeners[name]||[])handler({target:this});}
  showModal(){this.open=true;}
  close(){this.open=false;this.dispatch("close");}
  pause(){this.paused=true;}
  play(){this.paused=false;this.dispatch("play");return Promise.resolve();}
  load(){} removeAttribute(name){delete this[name];} setAttribute(name,value){this[name]=value;} getAttribute(name){return this[name]??null;}
  appendChild(child){this.children.push(child);} add(option){this.options.push(option);} scrollIntoView(){} remove(){} focus(){}
}
const base={is_published:true,moderation_status:"approved",archived_at:null,release_date:"2020-01-01T00:00:00Z",content_type:"movie",video_path:"media",title:"Fixture",genres:[]};
const catalogue=[
 {...base,id:"released",video_path:"released-media"},
 {...base,id:"future",release_date:"2099-01-01T00:00:00Z",video_path:"future-media"},
 {...base,id:"parent",content_type:"series",release_date:"2099-01-01T00:00:00Z",video_path:null},
 {...base,id:"episode",content_type:"episode",parent_content_id:"parent",video_path:"episode-media"},
 {...base,id:"denied",video_path:"denied-media"},
 {...base,id:"draft",is_published:false,video_path:"draft-media"},
];
function fixture({signedIn=true,native=false,reducedMotion=false,holdReveal=false}={}){
 const html=read("dashboard.html"),nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>[match[1],new Element()]));
 const calls={rpc:[],signed:[],queries:[],redirects:[],timers:[]};
 const user={id:"fixture-user",email:"viewer@example.invalid"};
 class Query{
  constructor(table){this.table=table;this.filters=[];calls.queries.push(table);}
  select(){return this;} order(){return this;} eq(k,v){this.filters.push([k,v]);return this;} is(k,v){this.filters.push([k,v]);return this;} maybeSingle(){this.single=true;return this;}
  then(resolve,reject){let data=this.table==="movies"?catalogue.filter(item=>this.filters.every(([k,v])=>item[k]===v)):[];
   return Promise.resolve({data:this.single?null:data,error:null}).then(resolve,reject);}
 }
 const supabase={auth:{async getSession(){return {data:{session:signedIn?{user}:null},error:null};},async getUser(){return {data:{user:signedIn?user:null},error:null};},onAuthStateChange(callback){if(native)callback("INITIAL_SESSION",signedIn?{user}:null);}},
  from:table=>new Query(table),
  async rpc(name,{p_movie_id}){calls.rpc.push(p_movie_id);return {data:p_movie_id!=="denied",error:null};},
  storage:{from(){return {async createSignedUrls(paths){calls.signed.push(...paths);return {data:paths.map(path=>({path,signedUrl:"https://fixture.invalid/"+path})),error:null};}};}}
 };
 const document={querySelector(selector){return nodes.get(selector.replace(/^#/,""))||null;},querySelectorAll(){return [];},body:{dataset:{memberPage:"home",viewerShell:native?"native":undefined}},createElement(){return new Element();}};
 let playerOptions=null,finishReveal=null;
 const window={matchMedia:()=>({matches:reducedMotion}),scrollTo(){},addEventListener(){},oaflixPlayer:{reset(){playerOptions=null;},setTitle(){},setMediaOptions(options){playerOptions=options;return options.qualities[0];}}};
 const context={...access,window,document,supabase,navigator:{userAgent:"iPhone",standalone:true},location:{replace:path=>calls.redirects.push(path)},localStorage:{getItem(){return null;},setItem(){}},initOaflixPlayer(){},console,setTimeout(fn,ms){calls.timers.push(ms);if(holdReveal&&ms>3000)finishReveal=fn;else fn();},setInterval(){},clearTimeout(){},alert(){}};
 const source=read("dashboard.js").replace(/^import .*;\s*$/gm,"");
 return {context,nodes,calls,finishReveal:()=>finishReveal?.(),getPlayerOptions:()=>playerOptions,run:()=>vm.runInNewContext("(async()=>{"+source+"\nreturn {openMovie,allMovies,clearPlayback,selectTab,renderSearch,renderNative};})()",context)};
}
test("all six catalogue pages have every player ID and no duplicate IDs",()=>{
 const files=["dashboard.html","member-discover.html","member-top10.html","member-new-releases.html","member-coming-soon.html","member-reminders.html"];
 const playerSource=read("player-controls.js");
 const required=[...new Set([...playerSource.matchAll(/\$\("([^"]+)"\)/g)].map(x=>x[1]))];
 for(const file of files){
  const ids=[...read(file).matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);
  assert.equal(new Set(ids).size,ids.length,file);
  for(const id of required)assert.ok(ids.includes(id),file+" missing "+id);
 }
});
test("signed-out viewer redirects before catalogue or signing requests",async()=>{
 const f=fixture({signedIn:false});await f.run();assert.deepEqual(f.calls.redirects,["auth.html?mode=signin"]);assert.deepEqual(f.calls.queries,[]);assert.deepEqual(f.calls.signed,[]);
});
test("browser requests only released media and honours server denial",async()=>{
 const f=fixture();const viewer=await f.run();
 assert.equal(viewer.allMovies.some(item=>item.id==="draft"),false);
 await viewer.openMovie("future");await viewer.openMovie("episode");await viewer.openMovie("denied");
 assert.deepEqual(f.calls.rpc,["denied"]);assert.deepEqual(f.calls.signed,[]);
 await viewer.openMovie("released");
 assert.deepEqual(f.calls.rpc,["denied","released"]);assert.deepEqual(f.calls.signed,["released-media"]);
 assert.equal(f.getPlayerOptions().downloadable,false);
 assert.equal(f.getPlayerOptions().onDownload,undefined);
 assert.equal(f.nodes.get("dialog-player").src,"https://fixture.invalid/released-media");
 f.nodes.get("dialog-player").paused=false;
 f.nodes.get("movie-dialog").close();
 assert.equal(f.nodes.get("dialog-player").paused,true);
 assert.equal(f.nodes.get("dialog-player").getAttribute("src"),null);
});

test("web auth uses the existing sign-in method without changing signup verification destination",async()=>{
 const html=read("auth.html"),nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>[match[1],new Element()]));
 const form=nodes.get("auth-form");form.reportValidity=()=>true;form.reset=()=>{};
 nodes.get("auth-email").value="viewer@example.invalid";nodes.get("auth-password").value="fixture";
 const redirects=[],calls=[];
 const document={querySelector(selector){if(selector.startsWith("#"))return nodes.get(selector.slice(1));return new Element();}};
 const context={document,navigator:{userAgent:"iPhone",standalone:true},location:{search:"?mode=signin",href:"https://fixture.invalid/auth.html?mode=signin",replace:path=>redirects.push(path)},URL,URLSearchParams,
  supabase:{auth:{async signInWithPassword(value){calls.push(value);return {data:{session:{},user:{}},error:null};},async signUp(){throw Error("Signup must not run in sign-in mode");}}}};
 const source=read("auth.js").replace(/^import .*;\s*$/gm,"");
 vm.runInNewContext(source,context);
 assert.equal(nodes.get("auth-heading").textContent,"Welcome back");
 assert.equal(nodes.get("auth-subheading").textContent,"Sign in with your existing OAFLIX account.");
 const toggle = nodes.get("toggle-password");
 nodes.get("auth-password").type="password";toggle.listeners.click[0]({currentTarget:toggle});
 assert.equal(nodes.get("auth-password").type,"text");assert.equal(toggle.getAttribute("aria-label"),"Hide password");
 toggle.listeners.click[0]({currentTarget:toggle});assert.equal(nodes.get("auth-password").type,"password");assert.equal(toggle.getAttribute("aria-pressed"),"false");
 assert.equal(nodes.get("terms-consent").required,false);
 await form.listeners.submit[0]({preventDefault(){}});
 assert.equal(calls.length,1);assert.equal(calls[0].email,"viewer@example.invalid");
 assert.deepEqual(redirects,["dashboard.html"]);
 assert.ok(source.includes('emailRedirectTo: downloadUrl'));
});

test("installed Viewer signup stays inside app while awaiting email verification",async()=>{
 const html=read("auth.html"),nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>[match[1],new Element()]));
 const form=nodes.get("auth-form");form.reportValidity=()=>true;
 nodes.get("auth-email").value="new-viewer@example.invalid";nodes.get("auth-password").value="fixture-password";
 nodes.get("terms-consent").checked=true;
 const redirects=[],calls=[];
 const domNodes=new Map();
 const document={querySelector(selector){if(selector.startsWith("#"))return nodes.get(selector.slice(1));if(!domNodes.has(selector))domNodes.set(selector,new Element());return domNodes.get(selector);}};
 const context={document,navigator:{userAgent:"iPhone",standalone:true},location:{search:"?mode=signup",href:"https://fixture.invalid/auth.html?mode=signup",replace:path=>redirects.push(path)},URL,URLSearchParams,
 supabase:{auth:{async signUp(value){calls.push(value);return {data:{session:null,user:{}},error:null};},async resend(value){calls.push(value);return {error:null};}}}};
 vm.runInNewContext(read("auth.js").replace(/^import .*;\s*$/gm,""),context);
 assert.equal(nodes.get("auth-heading").textContent,"Create your account");assert.equal(nodes.get("terms-consent").required,true);
 await form.listeners.submit[0]({preventDefault(){}});
 assert.equal(calls[0].options.emailRedirectTo,"https://fixture.invalid/download.html?welcome=1");
 assert.equal(form.hidden,true);assert.equal(nodes.get("email-verify-panel").hidden,false);
 assert.equal(nodes.get("verify-email-address").textContent,"new-viewer@example.invalid");
 assert.deepEqual(redirects,[]);
 await nodes.get("resend-verification").listeners.click[0]();
 assert.equal(calls[1].options.emailRedirectTo,calls[0].options.emailRedirectTo);
});


test("native shell loads real catalogue and switches app tabs without website navigation",async()=>{
 const f=fixture({native:true});const v=await f.run();
 assert.equal(f.nodes.get("viewer-tabs").hidden,false);
 assert.equal(f.nodes.get("featured-film").hidden,false);
 assert.match(f.nodes.get("hero-title").textContent,/Fixture/);
 assert.match(f.nodes.get("viewer-rails").innerHTML,/Movies/);
 assert.equal(f.nodes.get("discover").hidden,true);
 v.selectTab("discover");assert.equal(f.nodes.get("discover").hidden,false);assert.equal(f.nodes.get("featured-film").hidden,true);
 v.selectTab("favorites");assert.equal(f.nodes.get("favorites-panel").hidden,false);
 v.selectTab("profile");assert.equal(f.nodes.get("profile-panel").hidden,false);
 assert.ok(f.calls.queries.includes("watch_progress"));assert.ok(f.calls.queries.includes("viewer_notifications"));
 await v.openMovie("released");assert.deepEqual(f.calls.rpc,["released"]);
});


test("installed cold launch waits for the original lettering before redirecting to sign-in",async()=>{
 const f=fixture({native:true,signedIn:false,holdReveal:true});
 const running=f.run();
 await Promise.resolve();
 assert.ok(f.calls.timers.some(ms=>ms>3000&&ms<=3500));
 assert.deepEqual(f.calls.redirects,[]);
 f.finishReveal();await running;
 assert.deepEqual(f.calls.redirects,["auth.html?mode=signin"]);
 assert.deepEqual(f.calls.queries,[]);
});
test("reduced-motion launch does not wait for the lettering",async()=>{
 const f=fixture({native:true,signedIn:false,reducedMotion:true,holdReveal:true});
 await f.run();assert.deepEqual(f.calls.redirects,["auth.html?mode=signin"]);assert.ok(!f.calls.timers.some(ms=>ms>3000));
});
test("native dashboard loader is the six-letter Android reveal, not the website spinner",()=>{
 const html=read("dashboard.html"),css=read("viewer-native.css");
 const loader=html.match(/<div class="dashboard-loader viewer-letter-reveal"[\s\S]*?<\/p><\/div>/)?.[0];
 assert.ok(loader);
 assert.deepEqual([...loader.matchAll(/<span>([A-Z])<\/span>/g)].map(m=>m[1]),[..."OAFLIX"]);
 assert.doesNotMatch(loader,/loader-spinner|Preparing your cinema/);
 for(let i=0;i<6;i++)assert.ok(css.includes("animation-delay: "+(i*115)+"ms"));
 assert.match(css,/background: #000/);assert.match(css,/prefers-reduced-motion: reduce/);
});

test("authenticated dashboard keeps the completed OAFLIX wordmark visible until the reveal ends",async()=>{
 const f=fixture({native:true,holdReveal:true});
 const running=f.run();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(f.nodes.get("dashboard-loader").classes.has("is-hidden"),false);
 assert.ok(f.calls.queries.includes("movies"));
 f.finishReveal();await running;
 assert.equal(f.nodes.get("dashboard-loader").classes.has("is-hidden"),true);
 assert.equal(f.nodes.get("viewer-tabs").hidden,false);
});
