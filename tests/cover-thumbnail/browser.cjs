'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage']});
 try{
 const context=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const audio=fs.readFileSync('/tmp/cover-fixture.mp3');
 // Isolated technical fixtures, never publish or modify live content.
 await page.route('https://api.alquran.cloud/**',route=>route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({data:{surah:{number:94},numberInSurah:6,text:'إِنَّ مَعَ الْعُسْرِ يُسْرًا'}})}));
 await page.route('https://everyayah.com/**',route=>route.fulfill({status:200,contentType:'audio/mpeg',headers:{'access-control-allow-origin':'*'},body:audio}));
 await page.goto('http://127.0.0.1:8765/index.html');
 await page.waitForFunction(()=>typeof ai03CommitReplacement==='function');
 await page.evaluate(()=>{
  const source=ref=>({revision:'79cb1cf',rows:[{a:ref.a1,translation:'fixture source only'}]});
  tafsirReferencePanel={...tafsirReferencePanel,verified:async ref=>source(ref),peekVerified:ref=>source(ref),sync:()=>{}};
 });
 const item={s:94,a1:6,a2:6,hook:'غلاف اختباري للتأكد من سلامة العرض',ins:'نص تقني للاختبار فقط'};
 assert(await page.evaluate(item=>applyBatchItem(item),item));
 await page.evaluate(item=>{
  const d={...item,revision:'79cb1cf',evidence:[{verse:6,quote:'fixture source only'}]};
  const k=ai03Key(item);
  saveBatchItems([{...item,state:'pending',selected:true,detail:'',exportedAt:null}]);
  localStorage.setItem(seriesStorage,JSON.stringify({'94:6:6':36}));
  ai03Write('drafts',{[k]:d});ai03Write('approved',{[k]:{key:k,revision:'79cb1cf',review:'PASS',human:true,evidence:JSON.stringify(d.evidence),ayah:ayahText.value.trim(),reason:'fixture only',at:new Date().toISOString()}});
  updateSEO();
 },item);
 assert.equal(await page.evaluate(()=>ai03Ready()),'');
 await page.selectOption('#bgMotionSelect','nature-sea');await page.selectOption('#textAnimSelect','static');
 if(process.env.STRICT_MP4==='1')await page.locator('[name="exportPlatform"][value="facebook"]').check();
 await page.waitForFunction(()=>audioPlayer.readyState>=1&&Number.isFinite(audioPlayer.duration));
 await page.evaluate(()=>{$('coverPanel').open=true;});await page.waitForFunction(()=>!!$('coverImage').querySelector('canvas'));
 assert.deepEqual(await page.evaluate(()=>{const c=$('coverImage').querySelector('canvas'),s=episodeCoverSpec();return [c.width,c.height,s.number,s.title,s.key]}),[1080,1920,36,item.hook,'94:6:6']);
 // Confirm on the actual canvas that the title is untruncated and all text
 // sits inside the centered 1:1 crop, including worst-case long title.
 const layout=await page.evaluate(()=>{
   const title='عنوان اختباري طويل '.repeat(8).trim(),s={...episodeCoverSpec(),title};
   const calls=[],original=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(t,x,y,max){
     if(this.canvas.width===1080&&this.canvas.height===1920){
       const m=this.measureText(t);
       calls.push({t,y,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent,width:Math.min(m.width,max||m.width)});
     }
     return original.apply(this,arguments);
   };
   try{paintEpisodeCover(s);}finally{CanvasRenderingContext2D.prototype.fillText=original;}
   return {title,calls};
 });
 const titleLines=layout.calls.filter(x=>x.y>600&&x.y<1200);
 assert.equal(titleLines.map(x=>x.t).join(' '),layout.title);
 assert(layout.calls.every(x=>x.top>=420&&x.bottom<=1500&&x.width<=870),JSON.stringify(layout.calls));
 console.log('PASS actual preview shows title, range, number; full long title within centered square crop');
 await page.evaluate(()=>{$('includeCover').checked=false;$('includeCover').dispatchEvent(new Event('change'));});
 assert.equal(await page.evaluate(()=>recordingTimes(false,20,0,false,false).lead),.12);
 await page.waitForFunction(()=>$('coverNote').textContent.includes('غير مضمّن'));
 await page.evaluate(()=>{$('includeCover').checked=true;$('includeCover').dispatchEvent(new Event('change'));});
 await page.waitForFunction(()=>$('coverNote').textContent.includes('0 ثانية'));
 assert.equal(await page.evaluate(()=>recordingTimes(false,20,0,false,true).lead),1.2);
 await page.waitForFunction(()=>$('durationEstimate').textContent.includes('الغلاف 1.2'));
 const pngPromise=page.waitForEvent('download',{timeout:15000});
 await page.evaluate(()=>refreshEpisodeCover(true));
 const png=await pngPromise;assert.equal(png.suggestedFilename(),'basiirat-cover-36.png');await png.saveAs('/tmp/cover-preview.png');
 const data=fs.readFileSync('/tmp/cover-preview.png');assert.equal(data.readUInt32BE(16),1080);assert.equal(data.readUInt32BE(20),1920);
 console.log('PASS preview PNG downloaded and cover toggle updates estimate');
 const videoPromise=page.waitForEvent('download',{timeout:90000});
 await page.locator('#renderBtn').click();
 const video=await videoPromise;const name=video.suggestedFilename();
 assert.match(name,/^basiirat-ayah-94-6\.(mp4|webm)$/);
 if(process.env.STRICT_MP4==='1')assert(name.endsWith('.mp4'),name);
 await video.saveAs('/tmp/cover-output.video');await page.waitForFunction(()=>!exportBusy);
 assert(await page.evaluate(()=>findArchive(currentArchiveItem(),'video').exact.outputs.video.status==='requested'));
 assert.deepEqual(errors,[]);console.log('PASS actual export '+name);
 await context.close();
 const swContext=await browser.newContext(),swPage=await swContext.newPage();await swPage.goto('http://127.0.0.1:8765/index.html');
 await swPage.evaluate(()=>navigator.serviceWorker.ready);await swPage.waitForFunction(()=>!!navigator.serviceWorker.controller,{},{timeout:20000});
 assert(await swPage.evaluate(async()=>await caches.has('basiirat-ayah-v4.0-cover-thumb1')));
 await swContext.setOffline(true);await swPage.reload();assert(await swPage.locator('text=v4.0 · AI-03-BATCH').count());console.log('PASS updated service worker offline reload');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
