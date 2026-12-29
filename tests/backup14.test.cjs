// BACKUP-14. Synthetic fixtures by default; optional private backup and verified dataset paths, never committed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,a);return html.slice(i,j);}
const code=section('    function ai03Storage','    function ai03Write')+
section('    function ai03BackupMap','    function ai03Current')+
section('    function ai03Key','    // BATCH-36')+
section('    function ai03SameRange','    function ai03CachedVideoAllowed')+
section('    function ai03OtherApproval','    function ai03CommitReplacement')+
section('    function ai03String','    function ai03ApprovalError');
let storage,writes,answers,messages,source,failWrite;
function reset(){storage=new Map();writes=0;answers=[];messages=[];failWrite=false;source=async r=>({revision:'79cb1cf',rows:Array.from({length:r.a2-r.a1+1},(_,i)=>({a:r.a1+i,translation:'test source '+(r.a1+i)}))});}
reset();
const localStorage={getItem:k=>storage.get(k)??null,setItem(k,v){if(failWrite&&k.endsWith('approved_v1')){failWrite=false;throw Error('mock quota');}writes++;storage.set(k,v)},removeItem(k){writes++;storage.delete(k)}};
const api=new Function('localStorage','tafsirReferencePanel','SURAHS','ai03Write','prompt',code+';return {ai03Key,ai03BackupPlan,ai03BackupResolve,ai03BackupApply,ai03BackupAssertUnchanged,ai03Read,ai03Storage};')(localStorage,{verified:r=>source(r)},[[null,7],[null,286]],(k,v)=>localStorage.setItem('basiirat_ai03_'+k+'_v1',JSON.stringify(v)),m=>{messages.push(m);assert(answers.length,'unexpected choice');return answers.shift()});
const draft=(hook,a1=62)=>({s:2,a1,a2:a1,hook,ins:'ins '+hook,evidence:[{verse:a1,quote:'test source '+a1}],revision:'79cb1cf'});
const old=draft('old'),latest=draft('latest'),other=draft('other',63);
const key=api.ai03Key;const approve=(d,at)=>({key:key(d),revision:d.revision,review:'PASS',human:true,evidence:JSON.stringify(d.evidence),ayah:'test',reason:'test',at});
const editorial={drafts:Object.fromEntries([old,latest,other].map(d=>[key(d),d])),approved:Object.fromEntries([old,latest,other].map((d,i)=>[key(d),approve(d,'2026-12-2'+(i+1)+'T00:00:00Z')]))};
const batch=[latest,other],archive=[{...latest,outputs:{video:{status:'requested'}}}];
const original=JSON.stringify(editorial);
let passed=0;
async function test(name,fn){reset();await fn();passed++;console.log('PASS '+name);}
(async()=>{
 await test('correct existing approval recommended only; explicit choice',async()=>{answers=['2'];const p=await api.ai03BackupPlan(editorial,batch,archive);assert.equal(p.addedDrafts,3);assert.equal(p.addedApproved,2);assert(p.approved[key(latest)]);assert(!p.approved[key(old)]);assert.match(messages[0],/latest[^]*مقترح للمطابقة فقط/);assert.equal(writes,0);assert.equal(JSON.stringify(editorial),original);api.ai03BackupApply(p);assert.equal(Object.keys(api.ai03Read('drafts')).length,3);assert.equal(Object.keys(api.ai03Read('approved')).length,2);});
 await test('different explicit choice is respected, never auto-select by newest',async()=>{answers=['1'];const p=await api.ai03BackupPlan(editorial,batch,archive);assert(p.approved[key(old)]);assert(!p.approved[key(latest)]);});
 await test('zero retains all drafts, drops approvals only for conflicting range',async()=>{answers=['0'];const p=await api.ai03BackupPlan(editorial,batch,archive);assert.equal(p.addedDrafts,3);assert.deepEqual(Object.keys(p.approved),[key(other)]);});
 await test('cancel import does not mutate storage',async()=>{answers=[null];assert.equal(await api.ai03BackupPlan(editorial,batch,archive),null);assert.equal(writes,0);});
 await test('invalid inputs reject without writes',async()=>{for(const x of ['', '3','-1','1.0','abc']){answers=[x];await assert.rejects(api.ai03BackupPlan(editorial,batch,archive),/اختيار غير صالح/);}assert.equal(writes,0);});
 await test('ambiguous matching or missing archive gives no recommendation',async()=>{answers=['2'];await api.ai03BackupPlan(editorial,[old,latest],[{...old,outputs:{video:{status:'requested'}}},...archive]);assert(!messages[0].includes('مقترح'));answers=['2'];await api.ai03BackupPlan(editorial,batch,[]);assert(!messages[1].includes('مقترح'));});
 await test('no conflict: no prompt, normal restoration unchanged',async()=>{const clean=structuredClone(editorial);delete clean.approved[key(old)];const p=await api.ai03BackupPlan(clean,batch,archive);assert.equal(p.addedApproved,2);assert.equal(messages.length,0);});
 await test('malformed approval rejected before choice, including discarded candidate',async()=>{const bad=structuredClone(editorial);bad.approved[key(old)].human=false;await assert.rejects(api.ai03BackupPlan(bad,batch,archive),/غير مطابق/);assert.equal(messages.length,0);assert.equal(writes,0);});
 await test('unmatched evidence rejected before choice',async()=>{const bad=structuredClone(editorial);bad.drafts[key(old)].evidence[0].quote='wrong';bad.approved[key(old)].evidence=JSON.stringify(bad.drafts[key(old)].evidence);await assert.rejects(api.ai03BackupPlan(bad,batch,archive),/الاقتباس غير مطابق/);assert.equal(messages.length,0);});
 await test('local approval preserved, alternative does not gain approval',async()=>{storage.set(api.ai03Storage('drafts'),JSON.stringify({[key(old)]:old}));storage.set(api.ai03Storage('approved'),JSON.stringify({[key(old)]:editorial.approved[key(old)]}));answers=['2'];const p=await api.ai03BackupPlan(editorial,batch,archive);assert(p.approved[key(old)]);assert(!p.approved[key(latest)]);assert.equal(p.addedApproved,1);});
 await test('local previously revoked draft does not regain approval',async()=>{storage.set(api.ai03Storage('drafts'),JSON.stringify({[key(latest)]:latest}));answers=['2'];const p=await api.ai03BackupPlan(editorial,batch,archive);assert(!p.approved[key(latest)]);assert(p.approved[key(other)]);});
 await test('re-import is idempotent',async()=>{answers=['2'];api.ai03BackupApply(await api.ai03BackupPlan(editorial,batch,archive));const before=writes;answers=['2'];const p=await api.ai03BackupPlan(editorial,batch,archive);assert.equal(p.addedDrafts,0);assert.equal(p.addedApproved,0);api.ai03BackupApply(p);assert.equal(writes,before);});
 await test('concurrent change refused',async()=>{answers=['2'];const p=await api.ai03BackupPlan(editorial,batch,archive);storage.set(api.ai03Storage('drafts'),'{}');assert.throws(()=>api.ai03BackupApply(p),/تغير سجل/);assert.equal(writes,0);});
 await test('failed ledger write rolls back',async()=>{answers=['2'];const p=await api.ai03BackupPlan(editorial,batch,archive);failWrite=true;assert.throws(()=>api.ai03BackupApply(p),/mock quota/);assert.equal(storage.size,0);});
 await test('export resolution is pure, no silent revocation and cancel works',async()=>{const r=api.ai03BackupResolve(editorial.approved,editorial.drafts,batch,archive,'التصدير',()=> '2');assert.equal(r.resolved,1);assert.equal(Object.keys(r.approved).length,2);assert.equal(JSON.stringify(editorial),original);assert.equal(api.ai03BackupResolve(editorial.approved,editorial.drafts,batch,archive,'التصدير',()=>null),null);assert.equal(writes,0);});
 await test('multiple conflicts cancellation discards all former choices',async()=>{const x=draft('second range alternative',63),e=structuredClone(editorial);e.drafts[key(x)]=x;e.approved[key(x)]=approve(x,'2026-12-25T00:00:00Z');answers=['2',null];assert.equal(await api.ai03BackupPlan(e,batch,archive),null);assert.equal(writes,0);assert.equal(messages.length,2);});
 await test('integration: cancel before migrations, no local change without separate consent',async()=>{const ex=section("    exportJsonBtn.addEventListener('click'","    importJsonInput.addEventListener");assert(ex.indexOf('if(!resolved)return')<ex.indexOf('migrateBatchArchive'));assert(ex.indexOf('repairLocal=confirm')<ex.indexOf('if(repairLocal)'));assert(ex.indexOf('a.click()')<ex.indexOf("ai03Write('approved',editorial.approved)"));const im=section("    importJsonInput.addEventListener('change'","    });\n\n");assert(im.indexOf('if(!editorialPlan)return')<im.indexOf('writeRecitationNumbers'));assert(im.includes('ai03BackupAssertUnchanged(editorialPlan)'));});
 console.log('TOTAL synthetic '+passed+'/'+passed);
 if(process.argv[3]&&process.argv[4]){
  reset();
  const bytes=fs.readFileSync(process.argv[4]);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),'7043c8b3f72ef3148905d8ea0f97770e73cc13db4ffbc9e8782e52b800129db1');
  const ds=JSON.parse(bytes);assert.equal(ds.source.dataset_revision,'79cb1cf');
  source=async r=>({revision:ds.source.dataset_revision,rows:Array.from({length:r.a2-r.a1+1},(_,i)=>({a:r.a1+i,translation:ds.surahs[r.s][r.a1+i]}))});
  const b=JSON.parse(fs.readFileSync(process.argv[3]));const original=JSON.stringify(b);
  const keys=Object.keys(b.editorial.approved).filter(k=>JSON.parse(k).slice(0,3).join(':')==='2:62:62');
  assert.equal(keys.length,2);const match=key(b.batch.find(x=>[x.s,x.a1,x.a2].join(':')==='2:62:62'));assert(keys.includes(match));answers=[String(keys.indexOf(match)+1)];
  const plan=await api.ai03BackupPlan(b.editorial,b.batch,b.archive);assert.equal(plan.addedDrafts,65);assert.equal(plan.addedApproved,54);assert(plan.approved[match]);assert.equal(writes,0);assert.equal(messages.length,1);assert.equal(JSON.stringify(b),original);
  api.ai03BackupApply(plan);assert.equal(Object.keys(api.ai03Read('approved')).length,54);assert.equal(Object.keys(api.ai03Read('drafts')).length,65);
  console.log('PASS private backup: 65 exact-evidence drafts and 54 approvals with verified source hash, original unchanged; simulated storage only');
 }
})().catch(e=>{console.error(e);process.exitCode=1});
