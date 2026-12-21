import test from 'node:test';
import assert from 'node:assert/strict';
import {lectureStream,filterStream,streamCounts,nowIndex,timelineMarkers,todayScope,lastStudy,daysSince} from '../src/learning-stream-model.mjs';
import {typingAnchor,questionSeconds,contextRange,chatContextChoice,lectureNoteCount,CHAT_CONTEXT_KEY} from '../src/learning-chat-model.mjs';

const message=(id,role,seconds,extra={})=>({id,role,text:`${role} ${id}`,at:`2026-11-21T09:00:${String(seconds%60).padStart(2,'0')}Z`,seconds,model:'m',...extra});
const record=(id,seconds,extra={})=>({id,lectureId:'1',question:`q ${id}`,explanation:'',anchor:{lectureId:'1',seconds},createdAt:'2026-11-21T08:00:00Z',reviews:[],...extra});
const state={
  chats:[
    {id:'t1',lectureId:'1',messages:[message('u1','user',185),message('a1','assistant',185,{recordId:'r1'}),message('u2','user',72),message('a2','assistant',72)]},
    {id:'t2',lectureId:'2',messages:[message('x','user',10)]},
  ],
  records:[record('r1',185,{explanation:'내 말로 쓴 설명',aiAnswer:'AI 답'}),record('r2',30),record('r3',40,{lectureId:'2',anchor:{lectureId:'2',seconds:40}})],
};

