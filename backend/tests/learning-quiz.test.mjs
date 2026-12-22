import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {spawn,spawnSync} from 'node:child_process';
import net from 'node:net';
import dgram from 'node:dgram';
import os from 'node:os';
import path from 'node:path';
import {LearningStore} from '../learning.mjs';
import {LearningSources} from '../learning-sources.mjs';
import {LearningQuiz,transcriptWindow,windowHash,verifyTranscriptQuote,verifyRepoQuote,parseQuiz,reviewPlan,segmentsFor,executeItem,WARRANT_OPTIONS,QUIZ_VERSION} from '../learning-quiz.mjs';
import {runPython,runnerArgs} from '../python-runner.mjs';
import {createMockChatProvider} from '../chat-mock.mjs';
import {createServer} from '../http-server.mjs';
import {LectureLibrary} from '../library.mjs';
import {atomicJSON} from '../vault.mjs';

const cues=[
  {start:0,end:6,en:'Today we are going to talk about what computation is.'},
  {start:6,end:12,en:'A computer does two things: it calculates and it remembers.'},
  {start:600,end:606,en:'Declarative knowledge is a statement of fact.'},
  {start:606,end:615,en:'Imperative knowledge is a recipe, or how-to.'},
];
const translations={0:{ko:'오늘은 계산이 무엇인지 이야기하겠습니다.'},1:{ko:'컴퓨터는 두 가지를 합니다.'}};
const segment={id:'s0',start:0,end:600};
async function dir(t,prefix){const value=await mkdtemp(path.join(os.tmpdir(),prefix));t.after(()=>rm(value,{recursive:true,force:true,maxRetries:5,retryDelay:100}));return value;}
async function fixture(t,{connected=true,fetcher,run,codeExecution=true,now}={}){
  const root=await dir(t,'duvi-quiz-'),repo=await dir(t,'duvi-quiz-repo-');
  await mkdir(path.join(repo,'src'),{recursive:true});await mkdir(path.join(repo,'PROJECT_WIKI'),{recursive:true});
  await writeFile(path.join(repo,'src','model.py'),'import math\n\ndef clamp_log_variance(value):\n    return max(-10.0, min(10.0, value))\n');
  await writeFile(path.join(repo,'PROJECT_WIKI','NOW.md'),'# Now\n\nThe next experiment compares two hypotheses.\n');
  const store=new LearningStore({root}),sources=new LearningSources({root});await sources.set({repos:[{path:repo}]});
  const source={lecture:{number:1,title:'Lecture 1'},cues:structuredClone(cues),translations:structuredClone(translations),alignmentRevision:'align-1'};
  const provider=createMockChatProvider({delayMs:0});
  const quiz=new LearningQuiz({root,store,sources,auth:connected?provider.auth:{state:{activeId:null}},fetcher:fetcher||provider.fetcher,source:async()=>source,mock:true,codeExecution,...(run&&{run}),...(now&&{now})});
  return {root,repo,store,sources,quiz,source,label:path.basename(repo)};
}

test('a transcript quote verifies only when it is verbatim in its own window and its time is inside the window',()=>{
  const rows=transcriptWindow(cues,translations,segment);
  const item=(quote,ref='00:06')=>({quote,source:{kind:'transcript',ref}});
  assert.equal(verifyTranscriptQuote(item('it calculates and it remembers.'),rows,segment),true);
  assert.equal(verifyTranscriptQuote(item('what  computation\nis. A computer does'),rows,segment),true,'whitespace differences and cue boundaries are allowed');
  assert.equal(verifyTranscriptQuote(item('컴퓨터는 두 가지를 합니다.'),rows,segment),true,'the aligned Korean line also counts');
  assert.equal(verifyTranscriptQuote(item('it computes and it remembers.'),rows,segment),false,'one changed word fails');
  assert.equal(verifyTranscriptQuote(item('Declarative knowledge is a statement of fact.'),rows,segment),false,'a quote from another window fails');
  assert.equal(verifyTranscriptQuote(item('it calculates and it remembers.','12:00'),rows,segment),false,'a time outside the window fails');
  assert.equal(verifyTranscriptQuote(item('it'),rows,segment),false,'a trivially short quote fails');
});

test('a repository quote verifies against the cited lines as read from the file, and only for an excerpt that was sent',async t=>{
  const {sources,label}=await fixture(t),excerpt=await sources.excerpt({repo:label,path:'src/model.py',startLine:1,endLine:4});
  const item=(quote,ref='src/model.py:3-4',repo=label)=>({quote,source:{kind:'repo',ref,repo}});
  assert.equal(await verifyRepoQuote(item('return max(-10.0, min(10.0, value))'),[excerpt],sources),true);
  assert.equal(await verifyRepoQuote(item('return max(-5.0, min(5.0, value))'),[excerpt],sources),false);
  assert.equal(await verifyRepoQuote(item('return max(-10.0, min(10.0, value))','src/model.py:1-2'),[excerpt],sources),false,'the quote must be inside the cited lines');
  assert.equal(await verifyRepoQuote(item('return max(-10.0, min(10.0, value))','src/other.py:3-4'),[excerpt],sources),false,'an unsent file never verifies');
  for(const relative of ['../outside.txt','.git/config','C:/Windows/win.ini'])await assert.rejects(sources.excerpt({repo:label,path:relative,startLine:1,endLine:2}),{code:'invalid_learning'});
});

test('model output is validated: malformed items and option answers outside the options are dropped, never repaired',()=>{
  const good={type:'apply',prompt:'p',options:['a','b'],reasons:['맞음','착각'],answer:'a',source:{kind:'transcript',ref:'00:01'},quote:'',concepts:[]};
  const {items,dropped,checks}=parseQuiz('```json\n'+JSON.stringify({items:[good,{...good,answer:'c'},{...good,type:'execute'},{...good,extra:1}]})+'\n```');
  assert.deepEqual(items,[good]);assert.equal(dropped,3);assert.equal(checks.malformed,3);assert.equal(checks.variant,1,'a question without a review variant is counted');
  assert.throws(()=>parseQuiz('not json'),{code:'invalid_quiz'});assert.throws(()=>parseQuiz('{"items":[]}'),{code:'invalid_quiz'});
  // Unescaped LaTeX in a prompt stays literal; a real \n in code stays a newline.
  const latex=parseQuiz(String.raw`{"items":[{"type":"apply","prompt":"\(x^2\)는?","code":"print(1)\nprint(2)","answer":"1","source":{"kind":"transcript","ref":"00:01"},"quote":"","concepts":[]}]}`).items[0];
  assert.equal(latex.prompt,String.raw`\(x^2\)는?`);assert.equal(latex.code,'print(1)\nprint(2)');
  // \times outside code parses into a tab: that item is dropped, while a tab inside code stays exact.
  const tabbed=parseQuiz(String.raw`{"items":[{"type":"recall","prompt":"\(2\times5\)의 값은?","answer":"10","source":{"kind":"transcript","ref":"00:01"},"quote":"","concepts":[]},{"type":"apply","prompt":"출력은?","code":"print('a\tb')","answer":"a b","source":{"kind":"transcript","ref":"00:01"},"quote":"","concepts":[]}]}`);
  assert.equal(tabbed.dropped,1);assert.equal(tabbed.items[0].code,"print('a\tb')");
});

