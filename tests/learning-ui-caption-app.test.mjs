import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFile} from 'node:fs/promises';
import {createRoot,settle} from './fake-dom.mjs';
import {youtubeStallURL} from '../src/media.mjs';
import {koreanCaptionText} from '../src/core.mjs';
import {setupLocalASR} from '../src/local-asr-ui.mjs';

const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const A='yt_AAAAAAAAAAA',B='yt_BBBBBBBBBBB';
const ready=(number,cues=[{start:0,end:5,en:'First'},{start:10,end:15,en:'Second'}])=>({number,title:number,player:'youtube',captionStatus:'ready',cues});
const pending=number=>({...ready(number,[]),captionStatus:'pending'});
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
async function until(check){for(let i=0;i<20;i++){if(check())return;await settle();}assert.ok(check(),'expected app state was not rendered');}

// Load the actual app entry; replace only unrelated views, the media transport and browser globals.
async function app(t,{lecture=ready(A),chrome,fetchOverride,loadMedia,markers=[]}={}){
  const learning={},followed=[],nodes=new Map(),writes=new Map(),storage=new Map(chrome?[['mit6100-provider','chrome']]:[]);
  for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){
    const node=createRoot(),text=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node),'textContent');
    Object.defineProperty(node,'textContent',{get:()=>text.get.call(node),set:value=>{writes.get(id)?.push(value);text.set.call(node,value);}});
    node.hidden=/^(captionContext|captionNotice|transcriptPanel|playbackStallActions|openPlaybackYouTube)$/.test(id);
    node.options=[];
    node.matches=selector=>selector===':active'&&!!node.active;
    if(id==='timelineMarkers')node.clientWidth=600;
    if(id==='openPlaybackYouTube')node.removeAttribute=name=>{delete node[name];};
    const replace=node.replaceChildren.bind(node);
    node.replaceChildren=(...children)=>{replace(...children);if(id==='account'||id==='model'){node.options=children;node.value=children[0]?.value||'';}};
    node.click=()=>{if(!node.disabled)return node.onclick?.();};
    nodes.set(id,node);
  }
  const $=id=>nodes.get(id);
  const createElement=()=>{
    const node=createRoot();node.classList.remove=()=>{};
    node.querySelector=selector=>node.children.find(child=>'.'+child.className===selector);
    return node;
  };
  $('captionContext').querySelector=()=>({cloneNode:createElement});
  $('translateSection').cloneNode=createElement;
  $('stopSection').cloneNode=createElement;
  const media=new EventTarget();
  Object.assign(media,{pause(){media.paused=true;},play(){media.paused=false;return Promise.resolve();},currentTime:0,paused:true,availableRates:[],playbackRate:1,load:async lecture=>{media.currentTime=0;await loadMedia?.(lecture);}});
  let poll,job=null,translations={};
  const calls=[],fetch=async(path,init)=>{
    const body=init.body&&JSON.parse(init.body);calls.push({path,body});
    const stub=fetchOverride?.(path,body);if(stub!==undefined){const payload=await stub;return {ok:true,json:async()=>payload};}
    if(path==='/api/session')return Response.json({csrf:'test',activeId:'test',accounts:[{id:'test',planEnabled:true}],job});
    if(path==='/api/models')return Response.json({models:[{id:'model',name:'Model'}]});
    if(path.startsWith('/api/translations/'))return Response.json({translations});
    if(path.startsWith('/api/lectures/'))return Response.json(path.endsWith(lecture.number)?lecture:ready(B));
    throw Error('Unexpected request: '+path);
  };
  const document={getElementById:$,querySelectorAll:()=>[],createElement};
  for(const node of nodes.values())node.focus=()=>{assert.equal(!!node.disabled,false);document.activeElement=node;};
  for(const [name,value] of Object.entries({document,window:new EventTarget(),self:{Translator:chrome},Translator:chrome,fetch,
    Option:class {constructor(text,value){Object.assign(this,createRoot(),{text,value});}},location:{search:`?lecture=${lecture.number}`},
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},history:{replaceState(){}},
    ResizeObserver:class {observe(){}},setInterval:callback=>{poll=callback;}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  const stubModules={
    './media.mjs':{MediaPlayer:class {constructor(){return media;}},youtubeStallURL},
    './local-asr-ui.mjs':{setupLocalASR:options=>{learning.asr=options;return setupLocalASR(options);}},
    './library-ui.mjs':{LibraryUI:class {empty=false;refresh(id){$('lecture').value=id;}refreshOpening(id){$('lecture').value=id;}render(){}}},
    './study-view.mjs':{setupStudyView:()=>({openPanel(){},setMedia(){},startSentence:()=>followed.push('start'),followCaptions:progress=>followed.push(progress),selectedTab:()=> 'chat'})},
    './app-shell.mjs':{setupShell:()=>({}),installLectureKeys(){},setupWelcome:()=>({update(){}}),accountStatusText:()=>''},
    './learning-ui.mjs':{LearningUI:class {
      constructor({onTimelineMarkers,cueAt,capture}){this.onTimelineMarkers=onTimelineMarkers;Object.assign(learning,{cueAt,capture});}
      chat={setConnectionNotice(){}};tick(){}lectureChanged(){this.onTimelineMarkers($('lecture').value===lecture.number?markers:[]);}init(){}
    }},
    './quiz-api.mjs':{createLearningViewApi:()=>({quizzes:async()=>({sets:[]})})},
    './sources-settings.mjs':{renderSourcesSettings:()=>({})},
    './concept-map-data.json':{default:{}},
    './concept-map-model.mjs':{lectureConcepts:()=>[],lectureConnection:()=>null,attemptsByConcept(){},evidenceByConcept(){}},
    lucide:{createIcons(){},...Object.fromEntries('Search Plus Settings X PanelLeft SkipBack SkipForward RotateCcw RotateCw Maximize Minimize Languages ChevronRight ChevronDown Play Pause Volume2 VolumeX PictureInPicture2 MessageCircleQuestionMark PanelRight'.split(' ').map(icon=>[icon,null]))}
  };
  const url=new URL(`../src/app.mjs?caption-test=${encodeURIComponent(t.name)}`,import.meta.url);
  globalThis.captionAppStubs=stubModules;t.after(()=>delete globalThis.captionAppStubs);
  const hook=registerHooks({resolve(specifier,context,next){
    if(context.parentURL!==url.href||(!specifier.endsWith('.css')&&!(specifier in stubModules)))return next(specifier,context);
    const key=JSON.stringify(specifier);
    const source=Object.keys(stubModules[specifier]||{}).map(name=>`export ${name==='default'?'default ':`const ${name}=`}globalThis.captionAppStubs[${key}][${JSON.stringify(name)}];`).join('\n');
    return {shortCircuit:true,url:'data:text/javascript,'+encodeURIComponent(`/* ${url.search} ${specifier} */\n${source}`)};
  }});
  try{await import(url.href);}finally{hook.deregister();}
  return {$,calls,media,writes,storage,document,learning,followed,load:id=>{$('lecture').value=id;return $('lecture').onchange();},
    mode:value=>{$('provider').value=value;$('provider').onchange();},poll:(next,cache)=>{job=next;translations=cache;return poll();}};
}

test('stall status announces a hidden window once and only offers a YouTube link for embeds',async t=>{
  const a=await app(t);
  await until(()=>!a.$('playToggle').disabled);
  a.writes.set('playbackStallText',[]);
  const stall=(provider,visibilityState)=>{
    a.media.playRequested=true;
    a.media.stall={provider,visibilityState,position:3.5,youtubeId:'AAAAAAAAAAA'};
    a.media.dispatchEvent(new Event('stallchange'));
  };
  stall('youtube','hidden');
  a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(a.$('playbackStallActions').hidden,false);
  assert.equal(a.$('openPlaybackYouTube').hidden,false);
  assert.equal(a.$('openPlaybackYouTube').href,'https://www.youtube.com/watch?v=AAAAAAAAAAA&t=3s');
  assert.equal(a.$('playbackStallText').dataset.state,'hidden-window');
  assert.equal(a.$('playToggle').dataset.state,'pause');
  assert.equal(a.writes.get('playbackStallText').length,1);
  stall('native','visible');
  assert.equal(a.$('playbackStallActions').hidden,false);
  assert.equal(a.$('openPlaybackYouTube').hidden,true);
  assert.equal(a.$('playbackStallText').dataset.state,'stalled');
  a.media.stall=null;a.media.dispatchEvent(new Event('stallchange'));
  assert.equal(a.$('playbackStallActions').hidden,true);
  assert.equal(a.$('playbackStallText').textContent,'');
});

test('retry hands focus off before hiding the clicked action and restores it to Play',async t=>{
  const a=await app(t);
  await until(()=>!a.$('playToggle').disabled);
  a.media.stall={provider:'native',visibilityState:'visible'};
  a.media.dispatchEvent(new Event('stallchange'));
  a.$('retryPlayback').focus();
  a.media.retryStall=async({beforePlay})=>{
    assert.equal(a.document.activeElement,a.$('playbackStallText'));
    a.media.stall=null;a.media.dispatchEvent(new Event('stallchange'));
    assert.equal(a.$('playbackStallActions').hidden,true);
    beforePlay();
  };
  await a.$('retryPlayback').click();
  assert.equal(a.document.activeElement,a.$('playToggle'));
});

test('the playback bar stays disabled before the media is ready and immediately on a lecture change',async t=>{
  const mediaReady=deferred(),nextLecture=deferred();
  const a=await app(t,{lecture:{...ready(A),duration:15},markers:[{key:'q',seconds:7}],loadMedia:l=>l.number===B?mediaReady.promise:undefined,
    fetchOverride:path=>path==='/api/lectures/'+B?nextLecture.promise:undefined});
  const state=()=>['playToggle','playMute','playVolume','speed','timelineSeek','skipBack','skipAhead'].map(id=>a.$(id).disabled);
  const states=value=>Array(7).fill(value);
  await until(()=>!a.$('playToggle').disabled);
  assert.deepEqual(state(),states(false));
  assert.equal(a.$('timelineMarkers').children.length,1);
  const switched=a.load(B);assert.deepEqual(state(),states(true));
  assert.equal(a.$('timelineMarkers').children.length,0);
  nextLecture.resolve({...ready(B),duration:15});
  await until(()=>a.$('lectureTitle').textContent===B);
  a.media.dispatchEvent(new Event('timeupdate'));
  assert.deepEqual(state(),states(true));
  // The new lecture object and duration already exist, but its transport is not ready.
  assert.equal(a.$('timelineMarkers').children.length,0);
  a.$('timelineSeek').value='7';a.$('timelineSeek').dispatch('input');
  assert.equal(a.media.currentTime,0);
  mediaReady.resolve();await switched;
  assert.deepEqual(state(),states(false));
});

test('one full-duration playback timeline sits between the video and captions, with its stall notice below it',()=>{
  assert.match(html,/<\/video>[^\n]+<\/div>\s*<div class="playback-controls"><div class="playback-bar"/);
  assert.match(html,/id="timelineSeek" type="range"[^>]+aria-valuetext="00:00 \/ 00:00" disabled/);
  assert.match(html,/id="timelineSeek"[\s\S]*id="timelineMarkers"[\s\S]*id="playTime"[\s\S]*class="playback-stall"[\s\S]*class="captions"/);
  assert.doesNotMatch(html,/id="(?:playSeek|timeStrip)"/);
  assert.doesNotMatch(html,/<video[^>]+\scontrols(?:\s|>)/);
});

test('timeline input and arrow seek keep playing, while a full-duration question button pauses and seeks',async t=>{
  const a=await app(t,{lecture:{...ready(A),duration:1200},markers:[{key:'early',seconds:120},{key:'q',seconds:900,explained:true,question:{text:'why?'}}]});
  await until(()=>a.$('timelineMarkers').children.length===2);
  const slider=a.$('timelineSeek'),clock=a.$('playTime'),[early,question]=a.$('timelineMarkers').children;
  assert.equal(slider.max,'1200');
  assert.equal(early.style.left,'10%');assert.equal(early.className,'timeline-marker');
  assert.equal(question.style.left,'75%');assert.equal(question.className,'timeline-marker filled');
  assert.equal(question.type,'button');assert.match(question.getAttribute('aria-label'),/^15:00 · 내 설명 있음 · why\?.*멈춤$/);
  a.media.paused=false;
  slider.value='34.5';slider.dispatch('input');
  assert.equal(a.media.currentTime,34.5);assert.equal(a.media.paused,false);
  assert.equal(clock.textContent,'00:34 / 20:00');assert.equal(slider.getAttribute('aria-valuetext'),clock.textContent);
  assert.ok(parseFloat(slider.style['--played'])>0);
  assert.equal(slider.dispatch('keydown',{key:'ArrowRight'}).defaultPrevented,true);
  assert.equal(a.media.currentTime,39.5);assert.equal(clock.textContent,'00:39 / 20:00');
  assert.equal(slider.dispatch('keydown',{key:'ArrowLeft'}).defaultPrevented,true);
  assert.equal(a.media.currentTime,34.5);assert.equal(a.media.paused,false);
  question.click();
  assert.equal(a.media.currentTime,900);assert.equal(a.media.paused,true);
  a.media.dispatchEvent(new Event('seeked'));
  assert.equal(clock.textContent,'15:00 / 20:00');assert.equal(slider.getAttribute('aria-valuetext'),clock.textContent);
  assert.equal(slider.style['--played'],'75%');
  assert.equal(a.$('timelineMarkers').children[1],question);
  question.focus=()=>{a.document.activeElement=question;};question.focus();
  a.media.lastError='offline';a.media.dispatchEvent(new Event('error'));
  assert.equal(question.disabled,true);
  assert.equal(a.$('timelineMarkers').children[1],a.document.activeElement);
  a.media.currentTime=0;question.click();assert.equal(a.media.currentTime,0);
  a.media.lastError='';a.media.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(question.disabled,false);
  slider.active=true;slider.value='32';a.media.currentTime=180;
  a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(slider.value,'32');assert.equal(clock.textContent,'00:32 / 20:00');
  slider.active=false;a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(slider.value,'180');
});

test('native PiP is offered only when supported and usable, and its button enters and exits it',async t=>{
  const a=await app(t,{lecture:{...ready(A),player:'native',duration:15}});
  await until(()=>a.$('playToggle').disabled===false);
  const pip=a.$('playPiP'),native=a.$('video'),calls=[];
  assert.equal(pip.hidden,true);
  document.pictureInPictureEnabled=true;
  native.requestPictureInPicture=async()=>{calls.push('enter');document.pictureInPictureElement=native;native.dispatch('enterpictureinpicture');};
  document.exitPictureInPicture=async()=>{calls.push('exit');document.pictureInPictureElement=null;native.dispatch('leavepictureinpicture');};
  a.media.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(pip.hidden,false);assert.equal(pip.disabled,true);
  Object.assign(native,{readyState:1,videoWidth:640});a.media.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(pip.disabled,false);await pip.click();assert.equal(pip.getAttribute('aria-pressed'),'true');
  await pip.click();assert.equal(pip.getAttribute('aria-pressed'),'false');assert.deepEqual(calls,['enter','exit']);
  await a.load(B);assert.equal(pip.hidden,true);
});

test('caption POST transport error re-reads the stored lecture and does not turn pending into failed',async t=>{
  const response=deferred();let reads=0;
  const a=await app(t,{lecture:pending(A),fetchOverride:path=>{
    if(path==='/api/lectures/'+A){reads++;return pending(A);}
    if(path==='/api/library/captions')return response.promise;
  }});
  assert.match(a.$('subtitleInfo').textContent,/영어 자막 준비 중/);
  response.reject(Error('transport offline'));
  await until(()=>a.$('subtitleInfo').textContent==='영어 자막 미준비');
  assert.equal(reads,2);
  assert.match(a.$('captionNoticeText').textContent,/서버에 연결할 수 없습니다/);
  assert.doesNotMatch(a.$('subtitleStatus').textContent,/실패/);
});

test('changing lectures immediately clears the caption area and its scoped translation error',async t=>{
  const next=deferred();
  const a=await app(t,{fetchOverride:path=>{
    if(path==='/api/translate')return Promise.reject(Error('offline'));
    if(path==='/api/lectures/'+B)return next.promise;
  }});
  await a.$('translateSection').click();
  assert.match(a.$('subtitleInfo').textContent,/서버에 연결할 수 없습니다/);
  const finished=a.load(B);
  assert.equal(a.$('captionContext').hidden,true);
  assert.equal(a.$('subtitleStatus').textContent,'');
  next.resolve(ready(B));await finished;
  assert.equal(a.$('captionContext').hidden,false);
  assert.equal(a.$('subtitleInfo').textContent,'영어 자막 준비됨 · 한국어 저장 없음');
});

test('section click issues exactly one AI request for the visible cue and alignment revision',async t=>{
  const wait=deferred();
  const a=await app(t,{fetchOverride:path=>{
    if(path==='/api/translations/'+A)return {alignmentRevision:'aligned',cues:ready(A).cues};
    if(path==='/api/translate')return wait.promise;
  }});
  a.media.currentTime=12;a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(a.$('english').textContent,'Second');
  assert.match(a.$('translateSection').getAttribute('aria-label'),/00:10–00:15/);
  const settingsButton=a.$('studySettingsPanel').children[1].children[2].children.find(node=>node.id==='settingsTranslateSection');
  assert.equal(settingsButton.getAttribute('aria-label'),a.$('translateSection').getAttribute('aria-label'));
  assert.equal(settingsButton.disabled,false);
  const click=settingsButton.onclick();a.$('translateSection').click();
  assert.deepEqual(a.calls.filter(r=>r.path==='/api/translate').map(r=>r.body),
    [{lecture:A,model:'model',scope:'section',start:10,sentenceAligned:false,alignmentRevision:'aligned'}]);
  wait.resolve({job:{id:'section',number:A,scope:'section',status:'running'}});await click;
});

test('fullscreen settings stop shares the section action and is scoped to the current YouTube lecture',async t=>{
  const a=await app(t,{fetchOverride:path=>path==='/api/translate/stop'?{job:{number:A,scope:'section',status:'stopped'}}:undefined});
  const stop=a.$('studySettingsPanel').children[1].children[2].children.find(node=>node.id==='settingsStopSection');
  const inline=a.$('stopSection');
  const job={id:'section',number:A,scope:'section',status:'running'};
  assert.equal(stop.hidden,true);
  await a.poll({...job,scope:'lecture'},{});
  assert.equal(stop.hidden,true);
  await a.poll({...job,number:B},{});
  assert.equal(stop.hidden,true);
  await a.poll(job,{});
  assert.equal(stop.hidden,false);
  assert.equal(inline.hidden,false);
  assert.equal(stop.onclick,inline.onclick);
  await stop.onclick();
  assert.equal(a.calls.filter(r=>r.path==='/api/translate/stop').length,1);
  assert.equal(stop.hidden,true);
  assert.equal(inline.hidden,true);
});

test('Chrome section queued before model creation cannot translate a cue from the next lecture',async t=>{
  const model=deferred(),calls=[],cues=ready(A).cues;
  // Shared cues isolate the generation check from the independent cue-array check.
  const a=await app(t,{chrome:{availability:async()=> 'available',create:()=>model.promise},
    fetchOverride:path=>path==='/api/lectures/'+A?ready(A,cues):path==='/api/lectures/'+B?ready(B,cues):undefined});
  await until(()=>!a.$('translateSection').disabled);
  const click=a.$('translateSection').click();
  await a.load(B);
  model.resolve({translate:async en=>{calls.push(en);return '낡은 결과';}});
  await click;
  assert.deepEqual(calls,[]);
  assert.doesNotMatch(a.$('korean').textContent,/낡은 결과/);
});

test('Chrome response from an old lecture is not written into the newly selected lecture',async t=>{
  const result=deferred(),cues=ready(A).cues;let called=false;
  const a=await app(t,{chrome:{availability:async()=> 'available',create:async()=>({translate:()=>{called=true;return result.promise;}})},
    fetchOverride:path=>path==='/api/lectures/'+A?ready(A,cues):path==='/api/lectures/'+B?ready(B,cues):undefined});
  const click=a.$('translateSection').click();
  await until(()=>called);
  await a.load(B);result.resolve('낡은 결과');await click;
  assert.doesNotMatch(a.$('korean').textContent,/낡은 결과/);
  assert.deepEqual(JSON.parse(a.storage.get('mit6100-ko-'+B)),{});
});

test('switching away from Chrome clears its prior error when returning to the same lecture',async t=>{
  const a=await app(t,{chrome:{availability:async()=> 'available',create:async()=>({translate:async()=>{throw Error('fixture failure');}})}});
  await a.$('translateSection').click();
  assert.match(a.$('subtitleInfo').textContent,/fixture failure/);
  a.mode('chatgpt');a.mode('chrome');
  assert.doesNotMatch(a.$('subtitleInfo').textContent,/fixture failure/);
  assert.doesNotMatch(a.$('subtitleStatus').textContent,/오류/);
});

test('Korean caption display drops only paired LaTeX delimiters and keeps the inner text',()=>{
  assert.equal(koreanCaptionText('\\(f+g\\)를'),'f+g를');
  assert.equal(koreanCaptionText('식 \\[x^2\\]을 봅니다'),'식 x^2을 봅니다');
  assert.equal(koreanCaptionText('두 함수 \\(f\\)와 \\(g\\)를 더합니다'),'두 함수 f와 g를 더합니다');
  assert.equal(koreanCaptionText('\\(\\frac{1}{2}\\)입니다'),'\\frac{1}{2}입니다');
  for(const kept of ['구분자 없는 문장입니다.','여기서 \\(f+g를 더합니다','\\[x^2 끝이 없습니다','섞인 \\(a\\] 구분자'])assert.equal(koreanCaptionText(kept),kept);
});

test('saved Korean captions show without LaTeX delimiters in the caption line, transcript and citation, leaving English and the cache as stored',async t=>{
  const translations={0:{ko:'두 함수 \\(f\\)와 \\(g\\)를 더해 새 함수 \\(f+g\\)를 만듭니다.'},1:{ko:'식 \\[x^2\\]'}},stored=structuredClone(translations);
  const a=await app(t,{lecture:ready(A,[{start:0,end:5,en:'Add \\(f\\) and \\(g\\).'},{start:10,end:15,en:'Second'}]),
    fetchOverride:path=>path==='/api/translations/'+A?{translations}:undefined});
  await until(()=>a.$('transcript').children[1]?.children[2].textContent==='식 x^2');
  a.media.currentTime=1;a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(a.$('korean').textContent,'두 함수 f와 g를 더해 새 함수 f+g를 만듭니다.');
  assert.equal(a.$('english').textContent,'Add \\(f\\) and \\(g\\).');
  const [,en,ko]=a.$('transcript').children[0].children;
  assert.equal(en.textContent,'Add \\(f\\) and \\(g\\).');
  assert.equal(ko.textContent,'두 함수 f와 g를 더해 새 함수 f+g를 만듭니다.');
  assert.deepEqual(a.learning.cueAt(11),{en:'Second',ko:'식 x^2',start:10});
  assert.deepEqual(translations,stored);
});

test('a record captured on a LaTeX sentence keeps the stored translation raw while the screen shows it without delimiters',async t=>{
  const raw='새 함수 \\(f+g\\)를 만듭니다.';
  const a=await app(t,{fetchOverride:path=>path==='/api/translations/'+A?{translations:{0:{ko:raw}}}:undefined});
  await until(()=>a.$('transcript').children[0]?.children[2].textContent==='새 함수 f+g를 만듭니다.');
  a.media.currentTime=1;a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(a.$('korean').textContent,'새 함수 f+g를 만듭니다.');
  assert.equal(a.learning.capture().anchor.translation,raw);
});

test('a caption reload rebuilds the transcript with Korean shown without LaTeX delimiters, even when the cache re-read fails',async t=>{
  let reread=false;
  const translations={0:{ko:'새 함수 \\(f+g\\)를 만듭니다.'}};
  const a=await app(t,{fetchOverride:path=>path==='/api/translations/'+A?(reread?Promise.reject(Error('fixture offline')):{translations}):undefined});
  await until(()=>a.$('transcript').children[0]?.children[2].textContent==='새 함수 f+g를 만듭니다.');
  const before=a.$('transcript').children[0];
  reread=true;
  await a.learning.asr.onSaved(A);
  assert.ok(a.calls.filter(call=>call.path==='/api/translations/'+A).length>=2);
  const rebuilt=a.$('transcript').children[0];
  assert.notEqual(rebuilt,before);
  assert.equal(rebuilt.children[2].textContent,'새 함수 f+g를 만듭니다.');
});

test('a new sentence starts its captions over, and they follow its elapsed part only while the video plays',async t=>{
  const a=await app(t);
  await until(()=>!a.$('playToggle').disabled);
  a.followed.length=0;
  a.media.currentTime=11;a.media.dispatchEvent(new Event('timeupdate'));
  assert.deepEqual(a.followed,['start']);
  a.media.paused=false;a.media.currentTime=12.5;a.media.dispatchEvent(new Event('timeupdate'));
  assert.deepEqual(a.followed,['start',0.5]);
});

test('the ⚙ sentence loop restarting the same sentence starts its captions over, which releases a manual-scroll hold',async t=>{
  const a=await app(t);
  await until(()=>!a.$('playToggle').disabled);
  assert.equal(a.$('sentenceLoop').disabled,false);
  a.media.paused=false;a.media.currentTime=12;a.media.dispatchEvent(new Event('timeupdate'));
  a.$('sentenceLoop').checked=true;a.$('sentenceLoop').onchange();
  assert.equal(a.media.currentTime,10.02,'turning the loop on starts the shown sentence over');
  a.media.currentTime=14.6;a.media.dispatchEvent(new Event('timeupdate'));
  a.followed.length=0;
  a.media.currentTime=15.05;a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(a.media.currentTime,10.02);
  assert.deepEqual(a.followed,['start']);
});

test('다시 plays the shown sentence once from its start: from a pause it plays and stops at its end, without a loop',async t=>{
  const a=await app(t);
  await until(()=>!a.$('playToggle').disabled);
  const play=seconds=>{a.media.currentTime=seconds;a.media.dispatchEvent(new Event('timeupdate'));};
  play(12);assert.equal(a.media.paused,true);
  a.followed.length=0;a.$('repeat').click();
  assert.equal(a.media.currentTime,10.02);assert.equal(a.media.paused,false,'a paused video plays the sentence');assert.deepEqual(a.followed.slice(0,1),['start']);
  play(14.6);play(15.05);
  assert.equal(a.media.paused,true,'it stops at the sentence end');assert.equal(a.media.currentTime,15.05,'and does not loop back');
  a.media.paused=false;play(12);a.$('repeat').click();
  assert.equal(a.media.currentTime,10.02);play(14.6);play(15.05);
  assert.equal(a.media.paused,false,'while playing, 다시 restarts the sentence and playback goes on');assert.equal(a.$('sentenceLoop').checked,false);
  a.media.paused=true;play(7);a.$('repeat').click();
  assert.equal(a.media.currentTime,0.02,'in a gap it replays the sentence before the gap');
});

test('a stop at a sentence end keeps that sentence shown: 다시 replays it, not the next one, and play moves on (QA D3-1)',async t=>{
  const a=await app(t,{lecture:ready(A,[{start:0,end:5,en:'First'},{start:5,end:10,en:'Second'},{start:10,end:15,en:'Third'}])});
  await until(()=>!a.$('playToggle').disabled);
  const play=seconds=>{a.media.currentTime=seconds;a.media.dispatchEvent(new Event('timeupdate'));};
  play(2);a.$('repeat').click();assert.equal(a.media.currentTime,0.02);
  play(4.8);play(5.2);
  assert.equal(a.media.paused,true,'it stops at the end of the replayed sentence');
  assert.equal(a.$('english').textContent,'First','the stopped sentence stays shown although the clock is in the next one');
  a.media.dispatchEvent(new Event('timeupdate'));assert.equal(a.$('english').textContent,'First');
  a.$('repeat').click();assert.equal(a.media.currentTime,0.02,'다시 again replays the same sentence');
  play(4.8);play(5.2);assert.equal(a.media.paused,true);
  a.media.play();play(5.3);assert.equal(a.media.paused,false,'pressing play does not stop again at the same end');
  play(5.6);assert.equal(a.$('english').textContent,'Second','playback moves on to the next sentence');
  a.$('autoPause').checked=true;play(9.8);play(10.2);
  assert.equal(a.media.paused,true);assert.equal(a.$('english').textContent,'Second','auto pause keeps the finished sentence shown too');
  a.$('next').click();assert.equal(a.media.currentTime,10.02,'다음 goes to the sentence after the finished one');
});

test('after a stop at a sentence end, going back within it by time (⟲10, timeline, links) stops at its end again (review of #63)',async t=>{
  const a=await app(t,{lecture:{...ready(A,[{start:0,end:20,en:'Long'},{start:20,end:30,en:'Next'}]),duration:60}});
  await until(()=>!a.$('playToggle').disabled);
  const play=seconds=>{a.media.currentTime=seconds;a.media.dispatchEvent(new Event('timeupdate'));};
  a.$('autoPause').checked=true;a.media.play();play(19.9);play(20.1);assert.equal(a.media.paused,true);
  a.$('skipBack').click();assert.ok(Math.abs(a.media.currentTime-10.1)<0.001,'⟲10 goes back inside the same sentence');
  a.media.play();play(15);play(19.9);play(20.1);
  assert.equal(a.media.paused,true,'auto pause stops at the end of that sentence again');
});

test('the 대본 list is one Tab stop on the playing line; ↑/↓ and Home/End move focus between lines, Enter is left to the line, which seeks',async t=>{
  const a=await app(t,{lecture:ready(A,[{start:0,end:5,en:'First'},{start:10,end:15,en:'Second'},{start:20,end:25,en:'Third'}])});
  await until(()=>!a.$('playToggle').disabled&&a.$('transcript').children.length===3);
  const list=a.$('transcript'),lines=list.children,stops=()=>list.children.map(line=>line.tabIndex),key=(name,target=a.document.activeElement)=>list.dispatch('keydown',{key:name,target});
  const play=seconds=>{a.media.currentTime=seconds;a.media.dispatchEvent(new Event('timeupdate'));};
  assert.deepEqual(stops(),[0,-1,-1],'before playback the first line is the only stop');
  play(11);assert.deepEqual(stops(),[-1,0,-1],'the playing line takes the stop');
  lines[1].focus();list.dispatch('focusin',{target:lines[1]});
  assert.equal(key('ArrowDown').defaultPrevented,true);assert.equal(a.document.activeElement,lines[2]);assert.deepEqual(stops(),[-1,-1,0]);
  key('ArrowDown');assert.equal(a.document.activeElement,lines[2],'the last line stays');
  play(1);assert.deepEqual(stops(),[-1,-1,0],'playback does not take the stop from the focused line');
  key('Home');assert.equal(a.document.activeElement,lines[0]);key('End');assert.equal(a.document.activeElement,lines[2]);
  key('ArrowUp');assert.equal(a.document.activeElement,lines[1]);assert.deepEqual(stops(),[-1,0,-1]);
  assert.equal(key('Enter').defaultPrevented,false,'Enter activates the focused line itself');
  key('End');a.document.activeElement=a.$('back');list.dispatch('focusout',{target:lines[2],relatedTarget:a.$('back')});
  assert.deepEqual(stops(),[0,-1,-1],'leaving the list hands the stop back to the playing line');
  lines[1].onclick();assert.equal(a.media.currentTime,10.02);assert.deepEqual(stops(),[-1,0,-1]);
});

test('in a gap between sentences the 대본 Tab stop is the sentence before it, also when moving from one gap to another (QA D-1)',async t=>{
  const a=await app(t,{lecture:ready(A,[{start:0,end:5,en:'First'},{start:10,end:15,en:'Second'},{start:20,end:25,en:'Third'}])});
  await until(()=>!a.$('playToggle').disabled&&a.$('transcript').children.length===3);
  const list=a.$('transcript'),stops=()=>list.children.map(line=>line.tabIndex);
  const play=seconds=>{a.media.currentTime=seconds;a.media.dispatchEvent(new Event('timeupdate'));};
  play(7);assert.deepEqual(stops(),[0,-1,-1],'a gap after the first sentence');
  play(17);assert.deepEqual(stops(),[-1,0,-1],'another gap: the sentence before it, not the first line');
  play(27);assert.deepEqual(stops(),[-1,-1,0]);
  play(8);assert.deepEqual(stops(),[0,-1,-1],'back to an earlier gap');
  play(12);assert.deepEqual(stops(),[-1,0,-1],'a playing sentence');
});

test('going back within the shown sentence (다시, its 대본 line, 이전 on the first, J) starts its captions over; going forward does not',async t=>{
  const a=await app(t,{lecture:{...ready(A,[{start:0,end:30,en:'Long'},{start:40,end:45,en:'Second'}]),duration:60}});
  await until(()=>!a.$('playToggle').disabled);
  a.media.paused=false;a.media.currentTime=25;a.media.dispatchEvent(new Event('timeupdate'));
  const restarts=action=>{a.followed.length=0;action();return a.followed[0]==='start';};
  assert.ok(restarts(()=>a.$('skipBack').click()));
  assert.ok(restarts(()=>a.$('back').click()));
  assert.ok(restarts(()=>a.$('transcript').children[0].onclick()));
  assert.ok(restarts(()=>a.$('repeat').click()));
  a.media.currentTime=10;a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(restarts(()=>a.$('skipAhead').click()),false);
  assert.equal(a.media.currentTime,20);
});

test('a zero-length current sentence is shown but not followed',async t=>{
  const a=await app(t,{lecture:ready(A,[{start:2,end:2,en:'Blip'},{start:10,end:15,en:'Second'}])});
  await until(()=>!a.$('playToggle').disabled);
  a.followed.length=0;
  a.media.paused=false;a.media.currentTime=1;a.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(a.$('english').textContent,'Blip');
  assert.deepEqual(a.followed.filter(entry=>entry!=='start'),[]);
});

test('a Chrome translation with LaTeX delimiters is shown without them and stored as returned',async t=>{
  const raw='새 함수 \\(f+g\\)를 만듭니다.';
  const a=await app(t,{chrome:{availability:async()=> 'available',create:async()=>({translate:async()=>raw})}});
  a.media.currentTime=1;a.media.dispatchEvent(new Event('timeupdate'));
  await a.$('translateSection').click();
  assert.equal(a.$('korean').textContent,'새 함수 f+g를 만듭니다.');
  assert.equal(a.$('transcript').children[0].children[2].textContent,'새 함수 f+g를 만듭니다.');
  assert.equal(JSON.parse(a.storage.get('mit6100-ko-'+A))[0],raw);
});

test('the polite region announces translation transitions without updating as cache counts change',async t=>{
  assert.match(html,/<span id="subtitleInfo"[^>]*><\/span>\s*<span id="subtitleStatus"[^>]+role="status" aria-live="polite"/);
  // The status text receives focus from script when the inline translate/stop button disappears.
  assert.match(html,/<span id="subtitleInfo" tabindex="-1">/);
  const a=await app(t),updates=[];
  assert.equal(a.$('subtitleStatus').textContent,'영어 자막 준비됨');
  a.writes.set('subtitleStatus',updates);
  const job={id:'full',number:A,scope:'lecture',total:2,status:'running'};
  await a.poll({...job,done:0},{});
  await a.poll({...job,done:1},{0:{ko:'하나'}});
  assert.match(a.$('subtitleInfo').textContent,/한국어 1 \/ 2문장 저장됨/);
  assert.deepEqual(updates,['한국어 번역 시작']);
  await a.poll({...job,done:2,status:'completed'},{0:{ko:'하나'},1:{ko:'둘'}});
  const message='자세한 오류 '.repeat(50).trim(),failed={...job,id:'other',done:1,status:'error',message};
  await a.poll(failed,{0:{ko:'하나'}});
  await a.poll(failed,{0:{ko:'하나'}});
  assert.deepEqual(updates,['한국어 번역 시작','한국어 번역 완료',`한국어 번역 오류 · ${message}`]);
});
