const { chromium } = require('playwright');
const fs=require('fs');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});
const context=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
const page=await context.newPage();
const errors=[];page.on('pageerror',e=>errors.push(e.message));
page.on('dialog',d=>d.accept());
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

// VIS-05.1 negative scenarios: intercepted deterministic provider responses.
const audio=fs.readFileSync('/tmp/vis04-1b-recitation.mp3');
let textMode='ok',audioMode='ok',delayed=false,requests=[];
await page.route('https://api.alquran.cloud/**',async route=>{
 const m=route.request().url().match(/ayah\/(\d+):(\d+)\//);const s=Number(m[1]),a=Number(m[2]);
 requests.push('text:'+s+':'+a);
 if(delayed&&a===5)await new Promise(r=>setTimeout(r,500));
 if(textMode==='fail'||(textMode==='partial'&&a===6))return route.fulfill({status:503,body:'unavailable'}).catch(()=>{});
 return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({data:{surah:{number:s},numberInSurah:textMode==='wrong'?a+1:a,text:a===5?'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا':'إِنَّ مَعَ الْعُسْرِ يُسْرًا'}})}).catch(()=>{});
});
await page.route('https://everyayah.com/**',route=>{
 const url=route.request().url();requests.push('audio:'+url);
 if(audioMode==='fail'||(audioMode==='partial'&&url.endsWith('094006.mp3')))return route.fulfill({status:503,body:'unavailable'});
 return route.fulfill({status:200,contentType:'audio/mpeg',headers:{'access-control-allow-origin':'*'},body:audio});
});
const choose=async(a,b=a)=>page.evaluate(([a,b])=>{surahSelect.value='94';ayahFrom.value=String(a);ayahTo.value=String(b);return fetchAyahAndAudio();},[a,b]);
let downloadCount=0;page.on('download',()=>downloadCount++);
assert(await choose(6));assert.equal(await page.evaluate(()=>contentSafetyError()),'');
console.log('PASS current reference complete');
textMode='fail';assert.equal(await choose(5),false);
assert(await page.evaluate(()=>!ayahText.value&&!ayahAudioUrl&&!verifiedRecitation));
assert.equal(await page.evaluate(()=>renderAndDownload()),false);assert.equal(downloadCount,0);
console.log('PASS failed text cannot reuse previous verse or audio');
textMode='wrong';assert.equal(await choose(6),false);assert(await page.evaluate(()=>!verifiedText&&!ayahAudioUrl));
console.log('PASS wrong verse metadata rejected');
textMode='partial';assert.equal(await choose(5,6),false);assert(await page.evaluate(()=>!ayahText.value&&!verifiedText&&!ayahAudioUrl));
console.log('PASS partial verse range rejected');
textMode='ok';audioMode='partial';assert.equal(await choose(5,6),false);
assert(await page.evaluate(()=>validText(selectedReference())&&!ayahAudioUrl&&!verifiedRecitation));
assert.equal(await page.evaluate(()=>renderAndDownload()),false);
console.log('PASS partial recitation rejected');
audioMode='ok';delayed=true;
await page.evaluate(()=>{ayahFrom.value='5';ayahTo.value='5';window.oldFetch=fetchAyahAndAudio();});
await page.waitForTimeout(80);assert(await choose(6));await page.evaluate(()=>window.oldFetch);
assert(await page.evaluate(()=>verifiedText.key==='94:6:6'&&verifiedRecitation.key==='94:6:6'&&!fetchBusy));
delayed=false;console.log('PASS superseded request cannot overwrite current selection');
await page.locator('#ayahText').fill('نص غير مؤكد');
assert.equal(await page.evaluate(()=>renderAndDownload()),false);
assert(await page.evaluate(()=>!verifiedText&&!ayahAudioUrl));
console.log('PASS edited text invalidates prior audio');
await page.locator('#ayahText').fill('﴿إِنَّ مَعَ الْعُسْرِ يُسْرًا﴾');
await page.locator('#confirmAyahTextBtn').click();
assert(await page.evaluate(()=>validText(selectedReference())&&!verifiedRecitation));
await page.locator('#localAudioInput').setInputFiles('/tmp/vis04-1b-recitation.mp3');
await page.waitForFunction(()=>verifiedRecitation?.source==='manual');
assert.equal(await page.evaluate(()=>contentSafetyError()),'');
console.log('PASS explicit manual text and audio recovery');
await page.locator('#insightText').fill('الأمل والفرج');
await page.locator('#insightAudioFile').setInputFiles('/tmp/vis04-1b-voice.wav');
await page.waitForFunction(()=>voiceReadyForVideo()&&!!processedInsightUrl,{},{timeout:20000});
await page.locator('#insightText').fill('نص آخر');
assert(await page.evaluate(()=>!!rawInsightBlob&&!voiceReadyForVideo()&&!!contentSafetyError()));
assert.equal(await page.evaluate(()=>renderAndDownload()),false);
console.log('PASS narration cannot silently follow changed insight');
await page.locator('#clearInsightAudioBtn').click();
assert(await page.evaluate(()=>!rawInsightBlob&&!voiceEpisode));
console.log('PASS explicit narration removal restores safety');
await page.evaluate(()=>{localStorage.setItem('basiirat_batch_v4',JSON.stringify([{s:94,a1:5,a2:5,hook:'اختبار',ins:'الصبر'},{s:94,a1:6,a2:6,hook:'اختبار',ins:'الأمل'}]));renderBatchQueue(getBatchItems());});
textMode='fail';requests=[];
await page.evaluate(()=>renderBatchAllBtn.click());
await page.waitForFunction(()=>!batchBusy&&renderStatus.textContent.includes('توقف التوليد'));
assert(!requests.includes('text:94:6'));assert.equal(downloadCount,0);
console.log('PASS batch stops on first failed episode without false completion');
assert.deepEqual(await page.evaluate(()=>getBatchItems().map(i=>i.state)),['failed','pending']);
console.log('PASS per-row failure and unattempted status');
textMode='ok';requests=[];
let batchDownload=page.waitForEvent('download',{timeout:90000});
await page.evaluate(()=>retryFailedBatchBtn.click());
let firstBatchFile=await batchDownload;
assert(firstBatchFile.suggestedFilename().includes('94-5.'));
assert.equal(await firstBatchFile.failure(),null);
await page.waitForFunction(()=>!batchBusy&&getBatchItems()[0].state==='exported',{},{timeout:90000});
assert.deepEqual(await page.evaluate(()=>getBatchItems().map(i=>i.state)),['exported','pending']);
assert(!requests.includes('text:94:6'));
console.log('PASS failed-only retry creates one real video');
await page.reload();await page.evaluate(()=>document.fonts.ready);
assert.deepEqual(await page.evaluate(()=>getBatchItems().map(i=>i.state)),['exported','pending']);
assert(await page.locator('#queueContainer input').first().isDisabled());
console.log('PASS persisted progress after reload');
await page.evaluate(()=>{const items=getBatchItems();items[1].selected=false;saveBatchItems(items);renderBatchQueue(items);});
assert(await page.locator('#renderBatchAllBtn').isDisabled());
assert.equal(await page.evaluate(()=>getBatchItems()[1].selected),false);
await page.evaluate(()=>selectPendingBatchBtn.click());
assert.equal(await page.evaluate(()=>getBatchItems()[1].selected),true);
console.log('PASS explicit selection and completed row exclusion');
requests=[];batchDownload=page.waitForEvent('download',{timeout:90000});
await page.evaluate(()=>renderBatchAllBtn.click());
let secondBatchFile=await batchDownload;
assert(secondBatchFile.suggestedFilename().includes('94-6.'));
assert.equal(await secondBatchFile.failure(),null);
await page.waitForFunction(()=>!batchBusy&&getBatchItems()[1].state==='exported',{},{timeout:90000});
assert(!requests.includes('text:94:5'));
assert.equal(downloadCount,2);
assert(await page.locator('#renderBatchAllBtn').isDisabled());
assert(await page.locator('#retryFailedBatchBtn').isDisabled());
console.log('PASS resume exports only remaining row; no duplicate successful download');
await page.evaluate(()=>runBatch('pending'));
assert.equal(downloadCount,2);
assert.equal(await page.evaluate(()=>preserveBatchProgress(getBatchItems().map(i=>({...i,state:'pending'})),getBatchItems()).every(i=>i.state==='exported')),true);
console.log('PASS repeated action and same-list import preserve successes');
await page.evaluate(()=>{const items=getBatchItems();items.push({...items[1],hook:'حلقة متوقفة',state:'running',selected:true});saveBatchItems(items);});
await page.reload();
assert.equal(await page.evaluate(()=>getBatchItems()[2].state),'interrupted');
assert(await page.locator('#renderBatchAllBtn').isDisabled());
console.log('PASS interrupted download is not silently regenerated');
await page.evaluate(()=>{const items=getBatchItems();items.pop();items.push({s:94,a1:6,a2:6,hook:'اختبار آخر',ins:'الأمل',state:'pending',selected:true});saveBatchItems(items);renderBatchQueue(items);});

textMode='ok';assert(await choose(6));
await page.locator('#insightText').fill('الأمل والفرج');
await page.locator('#insightAudioFile').setInputFiles('/tmp/vis04-1b-voice.wav');
await page.waitForFunction(()=>voiceReadyForVideo()&&!!processedInsightUrl,{},{timeout:20000});
await page.evaluate(()=>renderBatchAllBtn.click());
assert(await page.evaluate(()=>!batchBusy&&renderStatus.textContent.includes('التسجيل نفسه')));
assert.equal(downloadCount,2);
console.log('PASS batch refuses to reuse a narration');


await page.selectOption('#textAnimSelect','reveal');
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
const cached=await swPage.evaluate(async()=>{const c=await caches.open('basiirat-ayah-v4.0-vis05-2-release1');return (await c.keys()).filter(r=>r.url.endsWith('.webp')).length;});
assert.equal(cached,6);await swContext.setOffline(true);await swPage.reload();assert(await swPage.locator('text=v4.0 · VIS-05.2').count());
console.log('PASS SW cache + offline reload');
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