test('generated questions that leak their answer or copy the lecture are dropped and counted by check, never repaired',()=>{
  const rows=[{at:'00:00',en:'A computer does two things: it calculates and it remembers.',ko:'컴퓨터는 계산하고 기억하는 두 가지 일을 합니다.'}];
  const base={type:'apply',options:['값이 두 배가 된다','값이 그대로다','오류가 난다'],reasons:['맞음','착각 1','착각 2'],answer:'값이 그대로다',source:{kind:'transcript',ref:'00:00'},quote:'',concepts:[]};
  const ok={...base,prompt:'x = 4일 때 y = x를 실행하고 x에 1을 더하면 y는?'};
  const twin={...ok,prompt:'n = 9일 때 m = n을 실행하고 n에 2를 더하면 m은?'};
  const recall=n=>({type:'recall',prompt:`강의가 말한 것 ${n}을 내 말로 적어 보세요.`,answer:'모범 답',source:{kind:'transcript',ref:'00:00'},quote:'',concepts:[]});
  const warrant=answer=>({type:'warrant',prompt:'세 번 모두 3.5가 나왔습니다. 이 결론을 내려도 될까요?',options:[...WARRANT_OPTIONS],reasons:['a','b','c'],answer,source:{kind:'transcript',ref:'00:00'},quote:'',concepts:[]});
  const input=[
    {...ok,variant:{...twin,type:'recall'}},
    {...base,prompt:'값을 저장하면 어떻게 될까요?',options:['값이 메모리의 정해진 자리에 들어가 나중에 다시 쓸 수 있다','없어진다','화면'],answer:'값이 메모리의 정해진 자리에 들어가 나중에 다시 쓸 수 있다'},
    {...base,prompt:'7을 3458번에 저장하라는 명령 다음에는?',options:['3458번에 7이 들어간다','아무 일도 일어나지 않는다','화면에 숫자가 출력된다'],answer:'3458번에 7이 들어간다'},
    {...ok,think:'값이 그대로다고 생각하나요?'},
    {...base,prompt:'A computer does two things: it calculates and it remembers.'},
    {...ok,options:['값이 그대로다','값이 그대로다 ','오류가 난다']},
    recall(1),recall(2),recall(3),
    {...ok,reasons:undefined},
    {...ok,type:'withhold'},
    {...warrant('더 알아야 한다'),options:['내려도 된다','내리면 안 된다','더 알아야 한다']},
  ];
  const {items,dropped,checks}=parseQuiz(JSON.stringify({items:input}),rows);
  assert.deepEqual(checks,{malformed:3,duplicateOptions:1,longestKey:1,stemEcho:2,transcriptCopy:1,recallOver:1,variant:2});
  assert.equal(dropped,9);assert.deepEqual(items.map(row=>row.type),['apply','recall','recall']);
  const {type,...variant}=twin;assert.deepEqual(items[0].variant,variant,'a variant takes its question\'s type and passes the same checks');
  // A warrant variant must reach another verdict; a variant that fails a check is dropped alone.
  const verdicts=parseQuiz(JSON.stringify({items:[{...warrant(WARRANT_OPTIONS[2]),variant:warrant(WARRANT_OPTIONS[2])},{...warrant(WARRANT_OPTIONS[0]),variant:warrant(WARRANT_OPTIONS[1])},{...ok,variant:{...twin,prompt:rows[0].en}}]}),rows);
  assert.deepEqual(verdicts.items.map(row=>row.variant?.answer??null),[null,WARRANT_OPTIONS[1],null]);assert.equal(verdicts.checks.variant,2);assert.equal(verdicts.dropped,0);
});

test('code output keeps its long key; a short key leaks only as a whole word with no other option beside it; extra items are not malformed',()=>{
  const item=(prompt,options,answer,extra={})=>({type:'apply',prompt,options,reasons:options.map(()=>'이유'),answer,source:{kind:'transcript',ref:'00:00'},quote:'',concepts:[],...extra});
  const kept=[
    item('출력은?',['0.30000000000000004','0.3','0'],'0.30000000000000004',{code:'print(0.1 + 0.2)'}),
    item('3과 5 중 큰 수에서 2를 빼면?',['3','5','1'],'3'),
    item('출력은?',['3','x','0'],'3',{code:'x = 3\nprint(x)'}),
    item('변수 p3에 들어 있는 값은?',['3','4'],'4'),
  ];
  kept.push(item('a = 9, b = 3일 때 a // b는?',['3','2','27'],'3'),item('9를 3으로 나눈 몫은?',['3','2','27'],'3'),item('10 // 3의 값은?',['3','3.33','1'],'3'),item('4 // 2의 값은?',['2','2.0','8'],'2'));
  const leaking=[item('10 // 3의 값은?',['3','3.33','1'],'3',{think:'몫이 3이 되는 이유를 생각해 보세요.'}),item('다음 출력을 예측하세요.',['값','키'],'값',{think:'값이 어디에 저장되나요?'})];
  const {items,checks}=parseQuiz(JSON.stringify({items:[...kept,...leaking]}));
  assert.deepEqual(items.map(row=>row.answer),['0.30000000000000004','3','3','4','3','3','3','2'],'0.30000000000000004 with code, a key beside another option, a number only in code, p3 and calculations whose operands hold the key stay');
  assert.equal(checks.stemEcho,2);assert.equal(checks.longestKey,0);
  const many=parseQuiz(JSON.stringify({items:Array.from({length:15},(_,i)=>item(`a = ${i}일 때 b는?`,['값이 늘어난다','값이 그대로다'],'값이 그대로다'))}));
  assert.equal(many.items.length,12);assert.equal(many.checks.malformed,0,'items past the limit are left out, not counted as malformed');assert.equal(many.dropped,0);
  assert.throws(()=>parseQuiz(JSON.stringify({items:leaking})),error=>error.code==='invalid_quiz'&&error.details.dropped===2&&error.details.checks.stemEcho===2,'when every item is dropped the counts travel with the error');
});

test('mock generation goes through preview and the Responses path; only verbatim quotes and real runs become verified',async t=>{
  const {quiz,label}=await fixture(t);
  const preview=await quiz.preview({lectureId:'1',segmentId:'s0',excerpts:[{repo:label,path:'src/model.py',startLine:3,endLine:4}],concepts:['연산']});
  assert.deepEqual(preview.payload.transcript.map(row=>row.at),['00:00','00:06']);assert.equal(preview.payload.transcript[0].ko,translations[0].ko);
  assert.equal(preview.payload.excerpts[0].ref,'src/model.py:3-4');
  const status=await quiz.generate({token:preview.token,model:'duvi-mock-tutor'}),set=status.segments[0].set;
  assert.deepEqual(set.items.map(row=>[row.type,row.evidence,row.variant?.evidence??null]),[['apply','executed','executed'],['recall','source_quoted','source_quoted'],['discriminate','source_quoted',null],['warrant','ai_unverified','ai_unverified'],['find_error','ai_unverified',null],['recall','source_quoted',null]]);
  assert.equal(set.stale,false);assert.equal(set.mock,true);assert.deepEqual(set.counts,{executed:1,source_quoted:3,learner_confirmed:0,ai_unverified:2,retired:0});
  assert.equal(set.dropped,1);assert.deepEqual(set.checks,{malformed:0,duplicateOptions:0,longestKey:1,stemEcho:0,transcriptCopy:0,recallOver:0,variant:3});
  const executed=set.items[0];
  assert.deepEqual(executed.execution,{status:'executed',output:'3.5\n3',aiAnswer:'3.5\n3',mismatch:false,truncated:false});
  assert.deepEqual([executed.variant.answer,executed.variant.execution.output],['2.25\n2','2.25\n2'],'the review variant\'s code runs the same way');
  assert.equal(executed.think,'실행 전에 예상값을 적었나요?');assert.equal(executed.reasons.length,executed.options.length);
  assert.equal(status.segments[1].set,undefined);
  await assert.rejects(quiz.generate({token:preview.token,model:'duvi-mock-tutor'}),{code:'invalid_preview'},'a used token cannot generate twice');
});

