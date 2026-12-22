import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {installDom,createRoot,all,byTag,byText,settle} from './fake-dom.mjs';
import {fakeApi,quizStatus,ITEMS,LEARNING,EVIDENCE,attemptOf} from './quiz-fixtures.mjs';
import {markOf,countMarks,markRows,shownForm,CHECK_LABEL,TYPE_LABEL} from '../src/quiz-model.mjs';
import {renderQuizScreen,renderLectureQuizTab} from '../src/quiz-view.mjs';
import {renderReviewScreen,SELF_MARK_NOTE} from '../src/review-view.mjs';
import {createLearningViewApi} from '../src/quiz-api.mjs';

let restore;
test.beforeEach(()=>{restore=installDom();});
test.afterEach(()=>restore());
const radio=(root,name,value)=>all(root,node=>node.tagName==='INPUT'&&node.name===name&&node.value===value)[0];
const choose=(root,name,value)=>{const input=radio(root,name,value);input.checked=true;input.dispatch('change');};

test('quiz screen shows one question with its source chip, evidence label, code and a disabled 확인 until predicted',async()=>{
  const root=createRoot(),api=fakeApi(),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  assert.ok(byText(root,'확인 문제','h1'));assert.match(root.textContent,/00:00~10:00 구간/);
  assert.ok(byText(root,'확인 문제 1/3 · 예측'));assert.ok(byText(root,'▶ 정답: 실제 실행 결과'));
  assert.equal(byTag(root,'pre')[0].textContent,'print(7 / 2)\nprint(7 // 2)');
  const check=byText(root,'확인','button');assert.equal(check.disabled,true);assert.ok(byText(root,'건너뛰기','button'));
  byText(root,'대본 08:41','a').click();assert.deepEqual(api.calls.at(-1),['open',{kind:'lecture',lectureId:'1',seconds:521}]);
  const rows=byTag(root,'tr');assert.equal(rows.length,4);
  assert.deepEqual(rows.slice(1).map(row=>row.children[2].textContent),['▶ 정답: 실제 실행 결과','△ AI 제안 · 정답 미검증','● 내가 확인']);
  assert.deepEqual(rows.slice(1).map(row=>row.children[3].textContent),['풂 · ▶ 실행 결과로 확인','풂 · ✕ AI 제안 답과 다름 · 정답 미검증','안 풂']);
  assert.ok(byText(root,'내 저장소 glorious-purpose/src/attentive_experimenter.py:141-143','a'));
  assert.equal(all(root,node=>node.tagName==='TEXTAREA'||node.tagName==='INPUT'&&node.type==='text').length,0,'an option question has no free-text box, and nothing here runs code');
});

test('predict → confidence → 확인 saves an attempt and shows the real output, the AI mismatch and the explanation box',async()=>{
  const root=createRoot(),api=fakeApi(),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  choose(root,'prediction','3.5\n3.5');choose(root,'confidence','high');
  const check=byText(root,'확인','button');assert.equal(check.disabled,false);check.click();await settle();
  assert.deepEqual(api.calls.find(call=>call[0]==='attempt')[1],{lectureId:'1',segmentId:'s0',itemId:'q1',prediction:'3.5\n3.5',confidence:'high'});
  assert.ok(byText(root,/^✕ 예상과 다름/));assert.ok(byText(root,'정답: 실제 실행 결과','p'));assert.ok(byText(root,/AI가 예상한 답\(3.5 \/ 3.5\)과 실제 출력이 달라/));
  const why=all(root,node=>node.tagName==='TEXTAREA')[0];why.value='//는 몫만 남긴다';why.dispatch('input');
  byText(root,'설명 저장','button').click();await settle();
  assert.deepEqual(api.calls.filter(call=>call[0]==='attempt').at(-1)[1],{id:'attempt-q1',explanation:'//는 몫만 남긴다'});
  assert.ok(byText(root,'내 설명을 저장했습니다.'));assert.ok(byText(root,'다음 문제','button'));
});

