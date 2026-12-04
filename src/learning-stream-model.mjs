// Pure helpers for the lecture's time-ordered stream (이 강의 · 시간순) and question markers.
import {isOpenQuestion,formatTime} from './learning-model.mjs';

const sameLecture=(record,id)=>String(record.lectureId??record.anchor?.lectureId)===id;
// Merging could pair answers with the wrong question only before the 2026-11-21 sync fix. Later, a question without
// an answer is just a reply stopped before its first word, so the notice is limited to older (or undated) questions.
const PAIRING_FIXED=Date.parse('2026-11-22T00:00:00Z');
const beforePairingFix=question=>!(Date.parse(question.at)>=PAIRING_FIXED);
/**
 * One lecture's questions in lecture-time order: each chat question with the answers that followed it,
 * plus records written outside the chat. A question sent since 2026-11-24 carries its own record; an older
 * answer saved with 기록으로 저장 carries it on the answer. Either way the learner's own explanation stays
 * separate from the AI answer.
 */
export function lectureStream({chats=[],records=[]},lectureId){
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
  for(const record of local.values())if(!linked.has(record.id))items.push({kind:'record',key:`record:${record.id}`,seconds:record.anchor?.seconds??0,at:record.createdAt,record});
  for(const item of items){item.explained=!!item.record?.explanation?.trim();item.open=item.record?isOpenQuestion(item.record):true;}
  return items.sort((a,b)=>a.seconds-b.seconds||String(a.at).localeCompare(String(b.at)));
}
/** A chat question with no complete answer yet (none arrived, or it was stopped or cut off): it can be asked again. */
export function unanswered(item){return item.kind==='qa'&&!item.answers.some(row=>row.role==='assistant'&&!['stopped','interrupted'].includes(row.status));}
export function streamCounts(items){return {all:items.length,open:items.filter(item=>item.open).length};}
export function filterStream(items,filter){return filter==='open'?items.filter(item=>item.open):items;}
/** Where the "지금 mm:ss" line goes: before the first item asked after the playback time. */
export function nowIndex(items,seconds){const index=items.findIndex(item=>item.seconds>seconds);return index<0?items.length:index;}
export function itemTitle(item){return item.question?.text||item.record?.question||item.record?.title||'내 설명';}

/** Filled when the learner wrote an explanation, hollow otherwise. */
export function timelineMarkers(items,duration){
  if(!Number.isFinite(duration)||duration<=0)return [];
  return items.filter(item=>Number.isFinite(item.seconds)&&item.seconds>=0&&item.seconds<=duration)
    .map(item=>({key:item.key,seconds:item.seconds,filled:item.explained,left:item.seconds/duration,label:`${formatTime(item.seconds)} · ${item.explained?'내 설명 있음':'열린 질문'} · ${itemTitle(item)}`}));
}
