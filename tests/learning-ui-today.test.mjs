import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installDom,createRoot,all,byTag,byText,settle} from './fake-dom.mjs';
import {fakeApi,attemptOf,ITEMS,LEARNING,ROADMAP} from './quiz-fixtures.mjs';
import {renderReviewScreen} from '../src/review-view.mjs';
import {stageProgress} from '../src/curriculum-v4-model.mjs';
import {domainOverview,fieldName} from '../src/concept-map-model.mjs';
import {dueAttempts} from '../src/quiz-model.mjs';
import {dueRecords} from '../src/learning-model.mjs';
import {lectureStream} from '../src/learning-stream-model.mjs';
import {renderRecords} from '../src/learning-records-view.mjs';

// The 오늘 hub (#view-review). Time is injected through `now`; neither the system clock nor any stored data changes.
let restore;
test.beforeEach(()=>{restore=installDom();});
test.afterEach(()=>restore());
const DATA=JSON.parse(readFileSync(new URL('../src/concept-map-data.json',import.meta.url),'utf8'));
const NOW=Date.parse('2026-11-25T12:00:00.000Z');
const explained={id:'r-due',resourceId:'mit-1',lectureId:'1',question:'',title:'',explanation:'이름표를 새 값에 다시 붙인다',reviews:[],help:'partial',
  updatedAt:'2026-11-22T08:00:00.000Z',reviewDueAt:'2026-11-24T08:00:00.000Z',anchor:{lectureId:'1',seconds:1405}};
const open={id:'r-open',resourceId:'mit-2',lectureId:'2',question:'elif와 if 여러 번은 같은가?',explanation:'',reviews:[],updatedAt:'2026-11-23T08:00:00.000Z',reviewDueAt:null,anchor:{lectureId:'2',seconds:540}};
const learning=(extra={})=>({...LEARNING,records:[explained,open],
  attempts:[attemptOf(ITEMS[0],{reviewDueAt:'2026-11-24T00:00:00.000Z'}),attemptOf(ITEMS[1],{id:'attempt-q2',segmentId:'s600',reviewDueAt:'2026-11-30T00:00:00.000Z'})],...extra});
/** A learning() override that is still recorded in api.calls, so a test can tell whether the hub loaded again. */
const loads=(calls,state)=>()=>{calls.push(['learning']);return Promise.resolve(structuredClone(state));};
const apiWith=(state,overrides={})=>{const api=fakeApi(overrides);api.learning=loads(api.calls,state);return api;};
const mount=async(state,options={},api=apiWith(state))=>{
  const root=createRoot(),view=renderReviewScreen(root,api,{now:()=>NOW,data:DATA,...options});await view.ready;return {root,api,view};
};
const fiveMinutes=root=>all(root,node=>node.className==='today-block')[0];

test('UI-08: each review count names its kind and matches the rows listed under it, at an injected time',async()=>{
  const state=learning();
  assert.equal(dueRecords(state.records,NOW).length,1);assert.equal(dueAttempts(state.attempts,NOW).length,1,'the existing rules decide what is due');
  const {root,api}=await mount(state),block=fiveMinutes(root);
  assert.equal(block.children[0].children[1].textContent,'복습 1 · 확인 문제 복습 1 · 보지 않고 떠올리기');
  assert.equal(byTag(block,'button').filter(node=>node.textContent==='회상').length,1);
  assert.equal(byTag(block,'button').filter(node=>node.textContent==='풀기').length,1);
  assert.ok(byText(root,'복습 1 · 확인 문제 복습 1','td'),'기록이 보여 주는 것 uses the same scoped count');
  byText(block,'풀기','button').click();
  assert.deepEqual(api.calls.at(-1),['open',{kind:'quiz',lectureId:'1',segmentId:'s0',itemId:'q1'}],'a due check question opens that question on the 확인 문제 screen');
  const later=await mount(state,{now:()=>Date.parse('2026-12-01T00:00:00.000Z')});
  assert.equal(fiveMinutes(later.root).children[0].children[1].textContent,'복습 1 · 확인 문제 복습 2 · 보지 않고 떠올리기');
  assert.equal(byTag(fiveMinutes(later.root),'button').filter(node=>node.textContent==='풀기').length,2);
  const earlier=await mount(state,{now:()=>Date.parse('2026-11-20T00:00:00.000Z')});
  assert.equal(byTag(fiveMinutes(earlier.root),'button').filter(node=>['회상','풀기'].includes(node.textContent)).length,0);
  assert.equal(byText(earlier.root,'복습 1 · 확인 문제 복습 1','td'),null);
});