test('a free-text AI question is self-graded after revealing the unverified answer, and can be confirmed or reported',async()=>{
  const root=createRoot(),api=fakeApi(),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  byText(root,'건너뛰기','button').click();
  assert.ok(byText(root,'확인 문제 2/3 · 원문 회상'));assert.ok(byText(root,'△ AI 제안 · 정답 미검증'));
  const answer=all(root,node=>node.tagName==='TEXTAREA')[0];answer.value='값 폭주 방지';answer.dispatch('input');choose(root,'confidence','low');
  byText(root,'확인','button').click();await settle();
  assert.ok(byText(root,'AI 제안 답 (정답 미검증 · 채점은 내가)'));assert.equal(api.calls.some(call=>call[0]==='attempt'),false,'nothing is saved before the learner grades');
  byText(root,'맞았음','button').click();await settle();
  assert.equal(api.calls.find(call=>call[0]==='attempt')[1].result,'right');
  byText(root,'내가 확인 (답이 맞다)','button').click();await settle();assert.deepEqual(api.calls.filter(call=>call[0]==='item').at(-1)[1],{lectureId:'1',segmentId:'s0',itemId:'q2',action:'confirm'});
});

test('a due review shows the question\'s variant, alternating with the original; the answer, its reasons and a confirmation go to the form shown',async()=>{
  const reasons=['/와 헷갈린 착각','//는 몫만 남긴다'];
  const item={id:'v1',type:'apply',prompt:'7 // 2 는?',think:'실행 전에 예상값을 적었나요?',options:['3.5','3'],reasons,answer:'3',source:{kind:'transcript',ref:'08:41'},quote:'',concepts:[],evidence:'executed',execution:{status:'executed',output:'3',aiAnswer:'3',mismatch:false,truncated:false},
    variant:{prompt:'9 // 4 는?',options:['2.25','2'],reasons,answer:'2',source:{kind:'transcript',ref:'08:41'},quote:'',concepts:[],evidence:'ai_unverified'}};
  const past='2026-01-01T00:00:00.000Z',future='2999-01-01T00:00:00.000Z',latest=extra=>new Map([['v1',attemptOf(item,extra)]]);
  assert.deepEqual([shownForm(item,new Map()),shownForm(item,latest({reviewDueAt:past})),shownForm(item,latest({reviewDueAt:future})),shownForm(item,latest({variant:true,reviewDueAt:past})),shownForm({...item,variant:undefined},latest({reviewDueAt:past}))],
    ['original','variant','original','original','original']);
  const open=async extra=>{
    const sent=[],api=fakeApi({quiz:()=>Promise.resolve(quizStatus({items:[structuredClone(item)]})),learning:()=>Promise.resolve({...LEARNING,attempts:extra?[attemptOf(item,extra)]:[]}),
      attempt:body=>sent.push(body)&&Promise.resolve({attempt:attemptOf(item,{...(body.variant&&{variant:true}),prediction:body.prediction,confidence:body.confidence,createdAt:new Date().toISOString(),reviewDueAt:'2027-01-05T00:00:00.000Z'}),revision:5,review:{days:3,streak:1,reason:'ai',limit:3}})});
    const root=createRoot(),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;return {root,api,sent,prompt:()=>all(root,node=>node.className==='quiz-prompt')[0].textContent};
  };
  const first=await open();assert.equal(first.prompt(),'7 // 2 는?');assert.ok(all(first.root,node=>node.className==='quiz-think')[0].textContent.includes(item.think),'the thinking question shows before answering');
  assert.equal(all(first.root,node=>node.className==='quiz-reason').length,0,'option reasons stay hidden until answered');
  assert.equal((await open({variant:true,reviewDueAt:past})).prompt(),'7 // 2 는?');
  const due=await open({reviewDueAt:past});assert.equal(due.prompt(),'9 // 4 는?');assert.equal(all(due.root,node=>node.className==='quiz-think').length,0);
  choose(due.root,'prediction','2');choose(due.root,'confidence','medium');byText(due.root,'확인','button').click();await settle();
  assert.deepEqual(due.sent,[{lectureId:'1',segmentId:'s0',itemId:'v1',variant:true,prediction:'2',confidence:'medium'}]);
  assert.equal(due.prompt(),'9 // 4 는?','the result stays on the form that was answered');
  assert.deepEqual(all(due.root,node=>node.className==='quiz-reason').map(node=>node.textContent),reasons);
  assert.match(all(due.root,node=>node.className==='quiz-outcome')[0].textContent,/다음 복습: .+ · .*3일/,'the next review date says why');
  byText(due.root,'내가 확인 (답이 맞다)','button').click();await settle();
  assert.deepEqual(due.api.calls.filter(call=>call[0]==='item').at(-1)[1],{lectureId:'1',segmentId:'s0',itemId:'v1',action:'confirm',variant:true});
});

