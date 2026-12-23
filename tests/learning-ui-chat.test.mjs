import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseEvents,textSegments,parseClock,composerAction,lectureThreads,withThread,chatAutoPause,CHAT_AUTOPAUSE_KEY} from '../src/learning-chat-model.mjs';
import {recordInput} from '../src/learning-ui.mjs';
import {recordMarkdown} from '../src/learning-model.mjs';
import {ChatPanel} from '../src/learning-chat.mjs';
import {lectureStream} from '../src/learning-stream-model.mjs';
import {cueAt,citedCue} from '../src/core.mjs';
import {tell} from '../src/learning-dom.mjs';
import {installDom,createRoot,byTag,byText,settle} from './fake-dom.mjs';

/** Text a learner can see: hidden subtrees left out. */
const shown=node=>node.hidden?'':node.text+node.childNodes.map(shown).join('');
class BarePanel extends ChatPanel{build(){} render(){}}
const dueItem={key:'t:q1',kind:'qa',seconds:100,due:true,explained:true,open:false,question:{id:'q1',role:'user',text:'이전 값은?',seconds:100},
  record:{id:'d1',revision:2,explanation:'이름표 비유 설명',anchor:{sourceText:'Ana and Bob',translation:'아나와 밥'}},answers:[{id:'a1',role:'assistant',text:'AI 답 본문',seconds:100}]};

test('a due record is recalled before its explanation or AI answer can be seen; the explanation opens only on request',()=>{
  const restore=installDom();
  try{
    const panel=new BarePanel(createRoot(),{getState:()=>({records:[]})});
    const root=createRoot();root.append(panel.group(dueItem),panel.mine(dueItem));
    assert.doesNotMatch(shown(root),/이름표 비유|AI 답 본문/);
    assert.match(shown(root),/보지 않고 먼저 떠올려 보세요/);
    assert.deepEqual(byTag(root,'input').filter(node=>node.type==='radio').map(node=>[node.value,!!node.checked]),[['1',false],['3',true],['7',false]]);
    byText(root,'내 이전 설명 열기','button').click();
    assert.match(shown(root),/이름표 비유 설명/);assert.doesNotMatch(shown(root),/AI 답 본문/);
  }finally{restore();}
});

test('a record saved outside the chat without an explanation (for example one synced from another PC) renders in the lecture stream',()=>{
  const restore=installDom();
  try{
    const state={chats:[],records:[{id:'r1',lectureId:'1',question:'사무실에서 쓴 질문',explanation:'',anchor:null,createdAt:'2026-12-24T00:00:00Z',reviews:[]}]};
    const [item]=lectureStream(state,'1'),panel=new BarePanel(createRoot(),{getState:()=>state});
    assert.match(shown(panel.group(item)),/사무실에서 쓴 질문/);
  }finally{restore();}
});
test('recall saves through the review route: empty input says why and keeps it, the chosen interval is sent, a 409 keeps the input',async()=>{
  const restore=installDom(),calls=[];let fail=null;
  try{
    const panel=new BarePanel(createRoot(),{getState:()=>({records:[]}),reload:async()=>{},saveReview:async body=>{calls.push(body);if(fail)throw fail;return {records:[{id:'d1',reviewDueAt:'2026-12-27T00:00:00Z'}]};}});
    panel.notice={textContent:''};
    const card=panel.mine(dueItem),form=byTag(card,'form')[0],text=byTag(form,'textarea')[0],notice=()=>byTag(form,'p').find(node=>node.getAttribute('role')==='status');
    text.value='   ';form.dispatch('submit');await settle();
    assert.deepEqual(calls,[]);assert.match(notice().textContent,/한 줄이라도/);assert.equal(text.value,'   ');
    text.value='떠올린 내용';const [one,three,seven]=byTag(form,'input');three.checked=false;seven.checked=true;
    fail=Object.assign(new Error('다른 창에서 바뀜'),{status:409});form.dispatch('submit');await settle();
    assert.equal(text.value,'떠올린 내용');assert.match(notice().textContent,/입력은 유지됩니다/);assert.ok(byText(notice(),'최신 기록 확인 · 입력 유지','button'));
    fail=null;form.dispatch('submit');await settle();
    assert.deepEqual(calls.at(-1),{id:'d1',reflection:'떠올린 내용',help:'none',intervalDays:7});
    assert.match(panel.notice.textContent,/회상을 저장했습니다/);assert.equal(one.checked,false);
    assert.match(panel.notice.className,/\bnotice-done\b/,'a saved recall reads as done, not in the error colour (QA D3-2)');
  }finally{restore();}
});

