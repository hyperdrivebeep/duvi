import {cueAt,cueBefore,citedCue,koreanCaptionText} from './core.mjs';
import {MediaPlayer,youtubeStallURL} from './media.mjs';
import {LibraryUI} from './library-ui.mjs';
import {setupStudyView} from './study-view.mjs';
import {rovingTranscript} from './transcript-keys.mjs';
import {setupShell,installLectureKeys,setupWelcome,accountStatusText} from './app-shell.mjs';
import {LearningUI} from './learning-ui.mjs';
import {PlaybackTimeline} from './learning-timeline.mjs';
import {makeAnchor,anchorState} from './learning-model.mjs';
import {LearningPlaybackState} from './learning-playback-state.mjs';
import {parseEvents} from './learning-chat-model.mjs';
import {createLearningViewApi} from './quiz-api.mjs';
import {renderQuizScreen,renderLectureQuizTab} from './quiz-view.mjs';
import {renderReviewScreen} from './review-view.mjs';
import {renderSourcesSettings} from './sources-settings.mjs';
import {routeTarget,segmentIdAt} from './app-routes.mjs';
import {captionStatus,renderCaptionControls} from './caption-status.mjs';
import {setupLocalASR} from './local-asr-ui.mjs';
import mapData from './concept-map-data.json';
import {renderConceptMap,renderLectureConcepts} from './concept-map-view.mjs';
import {lectureConcepts,lectureConnection,attemptsByConcept,evidenceByConcept} from './concept-map-model.mjs';
import './library.css';
import './study-view.css';
import './learning.css';
import './quiz-view.css';
import './review-view.css';
// After the app's own CSS so the map's button reset wins over the global button rule of the same specificity.
import './concept-map.css';
import {createIcons, Search, Plus, Settings, X, PanelLeft, SkipBack, SkipForward, RotateCcw, RotateCw, Maximize, Minimize, Languages, ChevronRight, ChevronDown, Play, Pause, Volume2, VolumeX, PictureInPicture2, MessageCircleQuestionMark, PanelRight} from 'lucide';
const $=id=>document.getElementById(id),video=new MediaPlayer($('video'),$('youtubeWrap'));
createIcons({icons:{Search,Plus,Settings,X,PanelLeft,SkipBack,SkipForward,RotateCcw,RotateCw,Maximize,Minimize,Languages,ChevronRight,ChevronDown,Play,Pause,Volume2,VolumeX,PictureInPicture2,MessageCircleQuestionMark,PanelRight},attrs:{'aria-hidden':'true'}});
let follow=true,resumeSaved=0,resumeAt=null,lectureReady=false,captionLoadingKey='',cacheRequest=0;
let aiCacheCountState=null,captionCheckError='',chromeAvailability='checking',translatorPromise,autoTranslate=false,sectionError='';
let announcedEnglish='',announcedTranslation='',announcedError='',chromePhase='',providerRevision=0;
function readStored(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}}
const playPositions=readStored('study-positions',{});
const positionState=new LearningPlaybackState(playPositions,localStorage);
let lecture,translator,generation=0,current=-1,stopCue=null,heldCue=-1,heldAt=0,working=false,repeat=false,replayOnce=-1,chromeTranslations={},aiTranslations={},nodes=[],savedAt=0,lastTime=0,translationError='';
let session,modelKey='',polling=false,job=null,lastJobVersion='',accountBusy=false,aiNotice='',connectError='';
const fmt=seconds=>{seconds=Math.max(0,Math.floor(seconds||0));return `${Math.floor(seconds/60).toString().padStart(2,'0')}:${(seconds%60).toString().padStart(2,'0')}`;};
const chromeMode=()=>$('provider').value==='chrome';
const translated=i=>chromeMode()?chromeTranslations[i]:aiTranslations[i]?.ko;
const shownKorean=i=>koreanCaptionText(translated(i)||'');
const canStartAI=()=>!!(session?.accounts?.find(a=>a.id===session.activeId)?.planEnabled&&$('model').value);
function setText(id,text){const node=$(id);if(node.textContent!==text)node.textContent=text;}
function chromeCacheKey(){return `mit6100-ko-${lecture.number}${lecture.alignmentRevision?'-'+lecture.alignmentRevision:''}`;}
function save(){if(!lecture)return;try{localStorage.setItem(chromeCacheKey(),JSON.stringify(chromeTranslations));}catch{}savedAt=Date.now();}
async function request(route,body,signal,headers){
  let response;try{response=await fetch(route,body===undefined?{signal}:{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session?.csrf||'',...headers},body:headers?body:JSON.stringify(body),signal});}catch(error){if(signal?.aborted)throw error;throw new Error('플레이어 서버에 연결할 수 없습니다. 시작 파일을 다시 실행하세요.');}
  if(!response.ok){const value=await response.json().catch(()=>({}));const error=new Error(value.error?.message||'요청에 실패했습니다.');error.status=response.status;error.code=value.error?.code;error.details=value.error?.details;throw error;}
  return response;
}
async function api(route,body){return (await request(route,body)).json();}
async function uploadASR(route,file,model,signal){
  return (await request(route,file,signal,{'Content-Type':'application/octet-stream','X-ASR-Rights':'confirmed','X-ASR-Model':model,'X-ASR-Format':file.name.split('.').at(-1).toLowerCase()})).json();
}
/** POST answered with server-sent events (the 질문하기 chat); errors before the stream starts arrive as JSON. */
async function streamApi(route,body,{signal,onEvent}){
  const reader=(await request(route,body,signal)).body.getReader(),decoder=new TextDecoder();let buffer='';
  while(true){const {value,done}=await reader.read();buffer+=decoder.decode(value,{stream:!done});const parsed=parseEvents(buffer);buffer=parsed.rest;for(const {event,data}of parsed.events)onEvent(event,data);if(done)break;}
}
function progress(){
  if(!lecture)return;const n=Object.keys(chromeMode()?chromeTranslations:aiTranslations).length;
  $('count').textContent=`${n} / ${lecture.cues.length}`;
  $('status').textContent=video.lastError||(lecture.player==='youtube'?'':translationError);
  const ownJob=job&&String(job.number)===String(lecture.number);
  const state=!lecture.cues.length?'영어 자막 준비 필요':ownJob&&job.status==='running'?'번역 중':n===lecture.cues.length?'번역 완료':n?'저장된 번역':'번역 준비';
  setText('translationSummary',`${state} · ${n} / ${lecture.cues.length}문장`);
  setText('translationLecture',lecture.title);
  setText('savedTranslation',`${lecture.cues.length}문장 중 ${n}문장 저장됨`);
  $('captionSource').textContent=chromeMode()?'ENGLISH + CHROME 번역':`ENGLISH + ${aiTranslations[current]?.model||'ChatGPT 저장 자막'}`;
  renderCaptionStatus(n);
}
function renderCaptionStatus(count){
  const ownJob=!!lecture&&String(job?.number)===String(lecture.number),ownSection=ownJob&&job.scope==='section';
  const phase=chromeMode()?chromePhase:sectionError?'error':ownJob?job.status:'';
  const state=captionStatus({lecture,preparing:String(lecture?.number)===captionLoadingKey,checkError:captionCheckError,
    count:chromeMode()||aiCacheCountState==='loaded'?count:aiCacheCountState==='error'?undefined:null,
    chrome:chromeMode(),availability:chromeAvailability,aiReady:canStartAI(),running:job?.status==='running'||accountBusy,
    working:working||!!translatorPromise,current,saved:translated(current),translationFailed:phase==='error'});
  const activity=chromeMode()?(translationError||(chromePhase==='running'&&translatorPromise?'Chrome 번역 모델 준비 중':'')):
    sectionError||(ownJob&&['stopped','error'].includes(phase)?job.message:'');
  const transition={running:'한국어 번역 시작',completed:'한국어 번역 완료',error:'한국어 번역 오류'}[phase];
  const visibleActivity=activity||(phase==='running'?'번역 중':phase==='completed'?'번역 완료':transition&&phase==='error'?transition:'');
  const cue=lecture?.cues[current],button=$('translateSection');
  const label=cue?`현재 구간 번역 (${fmt(cue.start)}–${fmt(Math.ceil(cue.end))})`:'현재 구간 번역 (표시 중인 영어 자막 없음)';
  renderCaptionControls({state,text:[state?.english,state?.korean,visibleActivity].filter(Boolean).join(' · '),
    label,context:$('captionContext'),info:$('subtitleInfo'),button,settings:captionSettings,
    stop:$('stopSection'),canStop:!chromeMode()&&ownSection&&job.status==='running',startingSection:accountBusy&&!chromeMode()});
  if(!state)return;
  // Never feed changing counts or job progress messages into the live region.
  const english=state.english!==announcedEnglish&&['영어 자막 준비됨','영어 자막 실패'].includes(state.english)?state.english:'';
  const errorDetail=phase==='error'?activity||'':'';
  const messages=[english,(phase!==announcedTranslation||errorDetail!==announcedError)&&
    [transition,errorDetail].filter(Boolean).join(' · ')].filter(Boolean);
  if(messages.length||phase!==announcedTranslation||state.english!==announcedEnglish)setText('subtitleStatus',messages.join(' · '));
  announcedEnglish=state.english;announcedTranslation=phase;announcedError=errorDetail;
}
async function loadAICache(number=lecture?.number){
  if(!number)return;const version=generation,request=++cacheRequest;
  let cache;
  try{cache=await api(`/api/translations/${number}`);}
  catch(error){
    if(version!==generation||request!==cacheRequest)return;
    aiCacheCountState='error';progress();
    if(lecture?.player!=='youtube')throw error;
    return;
  }
  if(version!==generation||request!==cacheRequest||String(number)!==String(lecture?.number))return;
  aiTranslations=cache.translations||{};aiCacheCountState='loaded';
  if(cache.cues&&cache.alignmentRevision&&lecture.alignmentRevision!==cache.alignmentRevision){
    save();lecture={...lecture,cues:cache.cues,alignmentRevision:cache.alignmentRevision};current=-1;
    chromeTranslations=readStored(chromeCacheKey(),{});renderTranscript();renderCaptionNotice();
  }
  paintTranslations();
}
function paintTranslations(){nodes.forEach((node,i)=>node.querySelector('.ko').textContent=shownKorean(i));update();progress();}
async function load(number){
  savePosition();save();lectureReady=false;resumeAt=null;positionState.beginLecture();const requestGeneration=++generation;video.pause();lecture=null;current=-1;heldCue=-1;repeat=false;replayOnce=-1;$('sentenceLoop').checked=false;follow=true;translationError='';
  timeline.setMarkers([]);
  renderPlayback();
  $('status').textContent='강의와 자막을 불러오는 중…';$('captionNotice').hidden=true;$('localASRLabel').hidden=true;captionCheckError='';aiCacheCountState=null;sectionError='';
  renderCaptionStatus();
  announcedEnglish=announcedTranslation=announcedError=chromePhase='';setText('subtitleStatus','');setText('subtitleInfo','');
  const incoming=await api(`/api/lectures/${encodeURIComponent(number)}`);if(requestGeneration!==generation)return;lecture=incoming;
  try{chromeTranslations=JSON.parse(localStorage.getItem(`mit6100-ko-${number}`)||'{}');}catch{chromeTranslations={};}aiTranslations={};
  $('source').href=lecture.pageUrl;$('source').textContent=lecture.player==='youtube'?'강의 원본 ↗':'MIT 강의 자료 ↗';$('youtube').href=`https://www.youtube.com/watch?v=${lecture.youtubeId}`;
  $('lectureTitle').textContent=lecture.title.split(' | ')[0];$('lectureTitle').title=lecture.title;$('courseLabel').textContent=(lecture.course||'MIT OpenCourseWare')+(lecture.title.includes(' | ')?' · '+lecture.title.split(' | ').slice(1).join(' | '):'');
  renderCaptionSource();
  const mediaLoading=video.load(lecture).catch(error=>{if(requestGeneration===generation){video.lastError=error.message;progress();}});
  studyView.setMedia(lecture.player==='youtube');
  renderPlayback();
  $('english').textContent=lecture.title;$('korean').textContent='재생하면 두 언어의 자막이 함께 표시됩니다.';
  renderTranscript();renderCaptionNotice();
  localStorage.setItem('mit6100-lecture',String(number));history.replaceState(null,'',`?lecture=${encodeURIComponent(number)}`);renderLibrary();progress();
  if(!lecture.cues.length&&lecture.captionStatus==='pending'&&!lecture.unavailable)void prepareCaptions();
  await loadAICache(number);await mediaLoading;if(requestGeneration!==generation)return;video.playbackRate=Number($('speed').value);const resume=Number(playPositions[number]);if(Number.isFinite(resume)&&resume>0)video.currentTime=resumeAt=Math.min(resume,lecture.duration||lecture.cues.at(-1)?.end||resume);lectureReady=true;renderPlayback();update();if(translator&&chromeMode())void translateAhead();renderAI();learningUI.lectureChanged();lectureQuizChanged();
}
function renderTranscript(){
  $('transcript').replaceChildren();nodes=lecture.cues.map((cue,i)=>{const b=document.createElement('button');b.className='cue';const t=document.createElement('time');t.textContent=fmt(cue.start);const e=document.createElement('span');e.className='en';e.textContent=cue.en;const k=document.createElement('span');k.className='ko';k.textContent=shownKorean(i);b.append(t,e,k);b.onclick=()=>seek(i);$('transcript').append(b);return b;});
  transcriptKeys.rebuilt();stopCue=null;heldCue=-1;
}
function renderCaptionNotice(){
  const missing=lecture&&!lecture.cues.length,busy=String(lecture?.number)===captionLoadingKey;
  const youtube=lecture?.player==='youtube'||String(lecture?.number).startsWith('yt_');
  $('captionNotice').hidden=!missing;
  $('retryCaptions').hidden=$('captionFileLabel').hidden=$('localASRYouTubeNote').hidden=!missing||!youtube;
  $('openASR').hidden=!missing||youtube||lecture.unavailable;
  for(const id of ['back','next','repeat','autoPause','sentenceLoop'])$(id).disabled=!lecture?.cues.length;
  $('retryCaptions').disabled=$('captionFile').disabled=busy||!!lecture?.unavailable;
  if(missing){
    $('captionNoticeText').textContent=lecture.unavailable?'이 영상은 비공개이거나 재생이 제한되어 있습니다. 강의 원본에서 확인하세요.':busy?'영어 자막을 준비하고 있습니다. 영상은 바로 재생할 수 있습니다.':lecture.captionError||captionCheckError||(youtube?'아직 영어 자막이 없습니다. 다시 가져오거나 SRT/VTT 파일을 추가할 수 있습니다.':'아직 영어 자막이 없습니다. 권한이 있는 로컬 파일에서 만들 수 있습니다.');
    $('english').textContent=busy?'영어 자막을 준비하고 있습니다.':'영어 자막이 아직 없습니다.';
    $('korean').textContent='영어 자막이 준비되면 한국어 번역을 시작할 수 있습니다.';
  }
  progress();
}
function renderCaptionSource(){
  const local=lecture.captionSource==='local-asr';
  const label=`영어 자막: 기계 생성 · 미검증${lecture.captionProvenance?.model?` (${lecture.captionProvenance.model})`:''}`;
  $('localASRLabel').hidden=!local;$('localASRLabel').textContent=local?label:'';
  $('sourceNote').textContent=local?label:lecture.player==='youtube'?'영어: '+(lecture.captionSource==='youtube-auto-captions'?'YouTube 자동 생성 자막':lecture.captionSource==='user-supplied'?'직접 가져온 자막':'YouTube 제공 자막'):lecture.cues.length?'영어: MIT 공식 자막':'영어 자막 없음';
}
async function prepareCaptions(subtitleText){
  if(!lecture||lecture.cues.length||lecture.unavailable)return;
  const number=String(lecture.number),version=generation;captionLoadingKey=number;captionCheckError='';renderCaptionNotice();
  try{
    let incoming;
    try{({lecture:incoming}=await api('/api/library/captions',{lectureId:number,subtitleText}));}
    catch(error){
      // A transport/session error is not a caption failure. Read the persisted result.
      incoming=await api(`/api/lectures/${encodeURIComponent(number)}`).catch(()=>null);
      if(version===generation)captionCheckError=error.message;
    }
    if(version===generation&&incoming){lecture=incoming;current=-1;renderCaptionSource();renderTranscript();await loadAICache(number);renderAI();update();}
    await refreshLibrary($('lecture').value).catch(()=>{});
  }finally{if(captionLoadingKey===number)captionLoadingKey='';if(version===generation){renderCaptionNotice();renderAI();}}
}
$('retryCaptions').onclick=()=>prepareCaptions();
$('captionFile').onchange=async()=>{
  const file=$('captionFile').files[0];if(!file)return;
  if(file.size>2*1024*1024){$('captionNoticeText').textContent='자막 파일은 2MB 이하로 넣어주세요.';return;}
  const version=generation,text=await file.text();if(version===generation)await prepareCaptions(text);$('captionFile').value='';
};
// Going back within the shown sentence (다시, 이전 on the first sentence, its own 대본 line, J, the timeline) restarts its
// captions like the repeat loop: rows to the top and a manual-scroll hold released.
function seekTime(seconds){if(!lecture)return;positionState.allowWrite(lecture.number);heldCue=-1;const restart=current>=0&&seconds<video.currentTime&&cueAt(lecture.cues,seconds)===current;lastTime=seconds;video.currentTime=seconds;if(restart)studyView.startSentence();update();}
function seek(i){if(!lecture?.cues.length)return;positionState.allowWrite(lecture.number);heldCue=-1;i=Math.max(0,Math.min(i,lecture.cues.length-1));lastTime=lecture.cues[i].start+0.02;video.currentTime=lastTime;if(i===current)studyView.startSentence();update();void translateAhead();}
function update(){
  if(!lecture)return;
  learningUI.tick(video.currentTime);
  positionState.observePlayback(lecture.number,video.paused);
  if(!lecture.cues.length){if(Date.now()-resumeSaved>4000)savePosition();return;}
  const t=video.currentTime,old=current;let next=t<lecture.cues[0].start?0:cueAt(lecture.cues,t);
  if(!video.seeking&&current>=0&&current!==heldCue&&t>=lecture.cues[current].end&&t-lastTime<1&&t>=lastTime){
    if(repeat){video.currentTime=lecture.cues[current].start+0.02;lastTime=video.currentTime;studyView.startSentence();return;}
    if(replayOnce===current){replayOnce=-1;video.pause();heldCue=current;heldAt=t;}
    else if($('autoPause').checked&&!video.paused){video.pause();heldCue=current;heldAt=t;}
  }
  // A stop at a sentence end lands a moment past it, often inside the next sentence: until playback moves on, the stopped
  // sentence stays the shown one, so its captions stay up and 다시 replays it rather than the next one.
  if(heldCue>=0){if(t>=lecture.cues[heldCue].start&&t<=heldAt+0.25)next=heldCue;else heldCue=-1;}
  lastTime=t;
  if(next!==current){nodes[current]?.classList.remove('active');current=next;if(current>=0){nodes[current].classList.add('active');if(follow&&!$('transcriptPanel').hidden)scrollToCue();}}
  // The 대본 Tab stop is the playing sentence, or in a gap the sentence before it; it is tracked on its own because moving
  // from one gap to another keeps `current` at -1.
  const stop=current>=0?current:cueBefore(lecture.cues,t);
  if(stop!==stopCue){stopCue=stop;transcriptKeys.play(nodes[stop]);}
  setText('english',current>=0?lecture.cues[current].en:'…');
  const missing=lecture.player==='youtube'?'이 구간의 한국어 번역이 없습니다.':chromeMode()?(translator?'한국어 번역 중…':'재생·자막 정보에서 자막 시작을 눌러주세요.'):'아직 번역하지 않은 구간입니다. 아래 번역 상태에서 번역을 시작하세요.';
  setText('korean',current>=0?(shownKorean(current)||missing):'…');
  if(Date.now()-resumeSaved>4000)savePosition();
  if(next!==old){if(next!==replayOnce)replayOnce=-1;studyView.startSentence();progress();if(chromeMode())void translateAhead();}
  const cue=lecture.cues[current];
  if(cue&&cue.end>cue.start&&!video.paused)studyView.followCaptions((t-cue.start)/(cue.end-cue.start));
}
async function translateAhead(section){
  if(working||!translator||!lecture||!chromeMode()||(!section&&!autoTranslate))return;working=true;
  const revision=providerRevision;
  let attemptedGeneration,attemptedCues,translatedGeneration;
  const isCurrent=()=>attemptedGeneration===generation&&attemptedCues===lecture?.cues&&revision===providerRevision;
  try{while(translator&&lecture&&chromeMode()){
    const activeGeneration=generation,cues=lecture.cues,focus=Math.max(0,cueAt(cues,video.currentTime));let index=-1;
    if(section){
      if(section.generation!==generation||section.cues!==cues||section.revision!==providerRevision||chromeTranslations[section.index])break;
      index=section.index;
    }else{
      for(let k=focus;k<cues.length;k++)if(!chromeTranslations[k]){index=k;break;}
      if(index<0)for(let k=0;k<focus;k++)if(!chromeTranslations[k]){index=k;break;}
    }
    if(index<0)break;
    attemptedGeneration=activeGeneration;attemptedCues=cues;chromePhase='running';translationError='';progress();
    const result=await translator.translate(cues[index].en);if(activeGeneration!==generation||cues!==lecture?.cues)continue;
    translatedGeneration=activeGeneration;
    chromeTranslations[index]=result;if(chromeMode()){nodes[index].querySelector('.ko').textContent=shownKorean(index);if(index===current)$('korean').textContent=shownKorean(index);}
    if(section)break;
    if(Date.now()-savedAt>2000)save();progress();await new Promise(resolve=>setTimeout(resolve,15));
  }
  if(isCurrent()&&translatedGeneration===generation)chromePhase='completed';
  }catch(error){if(isCurrent()){chromePhase='error';translationError=`Chrome 번역이 멈췄습니다: ${error.message}`;}}
  finally{working=false;save();progress();}
}
const chromeLanguages={sourceLanguage:'en',targetLanguage:'ko'};
async function checkChromeAvailability(){
  if(translator)return;
  let availability;
  try{availability=typeof self.Translator?.create!=='function'?'unavailable':
    typeof self.Translator.availability==='function'?await self.Translator.availability(chromeLanguages):'unknown';}
  catch{availability='unknown';}
  if(!translator)chromeAvailability=availability;
  progress();
}
function ensureTranslator(){
  if(translator)return Promise.resolve(translator);
  if(!translatorPromise){
    if(typeof self.Translator?.create!=='function')throw new Error('이 Chrome에서 기기 내 번역을 사용할 수 없습니다.');
    $('status').textContent='한국어 번역 모델 준비 중…';
    translatorPromise=Translator.create({...chromeLanguages,monitor(m){m.addEventListener('downloadprogress',e=>$('status').textContent=`한국어 모델 다운로드 ${Math.round(e.loaded*100)}%`);}})
      .then(value=>{chromeAvailability='available';return translator=value;}).finally(()=>{translatorPromise=null;progress();});
    renderCaptionStatus(Object.keys(chromeTranslations).length);
  }
  return translatorPromise;
}
$('start').onclick=async()=>{
  $('start').disabled=true;translationError='';
  try{
    if(chromeMode()){
      await ensureTranslator();autoTranslate=true;void translateAhead();
    }
    positionState.allowWrite(lecture?.number);await video.play();$('start').textContent='한영 자막 재생';
  }catch(error){$('status').textContent=error.message;}finally{$('start').disabled=false;}
};
function renderAI(){
  const active=session?.accounts?.find(a=>a.id===session.activeId),running=job?.status==='running';
  $('aiControls').hidden=chromeMode();$('account').disabled=running||accountBusy;$('connect').disabled=running||accountBusy;
  $('signout').hidden=!active?.connected;$('signout').disabled=accountBusy;$('refreshModels').disabled=!active?.planEnabled||running||accountBusy;
  $('model').disabled=!active?.planEnabled||running||accountBusy;
  $('sample').disabled=$('translateAll').disabled=!active?.planEnabled||!$('model').value||running||accountBusy||!lecture?.cues.length;
  $('stopJob').hidden=!running;$('aiProgress').hidden=!job;
  if(job){$('aiProgress').max=Math.max(1,job.total);$('aiProgress').value=job.done;}
  const connectionMessage=connectError||session?.authMessage||'';
  $('aiStatus').textContent=aiNotice||(job?`${job.title||job.number} · ${job.message}${job.error?.code?' ('+job.error.code+')':''}`:connectionMessage);
  const accountMessage=accountStatusText(active,session,connectError);
  if($('accountStatus').textContent!==accountMessage)$('accountStatus').textContent=accountMessage;
  learningUI.chat.setConnectionNotice(connectError||(session?.authConnectFailed?connectionMessage:''));
  $('chromeHelp').hidden=!chromeMode();progress();
}
async function refreshModels(){
  aiNotice='';$('model').replaceChildren(new Option('모델 목록을 불러오는 중…',''));renderAI();
  try{const {models}=await api('/api/models');const selected=localStorage.getItem('mit6100-ai-model');$('model').replaceChildren(...models.map(m=>new Option(m.name,m.id)));if(models.some(m=>m.id===selected))$('model').value=selected;if(!models.length)throw new Error('이 계정에서 사용할 수 있는 모델이 없습니다.');}
  catch(error){$('model').replaceChildren(new Option('모델을 불러오지 못했습니다.',''));aiNotice=error.message;}
  renderAI();
}
async function refreshSession(){
  const incoming=await api('/api/session');session=incoming;job=incoming.job;
  const choice=$('account').value,previousOptions=Array.from($('account').options).map(o=>o.value).join(',');
  const ids=incoming.accounts.map(a=>a.id).join(',');
  if(previousOptions!==','+ids){$('account').replaceChildren(new Option('새 계정 연결',''),...incoming.accounts.map(a=>new Option(`${a.label} · ${a.shortId}`,a.id)));}
  if(incoming.accounts.some(a=>a.id===choice))$('account').value=choice;else $('account').value=incoming.activeId||'';
  const active=incoming.accounts.find(a=>a.id===incoming.activeId),key=`${incoming.activeId}/${active?.connected}/${active?.planEnabled}`;
  if(key!==modelKey){modelKey=key;$('account').value=incoming.activeId||'';if(active?.planEnabled)await refreshModels();else $('model').replaceChildren(new Option('로그인 후 선택',''));}
  welcome.update(active);
  const version=job?`${job.id}/${job.done}/${job.status}`:'';
  if(version!==lastJobVersion){lastJobVersion=version;if(lecture)await loadAICache();}renderAI();
}
$('provider').value=localStorage.getItem('mit6100-provider')==='chrome'?'chrome':'chatgpt';
if(chromeMode())void checkChromeAvailability();
$('provider').onchange=()=>{providerRevision++;translationError=chromePhase='';localStorage.setItem('mit6100-provider',$('provider').value);paintTranslations();renderAI();if(chromeMode())void checkChromeAvailability();void translateAhead();};
$('connect').onclick=async()=>{
  connectError='';accountBusy=true;renderAI();
  try{const {path}=await api('/api/auth/start',{accountId:$('account').value||null});location.assign(path);}
  catch(error){connectError=error.message;accountBusy=false;renderAI();}
};
$('account').onchange=async()=>{
  if(!$('account').value){$('accountStatus').textContent='「ChatGPT로 로그인」을 눌러 새 계정을 연결하세요.';return;}
  accountBusy=true;renderAI();try{await api('/api/auth/select',{accountId:$('account').value});connectError='';await refreshSession();}catch(e){aiNotice=e.message;}finally{accountBusy=false;renderAI();}
};
$('signout').onclick=async()=>{
  accountBusy=true;renderAI();try{const result=await api('/api/auth/signout',{});await refreshSession();aiNotice=result.revoked?'ChatGPT 연결을 해제했습니다. 저장한 번역은 계속 볼 수 있습니다.':'PC의 로그인 정보는 지웠습니다. 서버 측 해제는 확인하지 못했으므로 ChatGPT 설정에서 앱 연결을 해제하세요.';}catch(e){aiNotice=e.message;}finally{accountBusy=false;renderAI();}
};
const welcome=setupWelcome({dialog:$('welcome'),confirm:$('ackWelcome'),error:$('welcomeError'),acknowledge:()=>api('/api/auth/ack',{})});
$('refreshModels').onclick=refreshModels;$('model').onchange=()=>{localStorage.setItem('mit6100-ai-model',$('model').value);renderAI();};
async function startJob(scope,start=video.currentTime){
  const version=generation;
  accountBusy=true;aiNotice='';sectionError='';renderAI();try{({job}=await api('/api/translate',{lecture:lecture.number,model:$('model').value,scope,start,sentenceAligned:scope==='lecture',...(scope==='section'?{alignmentRevision:lecture.alignmentRevision||null}:{})}));renderAI();await refreshSession();}
  catch(error){aiNotice=error.message;if(scope==='section'&&version===generation)sectionError=error.message;}finally{accountBusy=false;renderAI();}
}
$('sample').onclick=()=>startJob('sample');$('translateAll').onclick=()=>startJob('lecture');
async function translateSection(){
  const cues=lecture?.cues,index=current;
  if(!cues?.[index]||translated(index))return;
  if(!chromeMode())return startJob('section',cues[index].start);
  const section={generation,cues,index,revision:providerRevision};translationError='';
  chromePhase='running';progress();
  try{await ensureTranslator();await translateAhead(section);}
  catch(error){if(section.generation===generation&&section.revision===providerRevision){chromePhase='error';translationError=error.message;progress();}}
}
const captionSettings=(()=>{
  const group=document.createElement('div'),heading=document.createElement('h3'),info=document.createElement('p');
  const panel=$('studySettingsPanel'),options=document.createElement('div');
  const details=document.createElement('div'),actions=document.createElement('div');
  const button=$('translateSection').cloneNode(true),stop=$('stopSection').cloneNode(true);
  button.id='settingsTranslateSection';stop.id='settingsStopSection';
  button.onclick=$('translateSection').onclick=translateSection;
  stop.onclick=$('stopSection').onclick=stopJob;
  heading.id='settingsCaptionHeading';heading.textContent='자막·번역';
  options.className='settings-options';details.className='settings-caption-details';actions.className='settings-caption-actions';
  group.className='settings-caption';group.hidden=true;
  group.setAttribute('role','group');group.setAttribute('aria-labelledby',heading.id);
  details.append(info,$('captionContext').querySelector('.caption-source-note').cloneNode(true));
  actions.append(button,stop);
  group.append(heading,details,actions);
  options.append(...panel.children);panel.append(options,group);
  return {group,info,button,stop,panel,opener:$('studySettings')};
})();
async function stopJob(){try{({job}=await api('/api/translate/stop',{}));await loadAICache();renderAI();}catch(e){$('aiStatus').textContent=e.message;}}
$('stopJob').onclick=stopJob;
$('lecture').onchange=()=>load($('lecture').value).catch(e=>$('status').textContent=e.message);
$('pause').onclick=()=>video.pause();
const timeline=new PlaybackTimeline({range:$('timelineSeek'),marks:$('timelineMarkers'),clock:$('playTime'),seek:seekTime,
  jump:seconds=>{video.pause();seekTime(seconds);}});
