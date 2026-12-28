// This script runs after the studio is initialized. The ordinary recorder remains available.
(()=>{
  const panel=$('resumeJob'),pause=$('pauseJob'),fallback=$('normalExport');
  const say=(m,k='')=>showStatus(renderStatus,m,k);
  const pauseError=Error('تم إيقاف التصدير.');
  const percent=j=>Math.floor(j.next*100/j.frames);
  let busy=false,paused=false;
  function title(j){
    return 'سورة '+SURAHS[j.item.s-1][0]+' · '+j.item.a1+'–'+j.item.a2+' · '+j.reader+' · '+(j.item.wide?'أفقي':'عمودي')+' · '+percent(j)+'%';
  }
  async function refresh(){
    try{
      const j=await ExportStore.read('job');
      panel.hidden=!j;
      if(j){
        $('savedJob').textContent=title(j);
        $('continueJob').textContent=j.next===j.frames?'تنزيل الفيديو المكتمل':'استئناف من آخر جزء محفوظ';
      }
    }catch{panel.hidden=true}
  }
  function stop(){if(paused||document.hidden)throw pauseError}
  function requestPause(){paused=true}
  function visibility(){if(document.hidden)requestPause()}
  async function exclusive(task){
    if(busy||exportBusy||batchBusy||xImageBusy||fetchBusy||isRecording||voiceBusy||ai03Busy)return;
    busy=true;
    try{
      await navigator.locks.request('basiirat-export-v1',{ifAvailable:true},async lock=>{
        if(!lock){say('التصدير مفتوح في نافذة أخرى.','err');return}
        if(!exportBusy&&!batchBusy&&!xImageBusy&&!fetchBusy)await task();
      });
    }catch(e){say('تعذر الوصول إلى التصدير المحفوظ. '+e.message,'err')}
    finally{busy=false;await refresh()}
  }
  function validate(j){
    const a=j.item;
    if(j.version!==1||!validProductionRange(a.s,a.a1,a.a2,true)||a.mode!=='recitation'||
       !Number.isInteger(j.next)||j.next<0||j.next>j.frames||(j.next!==j.frames&&j.next%DirectCodec.block)||
       j.width!==(a.wide?1920:1080)||j.height!==(a.wide?1080:1920)||
       !Array.from(reciterSelect.options).some(o=>o.value===a.reciter))throw Error('بيانات التصدير المحفوظ غير صالحة.');
    // Legacy checkpoints have no textMotion: continue them with the original static style.
    if(j.textMotion!==undefined&&recitationMotionMode(j.textMotion)!==j.textMotion)throw Error('حركة النص في التصدير المحفوظ غير صالحة.');
    if(j.episodeNumber!==undefined&&(!Number.isSafeInteger(j.episodeNumber)||j.episodeNumber<1||j.episodeNumber>999999))throw Error('رقم التلاوة المحفوظ غير صالح.');
    const rows=j.timeline?.rows;
    if(rows){
      const tl=makeVerseTimeline(rows.map(r=>r.text),rows.map(r=>r.end),a,a.ayahText);
      checkVerseDuration(tl,j.samples/j.rate);j.timeline=tl;
    }else if(a.a1!==a.a2||!a.ayahText.trim())throw Error('توقيت الآيات غير متاح.');
    // Missing map denotes a pre-07 checkpoint; it remains linear or static.
    if(j.pauseMap!=null&&!pauseMapValid(j.pauseMap,j.timeline,j.samples/j.rate))throw Error('خريطة الوقفات المحفوظة غير صالحة.');
  }
  async function loadBlob(url){
    const response=await fetch(url);if(!response.ok)throw Error('تعذرت قراءة الملف المحلي.');
    return response.blob();
  }
  async function prepare(){
    const profile=exportProfile(),item=currentArchiveItem();
    const safety=contentSafetyError();
    if(safety)throw Error(safety);
    if(!profile.platforms.length)throw Error('اختر منصة فيديو.');
    const snapshot=exportSnapshot();
    const bg=bgActiveUrl,kind=customBgVideo?'video':customBgImg?'image':'scene';
    let wav=await loadBlob(ayahAudioUrl);
    if(item.a1===item.a2){
      const ac=new AudioContext({sampleRate:48000});
      try{wav=audioBufferToWavBlob(await ac.decodeAudioData(await wav.arrayBuffer()))}
      finally{await ac.close()}
    }
    const info=await DirectCodec.inspect(wav),seconds=info.samples/info.rate;
    const measuredPauseMap=await ensureRecitationPauseClock();
    const pauseMap=measuredPauseMap&&pauseMapValid(measuredPauseMap,activeVerseTimeline(),seconds)?measuredPauseMap:null;
    if(measuredPauseMap&&!pauseMap){$('recitationPauseStatus').textContent='مدة ملف التصدير تختلف عن التحليل؛ التقدم زمني تقديري.';}
    const j={...info,item,width:profile.width,height:profile.height,platforms:profile.platforms,
      motion24:kind==='video'&&builtinMotion24(bgActiveLibraryId),
      timeline:activeVerseTimeline(),textMotion:recitationMotionMode(recitationMotionSelect.value),pauseMap,showVerseCounter:false,showVerseNumbers:true,version:1,reader:ai03Reader(),label:getRefString(),kind,
      scene:resolvedBackground(),theme:currentTheme,brand:brandFooterInput.value,cinema:cinemaStyleSelect.value,
      wave:waveToggle.checked,size:Number(ayahSizeSlider.value)||54,audio:false,next:0};
    validate(j);
    const durationError=platformDurationError(profile,Math.ceil(seconds*30)/30);
    if(durationError)throw Error(durationError);
    if(!await DirectCodec.supported(j))return null;
    const background=kind==='scene'?null:await loadBlob(bg);
    const expected=Math.ceil(seconds*616000);
    if(expected>=0xffffffff)throw Error('الحجم المتوقع أكبر من سعة MP4. اختر نطاقًا أقصر.');
    const need=expected+wav.size+(background?.size||0);
    const space=await navigator.storage?.estimate?.().catch(()=>null);
    if(space&&space.quota-space.usage<need)return null;
    if(snapshot!==exportSnapshot()||bg!==bgActiveUrl||contentSafetyError())throw Error('تغيّر المحتوى. أعد المحاولة.');
    if(!archivePermission(item,'video'))return false;
    if(!confirm('تصدير مباشر مع الاستئناف على هذا الجهاز. حجم الفيديو التقريبي '+Math.ceil(expected/1e6)+' م.ب. يحتاج الحفظ المؤقت إلى نحو '+Math.ceil(need/1e6)+' م.ب. إضافية. قد يعاد آخر جزء غير مكتمل. هل تتابع؟'))return false;
    j.episodeNumber=await reserveRecitationNumber(item);
    if(snapshot!==exportSnapshot()||bg!==bgActiveUrl||contentSafetyError())throw Error('تغيّر المحتوى. أعد المحاولة.');
    const assets={wav,background};
    await ExportStore.begin(j,assets);
    return j;
  }
  async function seek(v,time){
    const at=time%v.duration;
    if(v.readyState>=2&&!v.seeking&&Math.abs(v.currentTime-at)<.0001)return;
    await new Promise((ok,no)=>{
      const finish=err=>{clearTimeout(timer);v.onseeked=v.onerror=null;err?no(Error('تعذرت مزامنة الخلفية.')):ok()};
      const timer=setTimeout(()=>finish(true),15000);
      v.onseeked=()=>finish(v.readyState<2);v.onerror=()=>finish(true);v.currentTime=at;
    });
  }
  // The bundled 24 fps clips and 30 fps output align exactly every half second.
  // The following output frame still uses that same background. Never skip drawing the text.
  async function positionBackground(scene,i,t){
    const v=scene.video;
    if(scene.motion24===true && v.duration===8 && i%15===1 && scene.lastDrawIndex===i-1 &&
       v.paused && !v.seeking && v.readyState>=2 && Math.abs(v.currentTime-((i-1)/30)%8)<.0001)return;
    await seek(v,t);
    scene.lastDrawIndex=i;
  }
  async function surface(j,assets){
    const canvas=document.createElement('canvas');canvas.width=j.width;canvas.height=j.height;
    const ctx=canvas.getContext('2d',{alpha:false});
    const scene={...j,canvas,ctx,image:null,video:null};
    await Promise.all([document.fonts.load('700 54px Amiri','ع'),document.fonts.load('700 30px Cairo','ع')]);
    await document.fonts.ready;
    const pages=j.timeline?.rows.map(r=>j.showVerseNumbers===true?numberedAyahDisplay(r.text,j.item,r):{text:r.text,numbered:false})||[j.showVerseNumbers===true?numberedAyahDisplay(j.item.ayahText,j.item):{text:j.item.ayahText,numbered:false}];
    for(const page of pages){
      const l=fitVideoTextLayout(ctx,page.text,'',j.size,40,j.wave,true,!!j.item.wide,page.numbered);
      if(l.a.size<36||l.totalCardH>(j.item.wide?972:1372)||l.a.widest>l.innerMaxW)
        throw Error('آية أطول من مساحة العرض. لم يُقص النص. اختر نطاقًا آخر.');
    }
    if(j.kind==='video'){
      const p=await bgPrepareVideo(assets.background);scene.video=p.video;scene.url=p.url;
    }else if(j.kind==='image'){
      const img=new Image(),url=URL.createObjectURL(assets.background);
      try{img.src=url;await img.decode();scene.image=img}finally{URL.revokeObjectURL(url)}
    }else if(Object.hasOwn(PHOTO_SCENES,j.scene)&&!await ensureNaturePhoto(j.scene))throw Error('تعذر تحميل الخلفية. أعد المحاولة عند اتصال الشبكة.');
    return scene;
  }
  async function work(j){
    const sessionStart=performance.now(),rebuild=j.next===j.frames,continued=j.next>0||j.audio;
    validate(j);
    let a=j.audio?await ExportStore.read('audio'):null;
    if(j.next<j.frames){
      const assets=await ExportStore.read('assets');
      const info=await DirectCodec.inspect(assets.wav);
      if(Object.keys(info).some(k=>info[k]!==j[k])||!await DirectCodec.supported(j))throw Error('الصوت أو الترميز غير متوافق مع التصدير المحفوظ.');
      stop();
      if(j.audio&&(!a||a.levels?.length!==j.frames))throw Error('تعذر التحقق من الصوت المحفوظ.');
      const scene=await surface(j,assets);
      try{
        if(!j.audio){
          say('تجهيز التلاوة مرة واحدة …');
          a=await DirectCodec.sound(j,assets.wav,stop);await ExportStore.commit(j,a);
        }
        const first=j.next?await ExportStore.read(0):null;
        let config=first?.config;
        const draw=async(i,t)=>{
          if(scene.video)await positionBackground(scene,i,t);
          stop();
          drawFrame(t,a.levels[i]/255,'ayah',0,0,t,scene);
          return scene.canvas;
        };
        while(j.next<j.frames){
          stop();
          say('تصدير مباشر · المحفوظ '+percent(j)+'% · يمكنك الإيقاف والاستئناف.');
          const b=await DirectCodec.picture(j,j.next,draw,stop);
          config??=b.config;
          if(config.length!==b.config.length||!config.every((x,i)=>x===b.config[i]))throw Error('تغير ترميز الفيديو. لم يُدمج جزء مختلف.');
          await ExportStore.commit(j,b);
          progressFill.style.width=percent(j)+'%';
        }
      }finally{if(scene.video)bgDisposeVideo(scene.video,scene.url)}
    }
    stop();say('التحقق من الأجزاء وتجهيز ملف MP4 واحد …');
    const blocks=[];
    for(let i=0;i<j.frames;i+=DirectCodec.block){
      stop();const b=await ExportStore.read(i);
      if(!b||b.start!==i||b.sizes.length!==Math.min(DirectCodec.block,j.frames-i))throw Error('جزء مفقود. لم يُنزّل ملف ناقص.');
      blocks.push(b);
    }
    const file=directMovie(j,blocks,a),x=j.item;
    stop();
    const name='basiirat-recitation-'+x.s+'-'+x.a1+'-'+x.a2+'-'+x.reciter+(x.wide?'-16x9':'')+'.mp4';
    archiveDownload(file,name,'video',j.platforms,{...x,episodeNumber:j.episodeNumber});
    const timing=rebuild?'زمن إعادة التجميع':continued?'زمن هذه الجلسة بعد الاستئناف':'زمن التصدير المباشر';
    say(timing+' '+exportElapsed(sessionStart)+' · تم طلب التنزيل. تحقق من الملف ثم احذف النسخة المؤقتة لتحرير المساحة.','ok');
  }
  async function run(resume){
    let normal=false;
    await exclusive(async()=>{
      let saved;
      try{saved=await ExportStore.read('job')}catch(e){
        if(resume)throw e;
        normal=true;return;
      }
      if(!resume&&saved){say('يوجد تصدير محفوظ. استأنفه أو احذف تقدمه قبل بدء تصدير جديد.','err');return}
      if(resume&&!saved)return;
      if(resume&&!confirm('استئناف النسخة المحفوظة بإعداداتها الأصلية؟ '+title(saved)))return;
      paused=false;
      stopContentPreview();
      if(previewAnimId){cancelAnimationFrame(previewAnimId);previewAnimId=null;testAnimBtn.textContent='▶ معاينة سريعة'}
      exportBusy=true;const unlock=lockContentControls(),wake=startProductionWakeLock(navigator,document,(m)=>{
        $('productionWakeStatus').textContent=m?'عند مغادرة الصفحة يُستأنف التصدير من آخر جزء مكتمل بعد عودتك.':'';
      });
      pause.hidden=false;pause.disabled=false;panel.hidden=true;fallback.hidden=true;
      progressBar.style.display='block';progressFill.style.width=(saved?percent(saved):0)+'%';
      document.addEventListener('visibilitychange',visibility);window.addEventListener('pagehide',requestPause);
      try{
        say('فحص المحرك وتجهيز التصدير …');
        const j=saved||await prepare();
        if(j===null){normal=true;return}
        if(!j){say('أُلغي التصدير.');return}
        if(j.episodeNumber!=null&&await reserveRecitationNumber(j.item)!==j.episodeNumber)throw Error('رقم التلاوة المحفوظ يتعارض مع السجل الحالي؛ لم يتغير الفيديو المحفوظ.');
        await work(j);
      }catch(e){
        const job=await ExportStore.read('job').catch(()=>null);
        const note=job?' آخر تقدم محفوظ '+percent(job)+'%.':'';
        say((paused||e===pauseError?'توقف التصدير.':e.name==='QuotaExceededError'?'المساحة غير كافية.':e.message)+note,paused?'':'err');
      }finally{
        document.removeEventListener('visibilitychange',visibility);window.removeEventListener('pagehide',requestPause);
        pause.hidden=true;wake?.();unlock();exportBusy=false;fallback.hidden=!recitationOnly();updateSEO();
      }
    });
    if(normal&&!document.hidden&&confirm('الترميز المباشر أو مساحة الحفظ غير متاحين. هل تستخدم التسجيل العادي دون استئناف؟'))await renderAndDownload();
  }
  pause.onclick=requestPause;
  $('continueJob').onclick=()=>run(true);
  $('discardJob').onclick=()=>exclusive(async()=>{
    if(confirm('حذف التصدير المؤقت فقط؟ لن يتأثر الملف المنزّل أو المسودات.')){
      await ExportStore.remove();say('تم تحرير مساحة التصدير المؤقت.');progressBar.style.display='none';
    }
  });
  fallback.onclick=()=>{if(!busy&&!batchBusy)renderAndDownload()};
  window.startStudioExport=()=>{
    if(!recitationOnly())return renderAndDownload();
    if(!navigator.locks||!window.indexedDB||!window.VideoEncoder||!window.AudioEncoder||typeof DirectCodec==='undefined'||typeof directMovie==='undefined'){
      if(confirm('هذا المتصفح لا يدعم المحرك المباشر. استخدام التسجيل العادي دون استئناف؟'))return renderAndDownload();
      return;
    }
    return run(false);
  };
  refresh();
})();