test('a done notice keeps the node\'s classes and loses the done look when something else is written there later',()=>{
  const watchers=[],saved=globalThis.MutationObserver;
  globalThis.MutationObserver=class{constructor(callback){this.callback=callback;watchers.push(this);}observe(){}};
  try{
    const node={textContent:'',className:'notice chat-notice'};node.classList={remove:name=>{node.className=node.className.split(' ').filter(c=>c!==name).join(' ');}};
    tell(node,'저장했습니다.',{done:true});
    assert.equal(node.textContent,'✓ 저장했습니다.');assert.deepEqual(node.className.split(' ').sort(),['chat-notice','notice','notice-done']);
    node.textContent='네트워크가 끊겼습니다.';watchers[0].callback();
    assert.deepEqual(node.className.split(' ').sort(),['chat-notice','notice'],'a later error is shown in the notice colour again');
    tell(node,'다시 저장했습니다.',{done:true});assert.equal(watchers.length,1,'one watcher per node');
  }finally{globalThis.MutationObserver=saved;}
});

test('a saved recall notice leaves once another recall is typed or the video plays, not on later screens',async()=>{
  const restore=installDom();let playing=false;
  try{
    const panel=new BarePanel(createRoot(),{getState:()=>({records:[]}),isPlaying:()=>playing,saveReview:async()=>({records:[{id:'d1',reviewDueAt:'2026-12-27T00:00:00Z'}]})});
    panel.notice={textContent:''};
    const save=async()=>{const form=byTag(panel.mine(dueItem),'form')[0];byTag(form,'textarea')[0].value='떠올린 내용';form.dispatch('submit');await settle();};
    await save();assert.match(panel.notice.textContent,/회상을 저장했습니다/);
    panel.tick(120);assert.match(panel.notice.textContent,/회상을 저장했습니다/);
    const other=byTag(panel.mine({...dueItem,key:'t:q2',record:{...dueItem.record,id:'d2'}}),'textarea')[0];other.value='다음';other.dispatch('input');
    assert.equal(panel.notice.textContent,'');
    await save();playing=true;panel.tick(121);assert.equal(panel.notice.textContent,'');
    await save();panel.tick(122);panel.tick(123);assert.match(panel.notice.textContent,/회상을 저장했습니다/,'saved while playing: the notice stays');
    playing=false;panel.tick(123);assert.match(panel.notice.textContent,/회상을 저장했습니다/);playing=true;panel.tick(124);assert.equal(panel.notice.textContent,'');
  }finally{restore();}
});

test('H8: no help level is preselected for a first explanation, also after a reload with the AI answer shown; saving asks for one and saves once chosen',async()=>{
  const restore=installDom(),option=globalThis.Option;
  globalThis.Option=function(text,value){return Object.assign(document.createElement('option'),{textContent:text,value});};
  try{
    const saved=[],panel=()=>Object.assign(new BarePanel(createRoot(),{getState:()=>({records:[]}),saveExplanation:async(...args)=>{saved.push(args.slice(1,3));}}),{readDrafts:()=>({}),notice:{textContent:''},log:createRoot()});
    const item={key:'t:q2',kind:'qa',seconds:200,due:false,explained:false,open:true,question:{id:'q2',role:'user',text:'왜?',seconds:200},
      record:{id:'r2',revision:1,explanation:'',help:'none'},answers:[{id:'a2',role:'assistant',text:'AI 답 전체',seconds:200}]};
    const editor=(chat,row=item)=>{chat.editing.add(row.key);const card=chat.mine(row);return {card,form:byTag(card,'form')[0],text:byTag(card,'textarea')[0],help:byTag(card,'select')[0]};};
    const first=panel(),{form,text,help}=editor(first);
    assert.equal(help.value,'','nothing is chosen for the learner');
    text.value='내 말로 쓴 설명';form.dispatch('submit');await settle();
    assert.deepEqual(saved,[],'nothing is saved before a level is chosen');
    assert.match(byTag(form,'p').find(node=>node.id===help.getAttribute('aria-describedby')).textContent,/먼저 골라 주세요/);
    assert.equal(document.activeElement,help,'focus moves to the choice');
    help.value='partial';form.dispatch('submit');await settle();
    assert.deepEqual(saved,[['내 말로 쓴 설명','partial']]);
    assert.equal(editor(panel()).help.value,'','after a reload the AI answer above the editor still preselects nothing');
    assert.equal(editor(panel(),{...item,explained:true,record:{...item.record,explanation:'전에 쓴 설명',help:'hint'}}).help.value,'hint','fixing an explanation keeps its stored level');
  }finally{restore();globalThis.Option=option;}
});

