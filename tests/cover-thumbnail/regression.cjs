'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
function extract(name){
  const m=new RegExp('^    function '+name+'\\(','m').exec(html);
  assert(m,name);const end=html.indexOf('\n    }',m.index);
  assert(end>m.index,name);return html.slice(m.index,end+6);
}
const c={pauseGapSlider:{value:'0.6'},insightText:{value:'fixture insight'}};
vm.createContext(c);
vm.runInContext(['silentReadingDuration','coverOpeningLead','recordingTimes'].map(extract).join('\n'),c);
let n=0;const test=(name,fn)=>{fn();console.log('PASS '+name);n++;};
const close=(a,b)=>assert(Math.abs(a-b)<1e-8, a+' != '+b);
test('standard approved cover has 1.2 seconds',()=>close(c.recordingTimes(false,20,0,true,true).lead,1.2));
test('no cover retains original lead and duration',()=>{const t=c.recordingTimes(false,20,0,true,false);close(t.lead,.12);close(t.totalDuration,25.62);});
test('recitation never gets a cover lead or longer tail',()=>{const t=c.recordingTimes(true,20,0,true,true);close(t.lead,0);close(t.tailSeconds,.5);close(t.totalDuration,20.5);});
test('voice, pause, tail and silent reading unchanged in both modes',()=>{
 for(const voice of [0,3.2])for(const reveal of [false,true]){
  const old=c.recordingTimes(false,20,voice,reveal,false),next=c.recordingTimes(false,20,voice,reveal,true);
  for(const key of ['tailSeconds','pauseBetween','silentDur'])close(old[key],next[key]);
  close(next.totalDuration-next.lead,old.totalDuration-old.lead);close(next.totalDuration-old.totalDuration,1.08);
 }
});
for(const limit of [58,59,60,180])test('cover alone never crosses '+limit+' seconds',()=>{
 for(let offset=-1.3;offset<=.00001;offset+=.01){
  const original=limit+offset,body=original-.12,lead=c.coverOpeningLead(false,true,body);
  assert(lead>=.12 && lead<=1.2);assert(body+lead<=limit+1e-8);
 }
});
test('near boundary retains minimum when no headroom',()=>close(c.coverOpeningLead(false,true,59.88),.12));
test('already too long is not extended and still fails existing limit',()=>close(c.coverOpeningLead(false,true,181),.12));
test('invalid duration never extends cover',()=>{for(const d of [NaN,Infinity,-1])close(c.coverOpeningLead(false,true,d),.12)});
test('estimate and recording use identical timing logic; first visual remains the preview cover before audio begins',()=>{
 assert.match(html,/recordingTimes\(only,a,voice,textAnimSelect\.value==='reveal',withCover\)/);
 assert.match(html,/recordingTimes\(recOnly,ayahDur,insightDur,revealMode,!!coverSpec\)/);
 assert.match(html,/if\(coverSpec\)await document\.fonts\.ready/);
 assert.match(html,/if\(openingCover\)ctx\.drawImage\(openingCover,0,0\);\s+const canvasStream/);
 assert.match(html,/startBufferedClips\(audioCtx,ayahAudio,insightAudio,pauseBetween,lead\)/);
 assert.match(html,/if\(openingCover&&audioCtx\.currentTime<audioStart\)ctx\.drawImage\(openingCover,0,0\)/);
});
console.log('PASS '+n+' cover timing and integration checks');