test('when every generated question is dropped the screen names the checks and keeps the saved set and the preview for a retry',async()=>{
  const failure=Object.assign(new Error('쓸 수 있는 확인 문제가 없었습니다. 다시 시도하세요.'),{code:'invalid_quiz',details:{dropped:3,checks:{malformed:1,duplicateOptions:0,longestKey:2,stemEcho:0,transcriptCopy:0,recallOver:0,variant:0}}});
  const api=fakeApi({generate:()=>Promise.reject(failure)}),root=createRoot(),view=renderQuizScreen(root,api,{lectureId:'1',segmentId:'s600'});await view.ready;
  byText(root,'보낼 자료 확인','button').click();await settle();byText(root,'보내고 만들기','button').click();await settle();
  const lines=all(root,node=>node.className==='quiz-muted').map(node=>node.textContent);
  assert.ok(lines.some(text=>text.includes(`${CHECK_LABEL.longestKey} 2`)&&text.includes(`${CHECK_LABEL.malformed} 1`)),'the reasons and counts are shown');
  assert.ok(byText(root,'다시 시도','button'),'the preview token is kept for a retry');
});

test('the automatic checks say what they left out, and a saved withhold question still shows, grades and reads its date',async()=>{
  const withhold={id:'w1',type:'withhold',prompt:'이 구간만으로 알 수 있나요?',options:['알 수 있다','알 수 없음'],answer:'알 수 없음',source:{kind:'transcript',ref:'00:10'},quote:'',concepts:[],evidence:'ai_unverified'};
  const status=quizStatus({items:[withhold]});Object.assign(status.segments[0].set,{dropped:2,checks:{malformed:0,duplicateOptions:0,longestKey:1,stemEcho:1,transcriptCopy:0,recallOver:0,variant:1}});
  const api=fakeApi({quiz:()=>Promise.resolve(structuredClone(status)),learning:()=>Promise.resolve({...LEARNING,attempts:[]}),attempt:body=>Promise.resolve({attempt:attemptOf(withhold,{prediction:body.prediction,result:'right'}),revision:5})});
  const root=createRoot(),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  const summary=all(root,node=>node.className==='quiz-muted'&&node.textContent.includes(CHECK_LABEL.longestKey))[0].textContent;
  assert.ok(summary.includes(`${CHECK_LABEL.longestKey} 1`)&&summary.includes(`${CHECK_LABEL.stemEcho} 1`)&&summary.includes('2'));
  assert.ok(byText(root,`확인 문제 1/1 · ${TYPE_LABEL.withhold}`));
  choose(root,'prediction','알 수 없음');choose(root,'confidence','high');byText(root,'확인','button').click();await settle();
  assert.ok(byText(root,/^△ AI 제안 답과 같음/));assert.equal(all(root,node=>node.className==='quiz-reason').length,0,'an old question has no option reasons');
  assert.match(all(root,node=>node.className==='quiz-outcome')[0].textContent,/다음 복습: [^·]+$/,'without a saved plan only the date is shown');
});

test('the focused result opens with the plain outcome and the next review, and the next question follows it',async()=>{
  for(const [prediction,start] of [['3.5\n3',/^맞았습니다\. 다음 복습: /],['3.5\n3.5',/^틀렸습니다\. 다음 복습: /]]){
    const root=createRoot(),view=renderQuizScreen(root,fakeApi(),{lectureId:'1'});await view.ready;
    choose(root,'prediction',prediction);choose(root,'confidence','high');const check=byText(root,'확인','button');check.focus();check.click();await settle();
    const outcome=document.activeElement;assert.equal(outcome.className,'quiz-outcome');assert.match(outcome.textContent,start);
    const order=all(root,()=>true),controls=order.slice(order.indexOf(outcome)+1).filter(node=>['BUTTON','TEXTAREA','INPUT','A','SELECT'].includes(node.tagName));
    assert.equal(controls[0].textContent,'다음 문제','the next question is the first control after the result, before the explanation and the list');
  }
  const api=fakeApi({attempt:body=>Promise.resolve({attempt:attemptOf(ITEMS[1],{grading:'self',result:body.result,prediction:body.prediction}),revision:5})});
  const root=createRoot(),view=renderQuizScreen(root,api,{lectureId:'1',itemId:'q2'});await view.ready;
  const answer=all(root,node=>node.tagName==='TEXTAREA')[0];answer.value='값 폭주 방지';answer.dispatch('input');choose(root,'confidence','low');
  byText(root,'확인','button').click();await settle();byText(root,'맞았음','button').click();await settle();
  assert.match(all(root,node=>node.className==='quiz-outcome')[0].textContent,/^내가 채점: 맞음\. /,'a self-graded result keeps its own wording');
});

