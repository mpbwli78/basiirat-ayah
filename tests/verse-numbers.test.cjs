// Run: node tests/verse-numbers.test.cjs [path-to-index.html]
// Synthetic text only: no Quran text or network requests.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||path.join(__dirname,'..','index.html'),'utf8');
function section(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i);return html.slice(i,j);}
const source=section("    function numberedAyahDisplay","    function recitationPage")+section("    function computeWordWeight","    // VIS-03:");
const api=new Function(source+'\nreturn {numberedAyahDisplay,verseMarkerToken,buildWrappedLines,drawAnimatedArabicLines,fitVideoTextLayout,videoLineWidth};')();
const {numberedAyahDisplay:display,verseMarkerToken:marker,buildWrappedLines:wrap,drawAnimatedArabicLines:draw,fitVideoTextLayout:fit}=api;
const ref={s:2,a1:75,a2:77},raw='﴿نص أول ۝ نص ثان ۝ نص ثالث﴾';
let passed=0;
function check(name,fn){fn();passed++;console.log('PASS '+name);}
const mk=()=>({font:'700 54px Amiri',fillStyle:'#fff',globalAlpha:1,direction:'rtl',textAlign:'center',calls:[],stack:[],
 measureText(t){return {width:[...t].length*(Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1])||54)*.5}},
 save(){this.stack.push({font:this.font,fillStyle:this.fillStyle,globalAlpha:this.globalAlpha,direction:this.direction,textAlign:this.textAlign,textBaseline:this.textBaseline})},
 restore(){Object.assign(this,this.stack.pop())},beginPath(){},moveTo(){},lineTo(){},closePath(){},stroke(){this.calls.push({type:'stroke'})},fillText(t,x,y,max){this.calls.push({type:'text',text:t,x,y,max,font:this.font,align:this.textAlign})}});
check('canonical full range with real 75 to 77',()=>assert.deepEqual(display(raw,ref,null,true),{text:'﴿نص أول ۝٧٥ نص ثان ۝٧٦ نص ثالث ۝٧٧﴾',numbered:true}));
check('raw string unchanged',()=>assert.equal(raw,'﴿نص أول ۝ نص ثان ۝ نص ثالث﴾'));
check('each real row number, not relative',()=>{for(let n=75;n<=91;n++){const r={s:2,a1:75,a2:91};const text='نص تجريبي';const x=display(text,r,{verse:n,text});assert(x.numbered);assert(x.text.endsWith('۝'+String(n).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d])))}});
check('single wrapped actual number',()=>assert.equal(display('﴿نص﴾',{s:2,a1:286,a2:286}).text,'﴿نص ۝٢٨٦﴾'));
check('manual multi without canonical boundaries unchanged',()=>assert.deepEqual(display(raw,ref),{text:raw,numbered:false}));
check('mismatched count rejected',()=>assert.equal(display(raw,{s:2,a1:75,a2:80},null,true).numbered,false));
check('untrusted row or out-of-range no number',()=>{assert(!display('نص',ref,{verse:83,text:'نص'}).numbered);assert(!display('نص',ref,{verse:75,text:'غيره'}).numbered)});
check('existing end marker not duplicated',()=>assert(!display('نص ۝٧٥',{s:2,a1:75,a2:75}).numbered));
check('marker exact parser incl closing delimiter',()=>{assert.deepEqual(marker('۝٢٨٦﴾'),{digits:'٢٨٦',closing:'﴾'});assert.equal(marker('۝'),null)});
check('no orphan markers, zero extra weight, no missing words',()=>{const c=mk(),x=display(raw,ref,null,true),l=wrap(c,x.text,125,true);assert.equal(l.lines.flatMap(z=>z.words).join(' '),x.text);for(const row of l.lines){assert(!marker(row.words[0]));row.words.forEach((w,i)=>{if(marker(w))assert.equal(row.wordWeights[i],0)})}});
for(const mode of ['static','lines','words','reveal'])check('canvas draws marker and centered digits: '+mode,()=>{const c=mk(),x=display(raw,ref,null,true),l=wrap(c,x.text,650,true);draw(c,l,450,10,85,54,'700 54px Amiri',mode,1,'#fff','#fff',true);const digits=c.calls.filter(a=>a.type==='text'&&/^[٠-٩]+$/.test(a.text));assert.deepEqual(digits.map(a=>a.text),['٧٥','٧٦','٧٧']);assert(digits.every(a=>a.align==='center'));assert.equal(c.calls.filter(a=>a.type==='stroke').length,3)});
check('unrevealed marker not shown',()=>{const c=mk(),x=display(raw,ref,null,true),l=wrap(c,x.text,650,true);draw(c,l,450,10,85,54,'700 54px Amiri','reveal',0,'#fff','#fff',true);assert.equal(c.calls.length,0)});
check('portrait and landscape fit includes marker width',()=>{for(const wide of [false,true]){const c=mk(),x=display(raw,ref,null,true),l=fit(c,x.text,'',54,40,false,true,wide,true);assert(l.a.widest<=l.innerMaxW);assert(l.a.size>=36);assert(l.a.linesData.numbered)}});
check('old jobs keep their checkpoint layout',()=>{assert(html.includes("job.showVerseNumbers===true"));assert(html.includes("job&&job.showVerseNumbers!==true?verseCounterLabel"));});
check('numbered render and normal recitation preflight',()=>{assert(html.includes('only&&W>H,display.numbered'));assert(html.includes('profile.wide,page.numbered'));});
console.log('TOTAL '+passed+'/'+passed);
