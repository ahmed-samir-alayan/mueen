const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const bin=process.env.CHROMIUM_PATH;
(async()=>{
 const browser=await chromium.launch({executablePath:bin,args:['--single-process','--disable-gpu']});
 try{
 const tab=await browser.newPage({viewport:{width:Number(process.env.WIDTH||390),height:Number(process.env.HEIGHT||850)},offline:true,reducedMotion:'reduce'});
 tab.setDefaultTimeout(8000);
 const errors=[];tab.on('pageerror',e=>errors.push(e.message));
 await tab.addInitScript(()=>{
   top.fakeAudioHistory ??= [];
   window.Audio = class extends EventTarget {
     duration=60; currentTime=0; volume=.8; paused=true; src='';
     constructor(){super();top.fakeAudioHistory.push(this);}
     play(){this.paused=false;return Promise.resolve();}
     pause(){this.paused=true;}
     load(){}
     removeAttribute(k){if(k==='src')this.src='';}
     fire(k){this.dispatchEvent(new Event(k));}
   };
 });
 await tab.goto(pathToFileURL(process.argv[2]).href);
 const reader=tab.frameLocator('#mushafFrame'),popup=tab.frameLocator('#popup');
 const el=id=>reader.locator('#'+id);
 const by=n=>reader.locator('#verses > [data-ayah="'+n+'"]');
 const active=n=>by(n).locator('xpath=self::*[contains(concat(" ",normalize-space(@class)," ")," rec-current ")]');
 const show=async()=>{await popup.locator('#openMushaf').click();await reader.locator('#recPlay:enabled').waitFor();};
 const options=()=>el('openRecitation').click();
 const geometry=()=>el('readingArea').evaluate(area=>{
   const r=area.getBoundingClientRect(), panel=document.querySelector('#recitationPanel').getBoundingClientRect();
   return {top:r.top,bottom:r.bottom,height:r.height,fontSize:getComputedStyle(document.querySelector('#verses')).fontSize,dockHeight:panel.height};
 });
 const play=()=>el('recPlay').click();
 const select=n=>by(n).locator('.ayah-number').click();
 const fire=async(...events)=>tab.evaluate(events=>{const audio=fakeAudioHistory.at(-1); for(const event of events)audio.fire(event);},events);
 const position=()=>el('readingArea').evaluate(area=>[Math.round(area.getBoundingClientRect().top*100)/100,area.scrollTop]);
 const track=()=>tab.evaluate(()=>fakeAudioHistory.at(-1).src);
 if(process.env.STYLE||process.env.THEME||process.env.LANG==='en') {
   await popup.locator('#openMushaf').evaluate(async(_,options)=>{
     const {DEFAULT_SETTINGS, SETTINGS_KEY}=window.AZKAR;
     await chrome.storage.sync.set({[SETTINGS_KEY]:{...DEFAULT_SETTINGS,...options}});
   },{...(process.env.STYLE?{style:process.env.STYLE}:{}),...(process.env.THEME?{theme:process.env.THEME}:{}),lang:process.env.LANG||'ar'});
 }
 await show();
 assert.equal(await el('recPlay').evaluate(e=>e.closest('footer')?.id),'readerFooter');
 assert.equal(await el('openRecitation').evaluate(e=>e.closest('footer')?.id),'readerFooter');
 for(const name of ['bookmark','returnReading','smaller','larger']){
   const wideReader=await el('recPlay').evaluate(()=>matchMedia('(min-width: 800px)').matches);
   const place=wideReader && name!=='returnReading'?'readerFooter':'reader-heading';
   assert.equal(await el(name).evaluate(e=>e.closest('header,footer').id || e.closest('header,footer').className),place);
 }
 const gaps = async (selector) => reader.locator(selector).evaluate(root=>{
   const bounds=root.getBoundingClientRect();
   const buttons=[...root.querySelectorAll('button, #directPage')].map(node=>({key:node.id||node.dataset.mode,box:node.getBoundingClientRect(),group:node.closest(".mode-group,.zoom-group")}))
    .filter(({box})=>box.width>0&&box.height>0);
   const buffer=[];
   for(let i=0;i<buttons.length;i++){
     const {key,box,group}=buttons[i];
     if(box.left<bounds.left-.5||box.right>bounds.right+.5)buffer.push({key,issue:'outside group',left:box.left,right:box.right,groupLeft:bounds.left,groupRight:bounds.right});
     for(const other of buttons.slice(i+1)){
       if(box.top>=other.box.bottom||other.box.top>=box.bottom) continue;
       const space=Math.max(box.left,other.box.left)-Math.min(box.right,other.box.right);
       if(group && group===other.group) { if(Math.abs(space)>.6) buffer.push({key,other:other.key,space,issue:"joined group"}); continue; }
       if(space<.9) buffer.push({key,other:other.key,space});
     }
   }
   return buffer;
 });
 const expectGaps=async selector=>assert.deepEqual(await gaps(selector),[],selector);
 const readButtons=async ()=>{
   await expectGaps('.reader-heading');
   await expectGaps('#readerFooter');
 };
 await readButtons();
 for(const selector of ['.mode-group','.zoom-group']){
   const styles=await reader.locator(selector).evaluate(group=>{
     const st=getComputedStyle(group), children=[...group.querySelectorAll('button')], [a,b]=children.map(e=>getComputedStyle(e));
     return {gap:st.gap,border:st.borderTopWidth,divider:b.borderInlineStartWidth,radius:st.borderTopLeftRadius,height:group.getBoundingClientRect().height,children:children.map(e=>e.getBoundingClientRect().height)};
   });
   assert.equal(styles.gap,'0px',selector);assert.equal(styles.border,'1px',selector);assert.equal(styles.divider,'1px',selector);assert.notEqual(styles.radius,'0px',selector);
   assert.ok(styles.children.every(h=>Math.abs(styles.height-h-2)<1.1),JSON.stringify(styles));
 }
 await reader.locator('.mode-group [data-mode="verse"]').click();
 assert.equal(await reader.locator('.mode-group [data-mode="verse"]').getAttribute('aria-pressed'),'true');
 assert.equal(await reader.locator('.mode-group [aria-pressed="true"]').count(),1);
 await reader.locator('.mode-group [data-mode="page"]').click();
 assert.equal(await reader.locator('.mode-group [data-mode="page"]').getAttribute('aria-pressed'),'true');
 assert.equal(await reader.locator('.mode-group [aria-pressed="true"]').count(),1);
 // Both modes and the two zoom controls have an individual hover fill.
 for (const selector of ['.mode-group [data-mode="page"]','.mode-group [data-mode="verse"]','#smaller','#larger']){
   const button=reader.locator(selector);if(!await button.isEnabled())continue;
   await tab.mouse.move(0,0);await tab.waitForTimeout(30);
   const before=await button.evaluate(e=>getComputedStyle(e).backgroundColor);
   await button.hover();await tab.waitForTimeout(30);
   const after=await button.evaluate(e=>getComputedStyle(e).backgroundColor);
   assert.notEqual(before,after,selector+' hover');
 }
 const initialFont=await el('verses').evaluate(e=>getComputedStyle(e).fontSize);
 await el('larger').click();
 await tab.waitForFunction(({initialFont})=>{const doc=document.getElementById('mushafFrame').contentDocument;return doc.defaultView.getComputedStyle(doc.getElementById('verses')).fontSize!==initialFont},{initialFont});
 await el('smaller').click();
 await tab.waitForFunction(({initialFont})=>{const doc=document.getElementById('mushafFrame').contentDocument;return doc.defaultView.getComputedStyle(doc.getElementById('verses')).fontSize===initialFont},{initialFont});
 if(await el('readerMore').isVisible()){
   await el('readerMore').click();
   await expectGaps('#readerExtras');
   await el('readerMore').click();
 }
 await el('tajweed').click();
 await reader.locator('#legend:visible').waitFor();
 await readButtons();
 await el('tajweed').click();
 const idle=await geometry();
 assert.ok(idle.dockHeight<75, JSON.stringify(idle));
 await options();
 assert.deepEqual(await geometry(),idle);
 await el('recMode').press('Escape');
 await el('recOptions').waitFor({state:'hidden'});
 assert.deepEqual(await geometry(),idle);
 assert.ok(await el('openRecitation').evaluate(button=>document.activeElement===button));
 // Measure while settings close and the previously empty status would expand on every short ayah.
 await options();
 await el('recMode').selectOption('surah');
 await options();
 await select(1); await play();
 await active(1).waitFor();
 await fire('loadedmetadata','playing');
 try{await reader.locator('#recProgressRow:not([hidden])').waitFor({timeout:2000});}catch(e){
   console.log(await el('recControls').evaluate(z=>[z,...z.querySelectorAll('*')].filter(el=>!el.closest('svg')).map(el=>{
     const r=el.getBoundingClientRect(), c=getComputedStyle(el);return [el.id||el.className,el.hidden,r.width,r.height,c.visibility,c.display,c.gridTemplateColumns,el.textContent?.trim().slice(0,25)];
   })));
   throw e;
 }
 const samples=[await position()];
 const playingGeometry = [await geometry()];
 for(const n of [2,3,4,5,6]){
    await fire('ended');
    await active(n).waitFor();
    samples.push(await position());
    playingGeometry.push(await geometry());
    await fire('loadedmetadata','playing');
    samples.push(await position());
    playingGeometry.push(await geometry());
 }
 const heights=new Set(samples.map(row=>row[0]));
 console.log('Top positions',samples,'viewport',process.env.WIDTH);
 if(process.env.BASELINE) { assert.ok(heights.size>1); return; }
 assert.equal(heights.size,1);
 const align=await el('recPlay').evaluate(play=>{
   const rect=id=>document.getElementById(id).getBoundingClientRect();
   return {play:rect('recPlay').height,settings:rect('openRecitation').height,page:rect('previous').height,
     right:rect('recPrevious').left,bar:rect('recProgressRow').left,left:rect('recNext').left};
 });
 assert.equal(align.play,align.page);
 assert.equal(align.settings,align.page);
 assert.ok(process.env.LANG==='en' ? align.right<align.bar && align.bar<align.left : align.left<align.bar && align.bar<align.right,JSON.stringify(align));
 await readButtons();
 const vertical=await el('recControls').evaluate(line=>{
   const rect=line.getBoundingClientRect();
   const footer=document.getElementById('readerFooter').getBoundingClientRect();
   const cards=[...document.querySelectorAll('.reader-bar button')].filter(e=>!line.contains(e)&&e.getBoundingClientRect().height>0);
   return {above:rect.top-footer.top, below:Math.min(...cards.map(e=>e.getBoundingClientRect().top))-rect.bottom};
 });
 assert.ok(vertical.above>=6 && vertical.below>=6,JSON.stringify(vertical));
 const positions=await el('recControls').evaluate(plate=>{
   const rect=plate.getBoundingClientRect(),style=getComputedStyle(plate);
   if (style.borderBlockStartWidth !== '0px'||style.paddingInlineStart !== '0px'||style.boxShadow!=='none'||rect.width>344||rect.height!==24) throw Error('Padded card still present');
   return [...plate.querySelectorAll('#recPrevious,#recNext,#recVerse,#recProgress,#recClock,#recAyah')].map(node=>{
    const box=node.getBoundingClientRect();
    return {name:node.id, offset:(box.top+box.height/2)-(rect.top+rect.height/2), inside:box.left>=rect.left && box.right<=rect.right && box.width>0 && (node.id!=='recAyah' || box.right<=node.parentElement.getBoundingClientRect().right)};
   });
 });
 assert.ok(positions.every(p=>p.inside&&Math.abs(p.offset)<1.5),JSON.stringify(positions));
 assert.ok(await el('recPlay').evaluate(play=>{
   const mid=play.getBoundingClientRect(), mode=document.querySelector('#readerTools').getBoundingClientRect(), pages=document.querySelector('#pageNavigation').getBoundingClientRect();
   return (mode.right<=mid.left && mid.right<=pages.left)||(pages.right<=mid.left && mid.right<=mode.left)||
     (mode.top>=mid.bottom && matchMedia('(max-width:650px)').matches);
 }));
 for(const sample of playingGeometry){
   assert.equal(sample.fontSize,idle.fontSize);
   assert.equal(sample.height,idle.height-30);
   assert.equal(sample.dockHeight,idle.dockHeight);
 }
 console.log('Stable before start, while settings are open, buffering and playing.',idle);
 const context=await el('readerFooter').evaluate(e=>e.scrollWidth<=document.documentElement.clientWidth);
 assert.ok(context);
 assert.equal(new Set(samples.map(x=>x[1])).size,1);
 await tab.evaluate(()=>{const audio=fakeAudioHistory.at(-1);audio.currentTime=7;audio.fire('timeupdate');});
 assert.match(await el('recClock').textContent(),/[7٧]/);
 await reader.locator('.reader-heading').screenshot({path:(process.env.SCREENSHOT_DIR||'/tmp')+'/head-'+process.env.WIDTH+'-'+(process.env.STYLE||'default')+'.png'});
 await el('readerFooter').screenshot({path:(process.env.SCREENSHOT_DIR||'/tmp')+('/dock-'+(process.env.WIDTH||390)+'-'+(process.env.STYLE||'default')+'.png')});
 await fire('ended');
 await el('recStatus').filter({hasText:/انتهت|complete/}).waitFor();
 assert.deepEqual(await geometry(),idle);
 assert.equal(await tab.evaluate(()=>fakeAudioHistory.length),6);

 await options();
 await el('recFollow').click();
 await el('recVolume').evaluate(e=>{e.value='35';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));});
 await el('recReciter').selectOption('husary');
 await el('recitationPanel').evaluate(async()=>{const key=MueenRecitation.preferenceKey; const data=await chrome.storage.local.get(key);
   if(data[key].mode!=='surah'||data[key].id!=='husary'||data[key].volume!==.35||data[key].follow!==false)throw Error(JSON.stringify(data));});
 await el('closeMushaf').click();
 await tab.reload();
 await show();
 assert.ok(await tab.evaluate(()=>fakeAudioHistory.every(a=>a.paused)));
 await options();
 assert.equal(await el('recMode').inputValue(),'surah');
 assert.equal(await el('recReciter').inputValue(),'husary');
 assert.equal(await el('recVolume').inputValue(),'35');
 assert.equal(await el('recFollow').getAttribute('aria-pressed'),'false');
 await el('recMode').selectOption('range');
 await options();
 const beforeRange=await tab.evaluate(()=>fakeAudioHistory.length);
 await play();
 await el('recOptions').waitFor();
 assert.equal(await tab.evaluate(()=>fakeAudioHistory.length),beforeRange);
 assert.equal(await el('recFrom').evaluate(e=>document.activeElement===e),true);
 await el('recMode').selectOption('continue');
 await options();
 await select(6); await play();
 await active(6).waitFor();
 await fire('loadedmetadata','playing','ended');
 assert.match(await track(),/002001\.mp3$/);
 await fire('loadedmetadata','playing');
 assert.ok(await by(6).isVisible());
 await el('recJump').click();
 await active(7).waitFor();
 await fire('waiting');
 const loading=await position();
 await fire('playing');
 assert.deepEqual(await position(),loading);
 await fire('error');
 await el('recStatus').filter({hasText:/تعذّر|couldn't/}).waitFor();
 await play();
 assert.match(await track(),/002001\.mp3$/);
 await fire('playing');
 await el('closeMushaf').click();
 assert.ok(await tab.evaluate(()=>fakeAudioHistory.every(a=>a.paused)));
 assert.deepEqual(errors,[]);
 console.log('PASS viewport geometry, surah stop, preference persistence before playback, range safeguard, continuous crossing with follow off, buffer, retry and close.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
