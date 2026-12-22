import {formatTime,isOpenQuestion,dueRecords} from './learning-model.mjs';
import {recordSeconds} from './learning-stream-model.mjs';

// Shared wording and derived values for the 확인 문제 and 오늘 screens. Counts are evidence, never a mastery score.
// source_quoted means the backend found the answer's quote verbatim in the cited source; it does not check that the quote
// proves the answer, so it never reads as a confirmation (critique-r2 N14).
export const EVIDENCE_LABEL=Object.freeze({executed:'정답: 실제 실행 결과',source_quoted:'원문에 인용 있음',learner_confirmed:'내가 확인',ai_unverified:'AI 제안 · 정답 미검증',retired:'신고해 뺌'});
export const EVIDENCE_GLYPH=Object.freeze({executed:'▶',source_quoted:'❝',learner_confirmed:'●',ai_unverified:'△',retired:'—'});
/**
 * What an attempt's result rests on, shown with each result and counted in place of a single '맞음' total. Display only:
 * results, grading and review intervals are unchanged. `label` is the single result, `count` the label in a tally.
 */
export const MARKS=Object.freeze({
  // The backend checks only that the quote is verbatim in its source, not that it proves the answer: same wording as EVIDENCE_LABEL.
  'quote:transcript':{glyph:'❝',label:'강의 원문에 인용 있음'},'quote:wiki':{glyph:'❝',label:'위키 원문에 인용 있음'},'quote:repo':{glyph:'❝',label:'내 저장소 원문에 인용 있음'},
  ai:{glyph:'△',label:'AI 제안 답과 같음 · 정답 미검증',count:'AI 제안과 같음(미검증)'},self:{glyph:'●',label:'내가 채점: 맞음'},
  executed:{glyph:'▶',label:'실행 결과로 확인'},wrong:{glyph:'✕',label:'예상과 다름'},
  // Different from an answer nobody has checked: not a wrong answer (the AI answer may be the wrong one).
  'ai-wrong':{glyph:'✕',label:'AI 제안 답과 다름 · 정답 미검증',count:'AI 제안과 다름(미검증)'},
});
const ALWAYS_LISTED=['quote:transcript','ai','self','executed','wrong'];
/**
 * The mark of one attempt: ✕ for a wrong result (against an unverified AI answer only 'different from it'); for a right one △ while the answer is an unverified AI suggestion (whoever
 * graded it), ● when the learner judged it (self-graded, or graded against an answer the learner confirmed), ▶ against the
 * real output of the question's code, ❝ against an answer whose quote was found verbatim in the cited source.
 */
export function markOf(attempt){
  if(attempt.result==='wrong')return attempt.evidence==='ai_unverified'?'ai-wrong':'wrong';
  if(attempt.evidence==='ai_unverified')return 'ai';
  if(attempt.grading==='self'||attempt.evidence==='learner_confirmed')return 'self';
  return attempt.evidence==='executed'?'executed':`quote:${attempt.item.source.kind}`;
}
export function markText(attempt){const mark=MARKS[markOf(attempt)];return `${mark.glyph} ${mark.label}`;}
export function countMarks(attempts){const counts={};for(const row of attempts){const key=markOf(row);counts[key]=(counts[key]||0)+1;}return counts;}
/** Tally rows in a fixed order; `every` also lists the five main kinds at 0 (a detail view), otherwise only kinds that occur. */
export function markRows(counts,{every=false}={}){
  return Object.keys(MARKS).filter(key=>counts[key]||every&&ALWAYS_LISTED.includes(key)).map(key=>({key,text:`${MARKS[key].glyph} ${MARKS[key].count||MARKS[key].label}`,count:counts[key]||0}));
}
export function markSummary(counts){return markRows(counts).map(row=>`${row.text} ${row.count}`).join(' · ');}
// predict and withhold are no longer generated (2026-12-22); saved questions of those types keep their labels.
export const TYPE_LABEL=Object.freeze({predict:'예측',recall:'원문 회상',discriminate:'구별 실험',withhold:'판단 보류',apply:'새 상황에 적용',find_error:'틀린 곳 찾기',warrant:'결론 판단'});
/** Why generated questions were left out (backend CHECKS). variant counts questions kept without a review variant. */
export const CHECK_LABEL=Object.freeze({malformed:'형식이 맞지 않아서',duplicateOptions:'같은 보기가 겹쳐서',longestKey:'정답 보기만 유난히 길어서',stemEcho:'문제 안에 정답 단서가 있어서',transcriptCopy:'강의 문장과 거의 같아서',recallOver:'원문 회상 문제가 2개를 넘어서'});
/** One line on what the automatic checks left out of a set; empty when nothing was (or the set predates the checks). */
export function checkSummary(set){
  if(!set?.dropped)return '';
  const parts=Object.entries(set.checks||{}).filter(([name,n])=>n&&CHECK_LABEL[name]).map(([name,n])=>`${CHECK_LABEL[name]} ${n}`);
  return `자동 검사로 문제 ${set.dropped}개를 뺐습니다${parts.length?`: ${parts.join(' · ')}`:''}.`;
}
/**
 * Which form of a question to show (user decision 2026-12-22): its review variant when a review of it is due and the last
 * answer was to the original, the original otherwise, so due reviews alternate between the two.
 */
