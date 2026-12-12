const { chromium } = require('playwright');
const fs=require('fs');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});
const context=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto('http://127.0.0.1:8765/index.html');
await page.evaluate(()=>document.fonts.ready);
const scenes=['clouds','rain','sea','mountains','forest','sunrise'];
for(const name of scenes){
 await page.selectOption('#bgMotionSelect','photo-'+name);
 const result=await page.evaluate(async name=>{
   const img=await ensureNaturePhoto('photo-'+name);
   if(!img)return null;
   const c=document.createElement('canvas');c.width=1080;c.height=1920;const g=c.getContext('2d');
   drawPhotoNature(g,'photo-'+name,0,1080,1920);const a=c.toDataURL();
   drawPhotoNature(g,'photo-'+name,7,1080,1920);const b=c.toDataURL();
   const px=g.getImageData(540,300,1,1).data;
   drawFrame(7,.3,'both',1,1);
   return {width:img.naturalWidth,height:img.naturalHeight,motion:a!==b,opaque:px[3]===255};
 },name);
 assert(result&&result.width===1080&&result.height===1920&&result.motion&&result.opaque,name);
 console.log('PASS photo '+name,JSON.stringify(result));
 await page.selectOption('#bgMotionSelect','nature-'+name);
 assert(await page.evaluate(name=>drawNatureScene(ctx,'nature-'+name,3,1080,1920),name));
 console.log('PASS legacy '+name);
}

// VIS-04.2 focused local smart background cases.
const cases=[
 ['الأمل والفرج','photo-sunrise'],['السَّكينة والطُّمَأْنينة','photo-forest'],
 ['الصبر والابتلاء','photo-rain'],['التوكل والثبات','photo-mountains'],
 ['عظمة الخلق والبحار','photo-sea'],['الرحمة والمغفرة','photo-clouds'],
 ['عبارة بلا دلالة','photo-clouds'],['الأمل والصبر','photo-clouds']
];
for(const [ins,expected] of cases){
 const actual=await page.evaluate(ins=>suggestVisualScene('',ins).scene,ins);
 assert.equal(actual,expected,ins);console.log('PASS smart topic '+ins+' -> '+actual);
}
assert.equal(await page.evaluate(()=>suggestVisualScene('الأمل','الصبر والابتلاء').scene),'photo-rain');
assert.equal(await page.evaluate(()=>suggestVisualScene('التوكل','').scene),'photo-mountains');
console.log('PASS insight priority and title-only');
await page.selectOption('#bgMotionSelect','auto-photo');
await page.locator('#insightText').fill('السَّكينة والطُّمأنينة');
assert.equal(await page.evaluate(()=>resolvedBackground()),'photo-forest');
assert((await page.locator('#smartBgHint').textContent()).includes('غابة'));
await page.locator('#insightText').fill('الأمل والفرج');
assert.equal(await page.evaluate(()=>resolvedBackground()),'photo-sunrise');
assert(await page.evaluate(async()=>!!await ensureNaturePhoto(resolvedBackground())));
console.log('PASS automatic input update and actual local image');
await page.selectOption('#bgMotionSelect','nature-sea');
await page.locator('#insightText').fill('الصبر والابتلاء');
assert.equal(await page.evaluate(()=>resolvedBackground()),'nature-sea');
assert(await page.locator('#smartBgHint').isHidden());
await page.reload();
assert.equal(await page.locator('#bgMotionSelect').inputValue(),'nature-sea');
console.log('PASS manual override and preference reload');
await page.selectOption('#bgMotionSelect','auto-photo');
await page.reload();
assert.equal(await page.locator('#bgMotionSelect').inputValue(),'auto-photo');
await page.locator('#insightText').fill('الصبر والابتلاء');
assert.equal(await page.evaluate(()=>resolvedBackground()),'photo-rain');
console.log('PASS automatic preference reload');
await page.locator('#bgMediaInput').setInputFiles('assets/nature/forest.webp');
await page.waitForFunction(()=>!!customBgImg);
assert((await page.locator('#smartBgHint').textContent()).includes('الخلفية المرفوعة لها الأولوية'));
await page.locator('#insightText').fill('الأمل والفرج');
assert(await page.evaluate(()=>!!customBgImg));
await page.locator('#clearBgBtn').click();
assert(await page.evaluate(()=>!customBgImg&&!customBgVideo&&resolvedBackground()==='photo-sunrise'));
console.log('PASS upload priority and clear restores smart scene');

await page.selectOption('#bgMotionSelect','photo-forest');
await page.evaluate(()=>ensureNaturePhoto('photo-forest'));
const modes=await page.locator('#textAnimSelect option').evaluateAll(a=>a.map(o=>o.value));
for(const mode of ['reveal','karaoke','lines','static'])assert(modes.includes(mode),mode);
await page.evaluate(()=>{surahSelect.value='94';ayahFrom.value='6';ayahTo.value='6';ayahText.value='﴿إِنَّ مَعَ الْعُسْرِ يُسْرًا﴾';insightText.value='اختبار تقني';});
for(const mode of ['reveal','karaoke']){
 await page.selectOption('#textAnimSelect',mode);
 assert(await page.evaluate(()=>{drawFrame(0,.2,'ayah',0,0);const a=canvas.toDataURL();drawFrame(0,.2,'ayah',.75,0);return a!==canvas.toDataURL();}));
 console.log('PASS text mode '+mode);
}
await page.locator('#localAudioInput').setInputFiles('/tmp/vis04-1b-recitation.mp3');
await page.locator('#insightAudioFile').setInputFiles('/tmp/vis04-1b-voice.wav');
await page.waitForFunction(()=>voiceReadyForVideo()&&!!processedInsightUrl,{},{timeout:20000});
console.log('PASS local recitation and voice processing');
await page.selectOption('#textAnimSelect','reveal');
await page.locator('#insightText').fill('الأمل والفرج');
await page.selectOption('#bgMotionSelect','auto-photo');
assert.equal(await page.evaluate(()=>resolvedBackground()),'photo-sunrise');
await page.evaluate(()=>ensureNaturePhoto(resolvedBackground()));
await page.locator('#testAnimBtn').click();
await page.waitForTimeout(900);
await page.locator('#testAnimBtn').click();
console.log('PASS quick preview');
const supported=await page.evaluate(()=>MediaRecorder.isTypeSupported('video/mp4')||MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,mp4a.40.2'));
assert(supported,'MP4 not supported by browser');
const downloadPromise=page.waitForEvent('download',{timeout:90000});
await page.locator('#renderBtn').click();
const download=await downloadPromise;
assert(download.suggestedFilename().endsWith('.mp4'),download.suggestedFilename());
await download.saveAs('/tmp/vis04-1b-output.mp4');
assert(fs.statSync('/tmp/vis04-1b-output.mp4').size>10000);
assert.deepEqual(errors,[]);
console.log('PASS MP4 export');
await context.close();
const swContext=await browser.newContext();
const swPage=await swContext.newPage();
await swPage.goto('http://127.0.0.1:8765/index.html');
await swPage.evaluate(()=>navigator.serviceWorker.ready);
await swPage.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:20000});
const cached=await swPage.evaluate(async()=>{const c=await caches.open('basiirat-ayah-v4.0-vis04-2-release1');return (await c.keys()).filter(r=>r.url.endsWith('.webp')).length;});
assert.equal(cached,6);await swContext.setOffline(true);await swPage.reload();assert(await swPage.locator('text=v4.0 · VIS-04.2').count());
console.log('PASS SW cache + offline reload');
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
