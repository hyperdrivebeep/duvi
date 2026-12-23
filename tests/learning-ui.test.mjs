import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAnchor,anchorState,markdownEscape,recordMarkdown,PROGRESS,HELP,nextResource,firstLecture,dueRecords,validateRecord,FIRST_TWO_WEEKS,apiErrorMessage} from '../src/learning-model.mjs';
import {browserKey,captureBrowser,parseBackup} from '../src/learning-backup-ui.mjs';
import {recordInput,LearningUI,returnFocusTarget} from '../src/learning-ui.mjs';
import {LearningEditor} from '../src/learning-editor.mjs';
import {LearningSyncUI} from '../src/learning-sync-ui.mjs';
import {installDom,createRoot,byText,byTag,settle} from './fake-dom.mjs';

test('history restores explanation and help into the editor without saving or rebasing',()=>{
  const restore=installDom(),editor=editorHarness({...record,id:'saved',revision:7,explanation:'B',help:'full'});
  try{
    editor.historyBody=createRoot();editor.stash=()=>{editor.stashed=editor.value();};
    editor.inputs.explanation.focus=()=>{editor.focused=true;};
    LearningEditor.prototype.showHistory.call(editor,{...editor.record,history:[{record:{explanation:'A',help:'none'}}]});
    const restoreButton=byText(editor.historyBody,/이 설명 복원/,'button');assert.ok(restoreButton);
    restoreButton.click();
    assert.equal(editor.stashed.explanation,'A');assert.equal(editor.stashed.help,'none');
    assert.equal(editor.stashed.revision,7);assert.equal(editor.record.explanation,'B');
    assert.equal(editor.focused,true);
  }finally{restore();}
});
const cue={start:10,end:20,en:'A source <script>text</script>'};
const lecture={number:1,alignmentRevision:'r1',cues:[cue]};
const anchor=makeAnchor({lecture,seconds:12,cue,translation:'원문 번역'});
const record={resourceId:'mit-1',lectureId:'1',question:'왜?',explanation:'',help:'none',anchor,reviewDueAt:null};

