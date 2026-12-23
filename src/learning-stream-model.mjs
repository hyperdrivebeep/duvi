// Pure helpers for the lecture's time-ordered stream (이 강의 · 시간순) and question markers.
import {isOpenQuestion,formatTime,dueRecords} from './learning-model.mjs';
import {koreanCaptionText} from './core.mjs';

const sameLecture=(record,id)=>String(record.lectureId??record.anchor?.lectureId)===id;
// Merging could pair answers with the wrong question only before the 2026-11-21 sync fix. Later, a question without
// an answer is just a reply stopped before its first word, so the notice is limited to older (or undated) questions.
const PAIRING_FIXED=Date.parse('2026-11-22T00:00:00Z');
const beforePairingFix=question=>!(Date.parse(question.at)>=PAIRING_FIXED);
/**
 * One lecture's questions in lecture-time order: each chat question with the answers that followed it,
 * plus records written outside the chat. A question sent since 2026-11-24 carries its own record; an older
 * answer saved with 기록으로 저장 carries it on the answer. Either way the learner's own explanation stays
 * separate from the AI answer. `due` marks a record whose review date has come: it is recalled before it is shown.
 */
export function lectureStream({chats=[],records=[]},lectureId,now=Date.now()){
  const id=String(lectureId),local=new Map(records.filter(row=>sameLecture(row,id)).map(row=>[row.id,row])),linked=new Set(),items=[];
  for(const thread of chats.filter(row=>row.lectureId===id)){
    let group=null;
    for(const message of thread.messages){
      if(message.role==='user'){
        if(group&&!group.answers.length&&beforePairingFix(group.question))group.pairingWarning=true;
        const own=message.recordId&&local.get(message.recordId);
        group={kind:'qa',key:`${thread.id}:${message.id}`,threadId:thread.id,seconds:message.seconds,at:message.at,question:message,answers:[],record:own||null};items.push(group);
        if(own)linked.add(own.id);continue;
      }
      if(!group)continue;
      const question=group.question;
      if(beforePairingFix(question)&&(message.seconds!==question.seconds||(message.model&&question.model&&message.model!==question.model)))group.pairingWarning=true;
      group.answers.push(message);
      const record=message.recordId&&local.get(message.recordId);
      if(record){group.record=record;linked.add(record.id);}
    }
  }
  for(const record of local.values())if(!linked.has(record.id))items.push({kind:'record',key:`record:${record.id}`,seconds:record.anchor?.seconds??0,at:record.createdAt,record,answers:[]});
  for(const item of items){item.explained=!!item.record?.explanation?.trim();item.open=item.record?isOpenQuestion(item.record):true;item.due=!!item.record&&dueRecords([item.record],now).length>0;}
  return items.sort((a,b)=>a.seconds-b.seconds||String(a.at).localeCompare(String(b.at)));
}
/**
 * One question, one time (2026-12-22): a record that belongs to a chat question shows and seeks to the question's own
 * time, as the panel's stream does. Its stored anchor (the caption at typing start) stays as it is; a record written
 * outside the chat shows its anchor.
 */
export function recordSeconds(state){
  const times=new Map();
  for(const lecture of new Set((state.chats||[]).map(row=>String(row.lectureId))))
    for(const item of lectureStream(state,lecture))if(item.kind==='qa'&&item.record&&Number.isFinite(item.seconds))times.set(item.record.id,item.seconds);
  return record=>times.get(record.id)??record.anchor?.seconds??0;
}
/** A chat question with no complete answer yet (none arrived, or it was stopped or cut off): it can be asked again. */
export function unanswered(item){return item.kind==='qa'&&!item.answers.some(row=>row.role==='assistant'&&!['stopped','interrupted'].includes(row.status));}
export function streamCounts(items){return {all:items.length,open:items.filter(item=>item.open).length};}
export function filterStream(items,filter){return filter==='open'?items.filter(item=>item.open):items;}
/** Where the "지금 mm:ss" line goes: before the first item asked after the playback time. */
export function nowIndex(items,seconds){const index=items.findIndex(item=>item.seconds>seconds);return index<0?items.length:index;}
export function itemTitle(item){return item.question?.text||(item.record?recordName(item.record):UNTITLED);}
export const UNTITLED='질문 없이 남긴 기록';
/** The caption a record keeps from its time (Korean when it was saved, else English), or ''. */
export function recordCaption(record){return koreanCaptionText(record.anchor?.translation||'').trim()||record.anchor?.sourceText?.trim()||'';}
/**
 * What names a record in a list: its question or title. One saved without either (현재 시점 기록 남기기) is named by the caption
 * at its time, never by the learner's own text: recall comes before the explanation.
 */