const volumeBar=$('playVolume'),speedControl=$('speed');
const pipButton=$('playPiP'),nativeVideo=$('video');
function renderPlayback(){
  const ready=lectureReady&&!video.lastError,duration=lecture?(video.duration||lecture.duration||0):0;
  const playing=!video.paused||video.playRequested,muted=video.muted,rates=video.availableRates;
  const play=$('playToggle'),mute=$('playMute'),playLabel=playing?'일시정지':'재생';
  if(play.dataset.state!==(playing?'pause':'play')){
    play.dataset.state=playing?'pause':'play';play.setAttribute('aria-label',playLabel);play.title=`${playLabel} (K)`;
  }
  if(mute.getAttribute('aria-pressed')!==String(muted)){
    mute.setAttribute('aria-pressed',String(muted));mute.title=muted?'음소거 해제':'음소거';
  }
  for(const id of ['playToggle','playMute','playVolume','speed'])if($(id).disabled!==!ready)$(id).disabled=!ready;
  for(const id of ['skipBack','skipAhead']){const off=!ready||!(duration>0);if($(id).disabled!==off)$(id).disabled=off;}
  const inPiP=document.pictureInPictureElement===nativeVideo;
  // This runs on every 200ms YouTube tick: write only changes, so the page does not mutate while nothing changed.
  const pipHidden=!lecture||lecture.player==='youtube'||!document.pictureInPictureEnabled||typeof nativeVideo.requestPictureInPicture!=='function';
  const pipDisabled=!ready||(!inPiP&&!(nativeVideo.readyState>=1&&nativeVideo.videoWidth>0));
  if(pipButton.hidden!==pipHidden)pipButton.hidden=pipHidden;
  if(pipButton.disabled!==pipDisabled)pipButton.disabled=pipDisabled;
  if(pipButton.getAttribute('aria-pressed')!==String(inPiP))pipButton.setAttribute('aria-pressed',String(inPiP));
  timeline.update({duration,seconds:lecture?video.currentTime||0:0,ready});
  if(!volumeBar.matches(':active'))volumeBar.value=String(muted?0:video.volume);
  for(const option of speedControl.options)option.disabled=!!rates.length&&!rates.includes(Number(option.value));
  if(video.playbackRate!==Number(speedControl.value)&&[...speedControl.options].some(option=>Number(option.value)===video.playbackRate)){
    speedControl.value=String(video.playbackRate);
    setText('studySettingsLabel',speedControl.selectedOptions[0].textContent);
  }
}
$('playToggle').onclick=async()=>{
  if(!video.paused||video.playRequested){video.pause();renderPlayback();return;}
  try{positionState.allowWrite(lecture?.number);await video.play();}
  catch(error){setText('status',error.message);}
};
video.addEventListener('stallchange',()=>{
  const stall=video.stall,link=$('openPlaybackYouTube'),href=stall&&youtubeStallURL(stall);
  const state=stall?(stall.visibilityState==='hidden'?'hidden-window':'stalled'):'';
  $('playbackStallText').dataset.state=state;
  $('playbackStallActions').hidden=!stall;
  link.hidden=!href;
  if(href)link.href=href;else link.removeAttribute('href');
  setText('playbackStallText',stall?(state==='hidden-window'
    ?'재생이 시작되지 않습니다. 창이 숨겨져 있습니다. 창을 표시한 뒤 다시 시도하세요.'
    :'재생이 시작되지 않습니다. 연결을 확인하거나 다시 시도하세요.'):'');
  renderPlayback();
});
$('retryPlayback').onclick=async()=>{
  const version=generation,number=lecture?.number;
  const status=$('playbackStallText');
  const restoreFocus=()=>{if(document.activeElement===status)$('playToggle').focus({preventScroll:true});};
  status.focus({preventScroll:true});
  lectureReady=false;renderPlayback();
  try{
    await video.retryStall({isCurrent:()=>version===generation,beforePlay:()=>{
      lectureReady=true;positionState.allowWrite(number);renderPlayback();restoreFocus();
    }});
  }catch(error){
    if(version===generation){lectureReady=true;setText('status',video.lastError||error.message);renderPlayback();restoreFocus();}
  }
};
const skip=delta=>seekTime(Math.max(0,Math.min(video.duration||lecture?.duration||0,video.currentTime+delta)));
$('skipBack').onclick=()=>skip(-10);
$('skipAhead').onclick=()=>skip(10);
$('playMute').onclick=()=>{video.muted=!video.muted;renderPlayback();};
volumeBar.oninput=()=>video.volume=Number(volumeBar.value);
pipButton.onclick=async()=>{
  try{
    if(document.pictureInPictureElement===nativeVideo)await document.exitPictureInPicture();
    else await nativeVideo.requestPictureInPicture();
  }catch{setText('status','이 브라우저에서 화면 속 화면을 전환하지 못했습니다.');}
};
for(const name of ['enterpictureinpicture','leavepictureinpicture'])nativeVideo.addEventListener(name,renderPlayback);
for(const name of ['timeupdate','seeked','loadedmetadata','play','pause','ended','ratechange','volumechange','error','playintent'])video.addEventListener(name,renderPlayback);
video.addEventListener('playblocked',()=>setText('status','브라우저가 재생을 차단했습니다. 영상 안의 YouTube 재생 버튼을 눌러 주세요.'));
$('speed').onchange=()=>video.playbackRate=Number($('speed').value);$('back').onclick=()=>seek(current>0?current-1:0);$('next').onclick=()=>seek(current>=0?current+1:0);
// 다시 (and R) plays the shown sentence once from its start (user decision 2026-12-22); from a pause it stops again at the
// sentence's end. The loop is the separate ⚙ toggle 이 문장 반복. In a gap the sentence is the one before it.
const shownSentence=()=>current>=0?current:Math.max(stopCue??0,0);
$('repeat').onclick=()=>{
  const sentence=shownSentence();seek(sentence);
  if(video.paused&&lecture?.cues.length){replayOnce=sentence;positionState.allowWrite(lecture.number);video.play().catch(error=>setText('status',error.message));}
};
$('sentenceLoop').onchange=()=>{repeat=$('sentenceLoop').checked;if(repeat)seek(shownSentence());};
const studyView=setupStudyView({onTranscriptOpen:()=>{follow=true;scrollToCue();},onChatOpen:focus=>learningUI.chat.open(focus),onQuizOpen:()=>showLectureQuiz(),onConceptsOpen:()=>showLectureConcepts()});
// Leaving the lecture pauses it, so 개념 지도·확인 문제·돌아보기 return to the same time; the media instance is only hidden, never rebuilt.
const shell=setupShell({onShow:(view,previous)=>{
  if(previous==='lecture'){video.pause();learningUI.clearCompletion();}
  if(view==='review')showReview();
  if(view==='map'){showMap(mapTarget||{}).catch(error=>{$('status').textContent=error.message;});mapTarget=null;}
  if(view==='quiz'){showQuiz(quizTarget||{lectureId:lecture?String(lecture.number):'',segmentId:segmentIdAt(video.currentTime)});quizTarget=null;}
  if(view==='lecture')lectureQuizChanged({keep:true});
}});
video.addEventListener('timeupdate',update);video.addEventListener('seeked',()=>{positionState.allowWrite(lecture?.number);lastTime=video.currentTime;update();void translateAhead();});
video.addEventListener('error',()=>{$('status').textContent=video.lastError||'영상을 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침하세요.';});
window.addEventListener('beforeunload',()=>{save();savePosition();});
window.addEventListener('pagehide',event=>{if(!event.persisted)video.destroy();});
// A PC without lectures (a second PC before its first restore) says so and offers the restore, instead of waiting on a lecture.
// Lecture files left without their lecture list are named as such: the restore's default choice keeps them.
const emptyText={title:$('emptyLibraryTitle').textContent,body:$('emptyLibraryText').textContent};
function showEmptyLibrary(empty,leftovers=0){
  $('emptyLibrary').hidden=!empty;
  if(!empty)return;
  $('emptyLibraryTitle').textContent=leftovers?'강의 목록 파일이 없습니다':emptyText.title;
  $('emptyLibraryText').textContent=leftovers?`이 PC에 강의·자막 파일 ${leftovers}개가 남아 있지만 강의 목록 파일이 없어 보여 줄 수 없습니다. 다른 PC의 전체 백업을 복원하면 목록이 다시 생깁니다. 기본 선택(현재 기록 유지 · 없는 항목만 추가)으로 복원하면 이 PC에 있는 파일은 그대로 둡니다.`:emptyText.body;
  $('lectureTitle').textContent=leftovers?'강의 목록 파일이 없습니다':'아직 강의가 없습니다';$('courseLabel').textContent='';$('status').textContent='';
  for(const id of ['english','korean','translationSummary'])$(id).textContent='';
}
$('emptyRestore').onclick=()=>learningUI.open('backup');
$('emptyAddLecture').onclick=()=>libraryUI.openImport('video');
async function refreshLibrary(selected){return libraryUI.refreshOpening(selected);}
function savePosition(){if(!lecture||!lectureReady||video.lastError||!Number.isFinite(video.currentTime))return;try{positionState.save(lecture.number,video.currentTime);}catch{}resumeSaved=Date.now();}
function renderLibrary(){libraryUI.render();}
const dialogOpeners=new Map();
function openDialog(id,opener=document.activeElement){dialogOpeners.set(id,opener);$(id).showModal();if(id==='importDialog')$('youtubeUrl').focus();if(id==='settingsDialog')void sourcesUI.reload();}
function closeDialog(id){if($(id).open)$(id).close();}
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openDialog(b.dataset.open,b));
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>closeDialog(b.dataset.close));
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',()=>{
  const opener=dialogOpeners.get(d.id),key=opener?.dataset.libraryFocus;
  const target=opener?.isConnected?opener:key?[...document.querySelectorAll('[data-library-focus]')].find(node=>node.dataset.libraryFocus===key):null;
  if(target?.getClientRects().length)target.focus();else $(shell.current()==='lecture'?'openLibrary':'study').focus();
}));
setupLocalASR({$,api,upload:uploadASR,lecture:()=>lecture,onSaved:async number=>{
  const version=generation;
  const incoming=await api(`/api/lectures/${encodeURIComponent(number)}`);
  if(version===generation&&String(lecture?.number)===number){
    lecture=incoming;current=-1;renderCaptionSource();renderTranscript();renderCaptionNotice();
    await loadAICache(number);renderAI();update();
  }
  await refreshLibrary($('lecture').value).catch(()=>{});
}});
$('translationToSettings').onclick=()=>{closeDialog('translationDialog');openDialog('settingsDialog',document.querySelector('[data-open="translationDialog"]'));};
const transcriptKeys=rovingTranscript($('transcript'));
function scrollToCue(){const node=nodes[current];if(node)$('transcript').scrollTop=node.offsetTop-20;}
$('followTranscript').onclick=()=>{follow=true;scrollToCue();};
for(const event of ['wheel','touchstart','pointerdown'])$('transcript').addEventListener(event,()=>{follow=false;},{passive:true});
$('transcript').addEventListener('keydown',e=>{if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown'].includes(e.key))follow=false;});
const letterKeys=$('lectureLetterKeys');
letterKeys.checked=readStored('duvi-lecture-letter-keys',true)!==false;
letterKeys.onchange=()=>{try{localStorage.setItem('duvi-lecture-letter-keys',JSON.stringify(letterKeys.checked));}catch{}};
installLectureKeys(window,{active:()=>shell.current()==='lecture'&&!document.querySelector('dialog[open]'),press:id=>$(id).click(),letterKeys:()=>letterKeys.checked});
const libraryUI=new LibraryUI({api,load,openDialog,closeDialog,closeLibrary:()=>shell.closeLibrary(),onEmpty:showEmptyLibrary,lastOpened:()=>localStorage.getItem('mit6100-lecture'),playPositions,format:fmt});
/** Screens that redraw whenever the learning state changes (the 오늘 hub); fed by LearningUI.sync after every save. */
const learningListeners=new Set();
const learningUI=new LearningUI({api,stream:streamApi,onChatCount:count=>tabLabel('stageChatTab','질문',count),player:{time:()=>video.currentTime,seek:seekTime,focusPlay:()=>$('playToggle').focus({preventScroll:true,focusVisible:true}),pause:()=>video.pause(),play:()=>void video.play(),isPlaying:()=>!video.paused,resumeTime:()=>resumeAt,duration:()=>video.duration||lecture?.duration||lecture?.cues.at(-1)?.end||0,openSettings:async()=>{await studyView.exit();openDialog('settingsDialog',$('openQuestion'));}},openPanel:name=>studyView.openPanel(name),closeLibrary:()=>shell.closeLibrary(),showView:view=>shell.show(view),getModel:()=>$('model').value,
  onTimelineMarkers:items=>timeline.setMarkers(items),
  onStateChange:(roadmap,progress)=>{
    libraryUI.setLearning({roadmap,progress,onComplete:resource=>learningUI.complete(resource),onPhase:id=>learningUI.openPhase(id)});
    for(const listener of learningListeners)listener({state:learningUI.state,roadmap});
  },
  onRestorePositions:()=>positionState.restore(lecture?.number,video.paused),
  resumeSync:{
    snapshot:()=>{savePosition();return positionState.snapshot();},
    merge:positions=>positionState.merge(positions,lecture?.number,video.paused)
  },
  cueAt:(seconds,{cited=false}={})=>{const i=lecture?.cues.length?(cited?citedCue:cueAt)(lecture.cues,seconds):-1;return i>=0?{en:lecture.cues[i].en,ko:shownKorean(i),start:lecture.cues[i].start}:null;},
  startPositions:positionState.snapshot(),playPositions,
  openLecture:({lectureId,seconds})=>openTarget({kind:'lecture',lectureId,seconds}).catch(error=>{$('status').textContent=error.message;}),
  connection:lectureId=>{const link=lectureConnection(mapData,lectureId);return link&&{...link,open:id=>void openMap(id)};},
  capture:()=>lecture?{lectureId:String(lecture.number),title:lecture.title,anchor:makeAnchor({lecture,seconds:video.currentTime,cue:lecture.cues[Math.max(current,0)],translation:translated(Math.max(current,0))||''})}:null,
  onOpen:async resource=>{const {lectureId}=resource.videoId?await api('/api/learning/v4-video',{videoId:resource.videoId}):resource;shell.show('lecture');await refreshLibrary(lectureId);if(!libraryUI.rows.some(row=>String(row.number)===String(lectureId)))throw new Error('이 강의는 아직 준비되지 않았습니다. “순서대로 강의 폴더 준비”를 먼저 눌러주세요.');$('lecture').value=lectureId;await load(lectureId);if(resource.start!==undefined)video.currentTime=resource.start;},
  onPrepare:()=>refreshLibrary($('lecture').value),
  onOpenConcept:id=>void openMap(id),
  onJump:async anchor=>{if(!anchor)throw new Error('저장한 원문 연결이 없습니다.');const target=await api(`/api/lectures/${encodeURIComponent(anchor.lectureId)}`),cache=await api(`/api/translations/${encodeURIComponent(anchor.lectureId)}`);const aligned=cache.cues&&cache.alignmentRevision?{...target,cues:cache.cues,alignmentRevision:cache.alignmentRevision}:target,result=anchorState(anchor,aligned);if(result.status!=='matched')return result;shell.show('lecture');if(String(lecture?.number)!==String(anchor.lectureId)){$('lecture').value=anchor.lectureId;await load(anchor.lectureId);}video.currentTime=anchor.seconds;update();return result;}
});
// 확인 문제 and 돌아보기 (quiz-view.mjs, review-view.mjs). Each screen is mounted once and reloaded when shown again;
// their links come back through openTarget. None of this touches the lecture stage, so playback and drafts survive.
const views=createLearningViewApi(api,{open:target=>void openTarget(target).catch(error=>{$('status').textContent=error.message;}),lectureName:id=>learningUI.lectureName(id),
  subscribe:listener=>{learningListeners.add(listener);return ()=>learningListeners.delete(listener);},
  onAttempt:result=>learningUI.applyAttempt(result),
  // On a conflict the learning state is re-read, so the recall (still in its form) can be saved again.
  review:body=>learningUI.mutate('/api/learning/review',body).catch(async error=>{if(error.status===409)await learningUI.refresh().catch(refreshError=>{$('status').textContent=refreshError.message;});throw error;}),
  resume:lastPosition,positions:()=>playPositions});
/** Where the learner stopped: the most recently stamped playback position, else the last opened lecture's position. */
function lastPosition(){
  savePosition();
  const stamped=positionState.latest(),last=localStorage.getItem('mit6100-lecture');
  const [lectureId,seconds,at]=stamped?[stamped[0],stamped[1].seconds,stamped[1].updatedAt]:last&&playPositions[last]>0?[last,playPositions[last],0]:[];
  if(!lectureId)return null;
  const duration=libraryUI.rows.find(row=>String(row.number)===lectureId)?.duration;
  return {lectureId,seconds,at,duration};
}
const mounts={quiz:null,lectureQuiz:null,review:null,map:null},sourcesUI=renderSourcesSettings($('sourcesSettings'),views);
let quizTarget=null;
function tabLabel(id,label,count){const text=count?`${label} ${count}`:label;if($(id).textContent!==text)$(id).textContent=text;}
/** 확인 문제 n on the lecture panel tab; the count is left off until the quiz list has loaded for this lecture. */
async function refreshQuizCount(lectureId){
  let sets;try{({sets}=await views.quizzes());}catch(error){$('status').textContent=error.message;return;}
  const set=sets.find(row=>String(row.lectureId)===lectureId&&!row.error);
  if(String(lecture?.number)===lectureId)tabLabel('stageQuizTab','확인 문제',set?set.items-(set.counts.retired||0):0);
}
function showLectureQuiz(){
  const lectureId=lecture?String(lecture.number):'';if(!lectureId)return;
  if(mounts.lectureQuiz?.lectureId===lectureId)void mounts.lectureQuiz.reload();
  else mounts.lectureQuiz={lectureId,...renderLectureQuizTab($('lectureQuiz'),views,{lectureId})};
}
/** A newly loaded lecture, or a return to the lecture view after solving questions: refresh the tab and its count. */
function lectureQuizChanged({keep=false}={}){
  const lectureId=lecture?String(lecture.number):'';if(!lectureId)return;
  if(!keep)tabLabel('stageQuizTab','확인 문제',0);
  tabLabel('stageConceptTab','개념',lectureConcepts(mapData,lectureId).length);
  void refreshQuizCount(lectureId);if(studyView.selectedTab()==='quiz')showLectureQuiz();if(studyView.selectedTab()==='concepts')showLectureConcepts();
}
function showQuiz({lectureId,segmentId,itemId,focus}={}){
  lectureId=String(lectureId||'');
  const select=$('quizLecture'),rows=libraryUI.rows;
  select.replaceChildren(new Option('강의를 고르세요',''),...rows.map(row=>new Option(row.title.split(' | ')[0],String(row.number))));
  select.value=rows.some(row=>String(row.number)===lectureId)?lectureId:'';
  if(!select.value){
    mounts.quiz=null;const head=document.createElement('div'),title=document.createElement('h1'),empty=document.createElement('p');
    head.className='quiz-head';title.textContent='확인 문제';head.append(title,$('quizPicker'));empty.className='quiz-muted';empty.textContent='강의를 고르면 그 강의의 10분 구간마다 확인 문제를 만들고 풀 수 있습니다.';
    const page=document.createElement('div');page.className='quiz-page';page.append(head,empty);const screen=document.createElement('section');screen.className='quiz-screen';screen.append(page);$('quizRoot').replaceChildren(screen);return;
  }
  const mounted=mounts.quiz;
  if(mounted?.lectureId===lectureId&&!itemId&&(!segmentId||mounted.view.segmentId===segmentId)){void mounted.reload({focus});return;}
  mounts.quiz={lectureId,...renderQuizScreen($('quizRoot'),views,{lectureId,segmentId,itemId,focus,lecturePicker:$('quizPicker')})};
}
$('quizLecture').onchange=()=>showQuiz({lectureId:$('quizLecture').value,segmentId:String(lecture?.number)===$('quizLecture').value?segmentIdAt(video.currentTime):undefined});
function showReview(){if(mounts.review)void mounts.review.reload();else mounts.review=renderReviewScreen($('reviewRoot'),views,{data:mapData});}
// 개념 지도 (concept-map-view.mjs): mounted again each time it is shown, with the latest learning state, quiz attempts and
// repository evidence, keeping the chosen view (그래프/표) and selection. Opening a lecture from it only switches views.
let mapTarget=null;
const currentConcepts=()=>lecture?lectureConcepts(mapData,String(lecture.number)).map(concept=>concept.id):[];
async function showMap({conceptId}={}){
  const previous=mounts.map,loading=document.createElement('p');loading.className='view-empty';loading.textContent='개념 지도를 불러오는 중…';
  if(!previous)$('mapRoot').replaceChildren(loading);
  let state,evidence;
  try{state=await views.learning();}catch(error){loading.textContent='✕ '+error.message;$('mapRoot').replaceChildren(loading);return;}
  // Without readable repositories the 커밋·테스트 column says '아직 증거 없음' rather than failing the whole map.
  try{evidence=evidenceByConcept(mapData,await views.evidence());}catch{evidence=undefined;}
  if(shell.current()!=='map')return;
  mounts.map=renderConceptMap($('mapRoot'),{data:mapData,state:{progress:state.progress,records:state.records,attempts:attemptsByConcept(mapData,state.attempts||[])},evidence,
    focusConceptIds:currentConcepts(),view:previous?.view,selected:previous?.selected,conceptId,
    onOpenRoadmapCard:id=>void learningUI.open('roadmap',id),
    onOpenLecture:resource=>void openTarget({kind:'lecture',lectureId:resource.lectureId}).catch(error=>{$('status').textContent=error.message;})});
}
async function openMap(conceptId){
  if(document.body.classList.contains('study-focused'))await studyView.exit();
  if(shell.current()==='map')await showMap({conceptId});else{mapTarget={conceptId};shell.show('map');}
}
function showLectureConcepts(){
  if(!lecture)return;
  renderLectureConcepts($('lectureConcepts'),{data:mapData,state:learningUI.state,lectureId:String(lecture.number),onOpenConcept:id=>void openMap(id)});
}
function openSources(target){openDialog('settingsDialog');void sourcesUI.reload(target);$('sourcesHeading').focus();}
/** open(target) from the quiz and review modules. Screens outside the lecture first leave fullscreen, which only holds the stage. */
async function openTarget(target){
  if(['quiz','settings','sources','repo'].includes(target?.kind)&&document.body.classList.contains('study-focused'))await studyView.exit();
  // routeTarget is false only for an unknown kind; an async handler's promise resolves to undefined when it succeeds.
  const opened=routeTarget(target,{
    lecture:async({lectureId,seconds})=>{
      shell.show('lecture');lectureId=String(lectureId);
      if(String(lecture?.number)!==lectureId){await refreshLibrary(lectureId);if($('lecture').value!==lectureId)throw new Error('이 강의를 내 강의에서 찾을 수 없습니다.');await load(lectureId);}
      if(Number.isFinite(seconds))seekTime(seconds);
    },
    // Opened from a link (the lecture tab's 풀기, 오늘's 풀기): focus goes to the question; itemId opens that question.
    quiz:({lectureId,segmentId,itemId})=>{const target={lectureId,segmentId,itemId,focus:true};if(shell.current()==='quiz')showQuiz(target);else{quizTarget=target;shell.show('quiz');}},
    records:()=>{learningUI.recordFilter='all';return learningUI.open('records');},
    review:()=>learningUI.open('review'),roadmap:({itemId})=>learningUI.open('roadmap',itemId),backup:()=>learningUI.open('backup'),
    // 쓰기 from the 오늘 hub: the question's lecture at its time, with its explanation editor open in the 질문 tab.
    explain:async({lectureId,seconds,recordId})=>{
      await openTarget({kind:'lecture',lectureId,seconds});studyView.openPanel('chat',{focus:false});
      const item=learningUI.chat.items().find(row=>row.record?.id===recordId);
      if(!item)throw new Error('이 질문을 질문 탭에서 찾지 못했습니다.');
      learningUI.chat.edit(item);
    },
    concept:({conceptId})=>openMap(conceptId),
    settings:()=>openDialog('settingsDialog'),sources:()=>openSources(),repo:target=>openSources(target),
    resource:({resource})=>learningUI.openResource(resource),
    note:()=>learningUI.question(),
  });
  if(opened===false)$('status').textContent='이 링크는 열 수 없습니다.';else await opened;
}
// The learning state loads beside the lecture, so the 오늘 block and records show while the media still loads.
void learningUI.init();
try{
  await refreshSession();const wanted=new URLSearchParams(location.search).get('lecture')||localStorage.getItem('mit6100-lecture')||'1';await refreshLibrary(wanted);if(!libraryUI.empty)await load($('lecture').value);
}catch(error){$('aiStatus').textContent=error.message;$('status').textContent=error.message;if(!lecture&&!libraryUI.empty){$('lectureTitle').textContent='강의를 불러오지 못했습니다';$('courseLabel').textContent='';}}
studyView.openPanel('chat',{focus:false});
setInterval(async()=>{if(polling||accountBusy)return;polling=true;try{await refreshSession();}catch(error){$('aiStatus').textContent=error.message;}finally{polling=false;}},3000);