test('itemId opens that question, a question that no longer exists falls back to the segment, and focus moves to the question when asked',async()=>{
  const prompt=root=>all(root,node=>node.className==='quiz-prompt')[0];
  const opened=createRoot(),view=renderQuizScreen(opened,fakeApi(),{lectureId:'1',segmentId:'s0',itemId:'q3',focus:true});await view.ready;
  assert.equal(prompt(opened).textContent,ITEMS[2].prompt);assert.equal(document.activeElement,prompt(opened),'opened from a link, focus is on the question heading');
  const gone=createRoot(),fallback=renderQuizScreen(gone,fakeApi(),{lectureId:'1',segmentId:'s0',itemId:'removed'});await fallback.ready;
  assert.equal(prompt(gone).textContent,ITEMS[0].prompt);assert.notEqual(document.activeElement,prompt(gone),'without focus requested the focus is left alone');
  await fallback.reload({focus:true});assert.equal(document.activeElement,prompt(gone),'a reload from a link moves focus too');
});

test('text between single backticks shows as inline code built from text nodes; markup stays text and an unpaired backtick stays',async()=>{
  const item={id:'b1',type:'apply',prompt:'`print("<b>hi</b>")`의 출력은? 짝 없는 ` 기호',think:'`len(x)`를 먼저 떠올려 보세요.',options:['`<b>hi</b>`','hi'],reasons:['태그가 `문자열`이라는 착각','print는 내용만 보여 준다'],answer:'hi',source:{kind:'transcript',ref:'00:10'},quote:'',concepts:[],evidence:'executed',execution:{status:'executed',output:'hi',aiAnswer:'hi',mismatch:false,truncated:false}};
  const api=fakeApi({quiz:()=>Promise.resolve(quizStatus({items:[item]})),learning:()=>Promise.resolve({...LEARNING,attempts:[]}),attempt:body=>Promise.resolve({attempt:attemptOf(item,{prediction:body.prediction,result:'right'}),revision:5})});
  const root=createRoot(),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  const heading=all(root,node=>node.className==='quiz-prompt')[0];
  assert.deepEqual(all(heading,node=>node.tagName==='CODE').map(node=>node.textContent),['print("<b>hi</b>")']);assert.equal(heading.textContent,'print("<b>hi</b>")의 출력은? 짝 없는 ` 기호');
  assert.equal(all(root,node=>node.tagName==='B').length,0,'markup inside backticks is never parsed');
  choose(root,'prediction','hi');choose(root,'confidence','low');byText(root,'확인','button').click();await settle();
  const codes=all(root,node=>node.tagName==='CODE').map(node=>node.textContent);
  for(const text of ['len(x)','<b>hi</b>','문자열'])assert.ok(codes.includes(text),text);
});

test('each result is marked by what it rests on; marks are display only and never change result or grading',()=>{
  const at=(evidence,extra={})=>({evidence,result:'right',grading:'option',item:{source:{kind:'transcript'}},...extra});
  const cases=[[at('ai_unverified'),'ai'],[at('ai_unverified',{grading:'self'}),'ai'],[at('learner_confirmed'),'self'],[at('executed'),'executed'],
    [at('executed',{grading:'self'}),'self'],[at('source_quoted'),'quote:transcript'],[at('source_quoted',{grading:'self'}),'self'],
    [at('source_quoted',{item:{source:{kind:'repo'}}}),'quote:repo'],[at('executed',{result:'wrong'}),'wrong'],[at('ai_unverified',{result:'wrong',grading:'self'}),'ai-wrong']];
  for(const [attempt,mark] of cases)assert.equal(markOf(attempt),mark,JSON.stringify(attempt));
  const counts=countMarks(cases.map(([attempt])=>attempt));
  assert.deepEqual(counts,{ai:2,self:3,executed:1,'quote:transcript':1,'quote:repo':1,wrong:1,'ai-wrong':1});
  assert.deepEqual(markRows(counts).map(row=>row.key),['quote:transcript','quote:repo','ai','self','executed','wrong','ai-wrong']);
  assert.deepEqual(markRows({wrong:1},{every:true}).map(row=>[row.key,row.count]),[['quote:transcript',0],['ai',0],['self',0],['executed',0],['wrong',1]]);
});

