const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const fs=require('node:fs');
const [preview, output] = process.argv.slice(2);
(async()=>{
 for(const [style,theme] of [['watercolor','light'],['telegram','light'],['watercolor','dark'],['classic','dark']]) {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--single-process','--disable-gpu']});
  try {
   const tab=await browser.newPage({viewport:{width:1280,height:1080},offline:true,reducedMotion:'reduce'});
   const errors=[];tab.on('pageerror',e=>errors.push(e.message));
   await tab.goto(pathToFileURL(preview).href);
   const popup=tab.frameLocator('#popup'),reader=tab.frameLocator('#mushafFrame');
   await popup.locator('#openMushaf').evaluate(async(_,s)=>{
     const {DEFAULT_SETTINGS,SETTINGS_KEY}=window.AZKAR;
     await chrome.storage.sync.set({[SETTINGS_KEY]:{...DEFAULT_SETTINGS,...s}});
   },{style,theme,lang:'ar'});
   await popup.locator('#openMushaf').click();
   await reader.locator('#recPlay:enabled').waitFor();
   await reader.locator('#directPage').fill('517');
   await reader.locator('#directPage').press('Enter');
   const text=()=>reader.locator('#verses > .ayah').evaluateAll(a=>a.map(e=>e.firstChild.data));
   const plain=await text();
   assert.equal(plain.length,7);
   await reader.locator('#tajweed').click();
   await reader.locator('.tajweed-ink').first().waitFor({state:'attached'});
   for(const mode of ['page','verse']){
    await reader.locator('.mode-group [data-mode="'+mode+'"]').click();
    await tab.waitForTimeout(150);
    assert.deepEqual(await text(),plain);
    const result=await reader.locator('#verses').evaluate(e=>{
      const win=e.ownerDocument.defaultView, d=e.ownerDocument, a=e.querySelector(':scope > .ayah');
      const range=d.createRange();
      range.setStart(a.firstChild,0);range.setEnd(a.firstChild,10);
      const before=win.getComputedStyle(a).color;
      // Same custom Highlight API and current-verse class used by the playback engine.
      a.classList.add('rec-current');
      win.CSS.highlights.set('mueen-spoken-word',new win.Highlight(range));
      const inks=[...e.querySelectorAll('.tajweed-ink')];
      const palette=Object.fromEntries(inks.map(i=>[i.dataset.rule,win.getComputedStyle(i).color]));
      return {base:before,after:win.getComputedStyle(a).color,verse:win.getComputedStyle(a).backgroundColor,word:win.getComputedStyle(a,'::highlight(mueen-spoken-word)').backgroundColor,
              palette,original: [...e.querySelectorAll(':scope > .ayah')].map(i=>i.firstChild.data),
              overlayOk: inks.every(i=>i.inert&&i.getAttribute('aria-hidden')==='true'&&win.getComputedStyle(i).clipPath!=='none')};
    });
    assert.equal(result.base,result.after);
    assert.equal(Object.keys(result.palette).length,7);
    assert.deepEqual(result.original,plain);
    assert.ok(result.overlayOk);
    console.log(JSON.stringify({style,theme,mode,...result,original:undefined}));
    if(output&&mode==='page'){
      fs.mkdirSync(output,{recursive:true});
      await reader.locator('#readingArea').screenshot({path:output+'/'+style+'-'+theme+'.png'});
    }
    await reader.locator('#verses').evaluate(e=>{e.querySelector(':scope > .ayah').classList.remove('rec-current');CSS.highlights.delete('mueen-spoken-word');});
   }
   await reader.locator('#tajweed').click();
   assert.deepEqual(await text(),plain);
   assert.equal(await reader.locator('.tajweed-ink').count(),0);
   assert.deepEqual(errors,[]);
  } finally {await browser.close()}
 }
 console.log('PASS 8 theme/mode checks; original Quran text and clipped color layers preserved');
})().catch(e=>{console.error(e);process.exitCode=1});
