// Each committed video block starts with a random access frame. No audio splicing.
const DirectCodec=(()=>{
  const block=150, stamp=i=>Math.round(i*1e6/30);
  function configs(j){
    return [{codec:'avc1.42E028',width:j.width,height:j.height,framerate:30,bitrate:4800000,
      avc:{format:'avc'},latencyMode:'quality'},
      {codec:'mp4a.40.2',sampleRate:j.rate,numberOfChannels:j.channels,bitrate:128000,aac:{format:'aac'}}];
  }
  async function supported(j){
    try{
      const [v,a]=configs(j);
      return !!(globalThis.VideoFrame&&globalThis.AudioData&&
        (await VideoEncoder.isConfigSupported(v)).supported&&(await AudioEncoder.isConfigSupported(a)).supported);
    }catch{return false}
  }
  async function encode(j,video,begin,end,produce,stop){
    const parts=[],sizes=[],keys=[];
    let config,error,first;
    const fail=e=>{error=e};
    function output(packet,meta){
      try{
        const desc=meta?.decoderConfig?.description;
        if(desc){
          const b=new Uint8Array(desc);
          if(config&&(config.length!==b.length||!config.every((n,i)=>b[i]===n)))throw Error('تغير إعداد الترميز.');
          config=b.slice();
        }
        if(first===undefined)first=packet.timestamp;
        const n=sizes.length;
        const expected=video?stamp(begin+n):first+Math.round(n*1024*1e6/j.rate);
        if(Math.abs(expected-packet.timestamp)>(video?2:100))throw Error('لم تتطابق توقيتات الترميز.');
        if(packet.type==='key'&&video)keys.push(n);
        const data=new Uint8Array(packet.byteLength);packet.copyTo(data);
        parts.push(data);sizes.push(data.length);
      }catch(e){fail(e)}
    }
    const enc=new (video?VideoEncoder:AudioEncoder)({error:fail,output});
    function check(){stop();if(error)throw error}
    try{
      enc.configure(configs(j)[video?0:1]);
      for(let i=begin;i<end;i+=video?1:1024){
        check();
        const since=performance.now();
        while(enc.encodeQueueSize>5){
          if(performance.now()-since>15000)throw Error('توقف محرك الترميز.');
          await new Promise(r=>setTimeout(r,5));check();
        }
        const input=await produce(i);
        try{check();if(video)enc.encode(input,{keyFrame:i===begin});else enc.encode(input)}
        finally{input.close()}
        if(i%(video?8:65536)===0)await new Promise(r=>setTimeout(r,0));
      }
      await enc.flush();check();
      if(!config?.length||!sizes.length||sizes.some(n=>!n))throw Error('لم يكتمل الترميز.');
      if(video&&(keys[0]!==0||sizes.length!==end-begin||config[0]!==1))throw Error('جزء فيديو غير مكتمل.');
      const skip=video?0:Math.round(-first*j.rate/1e6);
      if(!video&&(skip<0||skip>4096||sizes.length*1024<end+skip||sizes.length*1024-end-skip>=3072))
        throw Error('تعذر تأكيد مدة الصوت.');
      return {blob:new Blob(parts),config,sizes,keys,start:begin,skip};
    }finally{if(enc.state!=='closed')enc.close()}
  }
  async function inspect(wav){
    const d=new DataView(await wav.slice(0,44).arrayBuffer());
    const rate=d.getUint32(24,true),channels=d.getUint16(22,true),samples=(wav.size-44)/(2*channels);
    if(d.getUint32(0)!==0x52494646||d.getUint32(36)!==0x64617461||d.getUint16(20,true)!==1||
      d.getUint16(34,true)!==16||d.getUint32(40,true)!==wav.size-44||![1,2].includes(channels)||
      ![44100,48000].includes(rate)||!Number.isInteger(samples)||samples<=0)throw Error('صيغة صوت غير مدعومة.');
    return {rate,channels,samples,frames:Math.ceil(samples*30/rate)};
  }
  async function sound(j,wav,stop){
    const levels=new Uint8Array(j.frames);
    let pcm;
    const out=await encode(j,false,0,j.samples,async i=>{
      if(i%65536===0){
        const from=44+i*2*j.channels;
        pcm=new Int16Array(await wav.slice(from,from+65536*2*j.channels).arrayBuffer());
      }
      const n=Math.min(1024,j.samples-i),p=(i%65536)*j.channels;
      const data=pcm.slice(p,p+n*j.channels);
      let sum=0;for(const x of data)sum+=x*x;
      const ix=Math.floor(i*30/j.rate);
      levels[ix]=Math.max(levels[ix],Math.min(255,Math.round(Math.sqrt(sum/data.length)/32)));
      return new AudioData({format:'s16',sampleRate:j.rate,numberOfChannels:j.channels,numberOfFrames:n,
        timestamp:Math.round(i*1e6/j.rate),data});
    },stop);
    return {...out,levels};
  }
  async function picture(j,start,draw,stop){
    return encode(j,true,start,Math.min(j.frames,start+block),async i=>{
      const surface=await draw(i,i/30);
      return new VideoFrame(surface,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i)});
    },stop);
  }
  return {block,inspect,supported,sound,picture};
})();
