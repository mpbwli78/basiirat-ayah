// Flat MP4, AVC without frame reordering, AAC-LC. Media stays in Blob storage.
function directMovie(job,video,audio) {
  const check=b=>{if(!b)throw Error('تعذر التحقق من تسلسل الفيديو أو الصوت. لم يُحفظ ملف ناقص.')};
  const bytes=(...xs)=>Uint8Array.from(xs),zero=n=>new Uint8Array(n);
  const str=x=>new TextEncoder().encode(x);
  function array(xs) {
    const b=zero(xs.length*4),v=new DataView(b.buffer);
    xs.forEach((n,i)=>{check(Number.isSafeInteger(n)&&n>=0&&n<=0xffffffff);v.setUint32(i*4,n)});
    return b;
  }
  const words=(...xs)=>array(xs),short=n=>bytes(n>>8,n);
  function join(...parts) {
    const b=zero(parts.reduce((n,p)=>n+p.length,0));let pos=0;
    for(const p of parts){b.set(p,pos);pos+=p.length}return b;
  }
  const box=(t,...p)=>{const b=join(...p);return join(words(8+b.length),str(t),b)};
  const full=(t,f,...p)=>box(t,words(f),...p);
  const matrix=words(65536,0,0,0,65536,0,0,0,1073741824);
  const ftyp=box('ftyp',str('isom'),words(512),str('isomiso2avc1mp41'));
  const {width:w,height:h,rate,channels,frames,samples}=job;
  check(video.length&&audio&&audio.config.length>=2&&[1,2].includes(channels));
  const duration=Math.round(samples*1000/rate);
  check(frames===Math.ceil(samples*30/rate)&&duration>0);
  const desc=(tag,p)=>{check(p.length<128);return join(bytes(tag,p.length),p)};
  const dec=desc(4,join(bytes(64,21,0,0,0),words(192000,128000),desc(5,audio.config)));
  const esds=full('esds',0,desc(3,join(bytes(0,2,0),dec,desc(6,bytes(2)))));
  const sound=box('mp4a',zero(6),short(1),zero(8),short(channels),short(16),zero(4),words(rate*65536),esds);
  const visual=box('avc1',zero(6),short(1),zero(16),short(w),short(h),words(4718592,4718592,0),short(1),zero(32),short(24),short(65535),box('avcC',video[0].config));
  const dinf=box('dinf',full('dref',0,words(1),full('url ',1)));
  function track(v,start) {
    const blocks=v?video:[audio],sizes=[],keys=[],chunks=[],offsets=[];
    let lastCount=0,offset=start;
    for(const b of blocks){
      check(b.sizes.length&&b.sizes.every(n=>Number.isInteger(n)&&n>0)&&b.sizes.reduce((a,n)=>a+n,0)===b.blob.size);
      if(v){
        check(b.start===sizes.length&&b.keys[0]===0&&b.config[0]===1&&b.config.length===video[0].config.length&&b.config.every((x,i)=>x===video[0].config[i]));
        for(const k of b.keys){check(k>=0&&k<b.sizes.length);keys.push(sizes.length+k+1)}
      }
      for(const n of b.sizes)sizes.push(n);
      offsets.push(offset);offset+=b.blob.size;
      if(lastCount!==b.sizes.length){lastCount=b.sizes.length;chunks.push(offsets.length,lastCount,1)}
    }
    const ticks=sizes.length*(v?1:1024),skip=v?0:audio.skip;
    check(v?sizes.length===frames:skip>=0&&ticks>=samples+skip&&ticks-samples-skip<3072);
    const stbl=box('stbl',full('stsd',0,words(1),v?visual:sound),
      full('stts',0,words(1,sizes.length,v?1:1024)),
      v?full('stss',0,words(keys.length),array(keys)):zero(0),
      full('stsc',0,words(chunks.length/3),array(chunks)),
      full('stsz',0,words(0,sizes.length),array(sizes)),full('stco',0,words(offsets.length),array(offsets)));
    const minf=box('minf',v?full('vmhd',1,zero(8)):full('smhd',0,zero(4)),dinf,stbl);
    const mdia=box('mdia',full('mdhd',0,words(0,0,v?30:rate,ticks),short(0x55c4),short(0)),
      full('hdlr',0,words(0),str(v?'vide':'soun'),zero(13)),minf);
    return box('trak',full('tkhd',7,words(0,0,v?1:2,0,duration),zero(12),short(v?0:256),short(0),matrix,words(v?w*65536:0,v?h*65536:0)),
      box('edts',full('elst',0,words(1,duration,skip,65536))),mdia);
  }
  const size=video.reduce((s,b)=>s+b.blob.size,audio.blob.size);
  const movie=start=>box('moov',full('mvhd',0,words(0,0,1000,duration,65536),short(256),zero(10),matrix,zero(24),words(3)),
    track(true,start),track(false,start+size-audio.blob.size));
  const start=ftyp.length+movie(0).length+8;
  check(start+size<=0xffffffff);
  const moov=movie(start);check(ftyp.length+moov.length+8===start);
  return new Blob([ftyp,moov,words(8+size),str('mdat'),...video.map(v=>v.blob),audio.blob],{type:'video/mp4'});
}
