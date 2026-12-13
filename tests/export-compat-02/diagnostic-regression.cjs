// Diagnostic adapter: keep the approved regression tests intact and expose the first failed row.
const fs=require('node:fs'), assert=require('node:assert/strict');
let source=fs.readFileSync('tests/vis05-5/browser.cjs','utf8');
function replace(oldText,newText){assert.equal(source.split(oldText).length,2,'diagnostic anchor: '+oldText);source=source.replace(oldText,newText);}
replace('basiirat-ayah-v4.0-vis05-5-release1','basiirat-ayah-v4.0-export-compat-02-candidate1');
replace('text=v4.0 · VIS-05.5','text=v4.0 · EXPORT-COMPAT-02');
replace("textMode='ok';requests=[];\nlet batchDownload=", `textMode='ok';requests=[];
page.on('console',m=>{if(m.text().startsWith('COMPAT-DIAG'))console.log(m.text());});
await page.evaluate(()=>{
  const actual=window.finalizeMp4Bytes;
  window.finalizeMp4Bytes=function(input,seconds){
    try{return actual(input,seconds);}
    catch(e){
      window.__compatRejected=input;
      console.error('COMPAT-DIAG finalizer '+e.message+' bytes='+input.length+' expectedSeconds='+seconds);
      throw e;
    }
  };
});
let batchDownload=`);
replace('let firstBatchFile=await batchDownload;',`// Settle the diagnostic watcher on either terminal state before navigating.
  await page.waitForFunction(()=>typeof batchBusy!=='undefined'&&!batchBusy&&['failed','exported'].includes(getBatchItems()[0]?.state),{},{timeout:90000});
  if(await page.evaluate(()=>getBatchItems()[0].state==='failed')){
    const detail=await page.evaluate(()=>({row:getBatchItems()[0].detail,status:renderStatus.textContent}));
    console.error('COMPAT-DIAG batch failure',JSON.stringify(detail));
    const raw=await page.evaluate(()=>{if(!window.__compatRejected)return null;const a=window.__compatRejected;let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);});
    if(raw){
      fs.writeFileSync('/tmp/compat-rejected.mp4',Buffer.from(raw,'base64'));
      const probe=require('node:child_process').spawnSync('ffprobe',['-v','error','-show_entries','stream=index,codec_name,time_base,start_time,duration:format=duration','-of','json','/tmp/compat-rejected.mp4'],{encoding:'utf8'});
      console.error('COMPAT-DIAG ffprobe',probe.stdout,probe.stderr);
      const packets=require('node:child_process').spawnSync('ffprobe',['-v','error','-show_packets','-show_entries','packet=stream_index,pts,dts,duration,size','-of','json','/tmp/compat-rejected.mp4'],{encoding:'utf8'});
      if(packets.status===0){const all=JSON.parse(packets.stdout).packets;for(const id of [0,1]){const p=all.filter(x=>x.stream_index===id);console.error('COMPAT-DIAG track',id,JSON.stringify({first:p.slice(0,3),last:p.slice(-3),nonIncreasing:p.filter((x,i)=>i&&Number(x.dts)<=Number(p[i-1].dts)).slice(0,4)}));}}
    }
    throw Error('First batch export rejected: '+detail.row);
  }
  let firstBatchFile=await batchDownload;`);
fs.writeFileSync('/tmp/export-compat-regression.cjs',source);
