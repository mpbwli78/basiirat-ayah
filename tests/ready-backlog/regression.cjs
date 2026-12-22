'use strict';
// Isolated functional fixtures; these strings are not Quran or tafsir content.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const html=fs.readFileSync(path.join(__dirname,'../../index.html'),'utf8');
function extract(name){
  const match=new RegExp('^    (?:async )?function '+name+'\\(','m').exec(html);
  assert.ok(match,'missing function '+name);
  const lineEnd=html.indexOf('\n',match.index),first=html.slice(match.index,lineEnd);
  if(first.trimEnd().endsWith('}'))return first;
  const end=html.indexOf('\n    }',lineEnd);
  assert.ok(end>match.index,'missing function end '+name);
  return html.slice(match.index,end+'\n    }'.length);
}
const names=['normalizeArchiveInsight','contentArchiveKey','batchRowKey','validBatchRow','normalizeBatchRow','readStoredBatch','reconcileBatchArchive','getBatchItems','saveBatchItems','preserveBatchProgress','appendBatchItems','seriesNumbers','saveSeriesNumber','numberNextBatch','ai03Storage','ai03Read','ai03Write','ai03Ref','ai03Key','ai03String','ai03CheckDraft','ai03ApprovalError','ai03Ready','approvedQueue','runBatch','ai03Import','ai03BatchReset','ai03BatchItems','ai03BatchSignature','ai03BatchUnavailable','ai03BatchAssertFresh','ai03BatchToken','ai03Progress','ai03SaveProgress','ai03RestoreEntry','ai03BatchValidateResults','ai03BatchSummary','ai03BatchPrepare','ai03BatchAccept','ai03BatchApprove','restoreReview'];
const start=html.indexOf("    parseBatchBtn.addEventListener('click',async()=>{");
const end=html.indexOf('\n    });',start)+'\n    });'.length;
assert.ok(start>=0&&end>start,'missing add handler');
const handler=html.slice(start,end);
const plain=value=>JSON.parse(JSON.stringify(value));
const key=row=>JSON.stringify([row.s,row.a1,row.a2,row.hook,row.ins]);
function draft(a){return {s:2,a1:a,a2:a,hook:'fixture-title-'+a,ins:'fixture-insight-'+a,evidence:[{verse:a,quote:'source-'+a}],revision:'79cb1cf'};}
function row(a,extra={}){const d=draft(a);return {s:d.s,a1:d.a1,a2:d.a2,hook:d.hook,ins:d.ins,state:'pending',selected:true,detail:'',exportedAt:null,...extra};}
function range(a1,a2,extra={}){return {...row(a1),a2,...extra};}
const queueKey='basiirat_batch_v4',seriesKey='basiirat_publication_numbers_v1';
const storageKey=kind=>'basiirat_ai03_'+kind+'_v1';
function fixture(initial=[],approved=[],snapshot){
  const store=new Map(snapshot||[]),elements=new Map(),messages=[],calls={sources:[],renders:[],applied:[],produced:[],migration:0};
  const element=id=>{if(!elements.has(id))elements.set(id,{value:'',open:false,style:{},children:[],replaceChildren(){this.children=[];},scrollIntoView(){}});return elements.get(id);};
  const c={crypto:webcrypto,TextEncoder,console,JSON,Map,Set,Date,Number,String,Array,Object,Math,Promise,
    SURAHS:[['fixture-1',7],['fixture-2',286]],seriesStorage:seriesKey,seriesSeed:{'2:37:39':21},
    BATCH_STORAGE:queueKey,BATCH_LABELS:{pending:'ready',running:'running',exported:'exported',failed:'failed',interrupted:'interrupted'},
    batchBusy:false,exportBusy:false,fetchBusy:false,ai03Busy:false,xImageBusy:false,isRecording:false,voiceBusy:false,
    ai03BatchSession:null,ai03BatchStaged:false,ai03Expected:null,currentTitleHook:'',rawInsightBlob:null,
    renderStatus:{},fetchStatus:{textContent:''},batchInput:element('batchInput'),batchImportBox:element('batchImportBox'),backupBox:element('backupBox'),
    insightText:element('insightText'),ayahText:element('ayahText'),
    parseBatchBtn:{addEventListener(type,callback){assert.equal(type,'click');c.add=callback;}},
    localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem(k,v){if(c.failWrite===k)throw Error('quota fixture');store.set(k,String(v));},removeItem:k=>store.delete(k)},
    $:element,queueMicrotask:fn=>fn(),confirm:()=>c.allowConfirm!==false,
    alert:message=>messages.push({kind:'alert',message}),showStatus:(_target,message,kind)=>messages.push({kind,message}),
    ai03Status:(message,kind)=>messages.push({kind,message}),ai03BatchStatus:(message,kind)=>messages.push({kind,message}),
    renderBatchQueue:items=>calls.renders.push(plain(items)),renderArchive(){},updateSEO(){},
    migrateBatchArchive(){calls.migration++;},
    archiveRecords:()=>JSON.parse(store.get('fixture-archive')||'[]'),
    findArchive:(item,_kind,rows)=>({exact:(rows||c.archiveRecords()).find(x=>c.contentArchiveKey(item)===c.contentArchiveKey(x))}),
    applyBatchItem:async item=>{calls.applied.push(plain(item));return true;},
    renderAndDownload:async()=>{calls.produced.push(calls.applied.at(-1).a1);return c.renderResult!==false;},
    lockContentControls:()=>()=>{},startProductionWakeLock:()=>()=>{},setTimeout:callback=>{callback();return 0;},
    ai03ResetReview(){},drawFrame(){},ai03TryCopy:async()=>{},ai03Policy:()=>'',ai03ReviewCriteria:()=>'',
    ai03Ranges:()=>c.refs,selectedReference:()=>c.refs?.[0]||null,
    ai03Current:()=>({...c.getBatchItems()[0],ayah:'fixture-ayah-'+c.getBatchItems()[0]?.a1}),
    ai03BatchText:async ref=>'fixture-ayah-'+ref.a1,
    ai03BatchRender(){element('ai03BatchReviewList').children=(c.ai03BatchSession?.entries||[]).map(()=>({open:false}));},
    recitationOnly:()=>false,
    tafsirReferencePanel:{verified:async ref=>{calls.sources.push(ref.key);return source(ref);},peekVerified:ref=>source(ref)}
  };
  function source(ref){return {revision:'79cb1cf',rows:Array.from({length:ref.a2-ref.a1+1},(_,i)=>({a:ref.a1+i,translation:'synthetic source-'+(ref.a1+i)+' alternate-'+(ref.a1+i)}))};}
  vm.createContext(c);
  vm.runInContext(names.map(extract).join('\n')+'\n'+handler,c);
  if(!snapshot){
    store.set(queueKey,JSON.stringify(initial));
    const drafts={},approvals={},numbers={};
    for(const x of initial){drafts[key(x)]={...draft(x.a1),s:x.s,a2:x.a2};numbers[[x.s,x.a1,x.a2].join(':')]=x.a1-14;}
    for(const x of approved){const d=drafts[key(x)];approvals[key(x)]={key:key(x),revision:d.revision,review:'PASS',human:true,evidence:JSON.stringify(d.evidence),ayah:'fixture-ayah-'+x.a1,reason:'fixture-review',at:'2026-12-21T00:00:00.000Z'};}
    store.set(storageKey('drafts'),JSON.stringify(drafts));store.set(storageKey('approved'),JSON.stringify(approvals));store.set(seriesKey,JSON.stringify(numbers));
  }
  return {c,store,element,messages,calls,snapshot:()=>Array.from(store.entries()).sort(),
    input:items=>{c.batchInput.value=items.map(x=>[x.s,x.a1,x.a2,x.hook,x.ins].join('|')).join('\n');},
    stage:items=>{const ds=c.ai03Read('drafts');for(const x of items)ds[key(x)]=draft(x.a1);store.set(storageKey('drafts'),JSON.stringify(ds));c.ai03BatchStaged=true;},
    import:async ds=>{c.refs=ds.map(d=>({s:d.s,a1:d.a1,a2:d.a2,key:[d.s,d.a1,d.a2].join(':')}));c.ai03Expected=c.refs.map(x=>x.key);element('ai03Response').value=JSON.stringify(ds);await c.ai03Import();}
  };
}
const initial=Array.from({length:6},(_,i)=>row(44+i));
const incoming=Array.from({length:10},(_,i)=>row(50+i));
let passed=0;
async function test(name,fn){await fn();passed++;console.log('PASS '+name);}
(async()=>{
  await test('six ready plus ten new retains sixteen rows, approvals and numbers',async()=>{
    const f=fixture(initial,initial),raw=f.store.get(storageKey('approved')),old=plain(initial);
    f.input(incoming);await f.c.add();
    assert.equal(f.c.getBatchItems().length,16);assert.deepEqual(plain(f.c.getBatchItems().slice(0,6)),old);
    assert.equal(f.store.get(storageKey('approved')),raw);assert.equal(f.c.approvedQueue(f.c.getBatchItems()).ready.length,6);
    assert.equal(f.c.seriesNumbers()['2:50:50'],36);assert.equal(f.c.seriesNumbers()['2:59:59'],45);
  });
  await test('repeating a batch is idempotent',async()=>{
    const f=fixture(initial,initial);f.input(incoming);await f.c.add();const raw=f.store.get(queueKey);
    await f.c.add();assert.equal(f.store.get(queueKey),raw);
  });
  await test('actual range shapes 25-30 keep numbers and the next ten become 31-40',async()=>{
    const old=[[44,44],[45,46],[47,48],[49,50],[51,53],[54,54]].map(([a1,a2])=>range(a1,a2));
    const f=fixture(old,old);f.store.set(seriesKey,JSON.stringify(Object.fromEntries(old.map((x,i)=>[[x.s,x.a1,x.a2].join(':'),25+i]))));
    f.input(Array.from({length:10},(_,i)=>row(55+i)));await f.c.add();
    assert.equal(f.c.getBatchItems().length,16);assert.equal(f.c.approvedQueue(f.c.getBatchItems()).ready.length,6);
    assert.equal(f.c.seriesNumbers()['2:44:44'],25);assert.equal(f.c.seriesNumbers()['2:54:54'],30);assert.equal(f.c.seriesNumbers()['2:55:55'],31);assert.equal(f.c.seriesNumbers()['2:64:64'],40);
  });
  await test('existing selections, failed progress and exported metadata are preserved',async()=>{
    const rows=[row(44,{selected:false}),row(45,{state:'failed',detail:'fixture failure'}),row(46,{state:'interrupted',detail:'fixture interruption'}),row(47,{state:'exported',selected:false,exportedAt:'2026-12-21T00:00:00.000Z'})];
    const f=fixture(rows);f.input([row(48),row(49)]);await f.c.add();assert.deepEqual(plain(f.c.getBatchItems().slice(0,4)),rows);
  });
  await test('mixed duplicate and new input keeps the existing row once',async()=>{
    const f=fixture(initial,initial);f.input([row(44),row(50)]);await f.c.add();assert.equal(f.c.getBatchItems().length,7);assert.equal(f.c.approvedQueue(f.c.getBatchItems()).ready.length,6);
  });
  await test('conflicting title rejects the entire addition without storage changes',async()=>{
    const f=fixture(initial,initial),before=f.snapshot();f.input([row(50),row(44,{hook:'changed-title'})]);await f.c.add();assert.deepEqual(f.snapshot(),before);assert.equal(f.calls.migration,0);
  });
  await test('conflicting insight and repeated ranges in new input are rejected',async()=>{
    const f=fixture(initial,initial),before=f.snapshot();f.input([row(50),row(50,{ins:'different-insight'})]);await f.c.add();assert.deepEqual(f.snapshot(),before);
  });
  await test('malformed, empty, duplicate and out-of-range input keep old tasks',async()=>{
    for(const input of ['', '2|999|999|title|insight','2|50|57|title|insight','bad input',[row(50),row(50)].map(x=>[x.s,x.a1,x.a2,x.hook,x.ins].join('|')).join('\n')]){
      const f=fixture(initial,initial),before=f.snapshot();f.c.batchInput.value=input;await f.c.add();assert.deepEqual(f.snapshot(),before);
    }
  });
  await test('storage quota failure leaves the previous queue and does not renumber',async()=>{
    const f=fixture(initial,initial),old=f.store.get(queueKey),numbers=f.store.get(seriesKey);f.c.failWrite=queueKey;f.input(incoming);await f.c.add();assert.equal(f.store.get(queueKey),old);assert.equal(f.store.get(seriesKey),numbers);assert.equal(f.calls.applied.length,0);
  });
  await test('busy production prevents adding tasks',async()=>{
    for(const flag of ['batchBusy','exportBusy','fetchBusy','ai03Busy']){const f=fixture(initial),old=f.snapshot();f.input(incoming);f.c[flag]=true;await f.c.add();assert.deepEqual(f.snapshot(),old);}
  });
  await test('archive marks previously exported incoming content without exporting it again',async()=>{
    const f=fixture(initial,initial),archived={...row(50),outputs:{video:{status:'requested',at:'2026-12-21T00:00:00.000Z'}}};f.store.set('fixture-archive',JSON.stringify([archived]));const archive=f.store.get('fixture-archive');f.input([row(50),row(51)]);await f.c.add();const item=f.c.getBatchItems().find(x=>x.a1===50);assert.equal(item.state,'exported');assert.equal(item.selected,false);assert.equal(f.store.get('fixture-archive'),archive);
  });
  await test('unchanged batch draft import retains exact existing approvals',async()=>{
    const f=fixture(initial,initial),approved=f.store.get(storageKey('approved'));await f.import([draft(44),draft(50)]);assert.equal(f.store.get(storageKey('approved')),approved);assert.equal(f.c.getBatchItems().length,6);assert.ok(f.c.ai03Read('drafts')[key(row(50))]);
  });
  await test('bulk import rejects an existing range with changed content before revoking approvals',async()=>{
    const f=fixture(initial,initial),before=f.snapshot();await f.import([{...draft(44),hook:'different-title'},draft(50)]);assert.deepEqual(f.snapshot(),before);
  });
  await test('changed evidence cannot inherit a previous approval',async()=>{
    const f=fixture(initial,initial);await f.import([{...draft(44),evidence:[{verse:44,quote:'alternate-44'}]},draft(50)]);assert.equal(f.c.ai03Read('approved')[key(row(44))],undefined);assert.equal(Object.keys(f.c.ai03Read('approved')).length,5);
  });
  await test('canceling draft import keeps every previous record',async()=>{
    const f=fixture(initial,initial),before=f.snapshot();f.c.allowConfirm=false;await f.import([draft(50),draft(51)]);assert.deepEqual(f.snapshot(),before);
  });
  await test('staged append reviews only ten new rows and keeps the six ready rows selected',async()=>{
    const f=fixture(initial,initial),approved=f.store.get(storageKey('approved'));f.stage(incoming);f.input(incoming);await f.c.add();
    assert.equal(f.c.getBatchItems().length,16);assert.equal(f.c.ai03BatchSession.entries.length,10);assert.ok(f.c.ai03BatchSession.entries.every(x=>x.ref.a1>=50&&x.state==='awaiting'));assert.ok(f.calls.sources.every(x=>Number(x.split(':')[1])>=50));assert.equal(f.store.get(storageKey('approved')),approved);assert.ok(f.c.getBatchItems().slice(0,6).every(x=>x.selected));
  });
  await test('twenty-five pending rows prepare ten and explicitly report fifteen remaining',async()=>{
    const f=fixture(Array.from({length:25},(_,i)=>row(50+i)));await f.c.ai03BatchPrepare();assert.equal(f.c.ai03BatchSession.entries.length,10);assert.equal(f.c.ai03BatchSession.remaining,15);assert.match(f.c.ai03BatchSummary(),/15/);assert.equal(f.c.getBatchItems().length,25);
  });
  await test('review honors selected rows and keeps failed unselected rows out',async()=>{
    const f=fixture([row(50,{selected:false,state:'failed'}),row(51),row(52,{selected:false}),row(53)]);await f.c.ai03BatchPrepare();assert.deepEqual(plain(f.c.ai03BatchSession.entries.map(x=>x.ref.a1)),[51,53]);
  });
  await test('PASS results do not approve content; a separate human action still is required',async()=>{
    const f=fixture(initial,initial);f.stage(incoming);f.input(incoming);await f.c.add();const session=f.c.ai03BatchSession;
    f.element('ai03BatchResponse').value=JSON.stringify(session.entries.map(e=>({id:e.id,verdict:'PASS',reason:'fixture-only review'})));f.c.ai03BatchAccept();assert.equal(session.accepted,true);assert.equal(Object.keys(f.c.ai03Read('approved')).length,6);
    f.c.ai03BatchApprove(session,session.entries[0]);assert.equal(Object.keys(f.c.ai03Read('approved')).length,7);assert.equal(f.c.approvedQueue(f.c.getBatchItems()).ready.length,7);
  });
  await test('reload restores unapproved PASS results and preserves previous approvals',async()=>{
    const f=fixture(initial,initial);f.stage(incoming);f.input(incoming);await f.c.add();const session=f.c.ai03BatchSession;
    f.element('ai03BatchResponse').value=JSON.stringify(session.entries.map(e=>({id:e.id,verdict:'PASS',reason:'fixture-only review'})));f.c.ai03BatchAccept();f.c.ai03BatchApprove(session,session.entries[0]);
    const again=fixture([],[],f.snapshot()),prepare=again.c.ai03BatchPrepare;let pending;
    again.c.ai03BatchPrepare=(...args)=>(pending=prepare(...args));again.c.restoreReview(false);assert.ok(pending);await pending;
    assert.equal(again.c.ai03BatchSession.entries.length,9);assert.ok(again.c.ai03BatchSession.entries.every(x=>x.state==='pass'&&x.restored));assert.equal(Object.keys(again.c.ai03Read('approved')).length,7);
  });
  await test('after approving ten rows the next review advances to the remaining rows',async()=>{
    const f=fixture(Array.from({length:21},(_,i)=>row(50+i)));await f.c.ai03BatchPrepare();const session=f.c.ai03BatchSession;f.element('ai03BatchResponse').value=JSON.stringify(session.entries.map(e=>({id:e.id,verdict:'PASS',reason:'fixture-only review'})));f.c.ai03BatchAccept();for(const e of session.entries)f.c.ai03BatchApprove(session,e);
    await f.c.ai03BatchPrepare();assert.deepEqual(plain(f.c.ai03BatchSession.entries.map(e=>e.ref.a1)),Array.from({length:10},(_,i)=>60+i));assert.equal(f.c.ai03BatchSession.remaining,1);assert.equal(f.c.approvedQueue(f.c.getBatchItems()).ready.length,10);
  });
  await test('changing selected tasks invalidates a previously prepared review result',async()=>{
    const f=fixture([row(50),row(51)]);await f.c.ai03BatchPrepare();const s=f.c.ai03BatchSession;f.element('ai03BatchResponse').value=JSON.stringify(s.entries.map(e=>({id:e.id,verdict:'PASS',reason:'fixture-only review'})));const rows=f.c.getBatchItems();rows[1].selected=false;f.c.saveBatchItems(rows);f.c.ai03BatchAccept();assert.equal(s.accepted,false);assert.equal(Object.keys(f.c.ai03Read('approved')).length,0);
  });
  await test('already-approved review can still be inspected without requesting new results',async()=>{
    const f=fixture(initial,initial),approved=f.store.get(storageKey('approved'));await f.c.ai03BatchPrepare(true);assert.equal(f.c.ai03BatchSession.entries.length,6);assert.ok(f.c.ai03BatchSession.entries.every(e=>e.state==='already'));assert.equal(f.element('ai03BatchPrompt').value,'');assert.equal(f.store.get(storageKey('approved')),approved);
  });
  await test('bulk production exports only selected approved rows from a mixed backlog',async()=>{
    const f=fixture(initial,initial);f.stage(incoming);f.input(incoming);await f.c.add();await f.c.runBatch('pending');
    assert.deepEqual(f.calls.produced,initial.map(x=>x.a1),JSON.stringify(f.messages));assert.ok(f.c.getBatchItems().slice(0,6).every(x=>x.state==='exported'));assert.ok(f.c.getBatchItems().slice(6).every(x=>x.state==='pending'));
  });
  await test('unapproved rows cannot enter production or retry production',async()=>{
    const f=fixture([row(50),row(51,{state:'failed'})]);await f.c.runBatch('pending');await f.c.runBatch('retry');assert.equal(f.calls.produced.length,0);assert.equal(f.c.getBatchItems()[0].state,'pending');assert.equal(f.c.getBatchItems()[1].state,'failed');
  });
  await test('strict source verification still stops production before recording',async()=>{
    const f=fixture(initial,initial),before=f.store.get(queueKey),verified=f.c.tafsirReferencePanel.verified;f.c.tafsirReferencePanel.verified=async ref=>{if(ref.a1===45)throw Error('fixture source unavailable');return verified(ref);};await f.c.runBatch('pending');assert.equal(f.calls.produced.length,0);assert.equal(f.store.get(queueKey),before);
  });
  await test('recording failure still stops the batch on the first failed episode',async()=>{
    const f=fixture(initial,initial);f.c.renderResult=false;await f.c.runBatch('pending');assert.equal(f.calls.produced.length,1);assert.equal(f.c.getBatchItems()[0].state,'failed');assert.ok(f.c.getBatchItems().slice(1).every(x=>x.state==='pending'));
  });
  console.log('PASS '+passed+' ready-backlog behavior checks');
})().catch(error=>{console.error(error);process.exitCode=1;});