test('question-only is accepted only with lecture/time/text snapshot',()=>{
  assert.equal(validateRecord(record),'');assert.match(validateRecord({...record,anchor:null}),/자막/);assert.match(validateRecord({...record,question:''}),/질문/);
  assert.equal(anchor.translation,'원문 번역');assert.equal(anchor.alignmentRevision,'r1');assert.equal(anchor.cueStart,10);
});
test('source jump never silently attaches to changed revision, text, or another lecture',()=>{
  assert.equal(anchorState(anchor,lecture).status,'matched');assert.equal(anchorState(anchor,{...lecture,alignmentRevision:'r2'}).status,'changed');
  assert.equal(anchorState(anchor,{...lecture,cues:[{...cue,en:'different'}]}).status,'missing');assert.equal(anchorState(anchor,{...lecture,number:2}).status,'missing');
  assert.equal(anchorState(anchor,{...lecture,cues:[{...cue,start:11}]}).status,'missing');
});
test('Markdown escapes HTML, links, headings and formatting in user content',()=>{
  const hostile='<script>alert(1)</script> [run](javascript:evil)\n# fake *bold*';const escaped=markdownEscape(hostile);
  assert.ok(!escaped.includes('<script>'));assert.ok(!escaped.includes('[run]('));assert.ok(escaped.includes('\\# fake'));
  const markdown=recordMarkdown({...record,explanation:hostile,originalExplanation:'first',history:[{help:'none'}]});assert.ok(markdown.includes('first'));assert.ok(markdown.includes('미기록'));assert.ok(!markdown.includes('<script>'));
});
test('Markdown names the lecture by title and mm:ss and lists edits and reviews as lines, not JSON (UI-07)',()=>{
  const at=new Date(2026,11,18,21,31),due=new Date(2026,11,25,21,41);
  const saved={...record,anchor:{...anchor,lectureId:'1',seconds:1405,alignmentRevision:'9c94abd9-24bc-41b9-8710-540d319e279c'},
    history:[{revision:1,at:at.toISOString(),record:{...record,question:'이전 값은?',explanation:'',help:'none'}}],
    reviews:[{id:'v1',at:at.toISOString(),reflection:'이름표를 다시 붙인다',intervalDays:7,help:'hint',nextDueAt:due.toISOString()}]};
  const markdown=recordMarkdown(saved,{lectureName:id=>`MIT ${id}. Introduction to CS`});
  assert.match(markdown,/^출처: MIT 1\\\. Introduction to CS · 23:25$/m);
  assert.match(markdown,/^자막 정렬 버전: 9c94abd9 \(추적용\)$/m);assert.doesNotMatch(markdown,/1405초|540d319e279c/);
  assert.match(markdown,/^- 수정 1 · 2026-12-18 21:31 · 도움 없이\n  - 질문: 이전 값은\?$/m);
  assert.match(markdown,/^- 2026-12-18 21:31 · 힌트 사용 · 다음 복습 7일 뒤 \(2026-12-25\)\n  - 회상: 이름표를 다시 붙인다$/m);
  assert.doesNotMatch(markdown,/"history"|"reviews"|\\\{/);
  assert.doesNotMatch(recordMarkdown({...saved,anchor:{...saved.anchor,alignmentRevision:null}}),/자막 정렬 버전/);
  assert.match(recordMarkdown(record),/수정 이력 없음[\s\S]*복습 이력 없음/);
});
test('progress is explicit and continuation respects source order without mastery inference',()=>{
  const roadmap={phases:[{resources:[{id:'a',lectureId:'1'},{id:'b',lectureId:'2'},{id:'c'}]}]};
  assert.equal(firstLecture(roadmap).id,'a');assert.equal(nextResource(roadmap,{}).id,'a');assert.equal(nextResource(roadmap,{a:{status:'explained'},b:{status:'practicing'}}).id,'b');
  assert.equal(nextResource(roadmap,{a:'watching',b:'watching'}).id,'a');assert.equal(Object.keys(PROGRESS).length,5);assert.equal(Object.keys(HELP).length,4);
});
test('review uses due date, not video completion or invalid dates',()=>{
  const rows=[{id:'past',reviewDueAt:'2020-01-01T00:00:00Z'},{id:'future',reviewDueAt:'2030-01-01T00:00:00Z'},{id:'none'},{id:'bad',reviewDueAt:'oops'}];assert.deepEqual(dueRecords(rows,Date.parse('2026-01-01')).map(r=>r.id),['past']);assert.equal(FIRST_TWO_WEEKS.length,10);
});
test('backup browser allowlist excludes credentials/model/account and rejects malicious import',()=>{
  const entries={'study-positions':'{"1":12}','mit6100-ko-1-r1':'{}',token:'secret','mit6100-ai-model':'model','duvi-caption-placement':'"dock"'};
  const storage={length:Object.keys(entries).length,key:i=>Object.keys(entries)[i],getItem:key=>entries[key]};const captured=captureBrowser(storage);
  assert.deepEqual(Object.keys(captured),['study-positions','mit6100-ko-1-r1','duvi-caption-placement']);assert.equal(browserKey('accessToken'),false);
  assert.throws(()=>parseBackup(JSON.stringify({format:'duvi-local-backup',schemaVersion:1,browser:{token:'secret'}})),/자격증명/);
  assert.deepEqual(parseBackup('{"schemaVersion":1,"learning":{}}').browser,{});
});
test('wire record contains only agreed writable fields; history and first explanation stay server-owned',()=>{
  const payload=recordInput({...record,id:'abc',revision:5,originalExplanation:'first',history:[],reviews:[],schemaVersion:1});
  assert.equal(payload.id,'abc');assert.equal(payload.originalExplanation,undefined);assert.equal(payload.revision,undefined);assert.deepEqual(payload.anchor,anchor);
});
test('409 does not mutate current state; fresh revision is used on explicit retry',async()=>{
  const ui=Object.create(LearningUI.prototype);ui.loaded=true;ui.state={revision:2,records:[]};ui.sync=()=>{};
  ui.api=async()=>{const e=new Error('conflict');e.status=409;throw e;};await assert.rejects(ui.mutate('/api/learning/records',{record}),{status:409});assert.equal(ui.state.revision,2);assert.equal(ui.saving,false);
  ui.state={revision:3,records:[]};ui.api=async(route,body)=>{assert.equal(body.revision,3);return {revision:4,records:[record]};};await ui.mutate('/api/learning/records',{record});assert.equal(ui.state.revision,4);
});
test('editor retains typed draft and anchor after network or revision save errors',async()=>{
  for(const status of [503,409]){const editor=Object.create(LearningEditor.prototype);editor.record={...record};editor.key='draft';editor.inputs=Object.fromEntries(['title','question','explanation','observation','assumptions','alternative','prediction','result','revisionNote'].map(key=>[key,{value:record[key]||''}]));editor.inputs.help={value:'none'};editor.inputs.reviewDays={value:'none'};editor.fields={disabled:false};editor.notice={textContent:''};editor.conflictButton={hidden:true};let stashed;
    editor.stash=()=>stashed=editor.value();editor.onSave=async()=>{const e=new Error('network');e.status=status;throw e;};await editor.save();assert.equal(editor.inputs.question.value,'왜?');assert.deepEqual(stashed.anchor,anchor);assert.equal(editor.fields.disabled,false);assert.equal(editor.conflictButton.hidden,status!==409);
  }
  assert.match(apiErrorMessage({status:409}),/초안은 유지/);
});

test('anchor time stays within the captured displayed cue even in an inter-cue gap',()=>{
  assert.equal(makeAnchor({lecture,cue,seconds:25}).seconds,20);
  assert.equal(makeAnchor({lecture,cue,seconds:0}).seconds,10);
});

import {prepareTutorContext,tutorRequest} from '../src/learning-tutor-context.mjs';
import {LearningPlaybackState} from '../src/learning-playback-state.mjs';
import {applyBrowserSnapshot} from '../src/learning-backup-ui.mjs';
import {field} from '../src/learning-dom.mjs';

test('a check-question attempt advances the panel state by one revision; a gap re-reads it; an older one is ignored (D-3)',()=>{
  const ui=Object.create(LearningUI.prototype);let synced=0,refreshed=0;
  Object.assign(ui,{loaded:true,state:{revision:7,records:[],attempts:[{id:'old'}]},sync(){synced++;},refresh:async()=>{refreshed++;}});
  ui.applyAttempt({attempt:{id:'a1'},revision:8});
  assert.equal(ui.state.revision,8);assert.deepEqual(ui.state.attempts.map(row=>row.id),['old','a1']);assert.equal(synced,1);
  ui.applyAttempt({attempt:{id:'a1',explanation:'x'},revision:9});
  assert.deepEqual(ui.state.attempts.map(row=>row.id),['old','a1']);assert.equal(ui.state.attempts[1].explanation,'x');
  ui.applyAttempt({attempt:{id:'a2'},revision:12});assert.equal(refreshed,1);assert.equal(ui.state.revision,9);
  ui.applyAttempt({attempt:{id:'a3'},revision:5});assert.equal(ui.state.revision,9);assert.equal(synced,2);
});

test('the Markdown export shows the time the screens show for the record (one question, one time)',()=>{
  const markdown=recordMarkdown({title:'q',anchor:{lectureId:'1',seconds:2158.6}},{lectureName:()=>'1강',secondsOf:()=>2160});
  assert.match(markdown,/출처: 1강 · 36:00/);
  assert.match(recordMarkdown({title:'q',anchor:{lectureId:'1',seconds:2158.6}},{lectureName:()=>'1강'}),/출처: 1강 · 35:58/);
});
function storageHarness(){const values=new Map();return {get length(){return values.size;},key:i=>[...values.keys()][i],getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};}
function editorHarness(saved){
  const editor=Object.create(LearningEditor.prototype);editor.record=structuredClone(saved);editor.savedRecord=saved.id?structuredClone(saved):null;editor.baseRevision=saved.revision;editor.drafts={};editor.key='';editor.fields={disabled:false};
  editor.inputs=Object.fromEntries(['title','question','explanation','observation','assumptions','alternative','prediction','result','revisionNote'].map(key=>[key,{value:saved[key]||'',focus(){}}]));editor.inputs.help={value:saved.help};editor.inputs.reviewDays={value:saved.id?'keep':'1'};
  for(const key of ['notice','anchorSummary','anchorText','aiAnswerText','tutorAnswer','tutorPreview','preview'])editor[key]={textContent:''};for(const key of ['conflictButton','reconcileButton','tutorSend','aiAnswer'])editor[key]={hidden:true};editor.showHistory=()=>{};editor.lectureName=id=>`강의 ${id}`;return editor;
}
test('the record editor never preselects the help level of a first explanation; saving asks for it, editing keeps the stored one',async()=>{
  const previous=globalThis.localStorage;globalThis.localStorage=storageHarness();
  try{
    const asked={...record,id:'auto',revision:1,explanation:'',help:'none'},editor=editorHarness(asked);let focused=0,sent=[];
    editor.inputs.help.focus=()=>{focused++;};editor.onSave=async value=>{sent.push(value);return {...value,revision:2};};editor.writeDraft=()=>{};
    editor.open(asked);
    assert.equal(editor.inputs.help.value,'','an automatically recorded question (stored none) starts unchosen');
    assert.equal(editor.isDirty(),false,'opening alone is not an edit');
    assert.doesNotThrow(()=>prepareTutorContext(editor.tutorDraft(),editor.savedRecord,'hint'),'an unchosen help level is not an unsaved change for the tutor');
    editor.inputs.explanation.value='내 말로 쓴 설명';await editor.save();
    assert.equal(sent.length,0);assert.equal(focused,1);assert.match(editor.notice.textContent,/먼저 골라/);
    editor.inputs.help.value='partial';await editor.save();
    assert.equal(sent.length,1);assert.equal(sent[0].help,'partial');
    assert.match(editor.notice.className,/\bnotice-done\b/,'a saved record reads as done, not in the error colour');assert.match(editor.notice.textContent,/^✓ 저장했습니다/);
    const questionOnly=editorHarness({...asked,id:'q-only'});questionOnly.inputs.help.focus=()=>{};questionOnly.writeDraft=()=>{};questionOnly.onSave=async value=>{sent.push(value);return {...value,revision:2};};
    questionOnly.open({...asked,id:'q-only'});questionOnly.inputs.question.value='질문만 고침';await questionOnly.save();
    assert.equal(sent.at(-1).help,'none','a record without an explanation keeps its stored level');
    const explained=editorHarness({...asked,id:'done',explanation:'이미 쓴 설명',help:'hint'});explained.open({...asked,id:'done',explanation:'이미 쓴 설명',help:'hint'});
    assert.equal(explained.inputs.help.value,'hint','editing an existing explanation keeps its stored level');
  }finally{globalThis.localStorage=previous;}
});

test('record editor shows the saved Korean snapshot without LaTeX delimiters and keeps the record as stored',()=>{
  const previous=globalThis.localStorage;globalThis.localStorage=storageHarness();
  try{
    const saved={...record,id:'latex',revision:1,anchor:{...anchor,sourceText:'Add \\(f\\) and g.',translation:'새 함수 \\(f+g\\)를 만듭니다.'}};
    const editor=editorHarness(saved);editor.open(saved);
    assert.equal(editor.anchorText.textContent,'기록 당시 원문: Add \\(f\\) and g.\n당시 번역: 새 함수 f+g를 만듭니다.');
    assert.equal(editor.record.anchor.translation,'새 함수 \\(f+g\\)를 만듭니다.');
  }finally{globalThis.localStorage=previous;}
});
test('record editor saves and restores drafts per record without erasing another window’s draft',async()=>{
  const previous=globalThis.localStorage;globalThis.localStorage=storageHarness();
  try{
    const first={...record,id:'first',revision:1,explanation:'A'},second={...record,id:'second',revision:1,explanation:'B'};
    const a=editorHarness(first),b=editorHarness(second);
    a.open(first);b.open(second);
    a.inputs.explanation.value='restored older A';a.stash();
    b.inputs.explanation.value='draft B';b.stash();
    const loaded=editorHarness(first);
    loaded.open(first);assert.equal(loaded.inputs.explanation.value,'restored older A');
    b.onSave=async input=>({...input,revision:2});await b.save();
    loaded.open(first);assert.equal(loaded.inputs.explanation.value,'restored older A');
    loaded.open({...second,revision:2,explanation:'draft B'});assert.equal(loaded.inputs.explanation.value,'draft B');
    assert.equal(loaded.draftConflict,false);
    assert.deepEqual(Object.keys(JSON.parse(localStorage.getItem('duvi-learning-drafts-v1'))),['first']);
  }finally{globalThis.localStorage=previous;}
});
test('record editor save does not delete a newer draft for the same record',async()=>{
  const previous=globalThis.localStorage;globalThis.localStorage=storageHarness();
  try{
    const saved={...record,id:'same',revision:3,explanation:'Original'};
    const a=editorHarness(saved),b=editorHarness(saved);
    a.open(saved);b.open(saved);
    a.inputs.explanation.value='A saves';
    let finish;
    a.onSave=input=>new Promise(resolve=>{finish=()=>resolve({...input,revision:4});});
    const pending=a.save();
    b.inputs.explanation.value='B newer draft';b.stash();
    finish();await pending;
    const reopened=editorHarness(a.savedRecord);
    reopened.open(a.savedRecord);
    assert.equal(reopened.inputs.explanation.value,'B newer draft');
    assert.equal(reopened.draftConflict,true);
  }finally{globalThis.localStorage=previous;}
});
test('restored dirty draft cannot preview saved provider context; exact saved version is submitted',()=>{
  const saved={...record,id:'saved',revision:3,explanation:'saved answer'},dirty={...saved,explanation:'unsaved private answer'};
  assert.throws(()=>prepareTutorContext(dirty,saved,'hint'),/저장하지 않은 변경/);
  assert.throws(()=>prepareTutorContext({...saved,revision:2},saved,'hint'),/저장하지 않은 변경/);
  const context=prepareTutorContext(saved,saved,'hint');assert.deepEqual(tutorRequest(context),{recordId:'saved',recordRevision:3,mode:'hint'});assert.equal(context.input.learner.explanation,'saved answer');
  saved.explanation='concurrent edit';assert.equal(context.input.learner.explanation,'saved answer');assert.throws(()=>prepareTutorContext(dirty,saved,'hint'));
});
test('restored positions survive periodic save and unload, keep other lectures, resume on reopen',()=>{
  const storage=storageHarness(),positions={'1':10,'2':20};storage.setItem('study-positions',JSON.stringify(positions));const playback=new LearningPlaybackState(positions,storage);
  applyBrowserSnapshot(storage,{'study-positions':'{"1":150,"3":300}'},'replace');playback.restore('1',false);
  assert.deepEqual(positions,{'1':150,'2':20,'3':300});playback.observePlayback('1',false);assert.equal(playback.save('1',12),false);assert.equal(playback.save('1',13),false);assert.equal(JSON.parse(storage.getItem('study-positions'))['1'],150);
  playback.beginLecture();assert.equal(positions['1'],150);playback.save('1',151);assert.equal(JSON.parse(storage.getItem('study-positions'))['3'],300);
});
test('the latest position is the most recently saved lecture, not the lowest lecture number',()=>{
  const storage=storageHarness();let clock=1000;const state=new LearningPlaybackState({},storage,()=>clock);
  assert.equal(state.latest(),null);
  state.save('2',540);clock=2000;state.save('1',1258);clock=3000;state.save('11',60);
  assert.deepEqual(state.latest(),['11',{seconds:60,updatedAt:3000}]);
  clock=4000;state.save('2',600);assert.deepEqual(state.latest(),['2',{seconds:600,updatedAt:4000}]);
});
test('merge position import preserves current conflicts and adds missing lecture positions',()=>{
  const storage=storageHarness();storage.setItem('study-positions','{"1":10}');applyBrowserSnapshot(storage,{'study-positions':'{"1":150,"2":200}'},'merge');assert.deepEqual(JSON.parse(storage.getItem('study-positions')),{'1':10,'2':200});
});
test('restored current position may be replaced after explicit playback intent',()=>{
  const storage=storageHarness();storage.setItem('study-positions','{"1":150}');const state=new LearningPlaybackState({},storage);state.restore('1',false);state.observePlayback('1',true);state.observePlayback('1',false);assert.equal(state.save('1',22),true);
});
test('editing an unscheduled record keeps none; choosing seven days replaces an existing schedule',()=>{
  const editor=editorHarness({...record,id:'saved',revision:1,reviewDueAt:null});assert.equal(editor.value().reviewDueAt,null);editor.record.reviewDueAt='2020-01-01T00:00:00.000Z';assert.equal(editor.value().reviewDueAt,'2020-01-01T00:00:00.000Z');
  editor.inputs.reviewDays.value='7';const before=Date.now();assert.ok(Math.abs(Date.parse(editor.value().reviewDueAt)-(before+7*86400000))<1000);editor.inputs.reviewDays.value='none';assert.equal(editor.value().reviewDueAt,null);
});
test('select fields choose first real option unless an explicit value is supplied',()=>{
  const original=globalThis.document;globalThis.document={createElement:tag=>({tag,children:[],append(...nodes){this.children.push(...nodes);}})};
  try{assert.equal(field('help','help',{options:HELP}).input.value,'none');assert.equal(field('mode','mode',{options:{merge:'keep',replace:'replace'}}).input.value,'merge');assert.equal(field('help','help',{options:HELP,value:'full'}).input.value,'full');}finally{globalThis.document=original;}
});
test('unchanged editor never caches stale server data; reopen uses fresh server record',()=>{
  const original=globalThis.localStorage;globalThis.localStorage=storageHarness();try{const editor=editorHarness({...record,id:'saved',revision:1,explanation:'first'});editor.key='saved';editor.stash();assert.deepEqual(editor.drafts,{});editor.open({...record,id:'saved',revision:2,explanation:'edited elsewhere'});assert.equal(editor.inputs.explanation.value,'edited elsewhere');assert.equal(editor.baseRevision,2);}finally{globalThis.localStorage=original;}
});
test('dirty restored draft keeps original record revision and cannot silently overwrite newer server record',async()=>{
  const original=globalThis.localStorage;globalThis.localStorage=storageHarness();try{const editor=editorHarness({...record,id:'saved',revision:1,explanation:'first'});editor.key='saved';editor.inputs.explanation.value='my draft';editor.stash();editor.open({...record,id:'saved',revision:2,explanation:'new server answer'});
    assert.equal(editor.inputs.explanation.value,'my draft');assert.equal(editor.savedRecord.explanation,'new server answer');assert.equal(editor.baseRevision,1);assert.equal(editor.draftConflict,true);assert.equal(editor.value().revision,1);let writes=0;editor.onSave=async()=>writes++;await editor.save();assert.equal(writes,0);assert.equal(editor.drafts.saved.record.explanation,'my draft');assert.throws(()=>prepareTutorContext(editor.value(),editor.savedRecord,'hint'));
  }finally{globalThis.localStorage=original;}
});
test('record updates carry original per-record revision even when global state has advanced',async()=>{
  const ui=Object.create(LearningUI.prototype);ui.state={revision:12,records:[{id:'saved'}]};ui.mutate=async(route,body)=>{assert.equal(body.recordRevision,2);assert.equal(body.record.revision,undefined);return {records:[{...record,id:'saved',revision:3}]};};const saved=await ui.saveRecord({...record,id:'saved',revision:2});assert.equal(saved.revision,3);
});

import {resourceAction} from '../src/learning-map-view.mjs';
test('continuation to external practice opens the source link instead of lecture preparation',()=>{
  const original=globalThis.document;globalThis.document={createElement:tag=>({tag,addEventListener(){}})};
  try{let loads=0;const resource={id:'mit-finger-exercises',title:'Finger exercises',url:'https://ocw.mit.edu/exercises/'},action=resourceAction(resource,'이어서 공부하기',()=>loads++);assert.equal(action.tag,'a');assert.equal(action.href,resource.url);assert.equal(action.target,'_blank');assert.equal(loads,0);assert.equal(resourceAction({...resource,lectureId:'1'},'강의',()=>loads++).tag,'button');}finally{globalThis.document=original;}
});

import {isOpenQuestion,upcomingReviews,recordsMarkdown,questionAutoPause,QUESTION_AUTOPAUSE_KEY} from '../src/learning-model.mjs';
test('open questions are questions without an explanation or review; whitespace does not count',()=>{
  assert.equal(isOpenQuestion({question:'왜?',explanation:'',reviews:[]}),true);
  assert.equal(isOpenQuestion({question:'왜?',explanation:'  ',reviews:[]}),true);
  assert.equal(isOpenQuestion({question:'왜?',explanation:'내 말로는 ...',reviews:[]}),false);
  assert.equal(isOpenQuestion({question:'왜?',explanation:'',reviews:[{id:'r'}]}),false);
  assert.equal(isOpenQuestion({question:'',explanation:'설명만'}),false);
});
test('upcoming reviews list only future valid dates, soonest first; due ones stay in the review list',()=>{
  const now=Date.parse('2026-11-18T00:00:00Z'),rows=[{id:'late',reviewDueAt:'2026-12-01T00:00:00Z'},{id:'past',reviewDueAt:'2026-11-01T00:00:00Z'},{id:'soon',reviewDueAt:'2026-11-19T00:00:00Z'},{id:'bad',reviewDueAt:'x'},{id:'none'}];
  assert.deepEqual(upcomingReviews(rows,now).map(r=>r.id),['soon','late']);
  assert.deepEqual(dueRecords(rows,now).map(r=>r.id),['past']);
});
test('all-records Markdown keeps every record in creation order, counts open questions and escapes content',()=>{
  const rows=[{...record,id:'b',question:'두 번째 <b>',createdAt:'2026-11-18T02:00:00Z'},{...record,id:'a',question:'첫 번째',explanation:'설명',createdAt:'2026-11-18T01:00:00Z'}];
  const markdown=recordsMarkdown(rows,new Date('2026-11-18T03:00:00Z'));
  assert.match(markdown,/^# Duvi 학습 기록 모음\n\n내보낸 시각: 2026-11-18T03:00:00.000Z · 기록 2개 · 열린 질문 1개/);
  assert.ok(markdown.indexOf('## 첫 번째')<markdown.indexOf('## 두 번째'));
  assert.equal((markdown.match(/^# /gm)||[]).length,1);assert.ok(!markdown.includes('<b>'));
});
test('question auto-pause is on by default, can be turned off, and survives unreadable storage',()=>{
  const storage=value=>({getItem:key=>key===QUESTION_AUTOPAUSE_KEY?value:null});
  assert.equal(questionAutoPause(storage(null)),true);assert.equal(questionAutoPause(storage('on')),true);assert.equal(questionAutoPause(storage('off')),false);
  assert.equal(questionAutoPause({getItem(){throw new Error('blocked');}}),true);
  assert.equal(browserKey(QUESTION_AUTOPAUSE_KEY),true);
});
test('records and the editor name a lecture by its roadmap title, not by an internal id',()=>{
  const ui=Object.create(LearningUI.prototype);ui.roadmap={phases:[{resources:[{id:'video-x',lectureId:'yt_VMj-3S1tku0',title:'micrograd'}]}]};ui.capture=()=>({lectureId:'yt_other0000',title:'내가 가져온 강의'});
  assert.equal(ui.lectureName('yt_VMj-3S1tku0'),'micrograd');assert.equal(ui.lectureName('yt_other0000'),'내가 가져온 강의');assert.equal(ui.lectureName('9'),'강의 9');
});

test('closing the learning dialog returns focus to the re-rendered control that opened it',()=>{
  const fresh={textContent:'전체 로드맵'},other={textContent:'복습할 기록 0개'},root={querySelectorAll:()=>[other,fresh]};
  const live={isConnected:true};
  assert.equal(returnFocusTarget({opener:live,label:'x',root}),live);
  assert.equal(returnFocusTarget({opener:{isConnected:false},label:'전체 로드맵',root}),fresh);
  assert.equal(returnFocusTarget({opener:{isConnected:false},label:'없는 버튼',root}),null);
  assert.equal(returnFocusTarget({opener:null,label:undefined,root:null}),null);
});

/** A LearningUI with only the record dialog parts: the real editor's isDirty decides, the dialog and buttons are stand-ins. */
function recordCloseHarness(saved){
  const ui=Object.create(LearningUI.prototype),field={focus(){globalThis.document.activeElement=field;}};
  ui.editor=editorHarness(saved);ui.recordDialog={open:true,close(){this.open=false;}};ui.recordCloseConfirm={hidden:true};
  ui.keepEditing={focus(){globalThis.document.activeElement=ui.keepEditing;}};
  const before=globalThis.document;globalThis.document={activeElement:field};
  return {ui,field,restore:()=>{globalThis.document=before;}};
}
const escape=()=>({key:'Escape',defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}});
test('closing the record editor without edits is instant; with unsaved edits it asks first and keeps the dialog open',()=>{
  const clean=recordCloseHarness({...record,id:'saved',revision:2,explanation:'설명',help:'none'});
  try{clean.ui.requestRecordClose();assert.equal(clean.ui.recordDialog.open,false);assert.equal(clean.ui.recordCloseConfirm.hidden,true);}finally{clean.restore();}
  const {ui,field,restore}=recordCloseHarness({...record,id:'saved',revision:2,explanation:'설명',help:'none'});
  try{
    ui.editor.inputs.explanation.value='고친 설명';
    ui.requestRecordClose();
    assert.equal(ui.recordDialog.open,true);assert.equal(ui.recordCloseConfirm.hidden,false);assert.equal(document.activeElement,ui.keepEditing);
    ui.askRecordClose(false);
    assert.equal(ui.recordDialog.open,true);assert.equal(ui.recordCloseConfirm.hidden,true);assert.equal(document.activeElement,field,'계속 편집 returns to the field');
  }finally{restore();}
});
test('Escape on the record editor asks when edits are unsaved, and Escape on the question keeps editing',()=>{
  const {ui,field,restore}=recordCloseHarness({...record,question:''});
  try{
    const quiet=escape();ui.recordEscape(quiet);assert.equal(quiet.defaultPrevented,false,'a fresh record with nothing typed closes as before');
    ui.editor.inputs.question.value='왜 None이 나와요?';
    const first=escape();ui.recordEscape(first);assert.equal(first.defaultPrevented,true);assert.equal(ui.recordCloseConfirm.hidden,false);
    const second=escape();ui.recordEscape(second);assert.equal(second.defaultPrevented,true);assert.equal(ui.recordCloseConfirm.hidden,true);
    assert.equal(ui.recordDialog.open,true);assert.equal(document.activeElement,field);
    const other={key:'Enter',defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};ui.recordEscape(other);assert.equal(other.defaultPrevented,false);
  }finally{restore();}
});
test('a saved completion notice leaves once playback starts again after a pause or the lecture screen is left; an error stays',()=>{
  let playing=false;
  const ui=Object.create(LearningUI.prototype);Object.assign(ui,{chat:{tick(){}},player:{isPlaying:()=>playing},notice:{textContent:''},completionNotice:{textContent:''}});
  ui.showCompletion('완료 표시를 저장했습니다.');ui.tick(10);assert.notEqual(ui.completionNotice.textContent,'');
  playing=true;ui.tick(11);assert.equal(ui.completionNotice.textContent,'');
  ui.showCompletion('완료 표시를 저장했습니다.');ui.tick(12);ui.tick(13);assert.notEqual(ui.completionNotice.textContent,'','saved while playing: it stays');
  playing=false;ui.tick(13);assert.notEqual(ui.completionNotice.textContent,'');playing=true;ui.tick(14);assert.equal(ui.completionNotice.textContent,'');
  ui.showCompletion('완료 표시를 취소했습니다.');ui.clearCompletion();assert.equal(ui.completionNotice.textContent,'');
  ui.showCompletion('완료 표시를 저장했습니다.');ui.completionNotice.textContent='저장하지 못했습니다.';ui.clearCompletion();assert.equal(ui.completionNotice.textContent,'저장하지 못했습니다.');
});
test('a merged-away explanation is labelled with the PC that wrote it, and 이전 설명 복원 lands on the latest restore button (H10)',()=>{
  const restore=installDom();
  try{
    const editor=Object.create(LearningEditor.prototype);editor.historyBody=createRoot();editor.history=createRoot();editor.history.append(document.createElement('summary'));
    LearningEditor.prototype.showHistory.call(editor,{explanation:'현재 설명',help:'none',history:[
      {revision:1,at:'2026-12-22T00:00:00Z',record:{explanation:'처음 설명',help:'none'}},
      {revision:2,at:'2026-12-22T01:00:00Z',record:{explanation:'이 PC에서 쓴 설명',help:'none'},device:'DESKTOP-A'}]});
    const merged=byTag(editor.historyBody,'summary').find(node=>node.textContent.includes('DESKTOP-A'));
    assert.ok(merged);assert.doesNotMatch(merged.textContent,/다른 PC/);
    editor.revealRestore();
    const target=document.activeElement;
    assert.equal(target.tagName,'BUTTON');assert.equal(editor.history.open,true);
    assert.equal(target.parentNode,merged.parentNode);assert.equal(merged.parentNode.open,true);assert.ok(target.scrolledIntoView);
  }finally{restore();}
});
test('sync preview takes focus, says which PC\'s explanation stays, counts lectures without "n강" and marks a finished merge as done (H9)',async()=>{
  const restore=installDom();
  try{
    const peer={deviceId:'peer-1',deviceName:'집 PC',exportedAt:'2026-12-22T00:00:00Z',records:1};
    const summary={added:0,updated:0,kept:0,conflicts:[{id:'r1',question:'elif와 if?',stays:'incoming',kept:'집에서 쓴 설명',moved:'사무실에서 쓴 설명'}],
      progressAdded:1,progressUpdated:0,chatsAdded:2,chatsUpdated:1,translationsAdded:2,translationsUpdated:0,translationsKept:198,positionCount:2,translationWarnings:[]};
    let failure=null;
    const api=async route=>{
      if(route==='/api/learning/sync')return {deviceId:'local-1',deviceName:'사무실 PC',folder:'C:\\sync',peers:[peer]};
      if(route==='/api/learning/sync/preview')return {token:'t',revision:3,deviceName:'집 PC',summary};
      if(failure)throw failure;return {summary,positions:{}};
    };
    const root=createRoot(),ui=new LearningSyncUI(root,{api,onImported:async()=>{},resumeSync:{merge:()=>2,snapshot:()=>({})}});
    await settle();
    const preview=async()=>{byText(root,'합치기 전에 미리보기','button').click();await settle();};
    await preview();
    assert.equal(document.activeElement,byTag(ui.previewBox,'h4')[0]);assert.ok(ui.previewBox.scrolledIntoView);
    const line=text=>byTag(ui.previewBox,'p').find(node=>node.textContent.includes(text)).textContent;
    assert.ok(line('집에서 쓴 설명').includes('집 PC'));assert.ok(line('사무실에서 쓴 설명').includes('이 PC'));
    for(const item of byTag(ui.previewBox,'li'))assert.doesNotMatch(item.textContent,/\d강/);
    const merge=async()=>{byTag(ui.previewBox,'input')[0].checked=true;byText(ui.previewBox,'확인한 내용으로 합치기','button').click();await settle();};
    await merge();
    assert.match(ui.notice.className,/notice-done/);assert.doesNotMatch(ui.notice.textContent,/\d강/);
    for(const count of ['대화 새로 2개','합친 대화 1개','완료 표시 새로 1개'])assert.ok(ui.notice.textContent.includes(count),count);
    failure=Object.assign(new Error('미리보기 이후 기록이 바뀌었습니다.'),{status:409});
    await preview();await merge();
    assert.doesNotMatch(ui.notice.className,/notice-done/);
  }finally{restore();}
});
test('skipped translations with one reason are one line with the count, names behind a closed 자세히; other reasons stay apart',async()=>{
  const restore=installDom();
  try{
    const missing='이 PC에 같은 강의와 영어 자막이 없습니다. 먼저 전체 백업을 복원하세요.',damaged='파일 손상입니다.';
    const summary={added:0,updated:0,kept:0,conflicts:[],progressAdded:0,progressUpdated:0,chatsAdded:0,chatsUpdated:0,translationsAdded:0,translationsUpdated:0,translationsKept:0,positionCount:0,translationWarnings:[],
      translationSkipped:[{name:'MIT 강의 1',reason:missing},{name:'MIT 강의 2',reason:missing},{name:'YouTube 영상 abcdefghijk',reason:damaged},{name:'MIT 강의 3',reason:missing}]};
    const api=async route=>{
      if(route==='/api/learning/sync')return {deviceId:'local-1',deviceName:'새 PC',folder:'C:\\sync',peers:[{deviceId:'peer-1',deviceName:'첫 PC',exportedAt:'2026-12-24T00:00:00Z',records:0}]};
      if(route==='/api/learning/sync/preview')return {token:'t',revision:1,deviceName:'첫 PC',summary};
      return {summary,positions:{}};
    };
    const root=createRoot(),ui=new LearningSyncUI(root,{api,onImported:async()=>{},resumeSync:{merge:()=>0,snapshot:()=>({})}});
    await settle();byText(root,'합치기 전에 미리보기','button').click();await settle();
    const grouped=byTag(ui.previewBox,'li').filter(node=>/번역을 건너뜁니다/.test(node.textContent));
    const lines=grouped.filter(node=>byTag(node,'details').length);
    assert.equal(lines.length,2);
    assert.ok(lines[0].textContent.startsWith(`강의 3개의 번역을 건너뜁니다. ${missing}`));
    assert.ok(lines[1].textContent.startsWith(`강의 1개의 번역을 건너뜁니다. ${damaged}`));
    const details=byTag(lines[0],'details')[0];assert.ok(!details.open,'closed');
    assert.deepEqual(byTag(details,'li').map(node=>node.textContent),['MIT 강의 1','MIT 강의 2','MIT 강의 3']);
    for(const item of byTag(ui.previewBox,'li'))assert.doesNotMatch(item.textContent,/^\d+ 강의/);
  }finally{restore();}
});
test('GitHub sync: connect, upload, then download lists the other PC and its preview merges through the GitHub route',async()=>{
  const restore=installDom();
  try{
    const calls=[],summary={added:1,updated:0,kept:0,conflicts:[],progressAdded:0,progressUpdated:0,chatsAdded:0,chatsUpdated:0,attemptsAdded:1,attemptsUpdated:0,
      quizzesAdded:2,quizzesUpdated:0,quizzesKept:0,translationsAdded:0,translationsUpdated:0,translationsKept:0,positionCount:0,translationWarnings:[],quizWarnings:[]};
    let github={available:true,repository:null,lastUploadAt:null},changed=true;
    const api=async(route,body)=>{
      calls.push([route,body]);
      if(route==='/api/learning/sync')return {deviceId:'local-1',deviceName:'사무실 PC',folder:null,peers:[]};
      if(route==='/api/learning/sync/github')return github;
      if(route==='/api/learning/sync/github/connect'){
        if(body.repository==='me/public')throw new Error('공개(Public) 상태라 연결하지 않았습니다.');
        if(body.repository==='me/new-pc')throw Object.assign(new Error('이 PC의 Git이 GitHub에 로그인되어 있지 않습니다.'),{code:'github_login',details:{command:'git ls-remote https://github.com/me/new-pc.git'}});
        github={...github,repository:body.repository||null};return github;
      }
      if(route==='/api/learning/sync/github/upload'){if(changed==='fail')throw Object.assign(new Error('올라갔는지 확인하지 못했습니다.'),{code:'upload_unknown'});return {changed,repository:'me/duvi-data',lastUploadAt:'2026-12-24T01:00:00Z',records:1,chats:0,progress:0,attempts:1,positionCount:0,translationsWritten:0,quizzesWritten:1,translationWarnings:[],quizWarnings:[]};}
      if(route==='/api/learning/sync/github/download')return {...github,peers:[{deviceId:'peer-1',deviceName:'집 PC',exportedAt:'2026-12-24T00:00:00Z',records:1}]};
      if(route==='/api/learning/sync/github/preview')return {token:'t',revision:2,deviceName:'집 PC',summary};
      if(route==='/api/learning/sync/import')return {summary,positions:{}};
      throw new Error(route);
    };
    const root=createRoot(),ui=new LearningSyncUI(root,{api,onImported:async()=>{},resumeSync:{merge:()=>0,snapshot:()=>({})}});
    await settle();
    const input=byTag(root,'input').find(node=>node.name==='githubRepository');
    input.value='me/public';byText(root,'연결','button').click();await settle();
    assert.match(ui.githubNotice.textContent,/공개/);assert.doesNotMatch(ui.githubNotice.className,/notice-done/);
    // The browser drops focus from a disabled button; after a failure it comes back to the pressed button.
    byTag(root,'input').find(node=>node.name==='githubRepository').value='me/new-pc';document.activeElement=null;byText(root,'연결','button').click();await settle();
    assert.equal(document.activeElement,byText(root,'연결','button'),'focus stays on 연결 after a failed connect');
    assert.ok(byTag(root,'code').some(node=>node.textContent==='git ls-remote https://github.com/me/new-pc.git'),'the login line for this repository');
    byTag(root,'input').find(node=>node.name==='githubRepository').value=' me/duvi-data ';byText(root,'연결','button').click();await settle();
    assert.deepEqual(calls.filter(([route])=>route.endsWith('/connect')).at(-1)[1],{repository:'me/duvi-data'});
    assert.ok(!byTag(root,'code').length,'the login line goes with the error');
    assert.equal(document.activeElement,byText(root,'이 PC 기록 올리기','button'),'focus moves to the next step after connecting');
    assert.ok(byTag(root,'li').some(node=>node.textContent.includes('사무실 PC')&&node.textContent.includes('local-1')),'the sent list names the PC and its device ID');
    assert.ok(byText(root,/아직 올리지 않았습니다/,'p'));
    byText(root,'이 PC 기록 올리기','button').click();await settle();
    assert.match(ui.githubNotice.className,/notice-done/);assert.match(ui.githubNotice.textContent,/확인 문제 1개 강의/);
    assert.ok(byText(root,/마지막으로 올린 시각/,'p'));
    changed='fail';document.activeElement=null;byText(root,'이 PC 기록 올리기','button').click();await settle();
    assert.equal(document.activeElement,byText(root,'이 PC 기록 올리기','button'),'focus stays on the upload button after a failed upload');
    // A learner who moved to another field while the upload ran keeps that field.
    const elsewhere=byTag(root,'input').find(node=>node.name==='syncFolder');
    changed='fail';document.activeElement=null;byText(root,'이 PC 기록 올리기','button').click();document.activeElement=elsewhere;await settle();
    assert.equal(document.activeElement,elsewhere,'focus is not pulled back from another field');
    changed=false;byText(root,'이 PC 기록 올리기','button').click();await settle();
    assert.match(ui.githubNotice.textContent,/바뀐 내용이 없어/);
    byText(root,'다른 PC 기록 받기','button').click();await settle();
    assert.match(ui.githubNotice.textContent,/아직 아무것도 합치지 않았습니다/);
    byText(root,'합치기 전에 미리보기','button').click();await settle();
    assert.deepEqual(calls.at(-1),['/api/learning/sync/github/preview',{deviceId:'peer-1'}]);
    assert.ok(byTag(ui.githubPreview,'li').some(node=>node.textContent.includes('확인 문제: 새 구간 2개')));
    byTag(ui.githubPreview,'input')[0].checked=true;byText(ui.githubPreview,'확인한 내용으로 합치기','button').click();await settle();
    assert.deepEqual(calls.at(-1),['/api/learning/sync/import',{revision:2,token:'t'}]);
    assert.match(ui.githubNotice.className,/notice-done/);
    byText(root,'연결 끊기','button').click();await settle();
    assert.deepEqual(calls.filter(([route])=>route.endsWith('/connect')).at(-1)[1],{repository:''});
  }finally{restore();}
});