export function shownForm(item,latest,now=Date.now()){
  const last=latest.get(item.id);
  return item.variant&&last?.reviewDueAt&&time(last.reviewDueAt)<=now&&!last.variant?'variant':'original';
}
/** The question as shown: the variant carries its own text, answer and evidence under the question's id and type. A set
 *  remade meanwhile may no longer have the variant an answer was given to; the question then shows as it is. */
export function shownItem(item,form){return form==='variant'&&item.variant?{id:item.id,type:item.type,...item.variant}:item;}
/** The plain outcome that opens a result: right or wrong, the learner's own grade, or a match with an answer nobody checked. */
export function outcomeText(attempt){
  const right=attempt.result==='right';
  if(attempt.grading==='self')return right?'내가 채점: 맞음.':'내가 채점: 틀림.';
  if(attempt.evidence==='ai_unverified')return right?'AI 제안 답과 같습니다(정답 미검증).':'AI 제안 답과 다릅니다(정답 미검증).';
  return right?'맞았습니다.':'틀렸습니다.';
}
/** The next review date and why, from the review plan saved with an attempt (backend reviewPlan). */
export function reviewText(attempt,review){
  const date=`다음 복습: ${new Date(attempt.reviewDueAt).toLocaleDateString('ko-KR')}`;
  if(!review)return date;
  const why={
    wrong:'틀린 문제는 하루 뒤에 다시 풉니다.',
    early:'아직 복습일 전이라 복습일은 그대로입니다.',
    ai:`AI 제안 답과 같지만 그 답이 맞는지 확인되지 않아 ${review.days}일 뒤입니다. 이런 맞음은 간격을 늘리지 않습니다.`,
    self:`내가 채점한 답이라 ${review.days}일 뒤입니다. 이런 맞음은 간격을 늘리지 않습니다.`,
    earned:review.days>=review.limit?`맞혀서 가장 긴 간격인 ${review.days}일 뒤입니다.`
      :`맞혀서 ${review.days}일 뒤입니다. 복습일에 다시 맞힐 때마다 3, 7, 14, 21일로 늘어납니다.`,
  }[review.reason];
  return why?`${date} · ${why}`:date;
}
export const CONFIDENCE_LABEL=Object.freeze({low:'낮음',medium:'보통',high:'높음'});
export const NO_EVIDENCE='아직 증거 없음';
const time=value=>Date.parse(value)||0;
export function evidenceText(status){return `${EVIDENCE_GLYPH[status]} ${EVIDENCE_LABEL[status]}`;}
export function segmentLabel(segment){return `${formatTime(segment.start)}~${formatTime(segment.end)}`;}
export function parseClock(value){const match=/^(?:(\d+):)?(\d{1,3}):(\d\d)$/.exec(String(value||'').trim());return match?Number(match[1]||0)*3600+Number(match[2])*60+Number(match[3]):null;}
export function sourceLabel(source){
  if(source.kind==='transcript')return `대본 ${source.ref}`;
  return `${source.kind==='wiki'?'위키':'내 저장소'} ${source.repo?source.repo+'/':''}${source.ref}`;
}
/** Where a source chip leads: the lecture time, or a repository path and first line. */
export function sourceTarget(source,lectureId){
  if(source.kind==='transcript'){const seconds=parseClock(source.ref);return seconds===null?null:{kind:'lecture',lectureId:String(lectureId),seconds};}
  const match=/^(.+):(\d+)-(\d+)$/.exec(source.ref);return match?{kind:'repo',repo:source.repo||'',path:match[1],line:Number(match[2])}:null;
}
/** Latest attempt per question, keyed by item id. */
export function latestAttempts(attempts){
  const latest=new Map();for(const row of attempts||[]){const seen=latest.get(row.itemId);if(!seen||time(row.createdAt)>=time(seen.createdAt))latest.set(row.itemId,row);}
  return latest;
}
/** Attempts whose latest try for the question is due for review (backend reviewPlan sets the date). */
export function dueAttempts(attempts,now=Date.now()){return [...latestAttempts(attempts).values()].filter(row=>row.reviewDueAt&&time(row.reviewDueAt)<=now);}
export function itemResult(item,latest){
  if(item.evidence==='retired')return '신고해 뺌';
  const row=latest.get(item.id);return row?`풂 · ${markText(row)}`:'안 풂';
}
/** Questions in a segment, how many have an attempt, and the marks of their latest attempts. */
export function segmentProgress(segment,attempts){
  const items=(segment.set?.items||[]).filter(item=>item.evidence!=='retired'),latest=latestAttempts(attempts),solved=items.map(item=>latest.get(item.id)).filter(Boolean);
  return {total:items.length,solved:solved.length,marks:countMarks(solved)};
}
/** Counts for 돌아보기. A missing kind of evidence stays null so the screen can say so instead of showing 0. Due reviews are
 * counted per kind by today-model.mjs (reviewScope), never merged into one number. */
