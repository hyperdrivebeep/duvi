import {el,button,link,keepFocus} from './learning-dom.mjs';
import {inAppTask,formatTime,progressStatus,resourceProgressId} from './learning-model.mjs';
import {NO_EVIDENCE,evidenceLog} from './quiz-model.mjs';
import {recallForm} from './recall-form.mjs';
import {recordName} from './learning-stream-model.mjs';
import {todayWork,reviewScope,dueText,nextReview,returnLine,remainingMinutes,recordLecture,titleNote,shortLecture,dayText,
  coveredByField,focusConcept,followingConcepts,fieldRelations,roadmapColumn} from './today-model.mjs';
import {SELF_MARK_NOTE,linkButton,selfMark,evidenceCounts,evidenceLogSection} from './review-evidence.mjs';
export {SELF_MARK_NOTE};

// 오늘 hub (design alternative C, user selection 2026-12-20) in #view-review: what I can do today by session length,
// the concepts my self-marked lectures covered, and the roadmap. Recall happens in place, before the explanation is shown;
// check questions due today are counted on their own and solved on the existing 확인 문제 screen.
// api: createLearningViewApi (quiz-api.mjs). Links go through api.open and never rebuild the lecture stage.
const LINKED={video:['· 외부 영상','영상 열기'],reading:['· 읽기 자료','자료 열기'],exercise:['· 실습','실습 열기']};
const ROWS=5;
const EMPTY_MAP=Object.freeze({fields:[],concepts:[],resources:[]});