test('pressing 이어 보기 keeps keyboard focus in the panel when the today block redraws without it',()=>{
  const restore=installDom();const calls=[];
  try{
    const panel=new BarePanel(createRoot(),{getState:()=>({records:[],chats:[]}),resumeTime:()=>1258,seek:t=>calls.push(['seek',t]),play:()=>calls.push(['play'])});
    Object.assign(panel,{today:createRoot(),log:createRoot(),lectureId:'1'});
    panel.renderToday();
    const resume=byTag(panel.today,'button').find(node=>/이어 보기/.test(node.textContent));resume.focus();resume.click();
    assert.deepEqual(calls,[['seek',1258],['play']]);
    panel.played.add('1');panel.renderToday();
    assert.equal(byTag(panel.today,'button').length,0);assert.equal(document.activeElement,panel.log);
  }finally{restore();}
});

test('a [mm:ss] time link in an AI answer goes to the sentence the tutor saw under that label, not the one playing at that second',()=>{
  const cues=[{start:65,end:70.75,en:'A'},{start:70.75,end:75,en:'B'}];
  assert.equal(cueAt(cues,70),0);assert.equal(citedCue(cues,70),1);assert.equal(citedCue(cues,66),0);assert.equal(citedCue(cues,90),-1);
  const restore=installDom(),seeks=[];
  try{
    const panel=new BarePanel(createRoot(),{seek:seconds=>seeks.push(seconds),cueAt:(seconds,{cited}={})=>{const i=(cited?citedCue:cueAt)(cues,seconds);return i<0?null:{...cues[i],start:cues[i].start};}});
    const node=createRoot();panel.fill(node,'여기 [01:10] 봐요',true);byTag(node,'button')[0].click();
    assert.ok(Math.abs(seeks[0]-70.77)<1e-9);
    // The question's own chip keeps its exact time.
    panel.chip(70.9,'질문한 시점').click();assert.equal(seeks[1],70.9);
  }finally{restore();}
});

test('멈추기 shows only on the lecture whose answer is streaming; another lecture keeps 보내기, unavailable until it ends',()=>{
  const control=()=>({hidden:false,disabled:false,title:'',setAttribute(){}});
  const panel=Object.assign(Object.create(ChatPanel.prototype),{newButton:control(),sendButton:control(),stopButton:control(),renderLog(){},renderComposer(){},streaming:{lectureId:'1'},lectureId:'2'});
  const state=()=>[panel.sendButton.hidden,panel.sendButton.disabled,panel.stopButton.hidden];
  panel.render();assert.deepEqual(state(),[false,true,true]);
  panel.lectureId='1';panel.render();assert.deepEqual(state(),[true,false,false]);
  panel.streaming=null;panel.render();assert.deepEqual(state(),[false,false,true]);
});

test('the "멈췄습니다" notice of a send stays only while the video is still paused there',()=>{
  let playing=false;const text='영상을 01:40에서 멈췄습니다. 답을 읽고 다시 재생하세요.';
  const panel=()=>Object.assign(Object.create(ChatPanel.prototype),{notice:{textContent:text},paused:{seconds:100,text},isPlaying:()=>playing,played:new Set(),clock:''});
  const still=panel();still.tick(100.6);assert.equal(still.notice.textContent,text);
  const moved=panel();moved.tick(240);assert.equal(moved.notice.textContent,'');assert.equal(moved.paused,null);
  const resumed=panel();playing=true;resumed.tick(100.2);assert.equal(resumed.notice.textContent,'');
  const replaced=panel();playing=false;replaced.notice.textContent='답변을 멈췄습니다.';replaced.tick(240);assert.equal(replaced.notice.textContent,'답변을 멈췄습니다.');
});

