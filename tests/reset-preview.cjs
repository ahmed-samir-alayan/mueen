const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const executablePath=process.env.CHROMIUM_PATH;
(async()=>{
 const b=await chromium.launch({executablePath,args:['--single-process','--disable-gpu']});
 try{
 const p=await b.newPage({viewport:{width:1100,height:1300},offline:true,reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message)); p.setDefaultTimeout(8500);
 await p.goto(pathToFileURL(process.argv[2]).href);
 const pop=p.frameLocator('#popup'), card=p.frameLocator('#card');
 const app=pop.locator('#app');
 const patch=values=>app.evaluate((_,patch)=>chrome.runtime.sendMessage({type:'AZKAR_PATCH_SETTINGS',patch}),values);
 const get=()=>app.evaluate(() => chrome.storage.sync.get(null));
 const dialog=pop.locator('#restoreAppearanceDialog'), submit=pop.locator('#confirmRestoreAppearance');
 const opts=pop.locator('#restoreDefaultGroups button');
 const status=pop.locator('#restoreAppearanceStatus');
 const launch=name=>pop.locator('[data-restore-group='+name+']');
 await patch({lang:'en',style:'classic',theme:'light',fontSize:'lg',cardSize:'xl',position:'top-left',popupSize:'compact',
    morningTime:'09:21',eveningTime:'22:10',kahfTime:'04:10',occasionTime:'10:30',autoCollapseSeconds:75,
    fastingReminders:{mondayThursday:false,whiteDays:false,reminderTime:'14:05'},
    aiWaitDelay:120,aiWaitRepeat:0,quickInterval:30,frequency:'timer',pagesEvery:12,cardIntervalMinutes:60,
    prayerCity:'Cairo',prayerLat:30,prayerLng:31,prayerEnabled:false,prayerClock:'24',prayerMethod:3,
    prayerRules:{Fajr:{at:false,early:15}},prayerOffsets:{Fajr:5},prayerSound:true,
    activeCategory:'morning',ordered:true,categories:{morning:false},beadsEnabled:true,beadMode:'week',
    hijriOffset:2,egyptHijri:true,excludedSites:['example.org'],completed:{morning:'2026-12-17'}});
 const originalLocal = {azkar_reading_history:{'2026-12-17':['item']},mueen_reminder_activity:[{id:'qa-retained',kind:'system',state:'submitted',due:Date.now(),updated:Date.now()}]};
 await app.evaluate(async(_,local)=>{
   await chrome.storage.local.set(local);
   await chrome.storage.sync.set({azkar_saved:[{id:'item'}],azkar_focus_until:Date.now()+600000});
 },originalLocal);
 const original=await get();
 await pop.locator('[data-tab=settings]').click();
 await pop.locator('[data-settings-view=control]').click();
 await pop.locator('#restoreAppearanceSetup > summary').click();
 assert.equal(await opts.count(),5);
 await launch('appearance').click();
 assert.equal(await dialog.isVisible(),true);
 assert.equal(await pop.locator('#cancelRestoreAppearance').evaluate(x=>x===document.activeElement),true);
 await p.keyboard.press('Escape');
 await dialog.waitFor({state:'hidden'});
 assert.deepEqual(await get(),original);
 await launch('appearance').click();
 await app.evaluate(()=>{
   const stored=chrome.runtime.sendMessage;
   window.testRestoreTransport = () => { chrome.runtime.sendMessage=stored; };
   chrome.runtime.sendMessage=(...args)=>args[0]?.type==='AZKAR_PATCH_SETTINGS' ? Promise.reject(new Error('storage write failed')) : stored(...args);
 });
 await submit.click();
 await pop.locator('#restoreAppearanceError').filter({hasText:/save/i}).waitFor();
 assert.deepEqual(await get(),original);
 await app.evaluate(()=>window.testRestoreTransport());

 const fields={
  appearance:{style:'watercolor',theme:'dark',fontSize:'md',cardSize:'md',position:'bottom-right',popupSize:'standard'},
  reminders:{morningTime:'06:00',eveningTime:'18:00',kahfTime:'10:00',occasionTime:'09:00',
    autoCollapseSeconds:45,fastingReminders:{mondayThursday:true,whiteDays:true,reminderTime:'20:00'},
    aiWaitDelay:6,aiWaitRepeat:10,quickInterval:1200,frequency:'smart',pagesEvery:5,cardIntervalMinutes:30},
  prayer:{prayerEnabled:true,prayerClock:'12',prayerMethod:5,prayerSound:false},
  dhikr:{activeCategory:'all',ordered:false,beadsEnabled:false,beadMode:'today'},
  general:{lang:'ar',hijriOffset:0,egyptHijri:false}
 };
 for(const [name,expected] of Object.entries(fields)){
   const before=await get();
   if(name!=='appearance')await launch(name).click();
   await submit.click();
   await dialog.waitFor({state:'hidden'});
   const after=await get();
   for(const [key,value] of Object.entries(expected))assert.deepEqual(after.azkar_settings[key],value,key);
   if(name==='prayer'){
      assert.equal(after.azkar_settings.prayerOffsets.Fajr,0);
      assert.deepEqual(after.azkar_settings.prayerRules.Fajr,{at:true,early:0});
   }
   if(name==='dhikr')assert.ok(after.azkar_settings.categories.morning);
   for(const other of Object.keys(fields).filter(key=>key!==name)){
     for(const key of Object.keys(fields[other]))assert.deepEqual(after.azkar_settings[key],before.azkar_settings[key],name+' should not change '+key);
   }
   for(const key of ['prayerLat','prayerLng','prayerCity','excludedSites','completed'])
      assert.deepEqual(after.azkar_settings[key],original.azkar_settings[key],key);
   assert.deepEqual(after.azkar_saved,original.azkar_saved);
   assert.equal(after.azkar_focus_until,original.azkar_focus_until);
   await status.filter({hasText:/restored|استعادة/}).waitFor();
   await launch(name).click();
   await status.filter({hasText:/already|بالفعل/}).waitFor();
   assert.equal(await dialog.isVisible(),false);
 }
 const local=await app.evaluate((_,keys)=>chrome.storage.local.get(keys),Object.keys(originalLocal));
 assert.deepEqual(local.azkar_reading_history,originalLocal.azkar_reading_history);
 assert.deepEqual(local.mueen_reminder_activity.find(row=>row.id==='qa-retained'),originalLocal.mueen_reminder_activity[0]);
 await p.reload();
 assert.equal((await get()).azkar_settings.morningTime,'06:00');
 console.log('PASS all five restores, cancel, failed save and retry, no-op, isolation, persistence, preserved data.');

 await app.evaluate(()=>chrome.storage.sync.set({azkar_focus_until:0}));
 await patch({lang:'en',popupSize:'compact',style:'watercolor',theme:'light',comfort:false,motion:'off'});
 await p.setViewportSize({width:330,height:1300});
 await pop.locator('[data-tab=settings]').click();
 await pop.locator('[data-settings-view=control]').click();
 await pop.locator('#restoreAppearanceSetup > summary').click();
 await launch('appearance').click();
 assert.equal(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
 await dialog.screenshot({path:(process.env.SCREENSHOT_DIR||'/tmp')+'/reset-330-en.png'});
 await p.keyboard.press('Escape');
 await p.setViewportSize({width:1100,height:1300});
 await patch({lang:'ar',popupSize:'standard',comfort:false});
 await pop.locator('[data-tab=home]').click();
 for(const [style,theme,art,opacity] of [
    ['watercolor','dark','paper-linen.webp','0.82'],
    ['watercolor','light','paper-linen-light.webp','0.72'],
    ['classic','dark','paper-onyx.webp','0.82'],
    ['telegram','light','paper-telegram.webp','0.76']
 ]){
   await patch({style,theme,paper:'linen'});
   await pop.locator('html[data-style='+style+'][data-theme='+theme+']').waitFor();
   await pop.locator('#showCard').click();
   const tile=card.locator('#azkar-root[data-style='+style+'][data-theme='+theme+'] .azkar-card');
   const read=loc=>loc.evaluate(async(e,filename)=>{
     const css=getComputedStyle(e,'::before'),settings=window.AZKAR.getVisualTheme({style:e.closest('[data-style]').dataset.style,theme:e.closest('[data-theme]').dataset.theme,paper:'linen'},false);
     const actual=chrome.runtime.getURL('assets/art/'+filename);
     const image=Object.assign(new Image(),{src:actual});
     await image.decode();
     return {matched:css.backgroundImage.includes(actual),opacity:css.opacity,filename:settings.artwork,size:[image.width,image.height]};
   },art);
   for(const loc of [app,tile]){
     const r=await read(loc);
     assert.ok(r.matched && r.filename===art);
     assert.equal(r.opacity,opacity);
   }
   await app.screenshot({path:(process.env.SCREENSHOT_DIR||'/tmp')+'/popup-'+style+'-'+theme+'.png'});
   await tile.screenshot({path:(process.env.SCREENSHOT_DIR||'/tmp')+'/card-'+style+'-'+theme+'.png'});
   await tile.locator('.azkar-close').click();
 }
 console.log('PASS matched artwork in card and popup in all themes; no reset modal overflow at narrow width.');
 await pop.locator('#reminderCenterButton').click();
 await pop.locator('#featureDialog .mf-history summary').click();
 assert.ok(await pop.locator('#featureDialog .mf-history-body').filter({hasText:/١٢.*٧/}).isVisible());
 assert.deepEqual(errors,[]);
 console.log('PASS reminder history limits visible and no browser errors.');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