test('recall comes before the explanation: it enters the page only after a recall is written, and saving updates the hub at once',async()=>{
  const reviewed={...explained,reviews:[{at:'2026-11-25T12:00:00.000Z'}],reviewDueAt:'2026-11-28T12:00:00.000Z'};
  const api=apiWith(learning(),{review:body=>{api.calls.push(['review',body]);return Promise.resolve(learning({records:[reviewed,open]}));}});
  const {root}=await mount(null,{},api);
  assert.doesNotMatch(root.textContent,/이름표를 새 값에/,'the due explanation is not shown before recall (hub and evidence log)');
  byText(fiveMinutes(root),'회상','button').click();
  const reflection=byTag(root,'textarea')[0];assert.ok(reflection,'the recall form opens in place');
  assert.equal(all(root,node=>node.tagName==='INPUT'&&node.type==='radio'&&node.checked)[0].value,'3','default interval stays 3 days');
  assert.doesNotMatch(root.textContent,/이름표를 새 값에/);
  reflection.value='값에 붙인 이름을 옮긴다';reflection.dispatch('input');
  assert.match(root.textContent,/이름표를 새 값에/,'after writing, the earlier explanation can be opened');
  byTag(root,'form')[0].dispatch('submit');await settle();await settle();
  assert.deepEqual(api.calls.find(call=>call[0]==='review')[1],{id:'r-due',reflection:'값에 붙인 이름을 옮긴다',help:'none',intervalDays:3});
  assert.equal(byTag(fiveMinutes(root),'button').filter(node=>node.textContent==='회상').length,0);
  assert.ok(all(fiveMinutes(root),node=>node.dataset?.saved!==undefined&&/다음 복습 11월 2[89]일/.test(node.textContent)).length,'the saved record shows its next date in place');
  assert.equal(fiveMinutes(root).children[0].children[1].textContent,'확인 문제 복습 1 · 보지 않고 떠올리기');
  assert.equal(api.calls.filter(call=>call[0]==='learning').length,1,'no reload was needed');
});

test('M4: a record saved without a question is named by the caption at its time, never by my explanation, and its time opens the lecture there',async()=>{
  const captioned={...explained,anchor:{lectureId:'1',seconds:1405,sourceText:'The old value is gone.',translation:'이전 값은 사라집니다.'}};
  const {root,api}=await mount(learning({records:[captioned,open]}));
  const row=all(fiveMinutes(root),node=>node.className==='today-row')[0];
  assert.match(row.textContent,/“이전 값은 사라집니다\.”/);assert.match(row.textContent,/기록한 시각의 자막/);
  assert.doesNotMatch(root.textContent,/이름표를 새 값에/,'the explanation stays hidden before recall');
  const time=byText(row,'1강 23:25','button');assert.ok(time,'the time is a link');
  time.click();assert.deepEqual(api.calls.at(-1),['open',{kind:'lecture',lectureId:'1',seconds:1405}]);
  const bare=await mount(learning());
  assert.match(fiveMinutes(bare.root).textContent,/질문 없이 남긴 기록/,'without a caption snapshot it says what it is and how to see the scene');
});

test('UI-03: a learning-state change made elsewhere redraws counts, roadmap and next task without another load',async()=>{
  const {root,api}=await mount(learning());
  assert.ok(byText(root,'핵심 1/3'));assert.ok(byText(root,'MIT 2강','p'));
  const progress={...LEARNING.progress,'mit-2':{status:'watching',completed:true}};
  api.listener({state:learning({progress,records:[{...explained,reviewDueAt:'2026-11-29T00:00:00.000Z'},open]}),roadmap:ROADMAP});
  assert.ok(byText(root,'핵심 2/3'),'stage count follows the completion at once');
  assert.ok(byText(root,'읽기 1 · 앱 안 과제','p'),'the next task moved on');
  assert.equal(fiveMinutes(root).children[0].children[1].textContent,'확인 문제 복습 1 · 보지 않고 떠올리기');
  assert.equal(api.calls.filter(call=>call[0]==='learning').length,1);
});

test('N8: every roadmap row shows the same core count the roadmap stage header shows',async()=>{
  const roadmap={phases:[{id:'p0',title:'0. 큰 그림',parallel:true,resources:[{id:'v1',title:'영상',lectureId:'yt_a'},{id:'v2',title:'영상 2',level:'optional',lectureId:'yt_b'}]},
    {id:'p1',title:'1. Python',resources:[{id:'mit-1',lectureId:'1',title:'MIT 1강'},{id:'mit-2',lectureId:'2',title:'MIT 2강'},{id:'extra',title:'권장',level:'recommended',url:'https://example.org/x'}]}]};
  const state=learning(),{root}=await mount(state,{},fakeApi({learning:()=>Promise.resolve(state),roadmap:()=>Promise.resolve(roadmap)}));
  const counts=all(root,node=>node.className==='today-stage-count').map(node=>node.textContent);
  assert.deepEqual(counts,roadmap.phases.map(phase=>stageProgress(roadmap,state.progress,phase).primary));
  assert.equal(all(root,node=>node.tagName==='LI'&&node.getAttribute('aria-current')==='step')[0].textContent,'1. Python핵심 1/2');
});