test('empty notice styling clips status regions without removing them or occupying layout space',()=>{
  const css=file=>readFileSync(new URL(`../src/${file}.css`,import.meta.url),'utf8');
  const status=css('live-status').match(/\[role="status"\]:empty:not\(\[hidden\]\)\s*\{([^}]+)\}/)?.[1]??'';
  assert.match(status,/position:\s*absolute/);
  assert.match(status,/clip-path:\s*inset\(50%\)/);
  assert.doesNotMatch(status,/display:\s*none|visibility:\s*hidden/);
  for(const name of ['library','concept-map'])assert.ok(css(name).includes("@import './live-status.css'"));
  assert.doesNotMatch(css('learning')+css('concept-map'),/\.(?:chat-[\w-]*notice|learning-completion-notice|learning-ai-answer|cmap-status):empty/);
  assert.ok(css('library').includes('.notice:empty:not([role="status"]){display:none}'));
});

test('a connection error is shown with a settings action without replacing the question status',()=>{
  const restore=installDom(),notice=createRoot(),connectionNotice=createRoot();
  try{
    const panel=Object.assign(Object.create(ChatPanel.prototype),{notice,connectionNotice,openSettings:()=>opened++});
    let opened=0;
    notice.textContent='질문 초안은 유지했습니다.';
    panel.setConnectionNotice('ChatGPT 연결 동의가 완료되지 않았습니다.');
    assert.match(connectionNotice.textContent,/동의가 완료되지/);
    byText(connectionNotice,'연결 설정 열기','button').click();
    assert.equal(opened,1);assert.equal(notice.textContent,'질문 초안은 유지했습니다.');
    panel.setConnectionNotice('');assert.equal(connectionNotice.textContent,'');
  }finally{restore();}
});

test('explanation draft edits and deletion leave other windows’ question drafts intact',async()=>{
  const restore=installDom(),savedStorage=globalThis.localStorage,savedOption=globalThis.Option;
  const values=new Map([['duvi-explanation-drafts-v1','{"old":"legacy text"}']]);
  try{
    globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
    globalThis.Option=function(){return document.createElement('option');};
    class Panel extends ChatPanel{build(){} render(){} focusMine(){}}
    const windowA=new Panel(createRoot(),{}),windowB=new Panel(createRoot(),{saveExplanation:async()=>{}});
    const draft=(panel,key)=>byTag(wrap(panel,key),'textarea')[0];
    function wrap(panel,key){panel.editing.add(key);const root=createRoot();root.append(panel.mine({key,seconds:22,record:{revision:3,explanation:''}}));byTag(root,'select')[0].value='none';return root;}
    const a=draft(windowA,'q1');a.value='draft A';a.dispatch('input');
    const b=draft(windowB,'q2');b.value='draft B';b.dispatch('input');
    assert.equal(draft(new Panel(createRoot(),{}),'q1').value,'draft A');
    windowB.notice={};
    byTag(wrap(windowB,'q2'),'form')[0].dispatch('submit');
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(draft(new Panel(createRoot(),{}),'q1').value,'draft A');
    assert.equal(draft(new Panel(createRoot(),{}),'q2').value,'');
    assert.equal(draft(windowB,'old').value,'legacy text');
  }finally{restore();Object.assign(globalThis,{localStorage:savedStorage,Option:savedOption});}
});

