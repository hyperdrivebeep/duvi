export const PROGRESS = Object.freeze({not_started:'아직 시작 전',watching:'학습 중',practicing:'직접 실습 중',explained:'내 말로 설명함',reviewed:'시간을 두고 적용함'});
export const HELP = Object.freeze({none:'도움 없이',hint:'힌트 사용',partial:'부분 설명 사용',full:'전체 설명 사용'});
export const RECORD_FIELDS = ['title','question','explanation','observation','assumptions','alternative','prediction','result','revisionNote'];
export const FIRST_TWO_WEEKS = [
  ['MIT 1강 앞부분 · 코드 실행','선택: Stanford 도입 최대 8분. 데이터/가정/설명 메모와 변수 계산.'],
  ['MIT 1강 나머지 · Finger Exercise','입력을 바꾸기 전 예상과 실제 출력을 남기기.'],
  ['MIT 2강 · 조건문','측정값이 5 이상인 경우만 출력하는 코드.'],
  ['MIT 2강 복습 · 새 문제','왜 특정 측정이 기록에서 빠졌는지 설명하기.'],
  ['화면을 닫고 조건문 재작성','반례 입력과 AI 도움 유무를 표시한 독립 시도.'],
  ['MIT 3강 · 반복문','전체 목록의 합과 개수를 구하기.'],
  ['MIT 3강 연습 · 목록','전체 평균과 선택된 값의 평균 비교.'],
  ['선택 편향 실습','조건을 바꾸면 결론이 달라지는 표. 필요한 부분만 힌트.'],
  ['새 목록 · 고정 오프셋','+2 오프셋과 선택 효과를 구분하기.'],
  ['도움 없이 설명 · 원 목록 숨기기','정보가 부족해 원래 평균을 모르는 경우를 말하기.'],
].map(([title,output])=>({title,output}));
export function progressStatus(value){return typeof value==='string'?value:value?.status||'not_started';}
export function orderedResources(roadmap){return (roadmap?.phases||[]).flatMap(phase=>phase.resources||[]);}
/** Stages that set the next task and gate cards; a parallel stage (v5 stage 0, 큰 그림) has its own next line. */
export function mainPhases(roadmap){return (roadmap?.phases||[]).filter(phase=>!phase.parallel);}
/** Only core resources count toward stage completion, the next task and card gates; recommended and optional never block. */
export function isCore(resource){return (resource.level??'core')==='core';}
/** The 227 resources of roadmap v4; v5 additions (`addedIn`) are counted separately. */
export function legacyResources(roadmap){return orderedResources(roadmap).filter(r=>!r.addedIn);}
export function addedResources(roadmap){return orderedResources(roadmap).filter(r=>r.addedIn);}
function firstOpen(roadmap,progress,resources){
  const open=resources.filter(r=>!resourceCompleted(roadmap,progress,r)),started=open.find(r=>['watching','practicing'].includes(progressStatus(progress[resourceProgressId(roadmap,r)])));
  return started||open[0]||null;
}
export function nextResource(roadmap,progress={},phases=mainPhases(roadmap)){return firstOpen(roadmap,progress,phases.flatMap(phase=>(phase.resources||[]).filter(isCore)));}
/** "큰 그림: 다음 영상": the first item of the parallel stages, in section-4 order and at every level, that is not completed.
 * A started item further down does not jump the order. */
export function parallelNext(roadmap,progress={}){return (roadmap?.phases||[]).filter(phase=>phase.parallel).flatMap(phase=>phase.resources||[]).find(r=>!resourceCompleted(roadmap,progress,r))||null;}
/** "권장: 다음 자료" of one stage. It never blocks the next task. */
export function recommendedNext(roadmap,progress,phase){return firstOpen(roadmap,progress,(phase.resources||[]).filter(r=>r.level==='recommended'));}
export function phaseComplete(roadmap,progress,phase){return (phase.resources||[]).filter(isCore).every(r=>resourceCompleted(roadmap,progress,r));}
/** An in-app task: neither a lecture nor a link, so it is opened in its roadmap stage. */
export function inAppTask(resource){return !resource.lectureId&&!resource.url;}
export function resourceProgressId(roadmap,resource){return resource.lectureId?orderedResources(roadmap).find(r=>String(r.lectureId)===String(resource.lectureId))?.id||resource.id:resource.id;}
/** "MIT 1강 시작하기" before a lecture is started, "… 이어서 공부하기" once it is: an activity status, or playback saved past 5 s on this PC. */
export function lectureActionLabel(roadmap,progress,resource,positions={}){
  const name=/^\d+$/.test(String(resource.lectureId))?`MIT ${resource.lectureId}강`:'이 강의';
  const started=progressStatus(progress?.[resourceProgressId(roadmap,resource)])!=='not_started'||Number(positions[resource.lectureId])>5;
  return `${name} ${started?'이어서 공부하기':'시작하기'}`;
}
const markedComplete=(roadmap,progress,resource)=>progress?.[resourceProgressId(roadmap,resource)]?.completed===true;
/** The resource whose own completion mark completes this one: itself, or its either-or partner (`alternativeOf`). */
export function completionSource(roadmap,progress,resource){
  if(markedComplete(roadmap,progress,resource))return resource;
  return orderedResources(roadmap).find(r=>(r.id===resource.alternativeOf||r.alternativeOf===resource.id)&&markedComplete(roadmap,progress,r))||null;
}
export function resourceCompleted(roadmap,progress,resource){return completionSource(roadmap,progress,resource)!==null;}
export function completionSummary(roadmap,progress,resources=legacyResources(roadmap)){const total=resources.length,done=resources.filter(r=>resourceCompleted(roadmap,progress,r)).length;return {total,done,percent:total?Math.round(done/total*100):0};}
/** Where a lecture sits in the roadmap, for the lecture header ("1. Python과 자료 생성 · 16개 중 1번째"): its position among
 * all of the stage's resources, not progress (progress is stageProgress's "핵심 n/m"). Empty outside the roadmap. */