test('내가 다룬 점 lists only concepts of self-marked lectures and only relations present in the map data',async()=>{
  const {root,api}=await mount(learning());
  const first=all(root,node=>node.className?.startsWith('today-field')&&node.children[0]?.textContent===fieldName(DATA.fields[0].name))[0];
  assert.equal(first.children[2].textContent,`${DATA.concepts.filter(c=>c.field===DATA.fields[0].name).length}개 중 1`);
  byText(first,'변수·수직선','button').click();assert.deepEqual(api.calls.at(-1),['open',{kind:'concept',conceptId:'s2-01'}]);
  assert.ok(byText(root,'변수·수직선에서 이어지는 곳','h3'));assert.ok(byText(root,'함수와 그래프','button'));
  assert.equal(byTag(all(root,node=>node.className==='today-edges')[0],'li').length,domainOverview(DATA).edges.length);
  const untouched=all(root,node=>node.className==='today-field'&&node.children[0]?.textContent===fieldName(DATA.fields[2].name))[0];
  assert.equal(untouched.children[1].textContent,'아직 다룬 개념 없음');assert.doesNotMatch(untouched.children[2].textContent,/중 0/);
});

test('쓰기 opens the question at its time with its explanation editor; resume opens the stored time; evidence links open the lecture',async()=>{
  const resume={lectureId:'1',seconds:1258,at:NOW-3*86400000,duration:3840};
  const {root,api}=await mount(learning(),{},fakeApi({learning:()=>Promise.resolve(learning()),resume:()=>resume}));
  byText(root,'쓰기','button').click();assert.deepEqual(api.calls.at(-1),['open',{kind:'explain',lectureId:'2',seconds:540,recordId:'r-open'}]);
  byText(root,/^▶ 1강 20:58부터 이어 보기 · 남은 43분$/,'button').click();assert.deepEqual(api.calls.at(-1),['open',{kind:'lecture',lectureId:'1',seconds:1258}]);
  assert.ok(byText(root,/^3일 만이에요\./),'the return line counts days from the stored position');
  const jump=all(root,node=>node.tagName==='BUTTON'&&node.textContent==='원문 시점')[0];jump.click();assert.equal(api.calls.at(-1)[1].kind,'lecture');
});

test('one question, one time: the hub row, its 쓰기 link, evidence and 내 기록 use the panel\'s question time; the stored anchor stays',async()=>{
  // Sent at 36:00 with typing started at 35:58.6: the record's anchor keeps the typing-start caption, the panel shows the question.
  const asked={...open,id:'r-asked',lectureId:'1',resourceId:'mit-1',anchor:{lectureId:'1',seconds:2158.635}};
  const state=learning({records:[asked],chats:[{id:'t1',lectureId:'1',messages:[{id:'m1',role:'user',text:asked.question,seconds:2160,at:'2026-11-23T08:00:00.000Z',recordId:'r-asked'}]}]});
  const [item]=lectureStream(state,'1',NOW);assert.equal(item.seconds,2160);
  const {root,api}=await mount(state);
  assert.ok(all(root,node=>node.className==='today-time').some(node=>node.textContent==='1강 36:00'));
  assert.equal(all(root,node=>node.className==='today-time').some(node=>node.textContent==='1강 35:58'),false);
  byText(root,'쓰기','button').click();assert.deepEqual(api.calls.at(-1),['open',{kind:'explain',lectureId:'1',seconds:2160,recordId:'r-asked'}]);
  const jump=all(root,node=>node.getAttribute('aria-label')==='원문 시점 · 1강 36:00')[0];jump.click();assert.deepEqual(api.calls.at(-1),['open',{kind:'lecture',lectureId:'1',seconds:2160}]);
  const records=createRoot();renderRecords(records,{state,lectureName:id=>`${id}강`});
  assert.ok(byText(records,/^1강 · 36:00 · /),'내 기록 shows the same time');
  assert.equal(asked.anchor.seconds,2158.635);
});

test('first day: no records and no marks lead to the roadmap\'s first lecture; the page waits with a loading line',async()=>{
  const empty={...LEARNING,progress:{},records:[],attempts:[]},api=fakeApi({learning:()=>Promise.resolve(empty)});
  const root=createRoot(),view=renderReviewScreen(root,api,{now:()=>NOW,data:DATA});
  assert.ok(byText(root,'불러오는 중…'));await view.ready;
  assert.equal(fiveMinutes(root).children[0].children[1].textContent,'오늘 복습 없음');
  byText(root,'MIT 1강 시작하기','button').click();assert.equal(api.calls.at(-1)[1].resource.id,'mit-1');
  assert.equal(all(root,node=>node.className==='today-field is-focus').length,0);
});