export function evidenceSummary(state,evidence){
  const records=state.records||[],attempts=state.attempts||[];
  const open=records.filter(isOpenQuestion).length,explained=records.filter(row=>row.explanation?.trim()).length;
  const repos=evidence?.configured?evidence.repos:[],commits=repos.reduce((sum,row)=>sum+row.commits.length,0),tests=repos.flatMap(row=>row.tests);
  return {
    records:records.length?{total:records.length,open,explained}:null,
    attempts:attempts.length?{total:attempts.length,marks:countMarks(attempts)}:null,
    repos:evidence?.configured?(commits||tests.length?{commits,testFiles:tests.length,passed:tests.reduce((sum,row)=>sum+row.passed,0),failed:tests.reduce((sum,row)=>sum+row.failed,0)}:null):'unconfigured',
  };
}
/** One time-ordered log of questions, explanations, attempts, commits and test results (newest first). A record due for
 * review is named by its question or title only: its explanation opens after recall. */
export function evidenceLog(state,evidence,{lectureName=id=>`강의 ${id}`,limit=60,now=Date.now()}={}){
  const rows=[],due=new Set(dueRecords(state.records||[],now)),shown=recordSeconds(state);
  for(const record of state.records||[]){
    const id=record.lectureId||record.anchor?.lectureId,seconds=shown(record);
    rows.push({at:record.updatedAt,group:'records',kind:isOpenQuestion(record)?'질문':record.explanation?.trim()?'내 설명':'질문',
      text:record.question||record.title||(due.has(record)?'제목 없음 · 회상한 뒤 열림':record.explanation)||'',
      source:id?{label:`${lectureName(id)} ${formatTime(seconds)}`,target:{kind:'lecture',lectureId:String(id),seconds}}:null});
  }
  for(const attempt of state.attempts||[]){
    const target=sourceTarget(attempt.item.source,attempt.lectureId);
    rows.push({at:attempt.createdAt,group:'quiz',kind:'확인 문제',text:`${attempt.item.prompt} · ${markText(attempt)}`,
      source:{label:attempt.item.source.kind==='transcript'?`${lectureName(attempt.lectureId)} ${attempt.item.source.ref}`:sourceLabel(attempt.item.source),target}});
  }
  for(const repo of evidence?.configured?evidence.repos:[]){
    for(const commit of repo.commits)rows.push({at:commit.date,group:'repo',kind:'커밋',text:commit.subject,source:{label:`${repo.label} ${commit.sha} (읽기 전용)`,target:null}});
    for(const test of repo.tests){
      const failed=test.cases.filter(row=>row.status==='failed').slice(0,3).map(row=>row.name);
      rows.push({at:test.updatedAt,group:'repo',kind:test.failed?`테스트 ✕ 실패 ${test.failed}`:'테스트 ✓ 통과',text:`${test.file} · 통과 ${test.passed} · 실패 ${test.failed} · 건너뜀 ${test.skipped}${failed.length?` · ${failed.join(', ')}`:''}`,source:{label:`${repo.label} (읽기 전용)`,target:null}});
    }
  }
  return rows.sort((a,b)=>time(b.at)-time(a.at)).slice(0,limit);
}
export function shortDate(value){const date=new Date(value);return Number.isFinite(date.getTime())?`${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`:'';}