test('a right answer against a verified lecture quote shows ❝ with the quote; an unchecked AI quote says it was not verified',async()=>{
  const quoted={...ITEMS[2],id:'q4',type:'predict',options:['레시피','사실'],answer:'레시피',evidence:'source_quoted'};
  const answer=item=>Promise.resolve({attempt:attemptOf(item,{prediction:'레시피',result:'right'}),revision:5});
  const root=createRoot(),api=fakeApi({quiz:()=>Promise.resolve(quizStatus({items:[quoted]})),attempt:()=>answer(quoted)}),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  assert.ok(byText(root,'❝ 원문에 인용 있음','p'));
  choose(root,'prediction','레시피');choose(root,'confidence','medium');byText(root,'확인','button').click();await settle();
  assert.ok(byText(root,'❝ 강의 원문에 인용 있음','p'));assert.ok(byText(root,'정답 근거로 고른 문장 · 원문에서 글자 그대로 찾음','p'));
  const unchecked={...quoted,evidence:'ai_unverified'};
  const second=createRoot(),view2=renderQuizScreen(second,fakeApi({quiz:()=>Promise.resolve(quizStatus({items:[unchecked]})),attempt:()=>answer(unchecked)}),{lectureId:'1'});await view2.ready;
  choose(second,'prediction','레시피');choose(second,'confidence','medium');byText(second,'확인','button').click();await settle();
  assert.ok(byText(second,'△ AI 제안 답과 같음 · 정답 미검증','p'));assert.ok(byText(second,'AI가 든 인용 · 원문 대조로 확인되지 않음','p'));
});

test('focus stays on the chosen option and moves to the result line after 확인, never to the page body (UI-05)',async()=>{
  const root=createRoot(),api=fakeApi(),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  const option=radio(root,'prediction','3.5\n3.5');option.focus();option.checked=true;option.dispatch('change');
  assert.notEqual(document.activeElement,option,'the option was drawn again');assert.equal(document.activeElement,radio(root,'prediction','3.5\n3.5'));
  choose(root,'confidence','high');const check=byText(root,'확인','button');check.focus();check.click();await settle();
  assert.equal(document.activeElement.className,'quiz-outcome');assert.equal(document.activeElement.tabIndex,-1);
});

test('with code execution off a coded AI question reads 꺼짐, not a failed run, and stays unverified',async()=>{
  const coded={...ITEMS[1],code:'print(7 / 2)',execution:{status:'disabled',reason:'코드 실행 꺼짐'}};
  const root=createRoot(),api=fakeApi({quiz:()=>Promise.resolve({...quizStatus({items:[coded]}),codeExecution:false})}),view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  assert.ok(byText(root,/^이 PC에서는 문제 코드를 실행해 답을 확인하지 않습니다/));assert.doesNotMatch(root.textContent,/DUVI_/,'no server setting names on the learner\'s screen (H5)');assert.ok(byText(root,'△ AI 제안 · 정답 미검증'));
  const answer=all(root,node=>node.tagName==='TEXTAREA')[0];answer.value='3.5';answer.dispatch('input');choose(root,'confidence','low');
  byText(root,'확인','button').click();await settle();
  assert.ok(byText(root,'AI 제안 답 (정답 미검증 · 채점은 내가)'));assert.ok(byText(root,'○ 코드 실행 꺼짐 · 정답 미검증','p'));
  assert.equal(/실행하지 못해/.test(root.textContent),false,'an execution switched off is not shown as a failed run');
  byText(root,'틀렸음','button').click();await settle();
  assert.ok(byText(root,'✕ AI 제안 답과 다름 · 정답 미검증','p'),'H6: a different answer from an unchecked AI answer does not read as wrong');
  assert.ok(byText(root,/「내가 확인」을 누르세요/,'p'),'and says when 내가 확인 is for');
});

test('generation states: no set → preview of what is sent → generating with cancel → failed with retry, input kept',async()=>{
  let fail;const pending=new Promise((resolve,reject)=>{fail=reject;});
  const root=createRoot(),api=fakeApi({quiz:()=>Promise.resolve(quizStatus({set:false})),generate:body=>{api.calls.push(['generate',body]);return pending;}});
  const view=renderQuizScreen(root,api,{lectureId:'1'});await view.ready;
  assert.ok(byText(root,'○ 이 구간에는 아직 확인 문제가 없습니다.'));
  const concepts=all(root,node=>node.tagName==='INPUT'&&node.type==='text')[0];concepts.value='정수 나눗셈, 자료형';concepts.dispatch('input');
  byText(root,'보낼 자료 확인','button').click();await settle();
  assert.deepEqual(api.calls.find(call=>call[0]==='preview')[1],{lectureId:'1',segmentId:'s0',excerpts:[],concepts:['정수 나눗셈','자료형']});
  assert.ok(byText(root,'대본 1문장 (10:00~20:00, 영어·한국어)'));assert.ok(byText(root,'보낼 내용 그대로 보기'));
  byText(root,'보내고 만들기','button').click();await settle();
  assert.deepEqual(api.calls.find(call=>call[0]==='generate')[1],{token:'tok',model:'gpt-test'});
  assert.ok(byText(root,/^◌ 확인 문제를 만드는 중입니다/));byText(root,'취소','button').click();await settle();assert.ok(api.calls.some(call=>call[0]==='cancel'));
  fail(Object.assign(new Error('ChatGPT 사용 한도에 도달했습니다.'),{code:'subscription_sharing_usage_limit_exceeded'}));await settle();
  assert.ok(byText(root,'✕ 만들지 못했습니다: ChatGPT 사용 한도에 도달했습니다.'));assert.ok(byText(root,'다시 시도','button'));
  assert.equal(all(root,node=>node.tagName==='INPUT'&&node.type==='text')[0].value,'정수 나눗셈, 자료형','the learner input survives the failure');
});

