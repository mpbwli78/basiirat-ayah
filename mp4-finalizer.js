// Restricted ISO BMFF finalizer for the browser's self-contained AVC/AAC recording.
// Never transcode, never silently save an unsupported or incomplete movie.
function finalizeMp4Bytes(bytes, expectedSeconds) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fail = m => { throw Error('MP4: '+m); };
  const check = (ok,m) => { if(!ok) fail(m); };
  const u = p => view.getUint32(p), i = p => view.getInt32(p);
  const q = p => { const v=Number(view.getBigUint64(p)); check(Number.isSafeInteger(v),'large offset'); return v; };
  const type = p => String.fromCharCode(...bytes.subarray(p,p+4));
  function boxes(start,end) {
    const list=[];
    while(start<end) {
      check(start+8<=end,'truncated box'); let size=u(start), h=8;
      if(size===1){check(start+16<=end,'truncated large box');size=q(start+8);h=16;}
      if(size===0)size=end-start;
      check(size>=h&&size<=end-start,'invalid box size');
      list.push({t:type(start+4),s:start,p:start+h,e:start+size});start+=size;
    } return list;
  }
  const kids = b => boxes(b.p,b.e);
  function one(list,t){const a=list.filter(x=>x.t===t);check(a.length===1,'expected one '+t);return a[0];}
  const raw = b => bytes.subarray(b.s,b.e);
  const ver=b=>bytes[b.p], flags=b=>u(b.p)&0xffffff;
  const cat=(...a)=>{const out=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let p=0;for(const x of a){out.set(x,p);p+=x.length;}return out;};
  const wordArray=a=>{const out=new Uint8Array(a.length*4),d=new DataView(out.buffer);a.forEach((x,k)=>{check(Number.isInteger(x)&&x>=-2147483648&&x<=0xffffffff,'integer overflow');d.setUint32(k*4,x);});return out;};
  const words=(...a)=>wordArray(a);
  const box=(t,...a)=>cat(words(8+a.reduce((n,x)=>n+x.length,0)),Uint8Array.from(t,c=>c.charCodeAt(0)),...a);
  const full=(t,v,...a)=>box(t,words(v<<24),...a);
  const entries=(t,rows,v=0)=>full(t,v,words(rows.length),wordArray(rows.flat()));
  const runs=values=>{const a=[];for(const v of values){const last=a[a.length-1];if(last&&last[1]===v)last[0]++;else a.push([1,v]);}return a;};
  const durationInfo=(b,track=false)=>{check(ver(b)===0||ver(b)===1,'header version');const wide=ver(b)===1;return {wide,scale:track?null:u(b.p+(wide?20:12)),pos:b.p+(track?(wide?28:20):(wide?24:16))};};
  const dur=(b,track=false)=>{const h=durationInfo(b,track);return h.wide?q(h.pos):u(h.pos);};
  function patch(b,n,track=false){const h=durationInfo(b,track),a=new Uint8Array(raw(b)),d=new DataView(a.buffer),p=h.pos-b.s;if(h.wide)d.setBigUint64(p,BigInt(n));else{check(n<=0xffffffff,'duration overflow');d.setUint32(p,n);}return a;}
  const top=boxes(0,bytes.length), moov=one(top,'moov'), ftyp=one(top,'ftyp'), mc=kids(moov), mvhd=one(mc,'mvhd'), movieScale=durationInfo(mvhd).scale;
  const mdats=top.filter(b=>b.t==='mdat');check(movieScale>0&&mdats.length,'missing media');
  const fragments=top.filter(b=>b.t==='moof');
  const tracks=mc.filter(b=>b.t==='trak').map(b=>{
    const tc=kids(b),tkhd=one(tc,'tkhd'),mdia=one(tc,'mdia'),dc=kids(mdia),mdhd=one(dc,'mdhd'),minf=one(dc,'minf'),ic=kids(minf),stbl=one(ic,'stbl'),sc=kids(stbl),stsd=one(sc,'stsd'),handler=type(one(dc,'hdlr').p+8),id=u(tkhd.p+(ver(tkhd)===1?20:12)),scale=durationInfo(mdhd).scale;
    const codec=type(stsd.p+12);check(u(stsd.p+4)===1&&scale>0&&((handler==='vide'&&['avc1','avc3'].includes(codec))||(handler==='soun'&&codec==='mp4a')),'unsupported track or codec');
    return {b,tc,tkhd,mdia,dc,mdhd,minf,ic,stbl,sc,stsd,handler,id,scale,samples:[],chunks:[]};
  });
  check(tracks.length===2&&new Set(tracks.map(t=>t.handler)).size===2&&new Set(tracks.map(t=>t.id)).size===2,'expected one video and one audio');
  check(Number.isFinite(expectedSeconds)&&expectedSeconds>0,'invalid expected duration');
  function validateSeconds(movie,ts){
    const tolerance=Math.max(1.5,expectedSeconds*0.05);
    const details=' (recorded='+expectedSeconds.toFixed(3)+'s; movie='+movie.toFixed(3)+'s; '+tracks.map((t,k)=>(t.handler==='vide'?'video':'audio')+'='+ts[k].toFixed(3)+'s').join('; ')+'; tolerance='+tolerance.toFixed(3)+'s; max track/movie gap=1.500s)';
    check(movie>0&&Math.abs(movie-expectedSeconds)<=tolerance,'movie duration differs from recording'+details);
    for(const n of ts)check(n>0&&Math.abs(n-expectedSeconds)<=tolerance&&Math.abs(n-movie)<=1.5,'track duration differs from recording'+details);
  }
  if(!fragments.length){
    check(!mc.some(b=>b.t==='mvex'),'empty fragmented movie');
    for(const t of tracks){const stts=one(t.sc,'stts'),stsz=one(t.sc,'stsz'),count=u(stsz.p+8);let ticks=0,total=0,n=u(stts.p+4);check(stts.p+8+n*8===stts.e&&count>0,'invalid flat sample tables');for(let k=0;k<n;k++){const p=stts.p+8+k*8,c=u(p),d=u(p+4);check(c>0&&d>0,'empty timing');total+=c;ticks+=c*d;}check(total===count&&Math.abs(ticks-dur(t.mdhd))<=t.scale*0.1,'inconsistent flat sample timing');check(t.sc.some(b=>b.t==='stco'||b.t==='co64'),'missing chunk offsets');}
    validateSeconds(dur(mvhd)/movieScale,tracks.map(t=>dur(t.tkhd,true)/movieScale));return [bytes];
  }
  const mvex=one(mc,'mvex'),defaults=new Map();
  for(const b of kids(mvex).filter(x=>x.t==='trex')){check(b.e-b.p===24,'invalid trex');defaults.set(u(b.p+4),{desc:u(b.p+8),duration:u(b.p+12),size:u(b.p+16),flag:u(b.p+20)});}
  for(const t of tracks){check(!t.tc.some(b=>b.t==='edts'),'fragmented edit lists unsupported');check(u(one(t.sc,'stsz').p+8)===0,'mixed flat and fragmented samples');}
  for(const m of fragments){
    for(const traf of kids(m).filter(b=>b.t==='traf')){
      const fc=kids(traf),h=one(fc,'tfhd'),f=flags(h),id=u(h.p+4),t=tracks.find(x=>x.id===id),def=defaults.get(id);check(t&&def,'unknown track');check(ver(h)===0&&(f&~0x02003b)===0,'unsupported fragment header');
      let p=h.p+8,base=m.s; if(f&1){base=q(p);p+=8;}else check(f&0x020000,'implicit data base unsupported');
      const desc=f&2?u(p):def.desc;if(f&2)p+=4;check(desc===1,'sample description changed');
      const dd=f&8?u(p):def.duration;if(f&8)p+=4;const ds=f&16?u(p):def.size;if(f&16)p+=4;const df=f&32?u(p):def.flag;if(f&32)p+=4;check(p===h.e,'invalid fragment header');
      const dt=one(fc,'tfdt');check(ver(dt)===0||ver(dt)===1,'decode time version');let clock=ver(dt)===1?q(dt.p+4):u(dt.p+4),offset=null;
      for(const r of fc.filter(b=>b.t==='trun')){
        const rf=flags(r),rv=ver(r),n=u(r.p+4);
        const supportedRun=(rv===0||rv===1)&&(rf&~0xf05)===0&&n<=1000000;
        check(supportedRun,supportedRun?'unsupported run':'unsupported run [MP4-RUN-DIAG-01; reason='+[
          rv!==0&&rv!==1?'version':null,
          (rf&~0xf05)!==0?'flags':null,
          n>1000000?'sample-limit':null
        ].filter(Boolean).join('+')+'; track='+id+'/'+t.handler+'; samples='+n+'; version='+rv+'; flags=0x'+rf.toString(16).padStart(6,'0')+'; trunBytes='+(r.e-r.s)+'; moof='+m.s+'; trun='+r.s+']');p=r.p+8;
        if(n===0)check(p+((rf&1)?4:0)+((rf&4)?4:0)===r.e,'invalid empty sample run size');
        if(rf&1){offset=base+i(p);p+=4;}check(offset!==null,'run missing data offset');
        const first=rf&4?u(p):df;if(rf&4)p+=4;check(!(rf&4)||!(rf&0x400),'conflicting sample flags');
        // Empty runs have no samples or timing entries and must not become chunks.
        if(n===0){check(mdats.some(b=>offset>=b.p&&offset<=b.e),'empty run data outside media');continue;}
        const start=offset;
        for(let k=0;k<n;k++){
          const d=rf&0x100?u(p):dd;if(rf&0x100)p+=4;const size=rf&0x200?u(p):ds;if(rf&0x200)p+=4;const sf=rf&0x400?u(p):(k===0?first:df);if(rf&0x400)p+=4;const cts=rf&0x800?(rv?i(p):u(p)):0;if(rf&0x800)p+=4;
          check(d>0&&size>0&&Number.isSafeInteger(clock)&&clock>=0&&offset>=0&&offset+size<=bytes.length,'invalid sample');const prev=t.samples[t.samples.length-1];check(!prev?clock===0:clock>prev.dts,'non-increasing or shifted decode time');
          if(prev){const delta=clock-prev.dts;check(Math.abs(delta-prev.duration)<=t.scale*0.25,'large discontinuity');prev.duration=delta;}
          t.samples.push({dts:clock,duration:d,size,cts,sync:!(sf&0x10000)});clock+=d;offset+=size;
        }
        check(p===r.e,'invalid sample run size');const data=mdats.find(b=>start>=b.p&&offset<=b.e);check(data,'sample data outside media');t.chunks.push({data,start,end:offset,count:n});
      }
    }
  }
  const all=tracks.flatMap(t=>t.chunks).sort((a,b)=>a.start-b.start);for(let k=1;k<all.length;k++)check(all[k].start>=all[k-1].end,'overlapping media chunks');
  for(const t of tracks){check(t.samples.length&&t.chunks.length,'empty track');const last=t.samples[t.samples.length-1];t.ticks=last.dts+last.duration;t.present=t.samples.reduce((n,s)=>Math.max(n,s.dts+s.cts+s.duration),0);check(t.samples.every(s=>s.dts+s.cts>=0),'negative presentation time');if(t.handler==='vide')check(t.samples[0].sync,'video starts without keyframe');t.movieTicks=Math.ceil(Math.max(t.ticks,t.present)*movieScale/t.scale);}
  const movieTicks=Math.max(...tracks.map(t=>t.movieTicks));validateSeconds(movieTicks/movieScale,tracks.map(t=>t.movieTicks/movieScale));
  const keep=top.filter(b=>b.t==='mdat'),positions=new Map();
  function build(){return box('moov',...mc.filter(b=>b.t!=='mvex').map(b=>{
    if(b===mvhd)return patch(b,movieTicks);const t=tracks.find(x=>x.b===b);if(!t)return raw(b);
    const stsc=[];t.chunks.forEach((c,k)=>{if(!k||c.count!==t.chunks[k-1].count)stsc.push([k+1,c.count,1]);});
    const tables=[raw(t.stsd),entries('stts',runs(t.samples.map(s=>s.duration))),entries('stsc',stsc),full('stsz',0,words(0,t.samples.length),wordArray(t.samples.map(s=>s.size))),entries('stco',t.chunks.map(c=>[(positions.get(c.data)||0)+c.start-c.data.s]))];
    if(t.samples.some(s=>s.cts))tables.push(entries('ctts',runs(t.samples.map(s=>s.cts)),t.samples.some(s=>s.cts<0)?1:0));
    if(t.handler==='vide')tables.push(entries('stss',t.samples.flatMap((s,k)=>s.sync?[[k+1]]:[])));
    const stbl=box('stbl',...tables),minf=box('minf',...t.ic.map(x=>x===t.stbl?stbl:raw(x))),mdia=box('mdia',...t.dc.map(x=>x===t.mdhd?patch(x,t.ticks):x===t.minf?minf:raw(x)));
    return box('trak',...t.tc.map(x=>x===t.tkhd?patch(x,t.movieTicks,true):x===t.mdia?mdia:raw(x)));
  }));}
  const first=build();let cursor=raw(ftyp).length+first.length;for(const b of keep){positions.set(b,cursor);cursor+=b.e-b.s;}check(cursor<=0xffffffff,'file exceeds 32-bit offsets');const final=build();check(first.length===final.length,'unstable header');return [raw(ftyp),final,...keep.map(raw)];
}
if(typeof module!=='undefined')module.exports=finalizeMp4Bytes;