test('one lecture stream orders chat questions and other records by lecture time and keeps my explanation apart from the AI answer',()=>{
  const items=lectureStream(state,1);
  assert.deepEqual(items.map(item=>item.key),['record:r2','t1:u2','t1:u1']);
  const saved=items.find(item=>item.key==='t1:u1');
  assert.deepEqual(saved.answers.map(row=>row.id),['a1']);assert.equal(saved.record.id,'r1');
  assert.equal(saved.explained,true);assert.equal(saved.open,false);assert.equal(saved.record.aiAnswer,'AI 답');
  // A chat question without a saved record and a record without an explanation are both open questions.
  assert.deepEqual(items.map(item=>item.open),[true,true,false]);
  assert.deepEqual(streamCounts(items),{all:3,open:2});
  assert.deepEqual(filterStream(items,'open').map(item=>item.key),['record:r2','t1:u2']);
  assert.deepEqual(lectureStream({chats:[],records:[]},'1'),[]);
});
test('today counts carry their scope (this lecture, other lectures) and list the other lectures\' items by title only',()=>{
  const now=Date.parse('2026-12-20T12:00:00Z'),past='2026-12-19T00:00:00Z',later='2026-12-25T00:00:00Z';
  const scoped={
    chats:[{id:'t',lectureId:'1',messages:[message('q1','user',100,{recordId:'d1'}),message('q2','user',200)]},{id:'u',lectureId:'2',messages:[message('q3','user',50)]}],
    records:[record('d1',100,{explanation:'first secret',reviewDueAt:past}),record('f',300,{explanation:'not due',reviewDueAt:later}),
      record('d2',830,{lectureId:'2',anchor:{lectureId:'2',seconds:830,sourceText:'Otherwise the block is skipped.',translation:'그렇지 않으면 블록을 건너뜁니다.'},question:'',explanation:'other secret',reviewDueAt:past})],
  };
  const scope=todayScope(scoped,'1',now);
  assert.deepEqual([scope.here,scope.other],[{due:1,open:1},{due:1,open:1}]);
  assert.deepEqual(scope.others.map(row=>[row.lectureId,row.seconds,row.title,row.due]),[['2',830,'“그렇지 않으면 블록을 건너뜁니다.”',true],['2',50,'user q3',false]],'a record saved without a question is named by the caption at its time (M4)');
  assert.doesNotMatch(JSON.stringify(scope),/secret/);
  assert.deepEqual(lectureStream(scoped,'1',now).map(item=>item.due),[true,false,false]);
  assert.deepEqual(todayScope(scoped,'2',now).here,{due:1,open:1});
});
test('the last study is the latest record, review, chat or saved position, and the stop is the latest position',()=>{
  const state={records:[record('r',10,{createdAt:'2026-12-14T09:00:00Z',updatedAt:'2026-12-15T09:00:00Z',reviews:[{at:'2026-12-16T09:00:00Z'}]})],chats:[{id:'c',lectureId:'1',updatedAt:'2026-12-13T09:00:00Z',messages:[]}]};
  const at=Date.parse('2026-12-17T09:00:00Z');
  assert.deepEqual(lastStudy(state,{1:{seconds:1258,updatedAt:at},2:{seconds:30,updatedAt:at-1000},3:{seconds:0,updatedAt:at+1}}),{at,lectureId:'1',seconds:1258});
  assert.deepEqual(lastStudy(state,{1:{seconds:40,updatedAt:0}}),{at:Date.parse('2026-12-16T09:00:00Z')});
  assert.equal(lastStudy({records:[],chats:[]},{}),null);
  assert.equal(daysSince(new Date(2026,11,17,23,0).getTime(),new Date(2026,11,20,1,0).getTime()),3);
  assert.equal(daysSince(new Date(2026,11,20,0,5).getTime(),new Date(2026,11,20,23,0).getTime()),0);
});
test('the 지금 line sits before the first question asked later than the playback time',()=>{
  const items=lectureStream(state,'1');
  assert.equal(nowIndex(items,0),0);assert.equal(nowIndex(items,72),2);assert.equal(nowIndex(items,196),3);
});
test('question markers are positioned across the full duration, including the endpoints',()=>{
  const items=[{key:'start',seconds:0},...lectureStream(state,'1'),{key:'late',seconds:900},{key:'end',seconds:1200},{key:'invalid',seconds:1201}];
  const markers=timelineMarkers(items,1200);
  assert.deepEqual(markers.map(row=>row.left),[0,.025,.06,185/1200,.75,1]);
  assert.deepEqual(markers.slice(1,4).map(row=>row.filled),[false,false,true]);
  assert.match(markers[3].label,/^03:05 · 내 설명 있음 · user u1$/);
  assert.deepEqual(timelineMarkers(items,0),[]);
});
test('a question keeps the time the learner started typing; clearing the text or × lets the send time be used',()=>{
  let anchor=typingAnchor(null,'변',192);assert.equal(anchor,192);
  anchor=typingAnchor(anchor,'변수가',200);assert.equal(anchor,192);
  assert.equal(questionSeconds(anchor,230),192);
  assert.equal(typingAnchor(anchor,'  ',240),null);
  assert.equal(typingAnchor('detached','변수가 뭐',250),'detached');assert.equal(questionSeconds('detached',251),251);
  assert.equal(questionSeconds(null,252),252);
});
test('send-context labels and choices: ±60 s of transcript, this lecture\'s notes, both on by default',()=>{
  assert.equal(contextRange(192),'02:12–04:12');assert.equal(contextRange(20),'00:00–01:20');
  const storage=values=>({getItem:key=>values[key]??null});
  assert.deepEqual(chatContextChoice(storage({})),{transcript:true,notes:true});
  assert.deepEqual(chatContextChoice(storage({[CHAT_CONTEXT_KEY]:'{"notes":false}'})),{transcript:true,notes:false});
  assert.deepEqual(chatContextChoice(storage({[CHAT_CONTEXT_KEY]:'not json'})),{transcript:true,notes:true});
  assert.equal(lectureNoteCount(state.records,1),2);assert.equal(lectureNoteCount(state.records,'2'),1);
  const notes=[record('a',1,{question:'x'.repeat(4000),updatedAt:'2026-11-21'}),record('b',2,{updatedAt:'2026-11-20'})];
  assert.equal(lectureNoteCount(notes,1),1);
});
