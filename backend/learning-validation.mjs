import {AppError} from './chatgpt-auth.mjs';
import {validKey,MAX_LECTURE_SECONDS,MAX_BACKUP_BYTES} from '../src/lecture-limits.mjs';

export const MAX_BYTES=16*1024*1024;
export const TEXT_FIELDS=['title','question','explanation','observation','assumptions','alternative','prediction','result','revisionNote'];
export const HELP=['none','hint','partial','full'];
export const STATUSES=['not_started','watching','practicing','explained','reviewed'];
/** Version 2 added per-lecture chat threads; version 3 added check-question attempts. Older files migrate to empty lists. */
export const SCHEMA_VERSION=3;
export const CHAT_LIMITS=Object.freeze({threads:2000,messages:500,question:4000,answer:16000});
export const CHAT_STATUSES=['complete','stopped','interrupted'];
export const ATTEMPT_LIMITS=Object.freeze({attempts:5000,prediction:4000,explanation:12000,prompt:4000,answer:4000,quote:2000,options:8,concepts:12,code:4000});
// Answer evidence: the real output of the question's fixed code (run once at generation), a verified verbatim quote,
// the learner's own confirmation, or an unverified AI suggestion. Learner-written answers are never executed.
export const EVIDENCE=['executed','source_quoted','learner_confirmed','ai_unverified','retired'];
// predict and withhold are no longer generated (2026-12-22) but stay valid so saved questions and attempts still load.
export const QUIZ_TYPES=['predict','recall','discriminate','withhold','apply','find_error','warrant'];
export const CONFIDENCE=['low','medium','high'];
export const RESULTS=['right','wrong'];
export function emptyState(){return {schemaVersion:SCHEMA_VERSION,revision:0,records:[],progress:{},settings:{},chats:[],attempts:[]};}
export function invalid(message='학습 데이터 형식을 확인하세요.'){throw new AppError(message,'invalid_learning',400);}
export function object(value){if(!value||Array.isArray(value)||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value)))invalid();return value;}
export function keys(value,allowed){object(value);if(Object.keys(value).some(key=>!allowed.includes(key)))invalid('허용되지 않은 학습 데이터 필드가 있습니다. 다른 PC나 백업이 더 새 Duvi로 만든 것이면 이 PC의 Duvi를 업데이트하세요.');return value;}
export function text(value,max=12000){if(typeof value!=='string'||value.length>max)invalid();return value;}
export function id(value){if(typeof value!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/.test(value)||['constructor','prototype','__proto__'].includes(value))invalid('식별자 형식을 확인하세요.');return value;}
export function lectureId(value){if(!['string','number'].includes(typeof value)||!validKey(value))invalid('강의 식별자가 올바르지 않습니다.');return String(value);}
export function integer(value,min=0,max=Number.MAX_SAFE_INTEGER){if(!Number.isSafeInteger(value)||value<min||value>max)invalid();return value;}
export function number(value,min=0,max=MAX_LECTURE_SECONDS){if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)invalid();return value;}
export function choice(value,allowed){if(!allowed.includes(value))invalid();return value;}
export function date(value,nullable=false){if(nullable&&(value===null||value===''))return null;if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value)||!Number.isFinite(Date.parse(value)))invalid('시간대가 포함된 날짜가 필요합니다.');return new Date(value).toISOString();}
export function array(value,max=2000){if(!Array.isArray(value)||value.length>max)invalid();return value;}
export function unique(rows,key){const seen=new Set();for(const row of rows){const value=key(row);if(seen.has(value))invalid('중복 식별자가 있습니다.');seen.add(value);}return rows;}
export function bounded(value){if(Buffer.byteLength(JSON.stringify(value))>MAX_BYTES)throw new AppError('학습 백업은 16MB 이하로 나누어 보관하세요.','too_large',413);return value;}
/** The learning state stays within MAX_BYTES; a full backup adds lectures and translations and has its own cap. */
export function boundedBackup(value){if(Buffer.byteLength(JSON.stringify(value))>MAX_BACKUP_BYTES)throw new AppError('전체 백업이 128MB를 넘습니다. 번역은 「여러 PC에서 이어 공부하기」의 동기화 폴더로 옮기세요.','too_large',413);return value;}
export function anchor(value){
  if(value===null||value===undefined)return null;
  keys(value,['lectureId','seconds','sourceText','translation','alignmentRevision','cueStart','cueEnd']);
  const result={lectureId:lectureId(value.lectureId),seconds:number(value.seconds),sourceText:text(value.sourceText??''),translation:text(value.translation??''),alignmentRevision:value.alignmentRevision==null?null:text(value.alignmentRevision,160),cueStart:value.cueStart==null?null:number(value.cueStart),cueEnd:value.cueEnd==null?null:number(value.cueEnd)};
  if(result.cueStart!==null&&result.cueEnd!==null&&result.cueStart>=result.cueEnd)invalid();return result;
}
// aiAnswer is a tutor reply saved from a chat; it is kept apart from the learner's own fields and only present when set.
const aiAnswer=value=>value.aiAnswer?{aiAnswer:text(value.aiAnswer,CHAT_LIMITS.answer)}:{};
export function recordInput(value){
  keys(value,['id','resourceId','lectureId',...TEXT_FIELDS,'aiAnswer','help','anchor','reviewDueAt']);
  const result={resourceId:id(value.resourceId),lectureId:value.lectureId==null?null:lectureId(value.lectureId)};
  if(value.id!==undefined)result.id=id(value.id);
  for(const field of TEXT_FIELDS)result[field]=text(value[field]??'',field==='title'?300:12000);
  Object.assign(result,aiAnswer(value));result.help=choice(value.help??'none',HELP);result.anchor=anchor(value.anchor);result.reviewDueAt=date(value.reviewDueAt??null,true);
  if(result.anchor&&result.lectureId&&result.anchor.lectureId!==result.lectureId)invalid('강의와 출처 구간이 일치하지 않습니다.');
  return result;
}
export function snapshot(record){return {...Object.fromEntries(['resourceId','lectureId',...TEXT_FIELDS,'help','anchor','reviewDueAt'].map(key=>[key,record[key]])),...aiAnswer(record)};}
export function storedRecord(value){
  keys(value,['id','resourceId','lectureId',...TEXT_FIELDS,'aiAnswer','help','anchor','reviewDueAt','schemaVersion','revision','createdAt','updatedAt','originalExplanation','history','reviews']);
  if(value.schemaVersion!==1)invalid();
  const result={...recordInput({...snapshot(value),id:value.id}),schemaVersion:1,revision:integer(value.revision,1),createdAt:date(value.createdAt),updatedAt:date(value.updatedAt),originalExplanation:text(value.originalExplanation)};
  result.history=unique(array(value.history,500).map(entry=>{
    keys(entry,['revision','at','record','device']);
    // device names the PC that wrote this edit when a sync merge moved it to history (it can be this PC).
    return {revision:integer(entry.revision,1,result.revision-1),at:date(entry.at),record:recordInput(entry.record),...(entry.device!==undefined&&{device:text(entry.device,80)})};
  }),row=>row.revision);
  result.reviews=unique(array(value.reviews,500).map(entry=>{
    keys(entry,['id','at','reflection','intervalDays','help','nextDueAt']);
    return {id:id(entry.id),at:date(entry.at),reflection:text(entry.reflection),intervalDays:integer(entry.intervalDays,1,3650),help:choice(entry.help,HELP),nextDueAt:date(entry.nextDueAt)};
  }),row=>row.id);
  return result;
}
export function chatMessage(value){
  keys(value,['id','role','text','at','seconds','model','status','recordId']);
  const role=choice(value.role,['user','assistant']);
  const result={id:id(value.id),role,text:text(value.text,role==='user'?CHAT_LIMITS.question:CHAT_LIMITS.answer),at:date(value.at),seconds:number(value.seconds),model:text(value.model??'',200)};
  if(value.status!==undefined)result.status=choice(value.status,CHAT_STATUSES);
  if(value.recordId!==undefined)result.recordId=id(value.recordId);
  return result;
}
export function chatThread(value){
  keys(value,['id','lectureId','title','createdAt','updatedAt','messages']);
  return {id:id(value.id),lectureId:lectureId(value.lectureId),title:text(value.title??'',120),createdAt:date(value.createdAt),updatedAt:date(value.updatedAt),messages:unique(array(value.messages,CHAT_LIMITS.messages).map(chatMessage),row=>row.id)};
}
export function quizSource(value){
  keys(value,['kind','ref','repo']);const result={kind:choice(value.kind,['transcript','repo','wiki']),ref:text(value.ref,400)};
  if(value.repo!==undefined)result.repo=text(value.repo,120);return result;
}
/** A check question as generated; attempts keep this snapshot so a regenerated set never rewrites what the learner answered. */
export function quizItem(value){
  keys(value,['type','prompt','think','code','options','reasons','answer','source','quote','concepts']);
  const result={type:choice(value.type,QUIZ_TYPES),prompt:text(value.prompt,ATTEMPT_LIMITS.prompt),answer:text(value.answer,ATTEMPT_LIMITS.answer),source:quizSource(value.source),quote:text(value.quote??'',ATTEMPT_LIMITS.quote),concepts:array(value.concepts??[],ATTEMPT_LIMITS.concepts).map(row=>text(row,120))};
  if(value.options!==undefined)result.options=array(value.options,ATTEMPT_LIMITS.options).map(row=>text(row,500));
  // reasons: one line per option, in the options' order (why it is right, or which mistake it is). Older questions have none.
  if(value.reasons!==undefined){result.reasons=array(value.reasons,ATTEMPT_LIMITS.options).map(row=>text(row,500));if(result.reasons.length!==result.options?.length)invalid();}
  if(value.code!==undefined)result.code=text(value.code,ATTEMPT_LIMITS.code);
  // think: a short question shown before answering ("실행 전에 예상값을 적었나요?"); optional, older questions have none.
  if(value.think!==undefined)result.think=text(value.think,300);
  return result;
}
export function attempt(value){
  keys(value,['id','lectureId','segmentId','itemId','item','variant','evidence','prediction','confidence','result','grading','explanation','createdAt','updatedAt','revision','reviewDueAt']);
  // variant: the answer was to the question's review variant (changed numbers or situation); item is then that variant.
  return {id:id(value.id),...(value.variant!==undefined&&{variant:choice(value.variant,[true])}),lectureId:lectureId(value.lectureId),segmentId:id(value.segmentId),itemId:id(value.itemId),item:quizItem(value.item),evidence:choice(value.evidence,EVIDENCE),
    prediction:text(value.prediction,ATTEMPT_LIMITS.prediction),confidence:choice(value.confidence,CONFIDENCE),result:choice(value.result,RESULTS),grading:choice(value.grading,['option','self']),
    explanation:text(value.explanation??'',ATTEMPT_LIMITS.explanation),createdAt:date(value.createdAt),updatedAt:date(value.updatedAt),revision:integer(value.revision,1),reviewDueAt:date(value.reviewDueAt??null,true)};
}
export function state(value){
  keys(value,['schemaVersion','revision','records','progress','settings','chats','attempts']);if(![1,2,SCHEMA_VERSION].includes(value.schemaVersion))invalid('지원하지 않는 학습 데이터 버전입니다. Duvi를 최신 버전으로 업데이트하세요.');
  const progress={};object(value.progress);if(Object.keys(value.progress).length>2000)invalid();
  for(const [key,row]of Object.entries(value.progress)){
    id(key);keys(row,['status','updatedAt','revision','completed']);progress[key]={status:choice(row.status,STATUSES),updatedAt:date(row.updatedAt),revision:integer(row.revision,1)};
    if(row.completed!==undefined){if(typeof row.completed!=='boolean')invalid();progress[key].completed=row.completed;}
  }
  // Version 1 has no writable global preferences; browser playback settings stay local.
  keys(value.settings,[]);
  const chats=unique(array(value.chats??[],CHAT_LIMITS.threads).map(chatThread),row=>row.id);
  const attempts=unique(array(value.attempts??[],ATTEMPT_LIMITS.attempts).map(attempt),row=>row.id);
  return bounded({schemaVersion:SCHEMA_VERSION,revision:integer(value.revision),records:unique(array(value.records).map(storedRecord),row=>row.id),progress,settings:{},chats,attempts});
}
