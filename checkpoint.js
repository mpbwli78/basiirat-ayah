// A single local job. The cursor and its media are advanced by the same transaction.
const ExportStore=(()=>{
  let db;
  function open(){
    if(db)return Promise.resolve(db);
    return new Promise((ok,no)=>{
      const r=indexedDB.open('basiirat_recitation_export',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('media');
      r.onsuccess=()=>{db=r.result;db.onversionchange=()=>{db.close();db=null};ok(db)};
      r.onerror=()=>no(r.error);
    });
  }
  async function tx(mode,work){
    const conn=await open();
    return new Promise((ok,no)=>{
      const t=conn.transaction('media',mode),s=t.objectStore('media');
      let result,cause;
      t.oncomplete=()=>ok(result?.result);
      t.onabort=()=>no(cause||t.error||Error('تعذر حفظ التقدم.'));
      try{result=work(s)}catch(e){cause=e;t.abort()}
    });
  }
  const read=k=>tx('readonly',s=>s.get(k));
  const remove=()=>tx('readwrite',s=>s.clear());
  async function begin(j,assets){
    await tx('readwrite',s=>{s.add(j,'job');s.add(assets,'assets')});
  }
  async function commit(j,part){
    const audio=!j.audio;
    if(!audio&&(part.start!==j.next||part.sizes.length!==Math.min(DirectCodec.block,j.frames-j.next)))throw Error('ترتيب جزء الفيديو غير صالح.');
    const next={...j,audio:true,next:audio?0:j.next+part.sizes.length};
    await tx('readwrite',s=>{s.add(part,audio?'audio':j.next);s.put(next,'job')});
    Object.assign(j,next);
  }
  return {read,begin,commit,remove};
})();