export function renderReviewScreen(root,api,{now=Date.now,data=EMPTY_MAP}={}){
  const view={state:null,roadmap:null,evidence:undefined,evidenceError:'',loadError:'',filter:'all',logOpen:false,recall:null,saved:new Set()};
  const screen=el('section','review-screen'),today=el('section','today-col today-main'),middle=el('section','today-col today-covered'),road=el('aside','today-col today-road');
  today.setAttribute('aria-label','오늘 할 수 있는 것');middle.setAttribute('aria-label','내가 다룬 점');road.setAttribute('aria-label','로드맵 · 핵심 자료');
  screen.append(today,middle,road);root.replaceChildren(screen);
  const short=id=>shortLecture(id,api.lectureName),at=(work,record)=>`${short(recordLecture(record))} ${formatTime(work.seconds(record))}`;
  /** A record's time opens the lecture there, the same time the lecture panel shows for it. */
  function timeLink(work,record){
    const label=at(work,record),node=linkButton(label,()=>api.open({kind:'lecture',lectureId:recordLecture(record),seconds:work.seconds(record)}));
    node.classList.add('today-time');node.setAttribute('aria-label',`${label} 장면 열기`);return node;
  }
  const sub=(record,...parts)=>[titleNote(record),...parts].filter(Boolean).join(' · ');
  async function load(){
    try{const [state,roadmap]=await Promise.all([api.learning(),api.roadmap()]);Object.assign(view,{state,roadmap,loadError:''});}
    catch(error){view.loadError=error.message||'기록을 불러오지 못했습니다.';render();return;}
    render();
    // Repository evidence is read-only and slower; the lists above never wait for it.
    try{view.evidence=await api.evidence();view.evidenceError='';}catch(error){view.evidence=null;view.evidenceError=error.message||'저장소 기록을 읽지 못했습니다.';}
    renderMiddle();
  }
  /** A learning-state change made anywhere in the app (recall, completion, explanation) redraws the hub at once. */
  function apply({state,roadmap}){view.state=state;if(roadmap)view.roadmap=roadmap;view.loadError='';render();}
  function group(minutes,scope){const block=el('section','today-block'),head=el('div','today-block-head');head.append(el('h2','',minutes),el('span','',scope));block.append(head);return block;}
  function row(time,title,sub,action){
    const node=el('div','today-row'),text=el('div','today-row-text');text.append(el('p','',title));if(sub)text.append(el('span','review-muted',sub));
    node.append(typeof time==='string'?el('span','today-time',time):time,text);if(action)node.append(action);return node;
  }
  function more(block,hidden,label,target){if(hidden>0){const line=el('p','review-muted',`외 ${hidden}개 · `);line.append(linkButton(label,()=>api.open(target)));block.append(line);}}
  function recallNode(record){
    // The previous explanation enters the page only after the learner has written a recall.
    const node=el('div','today-recall'),form=recallForm(record,{onReview:saveRecall,onReload:load,hideEarlier:true}),reflection=form.querySelector('textarea');node.dataset.recall=record.id;
    node.append(form);return {id:record.id,node,reflection};
  }
  async function saveRecall(body){
    const state=await api.review(body);view.saved.add(body.id);view.recall=null;apply({state});
    today.querySelector('[data-saved]')?.focus({preventScroll:true});
  }
  function toggleRecall(record){view.recall=view.recall?.id===record.id?null:recallNode(record);renderToday();view.recall?.reflection.focus({preventScroll:true});}
  function reviewBlock(work){
    const scope=reviewScope(work),block=group('5분',scope?`${scope} · 보지 않고 떠올리기`:'오늘 복습 없음');
    for(const record of work.due.slice(0,ROWS)){
      const open=view.recall?.id===record.id,toggle=button('회상',()=>toggleRecall(record),'quiz-button');toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',`회상 · ${at(work,record)}`);
      block.append(row(timeLink(work,record),recordName(record),sub(record,dueText(record,now()),'내 설명은 회상한 뒤 열려요'),toggle));
      if(open)block.append(view.recall.node);
    }
    more(block,work.due.length-ROWS,'복습 탭에서 모두 보기',{kind:'review'});
    for(const record of (view.state.records||[]).filter(record=>view.saved.has(record.id)&&!work.due.includes(record))){
      const saved=row(timeLink(work,record),recordName(record),`✓ 회상 저장 · 다음 복습 ${record.reviewDueAt?dayText(record.reviewDueAt):'없음'}`);saved.dataset.saved='';saved.tabIndex=-1;saved.setAttribute('role','status');block.append(saved);
    }
    for(const attempt of work.attempts.slice(0,ROWS)){
      const solve=button('풀기',()=>api.open({kind:'quiz',lectureId:String(attempt.lectureId),segmentId:attempt.segmentId}),'quiz-button');solve.setAttribute('aria-label',`확인 문제 풀기 · ${short(attempt.lectureId)}`);
      block.append(row(`${short(attempt.lectureId)} 확인 문제`,attempt.item.prompt,`${dueText(attempt,now())} · 확인 문제 화면에서 풉니다`,solve));
    }
    more(block,work.attempts.length-ROWS,'확인 문제 화면에서 보기',{kind:'quiz'});
    if(!scope){
      const next=nextReview(work.upcoming),line=el('p','review-muted',next?`다음 복습 ${next.day} (${next.count}개). `:'내 설명을 저장하면 다음 날 복습에 나옵니다.');
      if(next)line.append(linkButton('예정된 복습 보기',()=>api.open({kind:'review'})));block.append(line);
    }
    return block;
  }
  function openBlock(work){
    const block=group('15분',work.open.length?`열린 질문 ${work.open.length}개에 내 말로 설명`:'열린 질문 없음');
    for(const record of work.open.slice(0,ROWS)){
      const write=button('쓰기',()=>api.open({kind:'explain',lectureId:recordLecture(record),seconds:work.seconds(record),recordId:record.id}),'quiz-button');write.setAttribute('aria-label',`내 설명 쓰기 · ${at(work,record)} 질문`);
      block.append(row(timeLink(work,record),recordName(record),sub(record),write));
    }
    more(block,work.open.length-ROWS,'내 기록에서 보기',{kind:'records'});
    if(!work.open.length)block.append(el('p','review-muted',view.state.records?.length?'남긴 질문마다 내 설명을 썼습니다.':'강의 옆 질문 탭에서 질문을 보내면 여기에 모입니다.'));
    return block;
  }
  /** The roadmap's next task as one control: a lecture or task opens in Duvi, a link outside opens in a new tab. */
  function nextAction(step,className){
    const {item,kind}=step;
    if(kind!=='resource')return button('로드맵에서 보기',()=>api.open({kind:'roadmap',itemId:item.id}),className);
    const type=inAppTask(item)?'task':item.lectureId?'lecture':'linked';
    if(type==='linked'&&!item.unavailable){const original=link((LINKED[item.kind]||LINKED.reading)[1],item.url);original.className=className;return original;}
    const started=['watching','practicing'].includes(progressStatus(view.state.progress?.[resourceProgressId(view.roadmap,item)]));
    const name=/^\d+$/.test(String(item.lectureId))?`MIT ${item.lectureId}강`:'이 강의';
    return button({task:'과제 열기',lecture:`${name} ${started?'이어 보기':'시작하기'}`,linked:'로드맵에서 보기'}[type],()=>api.open({kind:'resource',resource:item}),className);
  }
  function stepTitle({item,kind}){
    if(kind==='check')return `${item.title}`;if(kind==='card')return `${item.label} · ${item.title}`;
    return `${item.title}${inAppTask(item)?' · 앱 안 과제':!item.lectureId?` ${(LINKED[item.kind]||LINKED.reading)[0]}`:''}`;
  }
  function resumeBlock(resume,step){
    const block=group('45분 이상',resume?'강의 이어 보기':'로드맵 다음 할 일'),big=el('div','today-big');block.append(big);
    if(resume){
      const minutes=remainingMinutes(resume);
      big.append(button(`▶ ${short(resume.lectureId)} ${formatTime(resume.seconds)}부터 이어 보기${minutes?` · 남은 ${minutes}분`:''}`,()=>api.open({kind:'lecture',lectureId:String(resume.lectureId),seconds:resume.seconds}),'review-primary'));
      if(step)big.append(el('p','review-muted',`로드맵 다음 할 일: ${stepTitle(step)}`));
    }else if(step)big.append(nextAction(step,'review-primary'),el('p','review-muted',stepTitle(step)));
    else big.append(el('p','review-muted','로드맵 자료를 모두 완료로 표시했습니다.'));
    return block;
  }
  function state(column){
    if(view.loadError){column.append(el('p','review-state','✕ '+view.loadError),button('다시 불러오기',load,'quiz-button'));return true;}
    if(!view.state){column.append(el('p','review-muted','불러오는 중…'));return true;}
    return false;
  }
  function renderToday(){
    today.replaceChildren(el('p','today-date',new Date(now()).toLocaleDateString('ko-KR',{month:'long',day:'numeric',weekday:'long'})),el('h1','','오늘 할 수 있는 것'));
    if(state(today))return;
    const work=todayWork(view.state,now()),resume=api.resume(),line=returnLine(resume,now(),api.lectureName);
    const fresh=!view.state.records?.length&&!Object.keys(view.state.progress||{}).length;
    today.append(el('p','today-since',line||(fresh?'첫 학습이에요. 학습 로드맵의 첫 강의부터 시작합니다.':'이 PC에 저장된 재생 위치가 없습니다.')));
    today.append(reviewBlock(work),openBlock(work),resumeBlock(resume,view.column.step));
  }
  // Redraws keep keyboard focus on the same control, or on the column heading when it is gone (UI-05).
  function renderMiddle(){keepFocus(middle,drawMiddle,()=>middle.querySelector('h2'));}
  function drawMiddle(){
    middle.replaceChildren();if(!view.state)return;
    const fields=coveredByField(data,view.roadmap,view.state.progress),focus=focusConcept(fields,data,api.resume()?.lectureId);
    const concept=item=>{const node=linkButton(item.name,()=>api.open({kind:'concept',conceptId:item.id}));node.classList.add('today-concept');return node;};
    middle.append(el('h2','today-title','내가 다룬 점'),el('p','today-lead',`${fields.length?`분야 ${fields.length}개 · `:''}완료로 표시한 강의가 다룬 개념만 이름으로 보여 줍니다(숙달 표시 아님). 개념을 누르면 개념 지도에서 열립니다.`));
    const list=el('div','today-fields');
    for(const field of fields){
      const node=el('div',field.covered.includes(focus)?'today-field is-focus':'today-field'),touch=el('span','today-field-touch');
      if(field.covered.length)field.covered.forEach((item,index)=>{if(index)touch.append(' · ');touch.append(concept(item));});else touch.append(el('span','review-muted','아직 다룬 개념 없음'));
      node.append(el('span','today-field-name',field.name),touch,el('span','today-field-count',field.covered.length?`${field.total}개 중 ${field.covered.length}`:`${field.total}개`));list.append(node);
    }
    middle.append(list);
    if(focus){
      const section=el('section','today-section'),next=followingConcepts(data,focus);section.append(el('h3','',`${focus.name}에서 이어지는 곳`));
      if(!next.length)section.append(el('p','review-muted','개념 지도에는 이 개념 다음으로 이어지는 개념이 없습니다.'));
      for(const item of next){const path=el('p','today-path');path.append(concept(focus),el('span','review-muted',' → '),concept(item),el('span','review-muted',` · ${item.field} · ${item.material}${item.lectures?` ${item.lectures}`:''}`));section.append(path,el('p','review-muted',`왜 필요한가: ${item.why}`));}
      middle.append(section);
    }
    const relations=fieldRelations(data);
    if(relations.pairs.length){
      const section=el('section','today-section'),list=el('ul','today-edges');section.append(el('p','review-muted',`분야 사이 선수 관계 ${relations.total}개(개념 지도에 있는 관계만):`));
      for(const pair of relations.pairs){const item=el('li');item.append(el('span','today-nowrap',pair.from),' → ',el('span','today-nowrap',`${pair.to} ${pair.count}`));list.append(item);}
      section.append(list);middle.append(section);
    }
    const recent=el('section','today-section'),rows=evidenceLog(view.state,view.evidence,{lectureName:short,now:now()}).filter(item=>item.source?.target?.kind==='lecture').slice(0,ROWS);
    recent.append(el('h3','','최근에 남긴 근거'));
    if(!rows.length)recent.append(el('p','review-muted',NO_EVIDENCE));
    for(const item of rows){const jump=linkButton('원문 시점',()=>api.open(item.source.target));jump.setAttribute('aria-label',`원문 시점 · ${item.source.label}`);const node=el('div','today-recent');node.append(el('span','today-time',item.source.label),el('span','',`${item.kind} · ${item.text}`),jump);recent.append(node);}
    middle.append(recent);
    const work=todayWork(view.state,now()),showLog=filter=>{view.filter=filter;view.logOpen=true;renderMiddle();const summary=middle.querySelector('summary');summary.tabIndex=-1;summary.scrollIntoView?.({block:'start'});summary.focus({preventScroll:true});};
    middle.append(evidenceCounts(view,api,{due:reviewScope(work),showLog}));
    const log=evidenceLogSection(view,api,{filter:view.filter,open:view.logOpen,onFilter:showLog,lectureName:short,now:now()});
    log.addEventListener('toggle',()=>{view.logOpen=log.open;});middle.append(log);
  }
  function renderRoad(){
    road.replaceChildren();if(!view.state)return;
    const {step,stages}=view.column,list=el('ol','today-stages');road.append(el('h2','today-title','로드맵 · 핵심 자료'));
    for(const {phase,progress,current} of stages){
      const item=el('li',current?'is-current':''),name=el('span','today-stage-name',phase.title);name.title=phase.title;if(current)item.setAttribute('aria-current','step');
      item.append(name,el('span','today-stage-count',progress.primary));list.append(item);
    }
    road.append(list);
    const next=el('div','today-road-next');next.append(el('p','review-muted','다음 할 일'),el('p','today-next-title',step?stepTitle(step):'로드맵 자료를 모두 완료로 표시했습니다'));
    if(step&&api.resume())next.append(nextAction(step,'quiz-button'));
    road.append(next,selfMark(view.roadmap,view.state.progress));
    const places=el('nav','today-places');places.setAttribute('aria-label','다른 곳');
    for(const [label,kind] of [['학습 로드맵','roadmap'],['내 기록 · Markdown 내보내기','records'],['복습 · 예정된 복습','review'],['백업·복원','backup'],['현재 시점 기록 남기기','note']])places.append(linkButton(label,()=>api.open({kind})));
    road.append(places);
  }
  function render(){keepFocus(screen,draw,()=>today.querySelector('h1'));}
  function draw(){
    if(view.state)view.column=roadmapColumn(view.roadmap,view.state.progress);
    renderToday();drawMiddle();renderRoad();
  }
  render();
  api.subscribe(apply);
  return {ready:load(),view,reload:load,apply};
}
