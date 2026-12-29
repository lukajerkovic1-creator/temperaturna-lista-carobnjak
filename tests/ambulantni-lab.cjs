const assert = require('node:assert/strict');
const html = require('node:fs').readFileSync('index.html','utf8');
const section = (start,end) => html.slice(html.indexOf(start),html.indexOf(end,html.indexOf(start)));
const fn=name=>html.match(new RegExp('^ *function '+name+'\\([\\s\\S]*?^ {0,2}}','m'))[0];
const code = ['normalizeLineBreaks','normalizeOhbpFusedSectionLabels','compactOhbpText','extractOhbpSection','escapeRegex','parseIsoDate','normalizeAdmissionDateInput','isValidIsoDateOnly','formatIsoDateToCroatian','getLocalIsoDateString','getMondayIndex','addDays'].map(fn).join('\n')
+section('  const INLINE_LAB_SECTION_START_PATTERN','  const RADIOLOGY_SECTION_START_PATTERNS')
+section('  function labLabelToPattern','  function buildPatientHeader');
const {labTimeline,extractOhbpLabs}=require('node:vm').runInNewContext(code+';({labTimeline,extractOhbpLabs})');
const line='28.12. CRP 32,5, E 4,21, Hb 124, Trc 212, L 7,3, seg 68, neseg 2, ly 19, mo 7, eo 1, ba 2, metamijelociti 1, GUK 6,1, ureja 4,2, kreatinin 80, Na 140, K 4,1, CK 81, LDH 206, hs Troponin 11,2 ng/L, urin: LE 0, prot 1, glu trag, E 0; sediment: L 2-4, E 1-3, ABS arterijske krvi: pH 7,4, pCO₂ 4,8 kPa';
const raw=extractOhbpLabs('Jučer pregledan u OHBP-u.\n\n'+line+'\n\n28.12. RTG srca i pluća: uredan.\n28.12. EKG: sinus ritam.');
const parse = text => labTimeline(text,'2026-12-28',2);
assert.equal(raw,line);
const result=parse(raw);
assert.equal(result.issues.length,0);
assert.equal(result.samples.length,1);
const [blood,chem,urine]=result.samples[0].boxes;
assert.equal(blood,'CRP 32,5\nE 4,21\nHb 124\nTrc 212\nL 7,3\nseg 68\nneseg 2\nmeta 1\nly 19\nmo 7\neo 1\nba 2');
assert.match(chem,/kreat\. 80/);
assert.match(urine,/prot 1, glu trag; sed: L 2-4, E 1-3/);
for (const heading of ['28.12. EKG:', '29.12.2026. 09:00 UZV abdomena:', '2026-12-29 CT:', '28.12. – RTG pluća:']) {
  for (const prefix of ['', 'Laboratorij: ']) {
    const labs=extractOhbpLabs(prefix+line+'\n'+heading+' uredan.');
    assert.equal(labs,line);
  }
}
const pair=parse(extractOhbpLabs('28.12. 07:30 CRP 11, L 4\n28.12. 16:00 CRP 16, L 6\n29.12. RTG: uredan.'));
assert.equal(pair.issues.length,0);
assert.equal(pair.samples.length,2);
assert.equal(pair.samples[1].time,'16:00');
assert.ok(parse(line+'\n29.12.').issues.length);
assert.ok(parse('28.12. CRP 12, CRP 21').issues.length);
assert.equal(parse('28.12.2026. 10:15 Lkc 6.7 [1e9]/L, SEGm 60 rel %, LIMFOm 40 rel %').samples[0].boxes[0],'L 6.7\nneu 60\nly 40');
// A legacy saved labRaw bypasses the pasted-report extractor.
const saved=line+', TCO2 19 mmol/L';
const restored=parse(saved+' 28.12.');
assert.ok(restored.note);
assert.equal(restored.issues.length,0);
assert.deepEqual(restored.samples,parse(saved).samples);
for(const suffix of [' 29.12.', '\n28.12.', ' 28.12. 11:00', ' 28.12. CRP -', ' 28.12. nepoznato']){
  assert.ok(parse(saved+suffix).issues.length,suffix);
}
assert.equal(parse(saved+' 28.12. CRP 24').samples.length,2);
// Exercise the same measurement path as print and preview, including reflow.
const vm=require('node:vm');
const measureCode=section('    function measureSpecimens(','    function horizontal(');
const metrics={width:10,actualBoundingBoxLeft:0,actualBoundingBoxRight:10,actualBoundingBoxAscent:8,actualBoundingBoxDescent:2};
const layout=vm.runInNewContext(code+'\n'+measureCode+'\nmeasured',{
  PX_PER_PT:1,measure:{measureText:()=>metrics},inlineLabKeys:new Set(),
  getTextBoxLines:(_,text)=>text.split('\n'),wrapTextPreserveBreaks:(_,text)=>[text],
  formatUrineLabTextForList:v=>v,isPathologicLabDisplayLine:()=>false
});
const columns=[{left:100,right:300,iso:'2026-12-28'},{left:300,right:500,iso:'2026-12-29'}];
const render=(x,options={},text='')=>layout({key:options.samples?'datedLab':'radiologyDays',
  columns,base:{x,width:180},options,text},10).lines.join('\n');
const specimen=parse('28.12.2026. 21:21 CRP 12, urin: prot 2');
assert.equal(render(108,specimen),'CRP 12\nurin: prot 2');
assert.equal(render(308,specimen),'28.12.\nCRP 12\n28.12.\nurin: prot 2');
assert.equal(render(108,pair),'CRP 11\nL 4\nCRP 16\nL 6');
assert.equal(specimen.samples[0].time,'21:21');
const rtg='28.12.2026. 21:24\nRTG pluća: usporedba s 10.11.2026.';
assert.equal(render(108,{},rtg),'RTG pluća: usporedba s 10.11.2026.');
assert.equal(render(300,{},rtg),'28.12.\nRTG pluća: usporedba s 10.11.2026.');
assert.equal(render(108,{},'28.12. RTG: A\n29.12.2026. 07:10 CT: B'),'RTG: A\n29.12. CT: B');
assert.equal(render(108,{},'2025-12-28 11:15\nUZV: C'),'28.12.2025.\nUZV: C');
assert.equal(render(108,{},'RTG bez datuma'),'RTG bez datuma');
console.log('Lab and report layout checks passed');