export function recordName(record){
  const named=record.question?.trim()||record.title?.trim();if(named)return named;
  const caption=recordCaption(record);return caption?`“${caption}”`:UNTITLED;
}

/**
 * 오늘 복습 and 열린 질문 with their scope: this lecture against every other lecture, by the same stream rules as the panel
 * (a chat question without a record is open). `others` lists the other lectures' items, due ones first, by title only:
 * a due record's explanation is never part of it.
 */
export function todayScope(state,lectureId,now=Date.now()){
  const id=String(lectureId),here={due:0,open:0},other={due:0,open:0},others=[];
  const lectures=new Set([...(state.chats||[]).map(row=>String(row.lectureId)),...(state.records||[]).map(row=>String(row.lectureId??row.anchor?.lectureId))]);
  lectures.delete('undefined');
  for(const lecture of lectures)for(const item of lectureStream(state,lecture,now)){
    if(!item.due&&!item.open)continue;
    const scope=lecture===id?here:other;if(item.due)scope.due++;if(item.open)scope.open++;
    if(lecture!==id)others.push({key:item.key,lectureId:lecture,seconds:item.seconds,title:itemTitle(item),due:item.due});
  }
  others.sort((a,b)=>Number(b.due)-Number(a.due)||a.lectureId.localeCompare(b.lectureId,undefined,{numeric:true})||a.seconds-b.seconds);
  return {here,other,others};
}
/**
 * The last study before this visit: the latest record, review or chat change and the latest saved playback position
 * (`positions` as LearningPlaybackState.snapshot() gives them). The stop is where that position was saved.
 */
export function lastStudy({records=[],chats=[]},positions={}){
  const times=[...records.flatMap(row=>[row.createdAt,row.updatedAt,...(row.reviews||[]).map(review=>review.at)]),...chats.map(row=>row.updatedAt)].map(value=>Date.parse(value)).filter(Number.isFinite);
  const [lectureId,stop]=Object.entries(positions).filter(([,row])=>row.updatedAt>0&&row.seconds>0).sort((a,b)=>b[1].updatedAt-a[1].updatedAt)[0]||[];
  if(stop)times.push(stop.updatedAt);
  if(!times.length)return null;
  return {at:Math.max(...times),...(stop&&{lectureId,seconds:stop.seconds})};
}
/** Calendar days from `at` to `now` in local time (0 = today). */
export function daysSince(at,now=Date.now()){
  const day=value=>{const date=new Date(value);return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate());};
  return Math.round((day(now)-day(at))/86400000);
}

/** Filled when the learner wrote an explanation, hollow otherwise. */
export function timelineMarkers(items,duration){
  if(!Number.isFinite(duration)||duration<=0)return [];
  return items.filter(item=>Number.isFinite(item.seconds)&&item.seconds>=0&&item.seconds<=duration)
    .map(item=>({key:item.key,seconds:item.seconds,filled:item.explained,left:item.seconds/duration,label:`${formatTime(item.seconds)} · ${item.explained?'내 설명 있음':'열린 질문'} · ${itemTitle(item)}`}));
}