export function curriculumPlace(roadmap,lectureId){
  for(const phase of roadmap?.phases||[]){const index=(phase.resources||[]).findIndex(r=>String(r.lectureId)===String(lectureId));if(index>=0)return `${phase.title} · ${phase.resources.length}개 중 ${index+1}번째`;}
  return '';
}
export function lectureResource(roadmap,lectureId,title='현재 강의'){return orderedResources(roadmap).find(r=>String(r.lectureId)===String(lectureId))||{id:`lecture-${lectureId}`,lectureId:String(lectureId),title};}
export function firstLecture(roadmap){return orderedResources(roadmap).find(r=>String(r.lectureId)==='1')||orderedResources(roadmap).find(r=>/mit/i.test(r.id+' '+r.title)&&/1(?:\D|$)/.test(r.title))||orderedResources(roadmap)[0];}
export function dueRecords(records,now=Date.now()){return records.filter(r=>r.reviewDueAt&&Number.isFinite(Date.parse(r.reviewDueAt))&&Date.parse(r.reviewDueAt)<=now);}
export function upcomingReviews(records,now=Date.now()){return records.filter(r=>r.reviewDueAt&&Number.isFinite(Date.parse(r.reviewDueAt))&&Date.parse(r.reviewDueAt)>now).sort((a,b)=>Date.parse(a.reviewDueAt)-Date.parse(b.reviewDueAt));}
/** A question still waiting for the learner's own explanation or a later review. */
export function isOpenQuestion(record){return !!record.question?.trim()&&!record.explanation?.trim()&&!record.reviews?.length;}
export const QUESTION_AUTOPAUSE_KEY='duvi-question-autopause';
export function questionAutoPause(storage){try{return storage.getItem(QUESTION_AUTOPAUSE_KEY)!=='off';}catch{return true;}}
export function makeAnchor({lecture,seconds=0,cue,translation=''}){
  if(!lecture)return null;
  const time=Math.max(0,Number(seconds)||0),anchoredTime=cue?Math.max(cue.start,Math.min(cue.end,time)):time;
  return {lectureId:String(lecture.number??lecture.id),seconds:anchoredTime,sourceText:cue?.en||'',translation,alignmentRevision:lecture.alignmentRevision??null,cueStart:cue?.start??null,cueEnd:cue?.end??null};
}
export function anchorState(anchor,lecture){
  if(!anchor||!lecture||String(lecture.number??lecture.id)!==String(anchor.lectureId))return {status:'missing',message:'원래 강의를 찾을 수 없습니다.'};
  const cue=(lecture.cues||[]).find(c=>c.start===anchor.cueStart&&c.end===anchor.cueEnd&&c.en===anchor.sourceText);
  if(!cue)return {status:'missing',message:'원문 구간이 바뀌었거나 없어졌습니다. 저장한 원문을 확인하세요.'};
  if((lecture.alignmentRevision??null)!==(anchor.alignmentRevision??null))return {status:'changed',message:'자막 정렬 버전이 달라졌습니다. 저장 당시 원문과 현재 대본을 대조하세요.'};
  return {status:'matched',seconds:anchor.seconds,message:'저장 당시 원문과 정렬 버전이 일치합니다.'};
}
export function validateRecord(record){
  if(!record.question?.trim()&&!record.explanation?.trim())return '질문 한 줄 또는 내 설명을 적어주세요.';
  if(!record.anchor?.lectureId||!record.anchor.sourceText?.trim()||!Number.isFinite(record.anchor.seconds))return '영어 자막이 있는 시점에서 기록을 시작하세요. 질문 입력은 유지됩니다.';
  return '';
}
export function markdownEscape(text){return String(text??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/([\\`*_{}\[\]()#+.!|~-])/g,'\\$1');}
const FIELD_LABELS=[['question','질문'],['explanation','내 설명'],['observation','관측 · 원자료 · 선택 규칙'],['assumptions','가정 · 변수 · 해석'],['alternative','대안 · 측정 오류 · 구별 조건'],['prediction','실행 전 예측 · 실패 기준 · 비용'],['result','실제 결과 · 코드/노트북 · seed · 한계'],['revisionNote','바뀐 생각 · 바꾼 증거 · 보류 이유']];
/** Local date and minute (YYYY-MM-DD HH:MM) for exported history lines. */
function stamp(value){
  const date=new Date(value);if(!Number.isFinite(date.getTime()))return '시각 미기록';
  const two=n=>String(n).padStart(2,'0');return `${date.getFullYear()}-${two(date.getMonth()+1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
}
/** Edits and reviews as Markdown list lines; each saved text is a nested line under its entry. */
function historyMarkdown(record){
  const e=markdownEscape,nested=(label,text)=>`  - ${label}: ${e(text).replace(/\n/g,'\n    ')}`;
  const edits=(record.history||[]).map(entry=>[`- 수정 ${entry.revision} · ${stamp(entry.at)} · ${e(HELP[entry.record?.help]||'도움 미기록')}${entry.device?` · ${e(entry.device)}에서 쓴 설명 (PC 기록을 합칠 때 이력으로 옮김)`:''}`,
    ...FIELD_LABELS.filter(([key])=>entry.record?.[key]?.trim()).map(([key,label])=>nested(label,entry.record[key]))].join('\n'));
  const reviews=(record.reviews||[]).map(entry=>[`- ${stamp(entry.at)} · ${e(HELP[entry.help]||'도움 미기록')} · 다음 복습 ${entry.intervalDays}일 뒤 (${stamp(entry.nextDueAt).slice(0,10)})`,nested('회상',entry.reflection)].join('\n'));
  return `### 수정 이력\n\n${edits.join('\n')||'수정 이력 없음'}\n\n### 복습 이력\n\n${reviews.join('\n')||'복습 이력 없음'}`;
}
/**
 * lectureName turns a lecture id into its title, as the app shows it; the alignment revision stays only as a short trace note.
 * `secondsOf` is the time a record shows (recordSeconds: a chat question's own time), so the export agrees with the screens.
 */
export function recordMarkdown(record,{lectureName=id=>`강의 ${id}`,secondsOf=row=>row.anchor?.seconds}={}){
  const e=markdownEscape,a=record.anchor||{};
  const fields=FIELD_LABELS.map(([key,label])=>[label,record[key]]);
  const source=`${a.lectureId?e(lectureName(a.lectureId)):'강의 미선택'} · ${formatTime(secondsOf(record))}`,trace=a.alignmentRevision?`\n\n자막 정렬 버전: ${e(String(a.alignmentRevision).slice(0,8))} (추적용)`:'';
  return `# ${e(record.title||record.question||'학습 기록')}\n\n출처: ${source}${trace}\n\n원문 스냅샷: ${e(a.sourceText)}\n\n번역 스냅샷: ${e(a.translation||'저장 없음')}\n\n도움: ${e(HELP[record.help]||record.help)}\n\n`+fields.map(([title,value])=>`## ${title}\n\n${e(value||'미기록')}\n`).join('\n')+(record.aiAnswer?`\n## AI 튜터 답변 (제안 · 질문하기에서 저장)\n\n${e(record.aiAnswer)}\n`:'')+`\n## 최초 설명\n\n${e(record.originalExplanation??record.initialExplanation??record.explanation??'미기록')}\n\n## 수정·복습 이력\n\n${historyMarkdown(record)}\n\n## 연구 연결 (직접 확인 후 작성)\n\n- 연결 문서 / SHA / 확인 방식: 미기록\n- 해결할 실패 / 바꿀 부품·가중치·기법: 미기록\n- 필요한 새 관측 / 비교군 / 기대 이득과 비용: 미기록\n- 실패 조건 / 결과와 해석 / 유지가 맞는 사례: 미기록\n\n교육용 탐색 기록입니다. 새로운 원리의 발견이나 원 실험 재현을 인증하지 않습니다.\n`;
}
export function recordsMarkdown(records,exportedAt=new Date(),options){
  const sorted=[...records].sort((a,b)=>String(a.createdAt).localeCompare(String(b.createdAt))),open=sorted.filter(isOpenQuestion).length;
  return `# Duvi 학습 기록 모음\n\n내보낸 시각: ${exportedAt.toISOString()} · 기록 ${sorted.length}개 · 열린 질문 ${open}개\n\n`+sorted.map(record=>recordMarkdown(record,options).replace(/^#/gm,'##')).join('\n---\n\n');
}
export function safeWebUrl(value){try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)?url.href:null;}catch{return null;}}
export function formatTime(seconds){const n=Math.max(0,Math.floor(seconds||0));return `${Math.floor(n/60).toString().padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;}
export function apiErrorMessage(error){return error.status===409||/conflict|revision/i.test(error.code||'')?'다른 창에서 기록이 바뀌었습니다. 초안은 유지했습니다. 최신 기록을 확인한 뒤 다시 저장하세요.':error.message||'요청에 실패했습니다. 입력은 유지됩니다.';}