test('saving a same-question draft only clears the exact draft this editor last wrote',async()=>{
  const restore=installDom(),savedStorage=globalThis.localStorage,savedOption=globalThis.Option;
  const values=new Map(), key='duvi-explanation-drafts-v1';
  try{
    globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
    globalThis.Option=function(){return document.createElement('option');};
    class Panel extends ChatPanel{build(){} render(){} focusMine(){}}
    let finish;
    const open=saveExplanation=>{
      const panel=new Panel(createRoot(),{saveExplanation});panel.notice={};panel.editing.add('q');
      const form=byTag(panel.mine({key:'q',seconds:22,record:{revision:3,explanation:''}}),'form')[0];byTag(form,'select')[0].value='none';
      return {form,text:byTag(form,'textarea')[0]};
    };
    const stale=open(async()=>{}),b=open(()=>new Promise(resolve=>{finish=resolve;}));
    const notices=()=>byTag(stale.form,'p').filter(node=>node.getAttribute('role')==='status');
    const initialNotices=notices();
    assert.deepEqual(initialNotices.map(node=>node.textContent),['','']);
    b.text.value='B saves';b.text.dispatch('input');b.form.dispatch('submit');
    const a=open(async()=>{});a.text.value='newer A draft';a.text.dispatch('input');
    stale.text.value='stale edit';stale.text.dispatch('input');
    const draftNotice=notices().find(node=>/다른 창.*새로고침/.test(node.textContent));
    assert.ok(initialNotices.includes(draftNotice),'draft message updates a pre-existing status node');
    assert.equal(stale.text.value,'stale edit');
    finish();await new Promise(resolve=>setImmediate(resolve));
    assert.equal(open().text.value,'newer A draft');
    assert.equal(JSON.parse(values.get(key)).q.revision,3);
    a.form.dispatch('submit');await new Promise(resolve=>setImmediate(resolve));
    assert.equal(open().text.value,'');
  }finally{restore();Object.assign(globalThis,{localStorage:savedStorage,Option:savedOption});}
});

test('saving a reloaded explanation without typing clears its old revision',async()=>{
  const restore=installDom(),keep={localStorage:globalThis.localStorage,Option:globalThis.Option};
  const values=new Map(),key='duvi-explanation-drafts-v1';
  const revisions=[];
  let record={revision:3,explanation:''};
  try{
    globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
    globalThis.Option=function(){return document.createElement('option');};
    class Panel extends ChatPanel{build(){} render(){} focusMine(){}}
    function reopen(){
      const panel=new Panel(createRoot(),{saveExplanation:async(_item,text,_help,revision)=>{
        revisions.push(revision);
        if(record.revision!==revision)throw Object.assign(new Error('stale revision'),{status:409});
        record={revision:revision+1,explanation:text};
      }});
      panel.notice={};panel.editing.add('q');
      const form=byTag(panel.mine({key:'q',seconds:22,record}),'form')[0];byTag(form,'select')[0].value='none';
      return {form,text:byTag(form,'textarea')[0]};
    }
    const first=reopen();first.text.value='persisted draft';first.text.dispatch('input');
    const reloaded=reopen();assert.equal(reloaded.text.value,'persisted draft');
    reloaded.form.dispatch('submit');await new Promise(resolve=>setImmediate(resolve));
    assert.equal(record.revision,4);
    const remaining=JSON.parse(values.get(key)).q;
    reopen().form.dispatch('submit');await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual({remaining,revisions},{remaining:undefined,revisions:[3,4]});
  }finally{restore();Object.assign(globalThis,keep);}
});

test('switching lectures isolates the draft and typing time, including a failure arriving after the switch',async()=>{
  let lectureId='1',reject;
  const panel=Object.assign(Object.create(ChatPanel.prototype),{questions:new Map(),input:{value:''},capture:()=>({lectureId}),getState:()=>({chats:[]}),time:()=>300,editing:new Set(),notice:{},fit(){},render(){},reveal(){},hideCite(){},liveNode(){},renderConnection(){},position(){},autoPause:{checked:false},modelSelect:{value:'m'},sendTranscript:{input:{checked:true}},sendNotes:{input:{checked:false}},stream:()=>new Promise((_resolve,no)=>{reject=no;})});
  panel.sync();panel.input.value='첫 강의';panel.anchor=72;
  lectureId='2';panel.sync();assert.deepEqual([panel.input.value,panel.anchor],['',null]);panel.input.value='둘째 강의';panel.anchor='detached';
  lectureId='1';panel.sync();assert.deepEqual([panel.input.value,panel.anchor],['첫 강의',72]);
  const pending=panel.send();lectureId='2';panel.sync();reject(new Error('연결 실패'));await pending;
  assert.deepEqual([panel.input.value,panel.anchor,panel.notice.textContent],['둘째 강의','detached','']);
  lectureId='1';panel.sync();assert.deepEqual([panel.input.value,panel.anchor],['첫 강의',72]);
  assert.match(panel.notice.textContent,/전송되지 않음/);
  panel.input.value='';panel.anchor=null;const starter=panel.send('추천 질문');
  lectureId='2';panel.sync();reject(new Error('연결 실패'));await starter;lectureId='1';panel.sync();
  assert.deepEqual([panel.input.value,panel.anchor],['추천 질문',null]);assert.match(panel.notice.textContent,/전송되지 않음/);
});

