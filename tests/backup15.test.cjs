// BACKUP-15: synthetic fixtures by default; optional private backup path is never committed.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,a);return html.slice(i,j);}
const surahs=section('    const SURAHS =','    const THEMES =');
const seed=section('    const seriesStorage=','    // SEO-08');
const valid=html.match(/    function validProductionRange\([^\n]+/)[0];
const methods=section('    function seriesNumbers','    function syncEpisodeFields');
let storage=new Map(),writes=0;
const localStorage={getItem:k=>storage.get(k)??null,setItem(k,v){writes++;storage.set(k,v)}};
const api=new Function('localStorage','rangeLimit',surahs+valid+'\n'+seed+methods+';return {seriesSeed,seriesNumbers,readSeriesBackupNumbers,planSeriesBackupNumbers,legacySeriesProposal,saveSeriesNumber,seriesStorage};')(localStorage,only=>only?Infinity:7);
const plan=api.planSeriesBackupNumbers,legacy=api.legacySeriesProposal;
const ranges=['1:1:3','1:4:5','1:6:7','2:1:3','2:4:5','2:6:7','2:8:10','2:11:12','2:13:13',...Object.keys(api.seriesSeed),'2:40:40','2:41:41'];
const row=k=>{const [s,a1,a2]=k.split(':').map(Number);return {s,a1,a2}};
const archived=ranges.slice(0,22).map(row).reverse(),batch=ranges.slice(21).map(row);
let passed=0;
function test(name,fn){storage=new Map();writes=0;fn();passed++;console.log('PASS '+name);}
test('legacy contiguous order independent, de-duplicate task/archive and ignore recitation',()=>{const proposal=legacy(batch,[...archived,{mode:'recitation',s:2,a1:1,a2:286}]);assert.equal(Object.keys(proposal).length,23);assert.equal(proposal['1:1:3'],1);assert.equal(proposal['2:40:40'],22);assert.equal(writes,0);});
test('legacy refuses missing range',()=>{assert.equal(legacy(batch,archived.filter(r=>r.s!==1||r.a1!==4)),null);});
test('legacy refuses overlapping range',()=>{assert.equal(legacy(batch,[...archived,row('2:14:15')]),null);});
test('legacy refuses sequence inconsistent with every seed',()=>{const a=archived.filter(r=>!(r.s===2&&r.a1===1));a.push(row('2:1:1'),row('2:2:3'));assert.equal(legacy(batch,a),null);});
test('legacy refuses manual local mismatch or duplicate',()=>{assert.equal(legacy(batch,archived,{'2:40:40':99}),null);assert.equal(legacy(batch,archived,{'3:1:1':22}),null);});
test('legacy refuses incomplete starting point or bad input',()=>{assert.equal(legacy(batch,[],{}),null);assert.equal(legacy(null,archived),null);assert.equal(legacy(batch,[...archived,row('2:0:2')]),null);});
test('new explicit backup retains manual numbers and independent local numbers',()=>{const p=plan({'2:40:40':25},{'2:41:41':42});assert.equal(p['2:40:40'],25);assert.equal(p['2:41:41'],42);assert.equal(p['2:14:16'],10);});
test('explicit backup can preserve authoritative override of a default seed on empty device',()=>{const p=plan({}, {'2:14:16':90});assert.equal(p['2:14:16'],90);});
test('explicit local same key different number rejected',()=>{assert.throws(()=>plan({'2:40:40':22},{'2:40:40':23}),/تعارض/);assert.equal(writes,0);});
test('explicit duplicate number across distinct keys rejected',()=>{assert.throws(()=>plan({'2:40:40':22},{'2:41:41':22}),/مكرر/);assert.throws(()=>plan({}, {'2:40:40':21}),/مكرر/);});
test('invalid map and bounds rejected',()=>{for(const bad of [null,[],{'2:83:83':'46'},{'02:83:83':46},{'2:0:83':46},{'2:1:9':46},{'115:1:1':46},{'2:83:83':0},{'2:83:83':1000000}])assert.throws(()=>plan({},bad));});
test('round trip to empty storage and re-import stable, no recitation key',()=>{const first=plan({},legacy(batch,archived));storage.set(api.seriesStorage,JSON.stringify(first));assert.equal(api.seriesNumbers()['2:41:41'],23);const exported=plan(api.readSeriesBackupNumbers());assert.deepEqual(exported,first);assert.deepEqual(plan(exported,exported),first);assert.equal(storage.size,1);});
test('existing numbering UI uses restored registry',()=>{assert(html.includes("field.value=seriesNumbers()[r.key]||''"));assert(html.includes("number(i)?'الحلقة '+number(i)"));const p=plan({},legacy(batch,archived));storage.set(api.seriesStorage,JSON.stringify(p));assert.equal(api.seriesNumbers()['2:40:40'],22);});
test('integration exports separate registry, preflight before writes, legacy consent required',()=>{const ex=section("    exportJsonBtn.addEventListener('click'","    importJsonInput.addEventListener");assert(ex.includes('seriesNumbers:insightNumbers'));assert(ex.includes('recitationNumbers,'));assert(ex.indexOf('planSeriesBackupNumbers')<ex.indexOf('migrateBatchArchive'));const im=section("    importJsonInput.addEventListener('change'","    });\n\n");assert(im.indexOf('planSeriesBackupNumbers(localSeries,data.seriesNumbers)')<im.indexOf('writeRecitationNumbers'));assert(im.includes("if(added&&confirm("));assert(im.indexOf('localStorage.setItem(seriesStorage,raw)')<im.indexOf('renderBatchQueue(restored)'));assert(im.includes('if(!editorialPlan)return'));});
console.log('TOTAL synthetic '+passed+'/'+passed);
if(process.argv[3]){
 const b=JSON.parse(fs.readFileSync(process.argv[3]));const original=JSON.stringify(b);
 assert.equal(Object.hasOwn(b,'seriesNumbers'),false);const p=legacy(b.batch,b.archive);assert(p);assert.equal(Object.keys(p).length,54);
 assert.equal(p['2:62:62'],36);assert.equal(p['2:75:77'],43);assert.equal(p['2:83:83'],46);assert.equal(p['2:97:98'],54);
 const merged=plan({},p);assert.equal(Object.keys(merged).length,54);assert.equal(JSON.stringify(b),original);assert.equal(Object.keys(b.recitationNumbers).length,6);
 console.log('PASS actual legacy backup: 54 proposed numbers, 36=62, 43=75–77, 46=83, 54=97–98, six recitation numbers untouched');
}