test('connection needed and stale sets are explicit states',async()=>{
  const offline=createRoot(),view=renderQuizScreen(offline,fakeApi({quiz:()=>Promise.resolve(quizStatus({set:false,connected:false}))}),{lectureId:'1'});await view.ready;
  assert.ok(byText(offline,'○ 확인 문제를 만들려면 ChatGPT 연결이 필요합니다.'));assert.equal(byText(offline,'보낼 자료 확인','button'),null);
  const stale=createRoot(),staleView=renderQuizScreen(stale,fakeApi({quiz:()=>Promise.resolve(quizStatus({stale:true}))}),{lectureId:'1'});await staleView.ready;
  assert.ok(byText(stale,'△ 이 문제는 예전 대본 기준입니다. 자막이 바뀌었습니다.'));assert.ok(byText(stale,'확인 문제 1/3 · 예측'),'old questions stay usable');
});

test('lecture tab lists segment-end checkpoints with 안 풂/풂 and opens the quiz screen',async()=>{
  const root=createRoot(),api=fakeApi(),tab=renderLectureQuizTab(root,api,{lectureId:'1'});await tab.ready;
  const rows=all(root,node=>node.className==='quiz-checkpoint');assert.equal(rows.length,3);
  assert.match(rows[0].textContent,/00:00~10:00 구간 끝 · 문제 3 · 풂 2\/3/);assert.match(rows[1].textContent,/문제 없음/);
  assert.deepEqual(byTag(rows[0],'li').map(row=>row.textContent),['▶ 실행 결과로 확인 1','✕ AI 제안과 다름(미검증) 1'],'the latest tries are counted by mark');
  byText(rows[1],'만들기','button').click();assert.deepEqual(api.calls.at(-1),['open',{kind:'quiz',lectureId:'1',segmentId:'s600'}]);
  byText(rows[0],'10:00','a').click();assert.deepEqual(api.calls.at(-1),['open',{kind:'lecture',lectureId:'1',seconds:600}]);
});

test('review screen separates self-marks from evidence, logs evidence newest first and links each count to its list',async()=>{
  const root=createRoot(),api=fakeApi(),view=renderReviewScreen(root,api,{now:()=>Date.parse('2026-11-25T00:00:00.000Z')});await view.ready;
  assert.ok(byText(root,'1 / 3'));assert.ok(byText(root,SELF_MARK_NOTE));
  assert.ok(byText(root,'2개 (열린 질문 1, 내 설명 1)'));assert.ok(byText(root,'2회 풂 (▶ 실행 결과로 확인 1 · ✕ AI 제안과 다름(미검증) 1)'));
  assert.ok(byText(root,'커밋 2개, 테스트 결과 1개 (통과 1, 실패 1)'));assert.ok(byText(root,'복습 1 · 확인 문제 복습 1','td'),'the review count names each kind it counts');
  const dates=byTag(root,'tr').filter(row=>row.children[0]?.className==='review-num').map(row=>row.children[0].textContent);
  assert.deepEqual(dates,[...dates].sort().reverse());assert.equal(dates.length,7);
  byText(root,'푼 기록 보기','button').click();assert.equal(document.activeElement,byText(root,'근거 기록 전체 (최근 순)','summary'),'the opened list takes focus (UI-05)');assert.deepEqual(byTag(root,'tr').filter(row=>row.children[0]?.className==='review-num').map(row=>row.children[1].textContent),['확인 문제','확인 문제']);
  for(const [label,kind] of [['기록 보기','records'],['복습하기','review'],['학습 로드맵','roadmap'],['백업·복원','backup']]){byText(root,label,'button').click();assert.deepEqual(api.calls.at(-1),['open',{kind}]);}
  byText(root,'MIT 2강 시작하기','button').click();assert.equal(api.calls.at(-1)[1].resource.id,'mit-2');
});

