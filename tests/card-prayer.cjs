const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--single-process','--disable-gpu']});
 try {
 const tab=await browser.newPage({viewport:{width:1280,height:920},offline:true,reducedMotion:'reduce'});
 const errors=[];tab.on('pageerror',e=>errors.push(e.message));tab.setDefaultTimeout(8000);
 await tab.goto(pathToFileURL(process.argv[2]).href);
 const popup=tab.frameLocator('#popup'),card=tab.frameLocator('#card'),row=card.locator('.azkar-prayer');
 await popup.locator('#openMushaf:enabled').waitFor();
 const patch=values=>popup.locator('#openMushaf').evaluate((_,patch)=>chrome.runtime.sendMessage({type:'AZKAR_PATCH_SETTINGS',patch}),values);
 const show=async()=>{await tab.evaluate(()=>document.getElementById('show').click());await card.locator('#azkar-root .azkar-text').waitFor();};
 const loc={prayerLat:30.0444,prayerLng:31.2357,prayerZone:'Africa/Cairo',prayerTimings:null,prayerTomorrow:null,prayerConfig:null};
 await patch({...loc,prayerEnabled:true,prayerCard:true});await show();
 await row.locator('bdi').waitFor();assert.match(await row.textContent(),/الصلاة القادمة/);
 await patch({prayerEnabled:false});await row.waitFor({state:'hidden'});
 await patch({prayerEnabled:true});await row.locator('bdi').waitFor();
 await patch({prayerCard:false});await row.waitFor({state:'hidden'});
 await patch({prayerCard:true});await row.locator('bdi').waitFor();
 await patch({prayerLat:null,prayerLng:null});await row.filter({hasText:'حدّد موقعك'}).waitFor();
 assert.equal(await row.locator('bdi').count(),0);
 await patch({lang:'en'});await row.filter({hasText:'Set your location'}).waitFor();
 await patch(loc);await row.locator('bdi').waitFor();assert.match(await row.textContent(),/Next prayer/);
 console.log('PASS location absent, no fabricated time, both switches, creation and live location updates, legacy cache not required, Arabic and English');
 for(const [style,theme,lang] of [['watercolor','dark','ar'],['watercolor','light','en'],['classic','dark','en'],['telegram','light','ar']]){
  for(const iconStyle of ['painted','clean']){
   await patch({style,theme,lang,iconStyle});
   const guide=card.locator('#azkar-root .mueen-guide-launch');
   await guide.waitFor();
   await tab.waitForFunction(({style,theme,iconStyle})=>{const root=document.getElementById('card').contentDocument.querySelector('#azkar-root');return root?.dataset.style===style && root?.dataset.guideIcons===iconStyle && root?.dataset.theme===theme;},{style,theme,iconStyle});
   await tab.mouse.move(0,0);
   const s=await guide.evaluate(e=>{
    const peer=e.parentElement.querySelector('.azkar-info'),icon=peer.querySelector('.azk-icon'),glyph=e.querySelector('.guide-play');
    const r=el=>{const {width,height}=el.getBoundingClientRect();return [width,height]};
    return {pseudo:getComputedStyle(e,'::before').content,border:getComputedStyle(e).borderTopColor,box:r(e),peer:r(peer),glyph:r(glyph),icon:r(icon),focus:getComputedStyle(e).outlineStyle};
   });
   assert.equal(s.pseudo,'none');assert.equal(s.border,'rgba(0, 0, 0, 0)',JSON.stringify(s));assert.deepEqual(s.glyph,s.icon);assert.deepEqual(s.box,s.peer);
   await guide.hover();
   await guide.click();await guide.evaluate(e=>{if(e.getAttribute('aria-expanded')!=='true') throw Error('guide did not open')});
   await tab.keyboard.press('Escape');await tab.waitForFunction(()=>document.getElementById('card').contentDocument.querySelector('#guidedTourButton')?.getAttribute('aria-expanded')==='false');
   console.log('PASS',style,theme,lang,iconStyle,'guide icon same size, no resting ring, opens/closes');
  }
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