test('server-sent events split across network chunks are delivered once complete',()=>{
  const first=parseEvents('event: start\ndata: {"a":1}\n\nevent: delta\ndata: {"text":"반');
  assert.deepEqual(first.events,[{event:'start',data:{a:1}}]);
  const second=parseEvents(first.rest+'쯤"}\n\n');
  assert.deepEqual(second.events,[{event:'delta',data:{text:'반쯤'}}]);assert.equal(second.rest,'');
});
test('[mm:ss] and [h:mm:ss] references become seek targets; other brackets stay text',()=>{
  assert.deepEqual(textSegments('먼저 [01:40] 장면, 그다음 [1:02:03]. [참고]'),[{text:'먼저 '},{label:'01:40',seconds:100},{text:' 장면, 그다음 '},{label:'1:02:03',seconds:3723},{text:'. [참고]'}]);
  assert.deepEqual(textSegments('시각 없음'),[{text:'시각 없음'}]);assert.equal(parseClock('10:05'),605);
});
test('Enter sends, Shift+Enter adds a line, and Enter while composing Korean does neither',()=>{
  assert.equal(composerAction({key:'Enter'}),'send');
  assert.equal(composerAction({key:'Enter',shiftKey:true}),'newline');
  assert.equal(composerAction({key:'Enter',isComposing:true}),null);
  assert.equal(composerAction({key:'Enter',keyCode:229}),null);
  assert.equal(composerAction({key:'a'}),null);
});
test('threads list per lecture with the latest first; one server change patches state, more forces a reload',()=>{
  const chats=[{id:'a',lectureId:'1',updatedAt:'2026-11-18T10:00:00Z'},{id:'b',lectureId:'2',updatedAt:'2026-11-18T11:00:00Z'},{id:'c',lectureId:'1',updatedAt:'2026-11-18T12:00:00Z'}];
  assert.deepEqual(lectureThreads(chats,1).map(row=>row.id),['c','a']);
  const state={revision:4,records:[],chats},updated={id:'a',lectureId:'1',updatedAt:'2026-11-18T13:00:00Z'};
  const next=withThread(state,updated,5);assert.equal(next.revision,5);assert.deepEqual(lectureThreads(next.chats,'1').map(row=>row.id),['a','c']);assert.equal(state.chats[0].updatedAt,'2026-11-18T10:00:00Z');
  assert.equal(withThread(state,updated,7),null);
});
test('auto-pause on send defaults on and remembers off',()=>{
  const storage=new Map();const harness={getItem:key=>storage.get(key)??null};
  assert.equal(chatAutoPause(harness),true);storage.set(CHAT_AUTOPAUSE_KEY,'off');assert.equal(chatAutoPause(harness),false);
  assert.equal(chatAutoPause({getItem(){throw new Error('blocked');}}),true);
});
test('a record saved from chat keeps its AI answer when edited and in Markdown, labelled as a suggestion',()=>{
  const record={id:'r1',resourceId:'mit-1',lectureId:'1',title:'',question:'왜?',explanation:'',observation:'',assumptions:'',alternative:'',prediction:'',result:'',revisionNote:'',aiAnswer:'냄비 비유',help:'none',anchor:null,reviewDueAt:null};
  assert.equal(recordInput(record).aiAnswer,'냄비 비유');
  assert.match(recordMarkdown(record),/## AI 튜터 답변 \(제안 · 질문하기에서 저장\)\n\n냄비 비유/);
  assert.doesNotMatch(recordMarkdown({...record,aiAnswer:undefined}),/AI 튜터 답변/);
});