test('review\'s next task names an in-app task as a task, not something to keep watching',async()=>{
  const roadmap={phases:[{resources:[{id:'mit-1',lectureId:'1',title:'MIT 1강'},{id:'task-1',title:'손계산 과제'}]}]};
  const learning={...LEARNING,progress:{'mit-1':{completed:true}}};
  const root=createRoot(),api=fakeApi({roadmap:()=>Promise.resolve(roadmap),learning:()=>Promise.resolve(learning)}),view=renderReviewScreen(root,api);await view.ready;
  assert.ok(byText(root,'손계산 과제 · 앱 안 과제'));
  assert.equal(byText(root,'이어 보기','button'),null);
  byText(root,'과제 열기','button').click();assert.equal(api.calls.at(-1)[1].resource.id,'task-1');
});

test('review\'s next task opens a reading\'s original in a new tab instead of offering to keep watching',async()=>{
  const url='https://example.org/reading';
  const roadmap={phases:[{resources:[{id:'mit-1',lectureId:'1',title:'MIT 1강'},{id:'read-1',title:'읽기 A',url,kind:'reading'}]}]};
  const learning={...LEARNING,progress:{'mit-1':{completed:true}}};
  const root=createRoot(),view=renderReviewScreen(root,fakeApi({roadmap:()=>Promise.resolve(roadmap),learning:()=>Promise.resolve(learning)}));await view.ready;
  assert.ok(byText(root,'읽기 A · 읽기 자료'));
  assert.doesNotMatch(root.textContent,/이어 보기/);
  const original=byText(root,'자료 열기','a');
  assert.deepEqual([original.href,original.target,original.rel.split(' ').sort()],[url,'_blank',['noopener','noreferrer']]);
});

test('review\'s next task names a linked video or practice by its kind and opens it in a new tab',async()=>{
  for(const [kind,tag,label] of [['video','· 외부 영상','영상 열기'],['exercise','· 실습','실습 열기']]){
    const url=`https://example.org/${kind}`;
    const roadmap={phases:[{resources:[{id:'mit-1',lectureId:'1',title:'MIT 1강'},{id:'linked',title:'외부 자료',url,kind}]}]};
    const learning={...LEARNING,progress:{'mit-1':{completed:true}}};
    const root=createRoot(),view=renderReviewScreen(root,fakeApi({roadmap:()=>Promise.resolve(roadmap),learning:()=>Promise.resolve(learning)}));await view.ready;
    assert.ok(byText(root,`외부 자료 ${tag}`),kind);
    assert.doesNotMatch(root.textContent,/읽기 자료|이어 보기/,kind);
    const original=byText(root,label,'a');
    assert.deepEqual([original.href,original.target],[url,'_blank'],kind);
  }
});

test('review\'s next task never links a reading whose public address is known to fail; it opens the roadmap row instead',async()=>{
  const roadmap={phases:[{resources:[{id:'mit-1',lectureId:'1',title:'MIT 1강'},{id:'read-404',title:'읽기 B',url:'https://example.org/gone',kind:'reading',unavailable:'공개 주소에서 404가 확인되었습니다.'}]}]};
  const learning={...LEARNING,progress:{'mit-1':{completed:true}}};
  const root=createRoot(),api=fakeApi({roadmap:()=>Promise.resolve(roadmap),learning:()=>Promise.resolve(learning)}),view=renderReviewScreen(root,api);await view.ready;
  assert.equal(byTag(root,'a').filter(node=>node.href==='https://example.org/gone').length,0);
  byText(root,'로드맵에서 보기','button').click();assert.equal(api.calls.at(-1)[1].resource.id,'read-404');
});

test('review self-marks keep the legacy count and show v5 additions on their own line',async()=>{
  const roadmap={phases:[{resources:[{id:'mit-1',lectureId:'1',title:'MIT 1강'},{id:'v5-a',title:'추가 A',addedIn:5},{id:'v5-b',title:'추가 B',addedIn:5}]}]};
  const learning={...LEARNING,progress:{'mit-1':{completed:true},'v5-b':{completed:true}}};
  const root=createRoot(),view=renderReviewScreen(root,fakeApi({roadmap:()=>Promise.resolve(roadmap),learning:()=>Promise.resolve(learning)}));await view.ready;
  assert.ok(byText(root,'1 / 1'));
  assert.ok(byText(root,'새로 더한 자료 1 / 2'));
});

