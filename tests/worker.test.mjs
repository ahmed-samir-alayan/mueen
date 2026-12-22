import vm from "node:vm"; import fs from "node:fs"; import path from "node:path";
const dir = process.argv[2]; const label = process.argv[3] || dir;
const handlers = {}; const calls = []; const store = { sync:{}, local:{}, session:{} };
let rejectArea = null;
const area = name => ({ get: async keys => (keys == null ? {...store[name]} : Object.fromEntries([].concat(keys).filter(k=>k in store[name]).map(k=>[k,store[name][k]]))),
  set: async patch => { if (rejectArea === name) { rejectArea = null; throw Error("QUOTA_BYTES_PER_ITEM"); } Object.assign(store[name], JSON.parse(JSON.stringify(patch))); }, remove: async keys => { [].concat(keys).forEach(k=>delete store[name][k]); } });
const noop = { addListener(){} };
const chrome = {
  runtime: { id:"x", getURL:p=>"chrome-extension://x/"+p, onMessage:{addListener:f=>handlers.msg=f}, onStartup:noop, onInstalled:{addListener:f=>handlers.installed=f}, getContexts:async()=>[], sendMessage:async()=>({}) },
  storage: { sync:area("sync"), local:area("local"), session:area("session"), onChanged:noop },
  alarms: { getAll:async()=>[], create:async()=>{}, clear:async()=>{}, onAlarm:noop },
  action: { setBadgeText:async()=>{}, setBadgeBackgroundColor:async()=>{} },
  tabs: { query:async()=>[{id:7,url:"https://example.com/",active:true}], create:async o=>{calls.push(["create",o.url])}, sendMessage:async(id,m)=>{calls.push(["send",id,m.type,m.command]);return {}}, get:async()=>null, onActivated:noop, onUpdated:noop },
  notifications: { getPermissionLevel:async()=>"granted", create:async()=>{}, onClicked:noop },
  commands: { onCommand:{addListener:f=>handlers.command=f} }, offscreen:{}
};
const ctx = { console:{log(){},warn(){},error(){}}, chrome, crypto:globalThis.crypto, TextEncoder, TextDecoder, setTimeout, clearTimeout, URL, AbortSignal, Intl, Date, Promise, fetch: async()=>({ok:false}) };
ctx.globalThis = ctx; ctx.self = ctx; vm.createContext(ctx);
ctx.importScripts = (...files) => files.forEach(f => vm.runInContext(fs.readFileSync(path.join(dir,f),"utf8"), ctx, {filename:f}));
vm.runInContext(fs.readFileSync(path.join(dir,"worker.js"),"utf8"), ctx, {filename:"worker.js"});
const features = ctx.MueenFeatures; const routed = [];
const original = features.handle; features.handle = (A,io,message,areas) => { routed.push(message.type); return original(A,io,message,areas); };
const send = (message, sender) => new Promise(res => handlers.msg(message, sender, res));
const web = { id:"x", tab:{id:7,url:"https://example.com/"}, url:"https://example.com/" };
const own = { id:"x", url:"chrome-extension://x/popup/index.html" };
const tick = () => new Promise(r => setTimeout(r, 60));
let pass = 0, fail = 0; const check = (name, ok) => { (ok ? pass++ : fail++); console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}`); };
console.log(`\n== worker tests: ${label}`);
// 1) page messages
for (const type of ["MUEEN_REMINDER_BLOCKED","MUEEN_PRAYER_CUE_CLAIM","MUEEN_PRAYER_CUE_RELEASE","MUEEN_REMINDER_READ_CARD"]) {
  routed.length = 0; await send({type, id:"x", reason:"restricted"}, web);
  check(`tab can send ${type} (reaches the features handler)`, routed.includes(type));
}
routed.length = 0; await send({type:"MUEEN_SOMETHING_ELSE"}, web);
check("tab cannot send an arbitrary MUEEN_* message", !routed.length);
const patched = await send({type:"AZKAR_PATCH_SETTINGS", patch:{frequency:"first"}}, own);
check("extension page can patch settings", patched?.ok === true && store.sync.azkar_settings?.frequency === "first");
if (!handlers.command) { console.log("  (this build has no shortcut handler)"); }
// 2) install / update flow
if (handlers.installed) {
  calls.length = 0; handlers.installed({reason:"install"}); await tick();
  check("first install opens the welcome page", calls.some(c => c[0]==="create" && c[1].endsWith("welcome/index.html?first=1")));
  calls.length = 0; handlers.installed({reason:"update", previousVersion:"1.4.0"}); await tick();
  check("a second event does not repeat the welcome page", !calls.some(c => c[0]==="create"));
  delete store.local.mueen_welcome_seen; calls.length = 0; handlers.installed({reason:"update", previousVersion:"1.4.0"}); await tick();
  check("update from v1 opens the what's-new page once", calls.some(c => c[1]?.endsWith("welcome/index.html?update=1")));
  delete store.local.mueen_welcome_seen; calls.length = 0; handlers.installed({reason:"update", previousVersion:"2.0.0"}); await tick();
  check("update from 2.x does not open anything", !calls.some(c => c[0]==="create"));
}
// 3) shortcuts
if (handlers.command) {
  calls.length = 0; handlers.command("next-dhikr"); await tick();
  check("next-dhikr is sent to the active tab", calls.some(c => c[0]==="send" && c[1]===7 && c[2]==="MUEEN_COMMAND" && c[3]==="next"));
  calls.length = 0; handlers.command("hide-card"); await tick();
  check("hide-card is sent to the active tab", calls.some(c => c[0]==="send" && c[3]==="hide"));
  calls.length = 0; handlers.command("open-mushaf"); await tick();
  check("open-mushaf opens the reader", calls.some(c => c[0]==="create" && c[1].endsWith("mushaf/index.html")));
}
// v1.8.0 field names from the actual local upload archive; migration is tested with seeded values.
const old = {frequency:"pages",pagesEvery:7,enabled:true,lang:"en",prayerEnabled:true,prayerLat:30.04,prayerLng:31.23,prayerCity:"Cairo",prayerZone:"Africa/Cairo",prayerTimings:{Fajr:"05:12"}};
store.sync.azkar_settings = {...old}; store.sync.azkar_saved = [{id:"legacy-test",text:"Fixture saved record"}];
delete store.local.mueen_schema; delete store.local.mueen_welcome_seen; delete store.local.mueen_prayer_location;
store.local.azkar_pagecount=17; store.local.azkar_lastday=new Date().toDateString(); store.local.azkar_lastshown=Date.now()-1000;
handlers.installed({reason:"update",previousVersion:"1.8.0"}); await tick();
check("v1 page counter and last day copied to v2 without removing originals", store.local.azkar_page_count===17 && store.local.azkar_pagecount===17 && store.local.azkar_last_day===ctx.AZKAR.dateKey());
check("v1 saving and non-location settings preserved",store.sync.azkar_saved[0].id==="legacy-test" && store.sync.azkar_settings.pagesEvery===7 && store.sync.azkar_settings.lang==="en");
check("location copied to local and removed from sync",store.local.mueen_prayer_location.prayerLat===30.04 && !Object.hasOwn(store.sync.azkar_settings,"prayerLat") && !Object.hasOwn(store.sync.azkar_settings,"prayerTimings"));
const timings = await send({type:"AZKAR_FETCH_PRAYERS"},own);
check("prayer calculation still works after migration",timings?.ok===true && !!timings.timings.Fajr);
const beforeLocation=JSON.stringify(store.local.mueen_prayer_location), beforeSync=JSON.stringify(store.sync.azkar_settings);
rejectArea="sync"; const failure = await send({type:"AZKAR_PATCH_SETTINGS",patch:{prayerLat:40,prayerLng:20,frequency:"timer"}},own);
check("injected sync quota failure returns quota and rolls back local location",failure.reason==="quota" && JSON.stringify(store.local.mueen_prayer_location)===beforeLocation && JSON.stringify(store.sync.azkar_settings)===beforeSync);
const overflow = await send({type:"AZKAR_PATCH_SETTINGS",patch:{excludedSites:["a".repeat(10000)]}},own);
check("oversized settings are rejected before either store is changed",overflow.reason==="quota" && JSON.stringify(store.local.mueen_prayer_location)===beforeLocation && JSON.stringify(store.sync.azkar_settings)===beforeSync);
const success = await send({type:"AZKAR_PATCH_SETTINGS",patch:{prayerLat:40,prayerLng:20,frequency:"timer"}},own);
check("location patch saves new values locally, ordinary preferences sync",success.ok===true && store.local.mueen_prayer_location.prayerLat===40 && store.sync.azkar_settings.frequency==="timer" && !Object.hasOwn(store.sync.azkar_settings,"prayerLat"));
store.sync.azkar_settings.prayerLat=5; store.sync.azkar_settings.prayerLng=6;
await send({type:"AZKAR_FETCH_PRAYERS"},own);
check("legacy sync replay cannot overwrite a location already chosen on device",store.local.mueen_prayer_location.prayerLat===40 && !Object.hasOwn(store.sync.azkar_settings,"prayerLat"));
const A=ctx.AZKAR;
const defaults=A.normalizeSettings({});
check("fresh installation enables prayer and floating prayer bar without a location",defaults.prayerEnabled===true && defaults.prayerCard===true && !A.scheduledPrayer(defaults));
check("explicit prayer opt-outs are preserved",A.normalizeSettings({prayerEnabled:false,prayerCard:false}).prayerEnabled===false && A.normalizeSettings({prayerEnabled:false,prayerCard:false}).prayerCard===false);
const settings=A.normalizeSettings({prayerEnabled:true,prayerCueEnabled:true,prayerCueLead:10,prayerLat:30.04,prayerLng:31.23,prayerZone:"Africa/Cairo"});
// Test two competing tabs at a deterministic cue time without relying on a live prayer schedule.
const next=A.nextPrayerCue; A.nextPrayerCue=()=>({id:"test-cue",due:Date.now()-1000,ts:Date.now()+60000});
const web2={...web,tab:{...web.tab,id:8}};
const claims=await Promise.all([send({type:"MUEEN_PRAYER_CUE_CLAIM",id:"test-cue"},web),send({type:"MUEEN_PRAYER_CUE_CLAIM",id:"test-cue"},web2)]);
check("two tabs compete for one prayer cue; only one claim succeeds",claims.filter(c=>c.ok).length===1);
const winner=claims.find(c=>c.ok);
if(winner){
 const wrong=await send({type:"MUEEN_PRAYER_CUE_RELEASE",id:"test-cue",token:"wrong"},web2);
 check("incorrect release token cannot remove claim",wrong.ok===false);
 const release=await send({type:"MUEEN_PRAYER_CUE_RELEASE",id:"test-cue",token:winner.token},web);
 check("correct release allows another eligible tab to claim",release.ok===true && (await send({type:"MUEEN_PRAYER_CUE_CLAIM",id:"test-cue"},web2)).ok===true);
}
A.nextPrayerCue=next;
const soon=await send({type:"AZKAR_SET_FOCUS",untilTomorrow:true},own);
check("pause until tomorrow exactly matches local midnight",soon.ok===true && soon.until===new Date().setHours(24,0,0,0));
await send({type:"AZKAR_SET_FOCUS",minutes:0},own);
check("unmute clears persisted focus",store.sync.azkar_focus_until===0);
const now=Date.now();let rows=[];for(let i=0;i<100;i++)rows=A.recordReminder(rows,{id:"fixture/"+i,kind:"quick",state:"displayed",due:now+i},now+i);
check("reminder history is capped at 40 rows",rows.length===40 && rows[0].id==="fixture/99");
check("history older than seven days is excluded",A.reminderActivity(rows,now+8*86400000).length===0);
for(const [name,loc,dates] of [["Cairo",{prayerLat:30.04,prayerLng:31.23,prayerZone:"Africa/Cairo"},["2026-12-31T21:59:00Z","2026-12-31T22:01:00Z","2026-04-23T22:00:00Z"]],["New York",{prayerLat:40.71,prayerLng:-74.00,prayerZone:"America/New_York"},["2026-03-08T06:59:00Z","2026-03-08T07:01:00Z","2026-11-01T06:01:00Z"]],["Tromso",{prayerLat:69.65,prayerLng:18.96,prayerZone:"Europe/Oslo"},["2026-06-21T12:00:00Z","2026-12-21T12:00:00Z"]]]){
 const cfg=A.normalizeSettings({...loc,prayerEnabled:true});
 check(name+" dates yield finite ordered prayer instants and next prayer",dates.every(d=>{const date=new Date(d),day=A.calculatePrayerDay(cfg,date),up=A.scheduledPrayer(cfg,date);return !!day && Object.values(day.timestamps).every((v,i,a)=>Number.isFinite(v)&&(!i||v>a[i-1])) && up?.ts>+date;}));
}
check("missing or invalid coordinates do not create prayer times",!A.calculatePrayerDay(A.normalizeSettings({prayerEnabled:true,prayerLat:null,prayerLng:999})));
console.log(`  -> ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
