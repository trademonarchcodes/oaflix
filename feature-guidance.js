(()=>{"use strict";if(document.body.dataset.viewerShell!=="native")return;
const $=s=>document.querySelector(s);
const el=(tag,cls,txt)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(txt)node.textContent=txt;return node;};
const button=(text,fn,cls)=>{const b=el("button",cls,text);b.type="button";b.addEventListener("click",fn);return b;};
const sessionSeen=new Set();function seen(key){if(sessionSeen.has(key))return true;try{return localStorage.getItem("oaflix.guide."+key)==="1";}catch{return false;}}
function mark(key){sessionSeen.add(key);try{localStorage.setItem("oaflix.guide."+key,"1");}catch{}}
const features=new Map();
function guide({key,title,tip,target,mount,event,check,initial=true}){
 const control=$(target),anchor=$(mount);if(!control||!anchor)return;
 const box=el("section","oa-guide"),head=el("div","oa-guide-header"),body=el("div","oa-guide-body"),status=el("p","oa-guide-status");status.setAttribute("role","status");
 const heading=el("strong",null,title);let active=false;let open=false;
 function toggle(value){open=value;body.hidden=!value;help.textContent=value?"Hide help":"Help";help.setAttribute("aria-expanded",String(value));}
 function stop(){active=false;control.classList.remove("oa-guide-active");practice.textContent="Try it";}
 const help=button("Help",()=>{toggle(!open);if(!open)stop();});
 const practice=button("Try it",()=>{if(active){stop();status.textContent="";return;}active=true;practice.textContent="Stop";control.classList.add("oa-guide-active");status.textContent="Try the highlighted control to complete this practice.";control.focus({preventScroll:true});},"oa-guide-try");
 function done(e){if(active&&check(e,control)){stop();status.textContent="Nice! You used "+title+".";}}
 head.append(heading,help);body.append(el("p",null,tip),practice,status);box.append(head,body);anchor.insertAdjacentElement("afterend",box);
 toggle(false);document.addEventListener(event,done);if(initial){const section=control.closest("section");const firstDisplay=()=>{if(!section?.hidden&&!control.closest("[hidden]")&&!seen(key)){toggle(true);mark(key);}};const observer=new MutationObserver(firstDisplay);observer.observe(document.querySelector("main"),{attributes:true,subtree:true,attributeFilter:["hidden"]});firstDisplay();}
 features.set(key,{show(){toggle(true);},stop,box});
}
guide({key:"search",title:"Search titles",tip:"Type a title, genre or producer to see matches from the OAFLIX catalogue.",target:"#catalog-search",mount:".global-search",event:"input",check:(e,c)=>e.target===c&&c.value.trim().length>0});
guide({key:"genre",title:"Filter by genre",tip:"Choose a genre to narrow the catalogue. Select All genres to reset.",target:"#genre-filter",mount:".genre-filter",event:"change",check:(e,c)=>e.target===c});
guide({key:"my-list",title:"My List",tip:"Tap Like to save a title to My List. Tap it again to remove it.",target:"#dialog-like",mount:".dialog-actions",event:"oaflix:like-saved",check:()=>$("#movie-dialog")?.open,initial:false});
guide({key:"reminder",title:"Release reminders",tip:"Set a reminder on an upcoming title. Manage your saved reminders in Profile.",target:"#dialog-remind",mount:".dialog-actions",event:"oaflix:reminder-saved",check:()=>$("#movie-dialog")?.open,initial:false});
const dialog=$("#movie-dialog");if(dialog){
 // The detail tips should appear on first actual use, not during app loading.
 const updateDetail=()=>{const reminder=features.get("reminder");if(reminder&&reminder.box.hidden!==!!$("#dialog-remind")?.hidden)reminder.box.hidden=!!$("#dialog-remind")?.hidden;if(dialog.open){if(!seen("detail")){features.get("my-list")?.show();mark("detail");}if(!$("#dialog-remind")?.hidden&&!seen("reminder")){features.get("reminder")?.show();mark("reminder");}}else{features.get("my-list")?.stop();features.get("reminder")?.stop();}};const observer=new MutationObserver(updateDetail);observer.observe(dialog,{attributes:true,attributeFilter:["open"]});const reminderControl=$("#dialog-remind");if(reminderControl)observer.observe(reminderControl,{attributes:true,attributeFilter:["hidden"]});updateDetail();
}
const help=$("#viewer-feature-help");if(help){
 const panel=el("section","oa-help-panel");panel.hidden=true;panel.append(el("h3",null,"Feature Help Centre"));help.insertAdjacentElement("afterend",panel);
 help.setAttribute("aria-expanded","false");help.addEventListener("click",()=>{panel.hidden=!panel.hidden;help.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)panel.scrollIntoView({block:"nearest"});});
 const topics=[
 ["Discover & categories","Search by title or producer, choose a genre, or select a content type. Open any title to see its details.","discover","search"],
 ["Top 10 & featured","Home shows featured content and global Top 10 rankings. New releases and upcoming titles have their own sections.","home"],
 ["My List","Like a title from its detail page. Your saved titles appear in My List.","favorites"],
 ["Playback & subtitles","Open a released title and tap Play. Use the player controls to seek, choose subtitles when available, and move between episodes. Continue Watching on Home resumes your saved progress.","home"],
 ["Reminders & notifications","Set a reminder on upcoming titles. View reminders, notifications and notification preferences inside Profile.","profile"],
 ["Profile & account","Edit your profile and password in Profile. Privacy Policy, Terms, and support are also available there.","profile"]];
 for(const [title,copy,tab,key] of topics){const d=el("details"),s=el("summary",null,title);d.append(s,el("p",null,copy),button("Open feature",()=>{document.querySelector('[data-tab="'+tab+'"]')?.click();if(key)features.get(key)?.show();}));panel.append(d);}
}
})();