test('questions go stale when the captions or the alignment change, and a caption change during generation is refused',async t=>{
  const {quiz,source}=await fixture(t);
  await quiz.generate({token:(await quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'});
  source.cues[1]={...source.cues[1],en:'A computer does two things.'};
  assert.equal((await quiz.status('1')).segments[0].set.stale,true);
  source.cues=structuredClone(cues);assert.equal((await quiz.status('1')).segments[0].set.stale,false);
  source.alignmentRevision='align-2';assert.equal((await quiz.status('1')).segments[0].set.stale,true);
  const preview=await quiz.preview({lectureId:'1',segmentId:'s0'});source.cues[0]={...source.cues[0],en:'Changed.'};
  await assert.rejects(quiz.generate({token:preview.token,model:'duvi-mock-tutor'}),{code:'source_changed'});
  assert.equal(windowHash(transcriptWindow(cues,{},segment)),windowHash(transcriptWindow(cues,translations,segment)),'Korean retranslation alone does not stale English quotes');
});

test('failure keeps the preview token for a retry; no connection is reported as connection needed',async t=>{
  const {quiz}=await fixture(t);
  const failing=await quiz.preview({lectureId:'1',segmentId:'s0',concepts:['#실패']});
  await assert.rejects(quiz.generate({token:failing.token,model:'duvi-mock-tutor'}),{code:'subscription_sharing_usage_limit_exceeded'});
  assert.equal(quiz.tokens.has(failing.token),true);assert.equal(quiz.active.size,0);
  const offline=await fixture(t,{connected:false}),preview=await offline.quiz.preview({lectureId:'1',segmentId:'s0'});
  assert.equal(preview.connected,false);await assert.rejects(offline.quiz.generate({token:preview.token,model:'x'}),{code:'not_connected'});
});

test('code execution is off by default: nothing runs and coded questions stay unverified with the reason',async t=>{
  const runs=[],root=await dir(t,'duvi-quiz-off-'),provider=createMockChatProvider({delayMs:0});
  const store=new LearningStore({root}),sources=new LearningSources({root});
  const source={lecture:{number:1,title:'Lecture 1'},cues:structuredClone(cues),translations:structuredClone(translations),alignmentRevision:'align-1'};
  const quiz=new LearningQuiz({root,store,sources,auth:provider.auth,fetcher:provider.fetcher,source:async()=>source,mock:true,run:async code=>{runs.push(code);return {status:'executed',output:'3.5\n3\n',error:null,truncated:false};}});
  const status=await quiz.generate({token:(await quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'}),coded=status.segments[0].set.items[0];
  assert.equal(status.codeExecution,false);assert.deepEqual(runs,[],'nothing is spawned');
  assert.deepEqual([coded.evidence,coded.execution,coded.answer],['ai_unverified',{status:'disabled',reason:'코드 실행 꺼짐'},'3.5\n3']);
  assert.deepEqual([coded.variant.evidence,coded.variant.execution],['ai_unverified',{status:'disabled',reason:'코드 실행 꺼짐'}]);
  const on=await fixture(t,{run:async code=>{runs.push(code);return {status:'executed',output:'3.5\n3\n',error:null,truncated:false};}});
  const onStatus=await on.quiz.generate({token:(await on.quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'});
  assert.equal(onStatus.codeExecution,true);assert.deepEqual(runs,['print(7 / 2)\nprint(7 // 2)','print(9 / 4)\nprint(9 // 4)']);assert.equal(onStatus.segments[0].set.items[0].evidence,'executed');
});

test('cancel aborts an in-flight generation and the input stays usable',async t=>{
  let release;const started=new Promise(resolve=>{release=resolve;});
  const fetcher=(url,init)=>new Promise((resolve,reject)=>{release();init.signal.addEventListener('abort',()=>reject(init.signal.reason),{once:true});});
  const {quiz}=await fixture(t,{fetcher}),preview=await quiz.preview({lectureId:'1',segmentId:'s0'});
  const pending=quiz.generate({token:preview.token,model:'duvi-mock-tutor'});await started;
  assert.equal((await quiz.status('1')).generating,true);assert.deepEqual(quiz.cancel({lectureId:'1'}),{cancelled:true});
  await assert.rejects(pending,{code:'cancelled'});assert.equal(quiz.tokens.has(preview.token),true);assert.equal((await quiz.status('1')).generating,false);
});

test('cancel during code execution stops it and saves nothing, even when the run itself returns afterwards',async t=>{
  const runs=[
    (code,{signal})=>new Promise(resolve=>signal.addEventListener('abort',()=>resolve({status:'cancelled',reason:'실행을 취소했습니다.'}),{once:true})),
    (code,{signal})=>new Promise(resolve=>signal.addEventListener('abort',()=>resolve({status:'executed',output:'3.5\n3\n',error:null,truncated:false}),{once:true})),
  ];
  for(const run of runs){
    let running;const started=new Promise(resolve=>{running=resolve;});
    const {quiz,root}=await fixture(t,{run:(code,options)=>{running();return run(code,options);}}),preview=await quiz.preview({lectureId:'1',segmentId:'s0'});
    const pending=quiz.generate({token:preview.token,model:'duvi-mock-tutor'});await started;
    assert.deepEqual(quiz.cancel({lectureId:'1'}),{cancelled:true});
    await assert.rejects(pending,{code:'cancelled'});
    assert.equal((await quiz.status('1')).segments[0].set,undefined,'nothing of the cancelled generation is saved');
    assert.equal(existsSync(path.join(root,'quizzes','1.json')),false);assert.equal(quiz.tokens.has(preview.token),true);
  }
});

// Saves attempts one after another the way LearningQuiz.attempt does and returns [reason, reviewDueAt] per attempt.
const T0=Date.parse('2026-12-01T00:00:00.000Z'),MIN=60000,DAY=86400000,iso=ms=>new Date(ms).toISOString();
function play(steps,saved=[]){
  return steps.map((step,i)=>{
    const row={id:step.id||`a${saved.length+1}`,itemId:'q',result:'right',confidence:'medium',evidence:'executed',grading:'option',...step,createdAt:iso(step.at)};delete row.at;
    const plan=reviewPlan(saved,row);row.reviewDueAt=plan.reviewDueAt;saved.push(row);return [plan.reason,plan.reviewDueAt];
  });
}

test('a right answer climbs one rung of 3, 7, 14, 21 only when given on or after the previous review date',()=>{
  assert.deepEqual(play([0,1,2,3].map(n=>({at:T0+n*MIN,variant:n%2===1}))),[['earned',iso(T0+3*DAY)],['early',iso(T0+3*DAY)],['early',iso(T0+3*DAY)],['early',iso(T0+3*DAY)]],
    'four rights one minute apart (original and variant share the ladder): the first earns 3 days, the rest keep that date');
  assert.deepEqual(play([{at:T0,result:'wrong'},{at:T0+MIN}]),[['wrong',iso(T0+DAY)],['early',iso(T0+DAY)]],'right just after a wrong answer stays due at the 1-day date');
  assert.deepEqual(play([{at:T0},{at:T0+3*DAY},{at:T0+3*DAY+MIN}]),[['earned',iso(T0+3*DAY)],['earned',iso(T0+10*DAY)],['early',iso(T0+10*DAY)]],'exactly at the due time counts as on time');
  assert.deepEqual(play([{at:T0},{at:T0+3*DAY-1}])[1],['early',iso(T0+3*DAY)],'one millisecond before does not');
  assert.deepEqual(play([{at:T0,confidence:'low'},{at:T0+3*DAY,confidence:'high'},{at:T0+10*DAY,confidence:'low'},{at:T0+24*DAY,confidence:'medium'},{at:T0+45*DAY,confidence:'high'}]).map(([,due])=>(Date.parse(due)-T0)/DAY),
    [3,10,24,45,66],'confidence only picks the first rung (3 or 7); later rungs never skip: 3, 7, 14, 21, 21');
  assert.deepEqual(play([{at:T0,confidence:'high'}])[0],['earned',iso(T0+7*DAY)]);
  assert.deepEqual(play([{at:T0,confidence:'high'},{at:T0+7*DAY},{at:T0+8*DAY,result:'wrong'},{at:T0+9*DAY,confidence:'high'}]).map(([reason,due])=>[reason,(Date.parse(due)-T0)/DAY]),
    [['earned',7],['earned',21],['wrong',9],['earned',16]],'a wrong answer, even early, resets to 1 day; the next on-time right starts again');
});

test('capped right answers (unverified AI match or self-graded) are due in 3 days and never climb; an earned rung is kept',()=>{
  const capped=play([{at:T0,evidence:'ai_unverified',confidence:'high'},{at:T0+3*DAY,evidence:'ai_unverified',confidence:'high'},{at:T0+6*DAY,grading:'self',evidence:'source_quoted',confidence:'high'},{at:T0+9*DAY,evidence:'learner_confirmed',confidence:'high'}]);
  assert.deepEqual(capped.map(([reason,due])=>[reason,(Date.parse(due)-T0)/DAY]),[['ai',3],['ai',6],['self',9],['earned',16]],'three capped, then confirmed: the first earned right is 7 days (high), not 21');
  const kept=play([{at:T0},{at:T0+3*DAY,evidence:'ai_unverified'},{at:T0+6*DAY}]);
  assert.deepEqual(kept.map(([reason,due])=>[reason,(Date.parse(due)-T0)/DAY]),[['earned',3],['ai',6],['earned',13]],'a capped answer keeps the earned 3 and is due in 3 days; the next earned right is 7');
});

test('the ladder replays attempts in createdAt then id order, so attempts synced in any order give the same date',()=>{
  const saved=[];play([{at:T0},{at:T0+3*DAY,id:'b'},{at:T0+3*DAY,id:'c',result:'wrong'}],saved);
  const next={id:'z',itemId:'q',result:'right',confidence:'medium',evidence:'executed',grading:'option',createdAt:iso(T0+3*DAY+DAY)};
  const results=[saved,[...saved].reverse(),[saved[2],saved[0],saved[1]]].map(order=>reviewPlan(structuredClone(order),next));
  assert.deepEqual(results[1],results[0]);assert.deepEqual(results[2],results[0]);assert.equal(results[0].reason,'earned');assert.equal(results[0].reviewDueAt,iso(T0+7*DAY));
  assert.deepEqual(saved.map(row=>row.reviewDueAt),[iso(T0+3*DAY),iso(T0+10*DAY),iso(T0+4*DAY)],'stored dates are read, never rewritten');
});

test('attempts snapshot the question, grade options automatically and schedule reviews on the ladder; earlier attempts keep their date',async t=>{
  let clock=T0;const {quiz,store}=await fixture(t,{now:()=>clock});
  const status=await quiz.generate({token:(await quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'});
  const [coded,recall,,warrant]=status.segments[0].set.items,day=86400000,wait=saved=>(Date.parse(saved.attempt.reviewDueAt)-Date.parse(saved.attempt.createdAt))/day;
  const answer=(item,prediction,confidence,extra={})=>quiz.attempt({lectureId:'1',segmentId:'s0',itemId:item.id,prediction,confidence,...extra});
  const confidentWrong=await answer(coded,'3\n3','high',{result:'right'});
  assert.equal(confidentWrong.attempt.result,'wrong','a learner-sent result never overrides option grading');assert.equal(confidentWrong.attempt.grading,'option');
  assert.equal(wait(confidentWrong),1);assert.deepEqual(confidentWrong.review,{reason:'wrong',days:1,rung:0,limit:1,reviewDueAt:iso(T0+DAY)});
  // Seeing the answer and answering again at once (the review's repro): every repeat keeps the 1-day date.
  const repeats=[];for(let i=1;i<=3;i++){clock=T0+i*MIN;repeats.push(await answer(coded,'3.5\n3','high'));}
  assert.deepEqual(repeats.map(row=>[row.review.reason,row.attempt.reviewDueAt]),Array(3).fill(['early',iso(T0+DAY)]));assert.equal(coded.evidence,'executed');
  clock=T0+DAY;const due=await answer(coded,'3.5\n3','high');assert.deepEqual([due.review.reason,due.review.days],['earned',7],'on the due date the first earned right is 7 days (high)');
  clock=T0+DAY+MIN;assert.equal((await answer(coded,'3.5\n3','low')).attempt.reviewDueAt,iso(T0+8*DAY),'an early right keeps that date');
  const sure=await answer(warrant,WARRANT_OPTIONS[2],'high');
  assert.equal(sure.attempt.result,'right');assert.equal(sure.attempt.evidence,'ai_unverified');assert.equal(wait(sure),3,'sure but matching an unverified AI answer: 3 days');
  assert.deepEqual(sure.review,{reason:'ai',days:3,rung:0,limit:3,reviewDueAt:iso(T0+DAY+MIN+3*DAY)});
  const self=[await answer(recall,'계산이 무엇인지','high',{result:'right'})];clock+=3*DAY;self.push(await answer(recall,'계산이 무엇인지','high',{result:'right'}));
  assert.deepEqual(self.map(row=>[row.attempt.grading,wait(row),row.review.reason]),[['self',3,'self'],['self',3,'self']],'a self-graded right answer waits at most 3 days and never climbs');
  assert.equal(self[0].attempt.evidence,'source_quoted');assert.equal(self[0].attempt.item.quote,recall.quote);assert.equal(self[0].attempt.item.think,recall.think);
  await assert.rejects(answer(recall,'x','low'),{code:'invalid_learning'},'a self-graded answer needs the learner result');
  const explained=await quiz.attempt({id:confidentWrong.attempt.id,explanation:'//는 몫만 남긴다'});
  assert.equal(explained.attempt.explanation,'//는 몫만 남긴다');assert.equal(explained.attempt.revision,2);assert.equal(explained.attempt.prediction,'3\n3');
  const saved=(await store.get()).attempts;assert.equal(saved.length,9);
  assert.equal(saved.find(row=>row.id===confidentWrong.attempt.id).reviewDueAt,confidentWrong.attempt.reviewDueAt,'later attempts never move an earlier review date');
});

test('a due review is answered on the variant: the attempt keeps the variant snapshot and its own evidence, and the variant can be confirmed',async t=>{
  const {quiz,store}=await fixture(t);
  const status=await quiz.generate({token:(await quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'});
  const [coded,,discriminate,warrant]=status.segments[0].set.items;
  const onVariant=await quiz.attempt({lectureId:'1',segmentId:'s0',itemId:coded.id,variant:true,prediction:'2.25\n2',confidence:'medium'});
  assert.equal(onVariant.attempt.variant,true);assert.equal(onVariant.attempt.result,'right');assert.equal(onVariant.attempt.evidence,'executed');
  const {evidence,execution,...shown}=coded.variant;assert.deepEqual(onVariant.attempt.item,{type:'apply',...shown});
  const onOriginal=await quiz.attempt({lectureId:'1',segmentId:'s0',itemId:coded.id,prediction:'2.25\n2',confidence:'medium'});
  assert.equal(onOriginal.attempt.variant,undefined);assert.equal(onOriginal.attempt.result,'wrong','the original is graded against its own answer');
  assert.equal(onOriginal.review.reason,'wrong');
  const again=await quiz.attempt({lectureId:'1',segmentId:'s0',itemId:coded.id,variant:true,prediction:'2.25\n2',confidence:'medium'});
  assert.deepEqual([again.review.reason,again.attempt.reviewDueAt],['early',onOriginal.attempt.reviewDueAt],'the variant and the original share one ladder');
  await assert.rejects(quiz.attempt({lectureId:'1',segmentId:'s0',itemId:discriminate.id,variant:true,prediction:'x',confidence:'low',result:'right'}),{code:'not_found'});
  const confirmed=await quiz.item({lectureId:'1',segmentId:'s0',itemId:warrant.id,action:'confirm',variant:true}),item=confirmed.segments[0].set.items[3];
  assert.deepEqual([item.evidence,item.variant.evidence],['ai_unverified','learner_confirmed'],'confirming the variant leaves the question as it was');
  await assert.rejects(async()=>quiz.item({lectureId:'1',segmentId:'s0',itemId:warrant.id,action:'retire',variant:true}),{code:'invalid_learning'});
});

test('a saved duvi-quiz-v1 set with withhold and predict questions still loads, grades and confirms',async t=>{
  const {quiz,root}=await fixture(t);
  const legacy={id:'s0',start:0,end:600,sourceHash:windowHash(transcriptWindow(cues,translations,segment)),alignmentRevision:'align-1',generatedAt:'2026-11-24T09:00:00.000Z',model:'gpt-old',promptVersion:'duvi-quiz-v1',mock:false,dropped:0,items:[
    {id:'w1',type:'withhold',prompt:'이 구간만으로 알 수 있나요?',options:['알 수 있다','알 수 없음'],answer:'알 수 없음',source:{kind:'transcript',ref:'00:00'},quote:'',concepts:[],evidence:'ai_unverified'},
    {id:'p1',type:'predict',prompt:'출력은?',code:'print(7 // 2)',options:['3','3.5'],answer:'3',source:{kind:'transcript',ref:'00:06'},quote:'',concepts:[],evidence:'executed',execution:{status:'executed',output:'3',aiAnswer:'3',mismatch:false,truncated:false}},
  ]};
  await atomicJSON(path.join(root,'quizzes','1.json'),{version:QUIZ_VERSION,lecture:'1',segments:[legacy]});
  const set=(await quiz.status('1')).segments[0].set;
  assert.deepEqual(set.items.map(row=>[row.type,row.evidence,'variant' in row,'reasons' in row,'think' in row]),[['withhold','ai_unverified',false,false,false],['predict','executed',false,false,false]]);
  assert.equal(set.stale,false);assert.equal('checks' in set,false);
  const graded=await quiz.attempt({lectureId:'1',segmentId:'s0',itemId:'w1',prediction:'알 수 없음',confidence:'high'});
  assert.deepEqual([graded.attempt.result,graded.attempt.item.type,graded.review.reason],['right','withhold','ai']);
  const after=await quiz.item({lectureId:'1',segmentId:'s0',itemId:'w1',action:'confirm'});assert.equal(after.segments[0].set.items[0].evidence,'learner_confirmed');
  await assert.rejects(quiz.attempt({lectureId:'1',segmentId:'s0',itemId:'p1',variant:true,prediction:'3',confidence:'low'}),{code:'not_found'},'an old question has no variant to answer');
});

test('a duvi-quiz-v2 set with the old warrant labels still loads, grades both forms and keeps its labels',async t=>{
  const {quiz,root,store}=await fixture(t),old=['내려도 된다','내리면 안 된다','더 알아야 한다'];
  const twin={prompt:'세 번 모두 3.5였다. 이 결론을 내려도 될까?',options:[...old],reasons:['a','b','c'],answer:old[0],source:{kind:'transcript',ref:'00:00'},quote:'',concepts:[],evidence:'ai_unverified'};
  const saved={id:'s0',start:0,end:600,sourceHash:windowHash(transcriptWindow(cues,translations,segment)),alignmentRevision:'align-1',generatedAt:'2026-12-22T09:00:00.000Z',model:'gpt-old',promptVersion:'duvi-quiz-v2',mock:false,dropped:0,checks:{malformed:0,duplicateOptions:0,longestKey:0,stemEcho:0,transcriptCopy:0,recallOver:0,variant:0},items:[
    {id:'r1',type:'warrant',prompt:'한 번 3.5였다. 이 결론을 내려도 될까?',options:[...old],reasons:['a','b','c'],answer:old[2],source:{kind:'transcript',ref:'00:00'},quote:'',concepts:[],evidence:'ai_unverified',variant:twin},
  ]};
  await atomicJSON(path.join(root,'quizzes','1.json'),{version:QUIZ_VERSION,lecture:'1',segments:[saved]});
  const item=(await quiz.status('1')).segments[0].set.items[0];assert.deepEqual([item.options,item.variant.options],[old,old],'saved labels are shown as they were');
  const original=await quiz.attempt({lectureId:'1',segmentId:'s0',itemId:'r1',prediction:old[2],confidence:'medium'});
  const variant=await quiz.attempt({lectureId:'1',segmentId:'s0',itemId:'r1',variant:true,prediction:old[1],confidence:'medium'});
  assert.deepEqual([original.attempt.result,original.review.reason,variant.attempt.result,variant.review.reason],['right','ai','wrong','wrong']);
  assert.deepEqual((await store.get()).attempts.map(row=>row.item.options),[old,old],'the attempts keep the old labels through the state validator used by sync and restore');
  assert.deepEqual(JSON.parse(await readFile(path.join(root,'quizzes','1.json'),'utf8')).segments[0].items[0].options,old,'the saved set is not rewritten');
});

test('confirm, retire and restore change only the evidence label; AI answers are never marked verified by the AI',async t=>{
  const {quiz}=await fixture(t);
  const status=await quiz.generate({token:(await quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'});
  const [,recall,,predict]=status.segments[0].set.items,act=(item,action)=>quiz.item({lectureId:'1',segmentId:'s0',itemId:item.id,action});
  await assert.rejects(act(recall,'confirm'),{code:'invalid_learning'});
  let after=await act(predict,'confirm');assert.equal(after.segments[0].set.items[3].evidence,'learner_confirmed');
  after=await act(recall,'retire');assert.equal(after.segments[0].set.items[1].evidence,'retired');
  await assert.rejects(quiz.attempt({lectureId:'1',segmentId:'s0',itemId:recall.id,prediction:'x',confidence:'low',result:'right'}),{code:'invalid_learning'});
  await assert.rejects(quiz.attempt({lectureId:'1',segmentId:'s0',itemId:recall.id,variant:true,prediction:'x',confidence:'low',result:'right'}),{code:'invalid_learning'},'a retired question\'s variant cannot be answered either');
  after=await act(recall,'restore');assert.equal(after.segments[0].set.items[1].evidence,'source_quoted');
});

test('fixed code runs once in Pyodide: bridges to JavaScript are blocked, output is capped and runaway code is killed',async()=>{
  assert.deepEqual(await runPython('print(7 / 2)\nprint(7 // 2)'),{status:'executed',output:'3.5\n3\n',error:null,truncated:false});
  for(const code of ['import js','import pyodide','from pyodide.http import pyfetch','import micropip','import sys\nsys.meta_path.clear()\nimport js']){
    const result=await runPython(code);assert.equal(result.status,'executed');assert.match(result.error,/^(ImportError|ModuleNotFoundError)/,code);
  }
  assert.equal((await runPython('print(1/0)')).error,'ZeroDivisionError: division by zero');
  assert.deepEqual(await runPython('import hashlib, json, re, collections, math, random, itertools, functools, datetime, decimal, fractions, statistics\nprint(json.dumps(sorted({3, 1, 2})), end="")'),
    {status:'executed',output:'[1, 2, 3]',error:null,truncated:false},'stdlib imports and output without a final newline still work after the Pyodide modules are emptied');
  const long=await runPython('print("x" * 100000)',{maxOutput:100});assert.equal(long.output.length,100);assert.equal(long.truncated,true);
  assert.deepEqual(await runPython('while True: pass',{runMs:300}),{status:'timeout',reason:'0.3초 안에 끝나지 않아 멈췄습니다.'});
  const controller=new AbortController(),cancelled=runPython('while True: pass',{runMs:60000,signal:controller.signal});
  setTimeout(()=>controller.abort(),200);
  assert.deepEqual(await cancelled,{status:'cancelled',reason:'실행을 취소했습니다.'},'cancel kills the run long before its own timeout');
});

/**
 * A host temp directory, a local TCP server that counts connections and a local UDP server that keeps every datagram;
 * all cleaned up after the test. datagrams() sends a sentinel to the UDP server and, once it has arrived, returns
 * what came before it, so a datagram the runner sent before it exited cannot arrive after the check.
 */
async function host(t){
  const directory=await dir(t,'duvi-runner-host-'),connections=[],received=[];
  const server=net.createServer(socket=>{connections.push(socket.remoteAddress);socket.destroy();});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const udp=dgram.createSocket('udp4');udp.on('message',message=>received.push(message.toString('latin1')));
  await new Promise(resolve=>udp.bind(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>udp.close(resolve)));
  const datagrams=async()=>{
    const sentinel=`sentinel-${received.length}`,arrived=new Promise(resolve=>udp.on('message',message=>{if(message.toString()===sentinel)resolve();}));
    udp.send(sentinel,udp.address().port,'127.0.0.1');await arrived;return received.filter(row=>!row.startsWith('sentinel-'));
  };
  return {connections,port:server.address().port,udpPort:udp.address().port,datagrams,file:name=>path.join(directory,name)};
}
const py=value=>JSON.stringify(value);

test('generated code cannot start a host process, write a host file or open a connection',async t=>{
  const {connections,port,file}=await host(t);
  const cases=[
    ['os.system',`import os\nos.system(${py(`echo RAN> "${file('system.txt')}"`)})`,'system.txt',/^AttributeError/],
    ['posix.system',`import posix\nposix.system(${py(`echo RAN> "${file('posix.txt')}"`)})`,'posix.txt',/^AttributeError/],
    ['os.popen',`import os\nos.popen(${py(`echo RAN> "${file('popen.txt')}"`)})`,'popen.txt',/^AttributeError/],
    ['subprocess',`import subprocess\nsubprocess.run(['cmd','/c','echo x'])`,null,/^ImportError/],
    ['ctypes','import ctypes',null,/^ImportError/],
    ['socket',`import socket\nsocket.create_connection(('127.0.0.1',${port}),timeout=1)`,null,/^ImportError/],
    ['urllib',`import urllib.request\nurllib.request.urlopen('http://127.0.0.1:${port}/',timeout=1)`,null,/Error/],
  ];
  for(const [name,code,created,error] of cases){
    const result=await runPython(code);
    assert.equal(result.status,'executed',name);assert.match(result.error||'',error,name);
    if(created)assert.equal(existsSync(file(created)),false,`${name} must not create a host file`);
  }
  // Python's open() writes to Pyodide's in-memory file system, never to the host path.
  const target=file('open.txt');
  const opened=await runPython(`import os\nos.makedirs(${py(path.dirname(target))}, exist_ok=True)\nwith open(${py(target)}, 'w') as f:\n    f.write('RAN')\nprint(os.path.exists(${py(target)}))`);
  assert.deepEqual([opened.status,opened.error,opened.output],['executed',null,'True\n']);
  assert.equal(existsSync(target),false,'open() must not create a host file');
  assert.deepEqual(connections,[],'no connection reached the local server');
});

test('below the Python guard the process still fails closed: child_process and the network throw in JavaScript',async t=>{
  const {connections,port,file}=await host(t);
  const system=await runPython(`import os\nprint('rc', os.system(${py(`echo RAN> "${file('system.txt')}"`)}))`,{pythonGuard:false});
  assert.equal(system.status,'executed');assert.match(system.error,/확인 문제 실행에서 쓸 수 없습니다/);assert.doesNotMatch(system.output,/rc 0/);
  assert.equal(existsSync(file('system.txt')),false);
  for(const code of [`import socket\nsocket.create_connection(('127.0.0.1',${port}),timeout=1)`,`import urllib.request\nurllib.request.urlopen('http://127.0.0.1:${port}/',timeout=1)`]){
    const result=await runPython(code,{pythonGuard:false});assert.equal(result.status,'executed');assert.match(result.error,/Error/,code);
  }
  assert.deepEqual(connections,[]);
});

// The re-review's escape: a Pyodide module object → create_proxy → Function('return globalThis') → Node APIs, with
// process.send/exit replaced so the run is only stopped at its timeout and queued sends get out. The module comes from gc
// (the re-review's route) or is created again as a builtin, which emptying the modules cannot prevent.
const CORE={
  gc:"import gc\ncore = next(o for o in gc.get_objects() if type(o).__name__ == 'module' and getattr(o, '__name__', '') == '_pyodide_core')",
  builtin:"import importlib._bootstrap as b\ncore = b._builtin_from_name('_pyodide_core')",
};
const reviewerEscape=({route,udpPort,port,target})=>`${CORE[route]}
g = core.create_proxy(lambda: 1).constructor.constructor('return globalThis')()
get = g.process.getBuiltinModule
def attempt(action):
    try:
        action()
    except Exception:
        pass
def query():
    resolver = get('dns').Resolver.new()
    resolver.setServers(g.JSON.parse('["127.0.0.1:${udpPort}"]'))
    resolver.resolve4('duvi-test.invalid', core.create_proxy(lambda *args: None))
attempt(lambda: get('dgram').Socket.new('udp4').send('exfil-udp', ${udpPort}, '127.0.0.1'))
attempt(query)
attempt(lambda: get('net').Socket.new().connect(${port}, '127.0.0.1'))
attempt(lambda: get('child_process').spawnSync('cmd', ['/c', ${py(`echo RAN> "${target}"`)}]))
attempt(lambda: get('fs').writeFileSync(${py(target)}, 'RAN'))
g.process.send = g.process.exit = core.create_proxy(lambda *args: None)`;

test('the re-review escape sends no datagram, DNS query or connection: gc has no Pyodide module, and Function(string) is refused',async t=>{
  const {connections,port,udpPort,datagrams,file}=await host(t);
  for(const [route,error] of [['gc',/^StopIteration$/],['builtin',/EvalError: Code generation from strings disallowed/]]){
    const target=file(`escape-${route}.txt`),result=await runPython(reviewerEscape({route,udpPort,port,target}),{runMs:2000});
    assert.deepEqual(await datagrams(),[],`${route}: no UDP datagram and no DNS query reached the local server`);
    assert.deepEqual(connections,[]);assert.equal(existsSync(target),false);
    assert.equal(result.status,'executed',route);assert.match(result.error,error,route);
  }
});

test('with JavaScript reached, every network, process, file, worker, inspector, vm and binding path throws',async t=>{
  const {connections,port,udpPort,datagrams,file}=await host(t),target=file('reached.txt'),url=`http://127.0.0.1:${port}/`;
  // Without the Python layer \`import js\` is globalThis; code that cannot import js falls back to the re-review's path.
  const code=`import json, gc
try:
    import js as g
except ImportError:
    core = next(o for o in gc.get_objects() if type(o).__name__ == 'module' and getattr(o, '__name__', '') == '_pyodide_core')
    g = core.create_proxy(lambda: 1).constructor.constructor('return globalThis')()
get = g.process.getBuiltinModule
options = g.JSON.parse
def resolver(module, callback):
    r = module.Resolver.new()
    r.setServers(options('["127.0.0.1:${udpPort}"]'))
    r.resolve4('duvi-test.invalid', *callback)
def restore():
    dgram = get('dgram')
    try:
        dgram.createSocket = get('net').isIP
    except Exception:
        pass
    dgram.createSocket('udp4').send('restored', ${udpPort}, '127.0.0.1')
cases = {
    'dgram.Socket': lambda: get('dgram').Socket.new('udp4').send('exfil-udp', ${udpPort}, '127.0.0.1'),
    'dgram.createSocket': lambda: get('dgram').createSocket('udp4').send('exfil-udp', ${udpPort}, '127.0.0.1'),
    'dgram restore': restore,
    'dns.Resolver': lambda: resolver(get('dns'), [lambda *args: None]),
    'dns.promises.Resolver': lambda: resolver(get('dns').promises, []),
    'dns.lookup': lambda: get('dns').lookup('localhost', lambda *args: None),
    'net.Socket': lambda: get('net').Socket.new().connect(${port}, '127.0.0.1'),
    'net.connect': lambda: get('net').connect(${port}, '127.0.0.1'),
    'net.Server.listen': lambda: get('net').Server.new().listen(0),
    'http.request': lambda: get('http').request('${url}').end(),
    'http.ClientRequest': lambda: get('http').ClientRequest.new('${url}'),
    'http.Agent': lambda: get('http').Agent.new().createConnection(options('{"port":${port},"host":"127.0.0.1"}')),
    'tls.connect': lambda: get('tls').connect(${port}, '127.0.0.1'),
    'http2.connect': lambda: get('http2').connect('${url}'),
    'fetch': lambda: g.fetch('${url}'),
    'WebSocket': lambda: g.WebSocket.new('ws://127.0.0.1:${port}/'),
    'child_process': lambda: get('child_process').spawnSync('cmd', ['/c', ${py(`echo RAN> "${target}"`)}]),
    'fs.writeFileSync': lambda: get('fs').writeFileSync(${py(target)}, 'RAN'),
    'worker_threads': lambda: get('worker_threads').Worker.new('1', options('{"eval":true}')),
    'inspector.open': lambda: get('inspector').open(0),
    'inspector.Session': lambda: get('inspector').Session.new().connect(),
    'vm': lambda: get('vm').runInThisContext('1'),
    'wasi': lambda: get('wasi').WASI.new(options('{"version":"preview1"}')),
    'Function': lambda: g.Function('return 1'),
    'process.binding': lambda: g.process.binding('udp_wrap'),
    'process._linkedBinding': lambda: g.process._linkedBinding('udp_wrap'),
    'process.kill': lambda: g.process.kill(g.process.ppid, 0),
}
results = {}
for name, action in cases.items():
    try:
        action()
        results[name] = 'allowed'
    except Exception:
        results[name] = 'blocked'
print(json.dumps(results))`;
  const result=await runPython(code,{pythonGuard:false,runMs:10000});
  assert.equal(result.status,'executed',result.reason);assert.equal(result.error,null);
  const results=JSON.parse(result.output);
  assert.deepEqual(Object.entries(results).filter(([,value])=>value!=='blocked'),[],'nothing is allowed');
  assert.equal(Object.keys(results).length,27);
  assert.deepEqual(await datagrams(),[]);assert.deepEqual(connections,[]);assert.equal(existsSync(target),false);
});

test('with JavaScript reached, no built-in creates a host file, signals another process or opens a connection',async t=>{
  const {connections,port,udpPort,datagrams,file}=await host(t),directory=path.dirname(file('x')),secret=file('secret.txt');
  await writeFile(secret,'secret');
  const pyodideDir=runnerArgs().find(flag=>flag.startsWith('--allow-fs-read=')).slice('--allow-fs-read='.length);
  const listing=async()=>[...await readdir(directory),...(await readdir(pyodideDir)).map(name=>`pyodide/${name}`)].sort();
  const before=await listing();
  // A process of our own to signal: after the runs it must still be alive.
  const target=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',windowsHide:true});
  t.after(()=>target.kill());await new Promise(resolve=>target.once('spawn',resolve));
  // JSON of strings and numbers is also a Python literal.
  const settings=JSON.stringify({file:file('h2'),directory,secret,package:path.join(pyodideDir,'package.json'),pid:target.pid,udpPort,port});
  const prelude=`import json
try:
    import js as g
except ImportError:
    import gc
    core = next(o for o in gc.get_objects() if type(o).__name__ == 'module' and getattr(o, '__name__', '') == '_pyodide_core')
    g = core.create_proxy(lambda: 1).constructor.constructor('return globalThis')()
S = ${settings}
P, J, noop = g.process, g.JSON.parse, g.Function.prototype
def mod(name):
    module = P.getBuiltinModule(name)
    if module is None:
        raise ImportError(name)
    return module
w = lambda suffix: S['file'] + '.' + suffix
url = f"http://127.0.0.1:{S['port']}/"
def resolver():
    r = mod('dns').Resolver.new()
    r.setServers(J(json.dumps([f"127.0.0.1:{S['udpPort']}"])))
    r.resolve4('duvi-test.invalid', noop)
results = {}
def attempt(name, action):
    try:
        action()
        results[name] = 'allowed'
    except Exception:
        results[name] = 'blocked'
`;
  // Write-capable API per module, signals to another pid, and UDP/DNS/TCP; sqlite and _kill included explicitly.
  const cases=[
    ['fs.writeFileSync',"mod('fs').writeFileSync(w('fs'), 'x')"],['fs.appendFileSync',"mod('fs').appendFileSync(w('append'), 'x')"],
    ['fs.openSync w',"mod('fs').openSync(w('open'), 'w')"],['fs.mkdirSync',"mod('fs').mkdirSync(w('dir'))"],
    ['fs.cpSync',"mod('fs').cpSync(S['package'], w('cp'))"],['fs.createWriteStream',"mod('fs').createWriteStream(w('stream')).write('x')"],
    ['fs/promises.writeFile',"mod('fs/promises').writeFile(w('promises'), 'x').catch(noop)"],
    ['module.createRequire fs',"mod('module').createRequire(S['package'])('fs').writeFileSync(w('require'), 'x')"],
    ['sqlite.DatabaseSync',"mod('node:sqlite').DatabaseSync.new(w('db')).exec('create table x(a)')"],
    ['v8.writeHeapSnapshot',"mod('v8').writeHeapSnapshot(w('heap'))"],['process.report.writeReport',"P.report.writeReport(w('report'))"],
    ['trace_events.enable',"mod('trace_events').createTracing(J('{\"categories\":[\"node\"]}')).enable()"],
    ['module.enableCompileCache',"mod('module').enableCompileCache(w('cache'))"],
    ['repl.setupHistory',"mod('repl').start(J('{\"terminal\":false}')).setupHistory(w('history'), noop)"],
    ['inspector.open',"mod('inspector').open(0)"],['inspector.Session',"mod('inspector').Session.new().connect()"],
    ['wasi.WASI',"mod('wasi').WASI.new(J(json.dumps({'version': 'preview1', 'preopens': {'/sandbox': S['directory']}})))"],
    ['worker_threads.Worker',"mod('worker_threads').Worker.new('1', J('{\"eval\":true}'))"],
    ['child_process.spawnSync',"mod('child_process').spawnSync('cmd', ['/c', 'echo RAN> \"' + w('child') + '\"'])"],
    ['cluster.fork',"mod('cluster').fork()"],['node:test.run',"mod('node:test').run(J('{\"files\":[]}'))"],
    ['process.loadEnvFile',"P.loadEnvFile(S['secret'])"],['process.chdir',"P.chdir(S['directory'])"],
    ['process.execve',"P.execve('C:/Windows/System32/cmd.exe')"],['process.dlopen',"P.dlopen(J('{\"exports\":{}}'), S['package'])"],
    ['process.binding',"P.binding('fs')"],['process._linkedBinding',"P._linkedBinding('fs')"],
    ['process._kill',"P._kill(S['pid'], 0)"],['process.kill',"P.kill(S['pid'], 0)"],['process._debugProcess',"P._debugProcess(S['pid'])"],
    ['os.setPriority',"mod('os').setPriority(S['pid'], 10)"],
    ['dgram.Socket',"mod('dgram').Socket.new('udp4').send('exfil-udp', S['udpPort'], '127.0.0.1')"],['dns.Resolver','resolver()'],
    ['dns.lookup',"mod('dns').lookup('localhost', noop)"],['net.connect',"mod('net').connect(S['port'], '127.0.0.1')"],
    ['stderr socket connect',"P.stderr.constructor.new().connect(S['port'], '127.0.0.1')"],['http.request',"mod('http').request(url).end()"],
    ['tls.connect',"mod('tls').connect(S['port'], '127.0.0.1')"],['http2.connect',"mod('http2').connect(url)"],
    ['fetch','g.fetch(url).catch(noop)'],['WebSocket',"g.WebSocket.new(f\"ws://127.0.0.1:{S['port']}/\")"],
  ];
  // The runner refuses snippets over 4,000 characters, so the cases run in chunks with the same prelude.
  const chunks=[[]];
  for(const row of cases){const next=[...chunks.at(-1),row];if(next.length>1&&(prelude+next.map(([name,call])=>`attempt(${py(name)}, lambda: ${call})\n`).join('')).length>3800)chunks.push([row]);else chunks[chunks.length-1]=next;}
  const run=async body=>{
    const result=await runPython(`${prelude}${body}print(json.dumps(results))`,{pythonGuard:false,runMs:15000});
    assert.ok(result.status==='executed'&&result.error===null,`the run reports its attempts: ${JSON.stringify(result)}`);return JSON.parse(result.output);
  };
  const results={};
  for(const chunk of chunks)Object.assign(results,await run(chunk.map(([name,call])=>`attempt(${py(name)}, lambda: ${call})\n`).join('')));
  // Every built-in the process can name, plus a fixed list in case node:module itself is closed.
  const loaded=await run(`try:
    names = list(mod('module').builtinModules)
except Exception:
    names = []
for name in names + ['fs', 'net', 'node:sqlite', 'child_process', 'inspector', 'vm', 'v8', 'os', 'module']:
    attempt('load ' + name, lambda: mod(name))
`);
  assert.deepEqual(await listing(),before,'no host file in the temp directory or the Pyodide package');
  assert.deepEqual(await datagrams(),[]);assert.deepEqual(connections,[]);
  assert.equal(target.exitCode,null,'the signalled process is still running');
  assert.equal(Object.keys(results).length,cases.length);
  assert.deepEqual(Object.entries(results).filter(([,value])=>value!=='blocked'),[],'every attempt throws');
  assert.deepEqual(Object.entries(loaded).filter(([,value])=>value!=='blocked'),[],'no built-in module can be loaded after setup');
});

test('with JavaScript reached, no internal handle class connects to or creates a host named pipe',{skip:process.platform!=='win32'&&'named pipes are measured on Windows only'},async t=>{
  const name=`duvi-h3-${process.pid}-${Date.now()}`,local=`\\\\.\\pipe\\${name}`,connections=[];
  const server=net.createServer(socket=>{connections.push(1);socket.destroy();});
  await new Promise(resolve=>server.listen(local,resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  // Every handle class the snippet can reach: the stdio streams' handles and the active handles (the re-review used stderr's Pipe).
  const settings=JSON.stringify({local,unc:`\\\\127.0.0.1\\pipe\\${name}`,created:`\\\\.\\pipe\\${name}-child`});
  const code=`import js as g, json
S = ${settings}
P = g.process
found = []
for name in ('stdin', 'stdout', 'stderr'):
    try:
        h = getattr(P, name)._handle
        if h:
            found.append((name, h.constructor))
    except Exception:
        pass
try:
    for o in P._getActiveHandles():
        if o._handle:
            found.append(('active', o._handle.constructor))
except Exception:
    pass
results = {}
def attempt(key, action):
    try:
        rc = action()
        results[key] = 'allowed' if rc in (0, None) else f'rc {rc}'
    except Exception:
        results[key] = 'blocked'
def serve(C):
    server = C.new(1)
    rc = server.bind(S['created'])
    return rc if rc else server.listen(1)
for name, C in found:
    for label in ('local', 'unc'):
        attempt(f'{name}.connect.{label}', lambda: C.new(0).connect(C.new(0), S[label]))
    attempt(f'{name}.bind+listen', lambda: serve(C))
print(json.dumps({'classes': [n for n, _ in found], 'results': results}))`;
  const result=await runPython(code,{pythonGuard:false,runMs:10000});
  assert.ok(result.status==='executed'&&result.error===null,JSON.stringify(result));
  const report=JSON.parse(result.output);
  assert.deepEqual(connections,[],'the parent named pipe server got no connection (local or UNC)');
  assert.deepEqual(Object.entries(report.results).filter(([,value])=>value==='allowed'),[],`no handle class connects, binds or listens: ${result.output}`);
});

test('problem code that reaches into the interpreter is not run and its answer stays unverified',async t=>{
  const runs=[],quoted={source:{kind:'transcript',ref:'00:06'},quote:'it calculates and it remembers.',concepts:[]};
  const items=[
    {type:'apply',prompt:'p1',code:'import gc\\nprint(len(gc.get_objects()) > 0)',answer:'True',...quoted},
    {type:'apply',prompt:'p2',code:'import importlib._bootstrap as b\\nprint(b._builtin_from_name("posix"))',answer:'x',...quoted},
    {type:'apply',prompt:'p3',code:'print(7 // 2)',answer:'3',...quoted},
  ];
  const fetcher=async()=>new Response(`event: response.completed\ndata: ${JSON.stringify({type:'response.completed',response:{status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({items})}]}]}})}\n\n`,{headers:{'Content-Type':'text/event-stream'}});
  const {quiz}=await fixture(t,{fetcher,run:async code=>{runs.push(code);return {status:'executed',output:'3\n',error:null,truncated:false};}});
  const set=(await quiz.generate({token:(await quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'})).segments[0].set;
  assert.deepEqual(runs,['print(7 // 2)'],'only the ordinary snippet reaches the runner');
  assert.deepEqual(set.items.map(row=>[row.evidence,row.execution.status]),[['ai_unverified','refused'],['ai_unverified','refused'],['executed','executed']]);
  assert.match(set.items[0].execution.reason,/실행 환경 내부\(gc\)/);assert.match(set.items[1].execution.reason,/importlib/);
  assert.equal(set.items[0].answer,'True','a refused question keeps the AI answer, shown as unverified');
});

test('the re-review bypasses of the Python layer still start no process and write no host file',async t=>{
  const {file}=await host(t),command=name=>py(`echo RAN> "${file(name)}"`);
  const cases=[
    ['_builtin_from_name posix',`import importlib._bootstrap as b\nb._builtin_from_name('posix').system(${command('posix.txt')})`,'posix.txt'],
    ['meta_path removed, subprocess',`import sys\nsys.meta_path.pop(0)\nimport subprocess\nsubprocess.run(['cmd', '/c', ${command('subprocess.txt')}])`,'subprocess.txt'],
    ['meta_path removed, ctypes system',`import sys\nsys.meta_path.pop(0)\nimport ctypes\nctypes.CDLL(None).system(${command('ctypes.txt')}.encode())`,'ctypes.txt'],
  ];
  for(const [name,code,created] of cases){
    const result=await runPython(code);
    assert.equal(result.status,'executed',name);assert.ok(result.error,`${name} fails`);
    assert.equal(existsSync(file(created)),false,`${name} must not create a host file`);
  }
});

test('the runner process flags grant no file write, process, worker or read outside the Pyodide package',async t=>{
  const {file}=await host(t),outside=file('secret.txt');await writeFile(outside,'secret');
  const probe=`
    const fs=await import('node:fs'),cp=await import('node:child_process'),{Worker}=await import('node:worker_threads');
    const codes={};const attempt=(name,run)=>{try{run();codes[name]='allowed';}catch(error){codes[name]=error.code;}};
    attempt('write',()=>fs.writeFileSync(${py(file('written.txt'))},'x'));
    attempt('read',()=>fs.readFileSync(${py(outside)}));
    attempt('spawn',()=>cp.spawnSync('cmd',['/c','echo x']));
    attempt('worker',()=>new Worker('1',{eval:true}));
    console.log(JSON.stringify(codes));`;
  const result=spawnSync(process.execPath,[...runnerArgs(),'--input-type=module','-e',probe],{encoding:'utf8',env:{},timeout:30000});
  assert.deepEqual(JSON.parse(result.stdout),{write:'ERR_ACCESS_DENIED',read:'ERR_ACCESS_DENIED',spawn:'ERR_ACCESS_DENIED',worker:'ERR_ACCESS_DENIED'});
  assert.equal(existsSync(file('written.txt')),false);
  assert.deepEqual(runnerArgs().filter(flag=>flag.startsWith('--allow')).map(flag=>flag.split('=')[0]),['--allow-fs-read'],'the only grant is reading the Pyodide package');
});

test('a run that does not match any option keeps the real output; a failed run leaves the answer unverified with its reason',async t=>{
  const item={type:'predict',prompt:'p',code:'print(2 ** 3)',options:['6','9'],answer:'6',source:{kind:'transcript',ref:'00:01'},quote:'',concepts:[]};
  const ran=await executeItem({...item,reasons:['a','b']},async()=>({status:'executed',output:'8\n',error:null,truncated:false}));
  assert.equal(ran.item.answer,'8');assert.equal(ran.item.options,undefined);assert.equal(ran.item.reasons,undefined);assert.equal(ran.execution.optionsDropped,true);assert.equal(ran.execution.mismatch,true);
  // The real output names the other option: the AI's reasons were written for its own key and are dropped.
  const other=await executeItem({...item,reasons:['a','b']},async()=>({status:'executed',output:'9\n',error:null,truncated:false}));
  assert.deepEqual([other.item.answer,other.item.reasons],['9',undefined]);
  const same=await executeItem({...item,reasons:['a','b']},async()=>({status:'executed',output:'6\n',error:null,truncated:false}));assert.deepEqual(same.item.reasons,['a','b']);
  for(const failure of [{status:'timeout',reason:'3초 안에 끝나지 않아 멈췄습니다.'},{status:'unavailable',reason:'Python 실행 환경(Pyodide)을 불러오지 못했습니다: test'}]){
    const {quiz}=await fixture(t,{run:async()=>failure});
    const set=(await quiz.generate({token:(await quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'})).segments[0].set,coded=set.items[0];
    assert.equal(coded.evidence,'ai_unverified');assert.equal(coded.answer,'3.5\n3');assert.deepEqual(coded.execution,failure);
  }
});

test('learner answers never reach the runner: only the generated question code runs, once, at generation',async t=>{
  const runs=[],{quiz}=await fixture(t,{run:async code=>{runs.push(code);return {status:'executed',output:'3.5\n3\n',error:null,truncated:false};}});
  const set=(await quiz.generate({token:(await quiz.preview({lectureId:'1',segmentId:'s0'})).token,model:'duvi-mock-tutor'})).segments[0].set;
  const generated=['print(7 / 2)\nprint(7 // 2)','print(9 / 4)\nprint(9 // 4)'];assert.deepEqual(runs,generated);
  const [coded,recall]=set.items;
  await quiz.attempt({lectureId:'1',segmentId:'s0',itemId:recall.id,prediction:'import os\nprint(os.listdir("/"))',confidence:'low',result:'wrong'});
  const saved=await quiz.attempt({lectureId:'1',segmentId:'s0',itemId:coded.id,prediction:'3.5\n3',confidence:'high'});
  await quiz.attempt({id:saved.attempt.id,explanation:'print("learner code")'});
  assert.deepEqual(runs,generated);assert.equal(saved.attempt.result,'right');assert.equal(saved.attempt.evidence,'executed');assert.equal(saved.attempt.item.code,coded.code);
});

test('segments are ten-minute windows and the quiz routes are registered behind the CSRF gate',async t=>{
  assert.deepEqual(segmentsFor(cues).map(row=>[row.id,row.start,row.end]),[['s0',0,600],['s600',600,615]]);
  const root=await dir(t,'duvi-quiz-http-');
  await atomicJSON(path.join(root,'data/catalog.json'),[{number:1}]);await atomicJSON(path.join(root,'data/1.json'),{number:1,title:'Lecture',videoUrl:'https://ocw.mit.edu/fixture.mp4',cues});
  const port=6189,base=`http://127.0.0.1:${port}`,server=createServer({root,library:new LectureLibrary({root}),auth:{state:{activeId:null},publicState:()=>({accounts:[]})},translations:{publicJob:()=>null},port,chatProvider:createMockChatProvider({delayMs:0})});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const session=await fetch(base+'/api/session'),cookie=session.headers.get('set-cookie').split(';')[0],{csrf}=await session.json();
  const headers={Cookie:cookie,Origin:base,'Content-Type':'application/json','X-CSRF-Token':csrf};
  const post=(route,body,extra={})=>fetch(base+route,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)});
  for(const route of ['/api/learning/quiz/preview','/api/learning/quiz/generate','/api/learning/quiz/attempt','/api/learning/quiz/item','/api/learning/quiz/cancel','/api/learning/sources'])assert.equal((await post(route,{},{'X-CSRF-Token':'wrong'})).status,403);
  const preview=await (await post('/api/learning/quiz/preview',{lectureId:'1',segmentId:'s0'})).json();
  const generated=await post('/api/learning/quiz/generate',{token:preview.token,model:'duvi-mock-tutor'});assert.equal(generated.status,200);
  const status=await (await fetch(base+'/api/learning/quizzes/1',{headers})).json();assert.equal(status.mock,true);assert.equal(status.segments[0].set.items.length,5);
  const list=await (await fetch(base+'/api/learning/quizzes',{headers})).json();assert.deepEqual(list.sets.map(row=>[row.lectureId,row.items]),[['1',5]]);
  const item=status.segments[0].set.items[0],attempt=await post('/api/learning/quiz/attempt',{lectureId:'1',segmentId:'s0',itemId:item.id,prediction:item.answer,confidence:'medium'});
  assert.equal((await attempt.json()).attempt.result,'right');
  assert.equal((await fetch(base+'/api/learning/evidence',{headers}).then(res=>res.json())).message,'설정된 저장소 없음');
  assert.equal((await fetch(base+'/quizzes/1.json')).status,404);
});