test('missing evidence reads 아직 증거 없음 and an unconfigured repository says so, never a 0 as progress',async()=>{
  const empty={...LEARNING,progress:{},records:[],attempts:[]};
  const root=createRoot(),view=renderReviewScreen(root,fakeApi({learning:()=>Promise.resolve(empty),evidence:()=>Promise.resolve({configured:false,message:'설정된 저장소 없음',repos:[]})}));await view.ready;
  assert.ok(byText(root,'아직 완료 표시 없음'));assert.equal(all(root,node=>node.textContent==='아직 증거 없음').filter(node=>!node.children.length).length,4,'질문 기록, 확인 문제, 최근에 남긴 근거 and the log');
  assert.ok(byText(root,'설정된 저장소 없음'));assert.ok(byText(root,'저장소 설정','button'));assert.equal(/(^|\D)0(개|회)/.test(root.textContent),false);
  const configuredEmpty=createRoot(),second=renderReviewScreen(configuredEmpty,fakeApi({learning:()=>Promise.resolve(empty),evidence:()=>Promise.resolve({configured:true,repos:[{...EVIDENCE.repos[0],commits:[],tests:[]}]})}));await second.ready;
  assert.ok(byText(configuredEmpty,'아직 증거 없음','td'));
});

test('the view api maps to the registered routes',async()=>{
  const seen=[],api=createLearningViewApi(async(route,body)=>{seen.push([route,body]);return {models:[]};});
  await api.quiz('yt_abc');await api.preview({a:1});await api.generate({token:'t'});await api.cancel(1);await api.attempt({});await api.item({});await api.evidence();await api.models();
  assert.deepEqual(seen.map(row=>row[0]),['/api/learning/quizzes/yt_abc','/api/learning/quiz/preview','/api/learning/quiz/generate','/api/learning/quiz/cancel','/api/learning/quiz/attempt','/api/learning/quiz/item','/api/learning/evidence','/api/learning/chat/models']);
  assert.deepEqual(seen[3][1],{lectureId:'1'});
});

test('a saved attempt is handed to the shell so the next save from this tab carries the new revision (D-3)',async()=>{
  const handed=[],result={attempt:{id:'a1'},revision:8};
  const api=createLearningViewApi(async()=>result,{onAttempt:value=>handed.push(value)});
  assert.equal(await api.attempt({itemId:'i1'}),result);assert.deepEqual(handed,[result]);
});

// Fullscreen puts the lecture panel on a dark background; tabs styled for the light panel must switch their colour tokens.
const srcCss=file=>readFileSync(new URL(`../src/${file}`,import.meta.url),'utf8');
const ruleVars=(text,selector)=>{
  const start=text.indexOf(selector),block=start<0?'':text.slice(text.indexOf('{',start)+1,text.indexOf('}',start));
  return Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-f]{6})/gi)].map(match=>[match[1],match[2]]));
};
const luminance=hex=>{const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4);return 0.2126*r+0.7152*g+0.0722*b;};
const contrast=(a,b)=>{const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (hi+0.05)/(lo+0.05);};
test('in fullscreen the 확인 문제 and 개념 tabs use colours that reach 4.5:1 on the dark panel',()=>{
  const panel=srcCss('study-view.css').match(/\.study-focus>\.transcript-panel\{[^}]*background:(#[0-9a-f]{6})/i)[1];
  const quiz=ruleVars(srcCss('quiz-view.css'),'.study-focus .quiz-tab'),map=ruleVars(srcCss('concept-map.css'),'.study-focus .cmap-lecture');
  const colours={'quiz text':quiz['--q-ink'],'quiz muted':quiz['--q-muted'],'quiz link':quiz['--q-accent'],'map text':map['--cmap-ink'],'map muted':map['--cmap-muted'],'map link':map['--cmap-accent']};
  for(const [name,colour] of Object.entries(colours))assert.ok(colour&&contrast(colour,panel)>=4.5,`${name} ${colour} on ${panel}: ${colour?contrast(colour,panel).toFixed(2):'not set'}`);
  // A .quiz-button (다시 불러오기 in the tab's load error) is ink on the fill colour.
  const fill=quiz['--q-fill'];assert.ok(fill&&contrast(quiz['--q-ink'],fill)>=4.5,`quiz button ${quiz['--q-ink']} on ${fill}: ${fill?contrast(quiz['--q-ink'],fill).toFixed(2):'fill not set'}`);
});
