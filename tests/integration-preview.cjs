const assert=require('node:assert/strict');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const exe=process.env.CHROMIUM_PATH;
const url=pathToFileURL(process.argv[2]).href;
(async()=>{
 const browser=await chromium.launch({executablePath:exe,args:['--single-process','--disable-gpu']});
 const tab=await browser.newPage({viewport:{width:1280,height:920},offline:true,reducedMotion:'reduce'});
 tab.setDefaultTimeout(7000);
 const errors=[]; tab.on('pageerror',e=>errors.push(e.message));
 let count=0;const pass=n=>{console.log('PASS',n);count++};
 try {
 await tab.goto(url); const popup=tab.frameLocator('#popup'),card=tab.frameLocator('#card'),welcome=tab.frameLocator('#welcomeFrame');
 await popup.locator('#openMushaf:enabled').waitFor();
 const snapshots = () => tab.evaluate(()=>({...areas.sync.azkar_settings}));
 const wait=async fn=>tab.waitForFunction(fn);
 const settings=async()=>{await popup.locator('[data-tab="settings"]').click(); await popup.locator('[data-settings-view="card"]').click(); if(!await popup.locator('#cardSchedule').evaluate(e=>e.open)) await popup.locator('#cardSchedule summary').click();};
 await settings();
 for(const [name,expected] of Object.entries({calm:{frequency:'first',quickEnabled:false,aiWaitEnabled:true,aiWaitRepeat:0},balanced:{frequency:'smart',cardIntervalMinutes:30,quickEnabled:false,aiWaitEnabled:true,aiWaitRepeat:10},frequent:{frequency:'timer',cardIntervalMinutes:15,quickEnabled:true,aiWaitEnabled:true,aiWaitRepeat:10}})){
   await popup.locator(`#paceSeg [data-val="${name}"]`).click();
   await popup.locator(`#paceSeg [data-val="${name}"][aria-pressed="true"]`).waitFor();
   const actual=await snapshots();for(const [k,v] of Object.entries(expected))assert.equal(actual[k],v,k);
   pass('exact '+name+' preset and active state');
 }
 await popup.locator('#freqSeg [data-val="every"]').click();
 await wait(()=>areas.sync.azkar_settings.frequency==='every');
 assert.equal(await popup.locator('#paceSeg button[aria-pressed="true"]').count(),0);pass('custom frequency clears preset');
 await popup.locator('#paceSeg [data-val="balanced"]').click();
 await popup.locator('[data-tab="home"]').click();
 await popup.locator('#focusSetup summary').click();
 await popup.locator('#focusSeg [data-mins="tomorrow"]').click();
 await wait(()=>areas.sync.azkar_focus_until===new Date().setHours(24,0,0,0));
 await popup.locator('#focusSeg [data-mins="tomorrow"][aria-pressed="true"]').waitFor();
 pass('pause to actual local midnight');
 await popup.locator('#focusSeg [data-mins="0"]').click(); await wait(()=>areas.sync.azkar_focus_until===0);pass('unmute');
 await tab.evaluate(()=>document.getElementById('show').click());
 await card.locator('#azkar-root .azkar-text').waitFor();
 const cardText=()=>card.locator('.azkar-text').textContent();const before=await cardText();
 await tab.evaluate(()=>new Promise(res=>listeners.get('card')({type:'MUEEN_COMMAND',command:'next'},{},res)));
 await tab.waitForFunction(old=>document.getElementById('card').contentDocument.querySelector('.azkar-text')?.textContent!==old,before);pass('next command changes dhikr');
 await tab.evaluate(()=>new Promise(res=>listeners.get('card')({type:'MUEEN_COMMAND',command:'hide'},{},res)));
 await card.locator('.azkar-text').waitFor({state:'hidden'});pass('hide command closes card');
 const media=await tab.evaluate(()=>{
   const w=document.getElementById('card').contentWindow,d=w.document,S=w.AZKAR_PAGE_SAFETY;
   const mk=(over={},box={left:0,top:0,right:w.innerWidth,bottom:w.innerHeight},visible=true,stream=false)=>{
     const v=d.createElement('video');const base={paused:false,ended:false,readyState:4,muted:false,volume:1};
     for(const [k,value] of Object.entries({...base,...over}))Object.defineProperty(v,k,{value,configurable:true});
     v.getBoundingClientRect=()=>box;v.checkVisibility=()=>visible;
     let track;if(stream){const c=d.createElement('canvas');track=c.captureStream().getVideoTracks()[0];Object.defineProperty(v,'srcObject',{value:new w.MediaStream([track])});}
     d.body.append(v);const result=S.isImmersiveMedia(d);v.remove();track?.stop();return result;
   };return {big:mk(),muted:mk({muted:true}),paused:mk({paused:true}),small:mk({},{left:0,top:0,right:100,bottom:80}),hidden:mk({},undefined,false),offscreen:mk({},{left:0,top:-2000,right:1000,bottom:-100}),stream:mk({muted:true},{left:0,top:0,right:100,bottom:80},true,true)};
 });assert.deepEqual(media,{big:true,muted:false,paused:false,small:false,hidden:false,offscreen:false,stream:true});pass('7 media cases (actual DOM and live canvas video track)');
 await tab.evaluate(()=>document.getElementById('welcomeDemo').click());
 await welcome.locator('[data-pace="balanced"]:enabled').waitFor();
 await welcome.locator('[data-pace="calm"]').click();await welcome.locator('[data-pace="calm"][aria-pressed="true"]').waitFor();pass('welcome saves pace');
 await tab.evaluate(()=>document.getElementById('welcomeFrame').contentWindow.chrome.storage.sync.set({azkar_settings:{...areas.sync.azkar_settings,lang:'en'}}));
 await tab.evaluate(()=>document.getElementById('welcomeDemo').click());await welcome.locator('html[lang="en"]').waitFor();
 assert.equal(await welcome.locator('[data-pace="calm"]').getAttribute('aria-pressed'),'true');pass('English welcome retains chosen pace');
 assert.deepEqual(errors,[]);pass('no uncaught preview errors');
 console.log(count+' passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
