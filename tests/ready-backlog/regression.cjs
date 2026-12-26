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
const names=['normalizeArchiveInsight','contentArchiveKey','batchRowKey','validBatchRow','normalizeBatchRow','readStoredBatch','reconcileBatchArchive','getBatchItems','saveBatchItems','preserveBatchProgress','appendBatchItems','seriesNumbers','saveSeriesNumber','numberNextBatch','ai03Storage','ai03Read','ai03Write','ai03Ref','ai03Key','ai03SameRange','ai03OtherApproval','ai03CommitReplacement','ai03CachedVideoAllowed','ai03BackupMap','ai03BackupPlan','ai03BackupAssertUnchanged','ai03BackupApply','ai03Approve','ai03String','ai03CheckDraft','ai03ApprovalError','ai03Ready','approvedQueue','runBatch','ai03Import','ai03BatchReset','ai03BatchItems','ai03BatchSignature','ai03BatchUnavailable','ai03BatchAssertFresh','ai03BatchToken','ai03Progress','ai03SaveProgress','ai03RestoreEntry','ai03BatchValidateResults','ai03BatchSummary','ai03BatchPrepare','ai03BatchAccept','ai03BatchApprove','restoreReview'];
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
  const element=id=>{if(!elements.has(id))elements.set(id,{value:'',open:false,style:{},children:[],replaceChildren(){this.children=[];},scrollIntoView(){},dispatchEvent(){}});return elements.get(id);};
  const c={crypto:webcrypto,TextEncoder,console,JSON,Map,Set,Date,Number,String,Array,Object,Math,Promise,Event,
    SURAHS:[['fixture-1',7],['fixture-2',286]],seriesStorage:seriesKey,seriesSeed:{'2:37:39':21},
    BATCH_STORAGE:queueKey,BATCH_LABELS:{pending:'ready',running:'running',exported:'exported',failed:'failed',interrupted:'interrupted'},
    batchBusy:false,exportBusy:false,fetchBusy:false,ai03Busy:false,xImageBusy:false,isRecording:false,voiceBusy:false,
    ai03BatchSession:null,ai03BatchStaged:false,ai03Expected:null,ai03ReviewSnapshot:null,currentTitleHook:'',rawInsightBlob:null,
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
    ai03ResetReview(){},validText:()=>true,drawFrame(){},ai03TryCopy:async()=>{},ai03Policy:()=>'',ai03ReviewCriteria:()=>'',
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
  // BATCH-36 uses the real approval, import, queue, backup and cache functions.
  const old36=row(62),new36={...row(62),hook:'fixture-replacement-title',ins:'fixture-replacement-insight'};
  function record(item,d,at='2026-12-21T00:00:00.000Z'){return {key:key(item),revision:d.revision,review:'PASS',human:true,evidence:JSON.stringify(d.evidence),ayah:'fixture-ayah-'+item.a1,reason:'fixture-only review',at};}
  function stageReplacement(f,item=new36){
    const d={...draft(item.a1),hook:item.hook,ins:item.ins},ds=f.c.ai03Read('drafts');ds[key(item)]=d;f.c.ai03Write('drafts',ds);
    const current={...item,ayah:'fixture-ayah-'+item.a1},ref={s:item.s,a1:item.a1,a2:item.a2,key:[item.s,item.a1,item.a2].join(':')};
    f.c.ai03Current=()=>current;f.c.refs=[ref];const review={reference:ref.key,ayah:current.ayah,hook:current.hook,ins:current.ins,evidence:d.evidence};
    f.c.ai03ReviewSnapshot={item:current,key:key(item),draft:d,review};
    f.element('ai03Verdict').value=JSON.stringify({verdict:'PASS',review,reason:'fixture-only review'});
    f.element('ai03Human').checked=true;return d;
  }
  await test('BATCH-36 individual import revokes all older approvals for this exact range, not other episodes',async()=>{
    const f=fixture([old36,row(63)],[old36,row(63)]),d=stageReplacement(f);const a=f.c.ai03Read('approved');a[key(new36)]=record(new36,d);f.c.ai03Write('approved',a);
    await f.import([{...draft(62),hook:'third-fixture-title',ins:'third-fixture-insight'}]);
    assert.deepEqual(Object.keys(f.c.ai03Read('approved')),[key(row(63))]);assert.equal(f.c.getBatchItems()[0].hook,old36.hook);
    assert.ok(f.c.approvedQueue(f.c.getBatchItems()).ready.every(x=>x.a1!==62));
  });
  await test('BATCH-36 individual approval replaces only one row, keeps its number, order, neighbor approval and archive',()=>{
    const f=fixture([row(61,{state:'failed',detail:'other fixture'}),old36,row(63)],[old36,row(63)]),numbers=f.store.get(seriesKey),other=f.c.ai03Read('approved')[key(row(63))];const before=plain(f.c.getBatchItems());
    f.store.set('fixture-archive',JSON.stringify([{...row(61),outputs:{xImage:{status:'requested'}}}]));const arch=f.store.get('fixture-archive');
    stageReplacement(f);f.c.ai03Approve();const after=plain(f.c.getBatchItems());
    assert.equal(after.length,3);assert.deepEqual(after[0],before[0]);assert.deepEqual(after[2],before[2]);assert.equal(after[1].hook,new36.hook);assert.equal(after[1].ins,new36.ins);assert.equal(after[1].state,'pending');
    assert.equal(f.store.get(seriesKey),numbers);assert.equal(f.store.get('fixture-archive'),arch);assert.deepEqual(plain(f.c.ai03Read('approved')[key(row(63))]),plain(other));assert.ok(f.c.ai03Read('approved')[key(new36)]);assert.equal(f.c.ai03Read('approved')[key(old36)],undefined);
  });
  await test('BATCH-36 legacy conflicting approvals block old and new until explicit approval',()=>{
    const f=fixture([old36],[old36]),d=stageReplacement(f),a=f.c.ai03Read('approved');a[key(new36)]=record(new36,d);f.c.ai03Write('approved',a);
    assert.equal(f.c.approvedQueue(f.c.getBatchItems()).ready.length,0);assert.ok(f.c.ai03ApprovalError({...old36,ayah:'fixture-ayah-62'}));assert.ok(f.c.ai03ApprovalError({...new36,ayah:'fixture-ayah-62'}));
    f.c.ai03Approve();assert.equal(f.c.ai03ApprovalError({...new36,ayah:'fixture-ayah-62'}),'');assert.ok(f.c.ai03ApprovalError({...old36,ayah:'fixture-ayah-62'}));
  });
  await test('BATCH-36 persists replacement after reload and production selects only replacement',async()=>{
    const f=fixture([old36],[old36]);stageReplacement(f);f.c.ai03Approve();const again=fixture([],[],f.snapshot());
    assert.equal(again.c.getBatchItems()[0].hook,new36.hook);assert.equal(again.c.approvedQueue(again.c.getBatchItems()).ready.length,1);
    await again.c.runBatch('pending');assert.equal(again.calls.applied.length,1);assert.equal(again.calls.applied[0].hook,new36.hook);assert.equal(again.calls.applied[0].ins,new36.ins);
  });
  await test('BATCH-36 rejected review, no human checkbox or cancellation change neither queue nor ledger',()=>{
    for(const mode of ['fail','no-human','cancel']){const f=fixture([old36],[old36]);stageReplacement(f);const before=f.snapshot();
      if(mode==='fail'){const v=JSON.parse(f.element('ai03Verdict').value);v.verdict='FAIL';f.element('ai03Verdict').value=JSON.stringify(v);}
      if(mode==='no-human')f.element('ai03Human').checked=false;if(mode==='cancel')f.c.allowConfirm=false;
      f.c.ai03Approve();assert.deepEqual(f.snapshot(),before);}
  });
  await test('BATCH-36 queue quota failure does not grant new approval or restore stale approval',()=>{
    const f=fixture([old36,row(63)],[old36,row(63)]);stageReplacement(f);const before=f.store.get(queueKey);f.c.failWrite=queueKey;f.c.ai03Approve();
    assert.equal(f.store.get(queueKey),before);assert.equal(f.c.ai03Read('approved')[key(old36)],undefined);assert.equal(f.c.ai03Read('approved')[key(new36)],undefined);assert.ok(f.c.ai03Read('approved')[key(row(63))]);
  });
  await test('BATCH-36 approval storage failure leaves previous queue unchanged',()=>{
    const f=fixture([old36],[old36]);stageReplacement(f);const before=f.snapshot();f.c.failWrite=storageKey('approved');f.c.ai03Approve();assert.deepEqual(f.snapshot(),before);
  });
  await test('BATCH-36 duplicate ranges are rejected without changing stored tasks',()=>{
    const f=fixture([old36,{...old36,hook:'another-duplicate'}],[old36]);stageReplacement(f);const before=f.snapshot();f.c.ai03Approve();assert.deepEqual(f.snapshot(),before);
  });
  await test('BATCH-36 standalone approval does not append a new batch row',()=>{
    const f=fixture([row(63)],[row(63)]);stageReplacement(f);f.c.ai03Approve();assert.equal(f.c.getBatchItems().length,1);assert.ok(f.c.ai03Read('approved')[key(new36)]);
  });
  await test('BATCH-36 previously exported version remains archived; replacement awaits deliberate selection',()=>{
    const f=fixture([{...old36,state:'exported',selected:false,exportedAt:'2026-12-21T00:00:00Z'}],[old36]);
    f.store.set('fixture-archive',JSON.stringify([{...old36,outputs:{video:{status:'requested',at:'2026-12-21T00:00:00Z'}}}]));const arch=f.store.get('fixture-archive');stageReplacement(f);f.c.ai03Approve();
    const r=f.c.getBatchItems()[0];assert.equal(r.hook,new36.hook);assert.equal(r.state,'pending');assert.equal(r.selected,false);assert.equal(f.store.get('fixture-archive'),arch);
  });
  await test('BATCH-36 title-only replacement of exported archived output fails closed instead of conflating archive entries',()=>{
    const f=fixture([{...old36,state:'exported'}],[old36]);f.store.set('fixture-archive',JSON.stringify([{...old36,outputs:{video:{status:'requested',at:'2026-12-21T00:00:00Z'}}}]));
    stageReplacement(f,{...old36,hook:'different-title-only'});const before=f.snapshot();f.c.ai03Approve();assert.deepEqual(f.snapshot(),before);
  });
  await test('BATCH-36 backup restore cannot resurrect a superseded approval',async()=>{
    const f=fixture([new36],[]),d=stageReplacement(f);f.c.ai03Approve();const prior=draft(62),plan=await f.c.ai03BackupPlan({drafts:{[key(old36)]:prior},approved:{[key(old36)]:record(old36,prior)}});f.c.ai03BackupApply(plan);
    assert.equal(f.c.ai03Read('approved')[key(old36)],undefined);assert.ok(f.c.ai03Read('approved')[key(new36)]);assert.equal(plan.addedApproved,0);
  });
  await test('BATCH-36 backup restoration of an unrelated valid approval still works',async()=>{
    const f=fixture([old36],[old36]);const r=row(63),d=draft(63),plan=await f.c.ai03BackupPlan({drafts:{[key(r)]:d},approved:{[key(r)]:record(r,d)}});f.c.ai03BackupApply(plan);assert.ok(f.c.ai03Read('approved')[key(r)]);assert.equal(plan.addedApproved,1);
  });
  await test('BATCH-36 cached video rejects stale key and legacy ambiguous version, preserves valid current version',()=>{
    const f=fixture([old36],[old36]);const d=stageReplacement(f);const filename='basiirat-ayah-2-62.mp4';f.c.ai03Approve();const at=Date.now()+1000;
    assert.equal(f.c.ai03CachedVideoAllowed({filename,at,approvalKey:key(old36)}),false);assert.equal(f.c.ai03CachedVideoAllowed({filename,at}),false);assert.equal(f.c.ai03CachedVideoAllowed({filename,at,approvalKey:key(new36)}),true);
  });
  await test('BATCH-36 legacy cache with a single unchanged valid approval remains downloadable',()=>{
    const f=fixture([old36],[old36]);assert.equal(f.c.ai03CachedVideoAllowed({filename:'basiirat-ayah-2-62.mp4',at:Date.now()}),true);
  });
  await test('BATCH-36 second approval write failure cannot re-enable old output and can retry safely',()=>{
    const f=fixture([old36],[old36]);stageReplacement(f);const write=f.c.ai03Write;let writes=0;
    f.c.ai03Write=(kind,rows)=>{if(kind==='approved'&&++writes===2)throw Error('fixture final approval quota');return write(kind,rows);};
    f.c.ai03Approve();assert.equal(f.c.getBatchItems()[0].hook,new36.hook);assert.equal(Object.keys(f.c.ai03Read('approved')).length,0);
    f.c.ai03Write=write;f.c.ai03Approve();assert.ok(f.c.ai03Read('approved')[key(new36)]);assert.equal(f.c.approvedQueue(f.c.getBatchItems()).ready.length,1);
  });
  await test('BATCH-36 backup conflicting approvals are rejected before writing',async()=>{
    const f=fixture([],[]),d1=draft(62),d2={...d1,hook:new36.hook,ins:new36.ins},before=f.snapshot();
    await assert.rejects(f.c.ai03BackupPlan({drafts:{[key(old36)]:d1,[key(new36)]:d2},approved:{[key(old36)]:record(old36,d1),[key(new36)]:record(new36,d2)}}));assert.deepEqual(f.snapshot(),before);
  });
  console.log('PASS '+passed+' ready-backlog and BATCH-36 behavior checks');
})().catch(error=>{console.error(error);process.exitCode=1;});
