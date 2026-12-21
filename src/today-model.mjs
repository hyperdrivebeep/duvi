// Pure values for the 오늘 hub (review-view.mjs, design alternative C, user selection 2026-12-20). Every list and count
// is derived from existing rules: dueRecords / dueAttempts for reviews, isOpenQuestion, stageProgress / nextStudyStep for
// the roadmap and the concept map's prerequisite edges. Nothing here schedules, grades or completes anything.
import {dueRecords,upcomingReviews,isOpenQuestion,formatTime,resourceCompleted} from './learning-model.mjs';
import {dueAttempts} from './quiz-model.mjs';
import {recordSeconds,recordCaption} from './learning-stream-model.mjs';
import {nextStudyStep,stageProgress} from './curriculum-v4-model.mjs';
import {conceptGroups,conceptLectures,directNeighbours,domainOverview,materialLabel} from './concept-map-model.mjs';

const DAY=86400000;
export const recordLecture=record=>String(record.lectureId||record.anchor?.lectureId||'');
/** For a record saved without a question, what its title is, so the caption is not read as a question of mine. */
export function titleNote(record){
  if(record.question?.trim()||record.title?.trim())return '';
  return recordCaption(record)?'기록한 시각의 자막':'시각을 눌러 그 장면에서 떠올려 보세요';
}
/** "1강" for an MIT lecture number, the roadmap title otherwise. */
export function shortLecture(id,lectureName){return /^\d+$/.test(String(id))?`${id}강`:lectureName(String(id));}
export function dayText(value){const date=new Date(value);return `${date.getMonth()+1}월 ${date.getDate()}일`;}
/** Calendar days from `then` to `now` in local time. */
export function daysBetween(then,now){const a=new Date(then),b=new Date(now);a.setHours(0,0,0,0);b.setHours(0,0,0,0);return Math.round((b-a)/DAY);}
const lectureOrder=id=>/^\d+$/.test(id)?Number(id):Infinity;

/**
 * Today's work by kind. Reviews stay two lists: records are recalled here, check questions on the 확인 문제 screen.
 * `seconds(record)` is the time the lecture panel shows for the same question.
 */
export function todayWork(state,now){
  const records=state.records||[],seconds=recordSeconds(state);
  const byPlace=(a,b)=>{const x=recordLecture(a),y=recordLecture(b);return lectureOrder(x)-lectureOrder(y)||x.localeCompare(y)||seconds(a)-seconds(b);};
  return {
    seconds,
    due:dueRecords(records,now).sort(byPlace),
    attempts:dueAttempts(state.attempts||[],now),
    open:records.filter(isOpenQuestion).sort(byPlace),
    upcoming:upcomingReviews(records,now),
  };
}
/** One count per kind so a number always matches the list it names: "복습 2 · 확인 문제 복습 1". */
export function reviewScope({due,attempts}){
  const parts=[due.length&&`복습 ${due.length}`,attempts.length&&`확인 문제 복습 ${attempts.length}`].filter(Boolean);
  return parts.length?parts.join(' · '):'';
}
/** "오늘" or "2일 지남" from the stored review date. */
export function dueText(record,now){const days=daysBetween(record.reviewDueAt,now);return days>0?`${days}일 지남`:'오늘';}
/** The next review date and how many records share it, for the day nothing is due. */
export function nextReview(upcoming){
  if(!upcoming.length)return null;
  const first=dayText(upcoming[0].reviewDueAt);
  return {day:first,count:upcoming.filter(record=>dayText(record.reviewDueAt)===first).length};
}

/** Where the learner stopped, from the browser's stored playback positions. Null when nothing was stored. */
export function returnLine(resume,now,lectureName){
  if(!resume)return null;
  const where=`${shortLecture(resume.lectureId,lectureName)} ${formatTime(resume.seconds)}`;
  if(!resume.at)return `마지막으로 연 곳: ${where}.`;
  const days=daysBetween(resume.at,now);
  return `${days>0?`${days}일 만이에요. `:''}마지막은 ${dayText(resume.at)}, ${where}.`;
}
export function remainingMinutes(resume){return resume?.duration>resume?.seconds?Math.round((resume.duration-resume.seconds)/60):null;}

/** Per concept-map field: the concepts linked to a lecture the learner marked complete (a self-mark, not mastery). */
export function coveredByField(data,roadmap,progress){
  return conceptGroups(data).map(group=>({id:group.id,name:group.name,total:group.concepts.length,
    covered:group.concepts.filter(concept=>conceptLectures(data,concept).some(resource=>resourceCompleted(roadmap,progress,resource)))}));
}
const fieldShort=name=>name.split(':')[0].trim();
/** The concepts that follow `concept` in the map's prerequisite edges, with their field, material and reason. */
export function followingConcepts(data,concept){
  return directNeighbours(data,concept.id).after.map(next=>({id:next.id,name:next.name,field:fieldShort(next.field),why:next.why,
    material:materialLabel(data,next),lectures:conceptLectures(data,next).length}));
}
/** Covered concept to explain first: one taught by the last lecture, else the first covered one. */
export function focusConcept(fields,data,lectureId){
  const covered=fields.flatMap(field=>field.covered);
  return covered.find(concept=>lectureId&&conceptLectures(data,concept).some(resource=>resource.lectureId===String(lectureId)))||covered[0]||null;
}
/** Between-field prerequisite pairs of the map with their edge counts; only relations present in the data. */
export function fieldRelations(data){
  const {domains,edges}=domainOverview(data),names=new Map(domains.map(domain=>[domain.id,domain.name]));
  return {total:edges.reduce((sum,edge)=>sum+edge.count,0),pairs:edges.map(edge=>({from:names.get(edge.from),to:names.get(edge.to),count:edge.count}))};
}

/** Each roadmap stage with the same progress text the roadmap header shows (stageProgress.primary), and the next task. */
export function roadmapColumn(roadmap,progress){
  const step=nextStudyStep(roadmap,progress);
  return {step,stages:(roadmap?.phases||[]).map(phase=>({phase,progress:stageProgress(roadmap,progress,phase),current:step?.phase===phase}))};
}
