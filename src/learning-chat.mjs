import {el,button,busy,tell} from './learning-dom.mjs';
import {formatTime,HELP,apiErrorMessage} from './learning-model.mjs';
import {CHAT_AUTOPAUSE_KEY,CHAT_MODEL_KEY,CHAT_CONTEXT_KEY,chatAutoPause,chatContextChoice,textSegments,composerAction,lectureThreads,typingAnchor,questionSeconds,contextRange,lectureNoteCount,sendSettingsSummary} from './learning-chat-model.mjs';
import {lectureStream,filterStream,streamCounts,nowIndex,unanswered,todayScope,UNTITLED} from './learning-stream-model.mjs';
import {recallForm} from './recall-form.mjs';
import {renderToday} from './learning-today.mjs';
import {fieldName} from './concept-map-model.mjs';

const STARTERS=['방금 부분을 쉬운 비유로 설명해 줘','지금 코드가 한 줄씩 무슨 일을 하는지 알려 줘','이 개념을 확인할 작은 문제 하나 내 줘'];
const STATUS={stopped:'멈춤 · 받은 부분까지',interrupted:'중간에 끊김'};
const UNSENT_NOTICE='전송되지 않음 · 질문을 확인하고 다시 보내세요.';
const DRAFTS_KEY='duvi-explanation-drafts-v1',QUESTIONS_KEY='duvi-question-drafts-v1';
const dayText=value=>new Date(value).toLocaleDateString('ko-KR',{month:'long',day:'numeric'});
const QUOTE_LABEL='질문 시각의 자막 · 답의 근거 아님';
/**
 * 질문하기 · 이 강의 · 시간순: this lecture's questions, AI answers and the learner's own explanations in lecture-time
 * order, with a "지금" line, a composer that keeps the time the learner started typing, and answers streamed live.
 * Above it the 오늘 block (learning-today.mjs); a due record is recalled in place before its explanation can be seen.
 */
export class ChatPanel{
  constructor(root,{api,stream,capture,time,getState,applyThread,seek,pause,isPlaying=()=>false,play=()=>{},resumeTime=()=>null,openDetails=()=>{},openSettings,cueAt=()=>null,saveExplanation,latestExplanation,onCount=()=>{},
    saveReview,reload,loaded=()=>true,returning=()=>null,nextTask=()=>null,connection=()=>null,openLecture,lectureName=id=>`강의 ${id}`}){
    Object.assign(this,{root,api,stream,capture,time,getState,applyThread,seek,pause,isPlaying,play,resumeTime,openDetails,openSettings,cueAt,saveExplanation,latestExplanation,onCount,
      saveReview,reload,loaded,returning,nextTask,connection,openLecture,lectureName});
    this.threadId=null;this.lectureId=undefined;this.streaming=null;this.models=null;this.filter='all';this.anchor=null;
    this.nodes=new Map();this.editing=new Set();this.clock='';this.questions=new Map();
    // Per visit: lectures played (the return line and 이어 보기 leave), answers opened, recall text typed.
    this.played=new Set();this.expanded=new Set();this.recalls=new Map();this.todaySig='';
    // Unsent questions per lecture survive a reload (like explanation drafts), with their time and id.
    try{for(const [id,draft] of Object.entries(JSON.parse(localStorage.getItem(QUESTIONS_KEY)||'{}')||{}))this.questions.set(id,draft);}catch{}
    this.drafts={};
    this.build();
  }
  build(){
    const root=this.root;root.classList.add('learning-chat');
    const head=el('div','chat-head');
    this.filters=el('div','chat-filters');this.filters.setAttribute('role','group');this.filters.setAttribute('aria-label','흐름 보기');
    this.allButton=button('전체',()=>this.setFilter('all'));this.openButton=button('열린 질문',()=>this.setFilter('open'));
    // 대본 is the panel's own tab, so the stream filters are only 전체 and 열린 질문.
    this.filters.append(this.allButton,this.openButton);
    head.append(el('h3','chat-title','이 강의 · 시간순'),this.filters);
    this.today=el('section','chat-today');this.today.setAttribute('aria-label','오늘');
    this.link=el('div','chat-connection');this.link.hidden=true;
    // ⋯ 보낼 설정: the model, auto pause, 새 대화 and the 보낼 자료 checks sit behind one disclosure whose summary line
    // always states what the next question will carry.
    this.settings=el('details','chat-settings');const settingsSummary=el('summary');
    // The summary is the send line: what the next question carries, from the same checks the request reads, and 바꾸기.
    this.settingsState=el('span','chat-settings-state');const sendLine=el('span','chat-send-line');sendLine.append('보낼 자료: ',this.settingsState);
    settingsSummary.append(sendLine,el('span','chat-settings-title','바꾸기'));
    const options=el('div','chat-options');
    this.modelSelect=el('select');this.modelSelect.setAttribute('aria-label','답변 모델');this.modelSelect.append(new Option('모델 불러오는 중…',''));
    this.modelSelect.addEventListener('change',()=>{try{localStorage.setItem(CHAT_MODEL_KEY,this.modelSelect.value);}catch{}});
    const pause=el('label','chat-toggle');this.autoPause=el('input');this.autoPause.type='checkbox';this.autoPause.checked=chatAutoPause(localStorage);
    this.autoPause.addEventListener('change',()=>{try{localStorage.setItem(CHAT_AUTOPAUSE_KEY,this.autoPause.checked?'on':'off');}catch{}});
    pause.append(this.autoPause,document.createTextNode('보낼 때 멈추기'));this.autoPause.addEventListener('change',()=>this.renderComposer());
    this.newButton=button('새 대화',()=>{this.startNew=!this.startNew;this.threadId=this.startNew?null:this.threads()[0]?.id||null;this.notice.textContent='';this.render();this.input.focus();},'chat-new');
    this.newButton.title='다음 질문을 이전 대화와 따로 시작합니다';
    options.append(this.modelSelect,pause,this.newButton);
    this.log=el('div','chat-log');this.log.setAttribute('role','log');this.log.setAttribute('aria-label','이 강의의 질문과 답, 내 설명');this.log.tabIndex=0;
    this.log.addEventListener('scroll',()=>this.hideCite(),{passive:true});
    this.cite=el('div','cite-preview');this.cite.id='chatCitePreview';this.cite.setAttribute('role','tooltip');this.cite.hidden=true;
    this.notice=el('p','notice chat-notice');this.notice.setAttribute('role','status');
    this.connectionNotice=el('p','notice chat-connection-notice');this.connectionNotice.setAttribute('role','status');
    this.form=el('form','chat-composer');
    // "mm:ss에 질문": the time the question is tied to (the typing start once the learner types; × lets go of it).
    this.anchorChip=el('div','chat-anchor');this.anchorTime=el('strong');const anchorLabel=el('label','chat-anchor-label');anchorLabel.htmlFor='chatQuestionInput';
    anchorLabel.append(this.anchorTime,'에 질문');
    this.detach=button('×',()=>{this.anchor='detached';this.renderComposer();this.input.focus();},'chat-anchor-detach');this.detach.setAttribute('aria-label','질문 시각 떼기 · 보낼 때의 재생 시점으로 보냄');this.detach.title='시각 떼기';
    const recordNote=el('span','chat-anchor-note','보내면 이 시각 기록으로 저장');recordNote.title='보내면 이 시각의 질문 기록으로 자동 저장됩니다. AI 답은 제안이며 내 ChatGPT 연결로 받습니다.';
    this.anchorChip.append(anchorLabel,this.detach,recordNote);
    this.input=el('textarea');this.input.id='chatQuestionInput';this.input.rows=2;this.input.maxLength=4000;this.input.placeholder='막힌 점을 바로 물어보세요';this.input.setAttribute('aria-label','질문 입력 (Enter 보내기, Shift+Enter 줄바꿈)');
    this.sendButton=button('보내기',null,'primary');this.sendButton.type='submit';
    this.stopButton=button('멈추기',()=>void this.stop(),'chat-stop');this.stopButton.hidden=true;
    this.form.append(this.anchorChip,this.input,this.sendButton,this.stopButton);
    this.input.addEventListener('keydown',event=>{if(composerAction(event)==='send'){event.preventDefault();void this.send();}});
    // An edited question is a new question; only an unchanged one sent again keeps its id (and so its record).
    this.input.addEventListener('input',()=>{this.fit();this.questionId=null;this.unsent=false;if(this.notice.textContent===UNSENT_NOTICE)this.notice.textContent='';this.anchor=typingAnchor(this.anchor,this.input.value,this.time());this.renderComposer();this.saveQuestions();});
    this.form.addEventListener('submit',event=>{event.preventDefault();void this.send();});
    const sendContext=el('div','chat-send-context');sendContext.setAttribute('role','group');sendContext.setAttribute('aria-label','보낼 자료');
    const choice=chatContextChoice(localStorage),check=(name,checked)=>{const label=el('label'),input=el('input'),text=el('span');input.type='checkbox';input.checked=checked;input.addEventListener('change',()=>this.saveContextChoice());label.append(input,text);this[name]={input,text};return label;};
    sendContext.append(el('span','chat-send-title','보낼 자료'),check('sendTranscript',choice.transcript),check('sendNotes',choice.notes));
    this.settings.append(settingsSummary,options,sendContext,el('p','muted chat-keys','Enter 보내기 · Shift+Enter 줄바꿈 · AI 답은 내 ChatGPT 연결로 받습니다.'));
    root.append(this.today,head,this.log,this.cite,this.link,this.connectionNotice,this.notice,this.form,this.settings);
  }
  setConnectionNotice(message){
    if(this.connectionMessage===message)return;
    this.connectionMessage=message;
    this.connectionNotice.replaceChildren(...(message?[message,' ',button('연결 설정 열기',()=>this.openSettings())]:[]));
  }
  fit(){this.input.style.height='auto';this.input.style.height=`${Math.min(this.input.scrollHeight+2,160)}px`;}
  saveContextChoice(){try{localStorage.setItem(CHAT_CONTEXT_KEY,JSON.stringify({transcript:this.sendTranscript.input.checked,notes:this.sendNotes.input.checked}));}catch{}this.renderComposer();}
  open(focus=true){this.sync();this.position(true);void this.loadModels();if(focus)this.input.focus({preventScroll:true});}
  /**
   * Shows the first due recall card whole, so its interval choice and 회상 저장 are in view without scrolling the panel;
   * otherwise centres the 지금 line. Done when the panel opens and once per lecture when its records arrive.
   */
  position(force=false){
    if(!force&&(this.positioned===this.lectureId||!this.loaded()||!this.log.getClientRects?.().length))return;
    this.positioned=this.lectureId;
    const due=this.items().find(item=>item.due),group=due&&this.nodes.get(due.key)?.node,card=due&&this.nodes.get(`${due.key}:mine`)?.node;
    if(!group||!card){this.reveal(this.nodes.get('now')?.node,'center');return;}
    // From the question to the card's last control; when that is taller than the log, the controls win over the question.
    const form=card.querySelector('form')||card,box=this.log.getBoundingClientRect(),top=group.getBoundingClientRect().top,bottom=form.getBoundingClientRect().bottom;
    this.log.scrollTop+=bottom-top<=box.height?top-box.top-Math.max(0,box.height-(bottom-top))/2:bottom-box.bottom;
  }
  /** 복습 n개 먼저: the first due card here (shown and focused), else the first due item of another lecture, opened at its time. */
  async reviewFirst(){
    if(!this.items().some(item=>item.due)){const other=todayScope(this.getState(),this.lectureId).others.find(item=>item.due);if(!other)return;await this.openLecture(other);}
    const due=this.items().find(item=>item.due);if(!due)return;
    if(this.filter!=='all'&&!due.open)this.setFilter('all');
    this.position(true);this.nodes.get(`${due.key}:mine`)?.node.querySelector('textarea')?.focus({preventScroll:true});
  }
  renderToday(){
    const lectureId=this.lectureId,returning=this.returning(),next=this.nextTask(),scope=lectureId===undefined?{here:{due:0,open:0},other:{due:0,open:0},others:[]}:todayScope(this.getState(),lectureId);
    const view={returning:returning&&{...returning,here:String(returning.lectureId)===String(lectureId)},scope,next:next?.label??null,resume:lectureId===undefined?null:this.resumeTime(),played:this.played.has(String(lectureId))};
    const sig=JSON.stringify(view);if(sig===this.todaySig)return;this.todaySig=sig;
    // Redrawing replaces the block's buttons (이어 보기 leaves once the lecture plays): keep focus on the same control, else the stream.
    const held=this.today.contains(document.activeElement)?document.activeElement.textContent:null;
    renderToday(this.today,{...view,next:next?.action()??null},{lectureName:this.lectureName,openItem:item=>void this.openLecture(item),
      resume:()=>{this.seek(view.resume);this.play();},reviewFirst:()=>void this.reviewFirst()});
    if(held!==null&&!this.today.contains(document.activeElement))((this.today.hidden?null:[...this.today.querySelectorAll('button')].find(node=>node.textContent===held))??this.log).focus({preventScroll:true});
  }
  /** One line from the concept map: a concept of this lecture and the next concept that names it as a prerequisite. */
  renderConnection(){
    const link=this.lectureId===undefined?null:this.connection(this.lectureId);this.link.hidden=!link;if(!link)return;
    const path=el('p','chat-connection-path');
    path.append(el('strong','',link.from.name),' → ',button(link.to.name,()=>link.open(link.to.id),'chat-link'),el('span','muted',` · ${fieldName(link.to.field)}`));
    this.link.replaceChildren(el('p','muted chat-connection-title','이 강의가 다루는 개념에서 이어지는 곳'),path);
  }
  /** A newly opened lecture, or a panel whose threads just loaded, continues the most recent conversation unless the learner chose 새 대화. */
  sync(){
    const lectureId=this.capture()?.lectureId;
    if(lectureId!==this.lectureId){
      if(this.input.value)this.questions.set(this.lectureId,{text:this.input.value,anchor:this.anchor,unsent:this.unsent,questionId:this.questionId});
      else this.questions.delete(this.lectureId);
      const draft=this.questions.get(lectureId);
      this.lectureId=lectureId;this.input.value=draft?.text||'';this.anchor=draft?.anchor??null;
      this.unsent=!!draft?.unsent;this.questionId=draft?.questionId||null;this.fit();this.startNew=false;this.threadId=null;this.editing.clear();this.hideCite();
      this.notice.textContent=this.unsent?UNSENT_NOTICE:'';this.paused=null;this.saved=null;this.renderConnection();
    }
    if(!this.thread()&&!this.startNew&&!this.streaming)this.threadId=this.threads()[0]?.id||null;
    this.render();this.position();
  }
  threads(){return lectureThreads(this.getState().chats,this.lectureId);}
  thread(){return this.threads().find(row=>row.id===this.threadId)||null;}
  setFilter(filter){this.filter=filter;this.renderLog();}
  render(){
    // 멈추기 belongs to the lecture whose answer is streaming; another lecture shows 보내기, unavailable until that answer ends.
    const busyNow=!!this.streaming,own=busyNow&&String(this.streaming.lectureId)===String(this.lectureId);
    this.newButton.disabled=busyNow;this.newButton.setAttribute('aria-pressed',String(!!this.startNew));
    this.sendButton.hidden=own;this.sendButton.disabled=busyNow&&!own;this.stopButton.hidden=!own;
    this.sendButton.title=busyNow&&!own?'다른 강의의 답을 받는 중입니다. 끝나면 보낼 수 있습니다.':'';
    this.renderLog();this.renderComposer();
  }
  /**
   * Called as the video plays: moves the 지금 line and the transcript span at most once a second. The "멈추었습니다" notice
   * of a send goes once the video plays again or is elsewhere, since it no longer describes the video; a saved recall's
   * notice goes once the video starts playing again after a pause (saving during playback keeps it).
   */
  tick(seconds){
    const playing=this.isPlaying();
    if(this.paused&&(playing||Math.abs(seconds-this.paused.seconds)>=1)){if(this.notice.textContent===this.paused.text)this.notice.textContent='';this.paused=null;}
    if(this.saved){if(!playing)this.savedPaused=true;else if(this.savedPaused)this.clearSaved();}
    if(playing&&this.lectureId!==undefined&&!this.played.has(String(this.lectureId))){this.played.add(String(this.lectureId));this.renderToday();}
    const clock=formatTime(seconds);if(clock===this.clock)return;this.clock=clock;if(this.lectureId!==undefined){this.renderLog();this.renderComposer();}
  }
  renderComposer(){
    const seconds=questionSeconds(this.anchor,this.time());
    this.detach.hidden=typeof this.anchor!=='number';this.anchorTime.textContent=formatTime(seconds);
    this.sendTranscript.text.textContent=`${contextRange(seconds)} 대본`;
    const notes=lectureNoteCount(this.getState().records,this.lectureId,this.getState().chats);
    this.sendNotes.text.textContent=`이 강의 내 노트 ${notes}`;this.sendNotes.input.disabled=!notes;
    this.settingsState.textContent=sendSettingsSummary({transcript:this.sendTranscript.input.checked,notes:this.sendNotes.input.checked&&!!notes,autoPause:this.autoPause.checked,startNew:!!this.startNew});
  }
  items(){
    const items=this.lectureId===undefined?[]:lectureStream(this.getState(),this.lectureId),live=this.streaming;
    if(live&&String(live.lectureId)===String(this.lectureId)){
      const own=(live.started||live.retry)&&items.find(item=>item.question?.id===live.messageId);
      if(own)own.live=live;
      else if(!live.started)items.push({kind:'qa',key:'live',seconds:live.seconds,question:{role:'user',text:live.question,seconds:live.seconds},answers:[],open:true,explained:false,live});
      items.sort((a,b)=>a.seconds-b.seconds);
    }
    return items;
  }
  renderLog(){
    this.renderToday();
    const items=this.items(),shown=filterStream(items,this.filter),counts=streamCounts(items);this.onCount(counts.all);
    this.allButton.textContent=`전체 ${counts.all}`;this.openButton.textContent=`열린 질문 ${counts.open}`;
    this.allButton.setAttribute('aria-pressed',String(this.filter==='all'));this.openButton.setAttribute('aria-pressed',String(this.filter==='open'));
    if(!items.length||!shown.length){
      const key=items.length?'empty-filter':'empty-lecture';this.reconcile([{key,sig:key,build:()=>this.empty(!items.length)}]);return;
    }
    const entries=[],now=nowIndex(shown,this.time()),drafts=this.readDrafts(),nowEntry={key:'now',sig:this.clock,build:()=>{const line=el('div','chat-now');line.append(el('span','',`지금 ${formatTime(this.time())}`));return line;}};
    shown.forEach((item,index)=>{
      if(index===now)entries.push(nowEntry);
      entries.push({key:item.key,sig:this.groupSig(item),build:()=>this.group(item)});
      if(item.live||!(item.kind==='record'||item.answers.length||item.record))return;
      const expanded=this.expanded.has(item.key),draft=drafts[item.key]!==undefined;
      // A due card keeps its node (and what is typed) until the record stops being due.
      const sig=this.editing.has(item.key)?'edit':item.due?JSON.stringify(['recall',item.record.id]):JSON.stringify([item.record?.explanation,item.record?.reviewDueAt,item.record?.reviews?.length,item.record?.id,unanswered(item),item.answers?.length,expanded,draft]);
      entries.push({key:`${item.key}:mine`,sig,build:()=>this.mine(item,draft)});
      if(expanded&&!this.inline(item)&&item.answers?.length)entries.push({key:`${item.key}:ai`,sig:JSON.stringify(['ai',item.answers.map(row=>[row.id,row.text,row.status,row.model]),this.models?.length]),build:()=>this.aiAnswers(item)});
    });
    if(now>=shown.length)entries.push(nowEntry);
    this.reconcile(entries);
  }
  /** Keeps unchanged nodes in place so an explanation being written is neither rebuilt nor moved when an answer streams in. */
  reconcile(entries){
    const keys=new Set(entries.map(entry=>entry.key)),next=new Map();
    for(const [key,{node}] of this.nodes)if(!keys.has(key))node.remove();
    let ref=this.log.firstChild;
    for(const entry of entries){
      let current=this.nodes.get(entry.key);
      if(!current||current.sig!==entry.sig){
        const node=entry.build();
        if(current){if(current.node===ref)ref=ref.nextSibling;current.node.remove();}
        current={node,sig:entry.sig};
      }
      next.set(entry.key,current);
      if(current.node===ref)ref=ref.nextSibling;else this.log.insertBefore(current.node,ref);
    }
    this.nodes=next;
  }
  empty(none){
    const empty=el('div','chat-empty');
    if(!none){empty.append(el('p','','열린 질문이 없습니다. 남긴 질문마다 내 설명을 적었습니다.'));return empty;}
    empty.append(el('p','','영상을 보다 막히면 바로 물어보세요. 지금 장면의 대본과 내 기록을 함께 보내 답을 받습니다. 답은 AI 제안이니 원문과 함께 확인하세요.'));
    const starters=el('div','chat-starters');for(const text of STARTERS)starters.append(button(text,()=>void this.send(text)));empty.append(starters);return empty;
  }
  groupSig(item){
    if(item.live)return `live:${item.key}`;
    const inline=this.inline(item);
    return JSON.stringify([item.kind,item.question?.text,item.question?.seconds,item.question?.recordId,inline&&item.answers?.map(row=>[row.id,row.text,row.seconds,row.status,row.recordId,row.model]),item.record?.id,item.record?.question,item.record?.anchor?.sourceText,item.explained,item.open,item.due,item.pairingWarning,inline&&this.models?.length]);
  }
  /** Answers read in place until the learner explains (then they fold under 내 설명) or the record is due (recall comes first). */
  inline(item){return !!item.live||(!item.explained&&!item.due);}
  state(item){return item.due?['due','오늘 복습']:item.explained?['done','내 설명 있음']:item.open?['','열린 질문']:['','질문만 저장 · 복습 기록 있음'];}
  group(item){
    const node=el('div','chat-group'),meta=el('div','chat-meta'),[kind,label]=this.state(item);
    meta.append(this.chip(item.seconds,`${item.kind==='record'?'기록한':'질문한'} 시점 ${formatTime(item.seconds)}로 이동`));
    if(!item.live)meta.append(el('span',`chat-state ${kind}`.trim(),label));
    if(item.question?.recordId&&this.getState().records.some(row=>row.id===item.question.recordId))meta.append(el('span','chat-recorded','자동 기록됨'));
    node.append(meta);
    if(item.pairingWarning)node.append(el('p','notice chat-pairing-notice','이 질문과 답의 짝이 맞지 않을 수 있습니다. 원래 대화를 확인하세요.'));
    if(item.kind==='record')node.append(el('p','chat-record-question',this.untitled(item)?UNTITLED:item.record.question||item.record.title));
    else{const question=el('article','chat-message chat-user'),text=el('div','chat-text');this.fill(text,item.question.text);question.append(text);node.append(question);}
    // A due record shows its quote under the recall card, so the card's controls stay close to the question. A record saved
    // without a question keeps it here: the caption at its time is what the learner recalls from.
    const quote=(!item.due||this.untitled(item))&&this.quote(item);if(quote)node.append(quote);
    if(this.inline(item))for(const answer of item.answers)node.append(this.message(answer));
    if(item.live){const live=item.live;node.append(this.message({role:'assistant',text:live.text,seconds:live.seconds,model:live.model},true));}
    return node;
  }
  /** A record written without a question (현재 시점 기록 남기기): no question names it and no answer belongs to it. */
  untitled(item){return item.kind==='record'&&!item.record.question?.trim()&&!item.record.title?.trim();}
  /** The English and Korean caption at the question's time (its record keeps the snapshot), labelled as not the answer's evidence. */
  quote(item){
    const anchor=item.record?.anchor,cue=anchor?.sourceText?{en:anchor.sourceText,ko:anchor.translation}:this.cueAt(item.seconds);
    if(!cue?.en)return null;
    // Each line shows two rows at most; the whole sentence is in its title.
    const node=el('div','chat-quote'),en=el('p','chat-quote-en',cue.en);en.lang='en';en.title=cue.en;
    node.append(el('p','chat-quote-label',this.untitled(item)?'기록한 시각의 자막':QUOTE_LABEL),en);if(cue.ko){const ko=el('p','chat-quote-ko',cue.ko);ko.title=cue.ko;node.append(ko);}
    return node;
  }
  aiAnswers(item){const node=el('div','chat-ai');for(const answer of item.answers)node.append(this.message(answer));return node;}
  modelName(id){return [...this.modelSelect.options].find(option=>option.value===id)?.textContent||id;}
  message(message,streaming=false){
    const node=el('article','chat-message chat-assistant'),meta=el('div','chat-meta');
    meta.append(this.chip(message.seconds,`질문한 시점 ${formatTime(message.seconds)}로 이동`),el('strong','','AI 제안'));
    if(message.model)meta.append(el('span','',this.modelName(message.model)));
    if(STATUS[message.status])meta.append(el('span','chat-status-tag',STATUS[message.status]));
    const text=el('div','chat-text');this.fill(text,message.text,true);
    if(streaming){if(!message.text)text.textContent='답변을 준비하는 중…';this.streamText=text;node.setAttribute('aria-busy','true');}
    node.append(meta,text);
    if(!streaming){
      const actions=el('div','chat-actions');
      const copy=button('복사',()=>this.copy(message.text),'chat-link');copy.setAttribute('aria-label','답변 복사');actions.append(copy);
      node.append(actions);
    }
    return node;
  }
  /**
   * 내 설명: written right under its question and answer, saved as the learner's own explanation apart from the AI answer.
   * 자세히 opens the full record (evidence, history, Markdown, tutor); 다시 묻기 resends a question that has no complete answer.
   */
  mine(item,hasDraft=false){
    const node=el('div','chat-mine'),record=item.record,at=formatTime(item.seconds);
    if(item.due&&!this.editing.has(item.key))return this.recall(item);
    if(!this.editing.has(item.key)){
      const links=el('div','chat-mine-links');
      if(hasDraft)links.append(el('span','chat-draft','초안 있음'));
      if(!item.explained){const write=button('내 설명 쓰기',()=>this.edit(item),'chat-link');write.setAttribute('aria-label',`내 설명 쓰기 · ${at} 질문`);links.append(write);}
      else{
        const text=el('p','chat-mine-text');text.append(el('strong','chat-mine-tag','내 설명'),' ',record.explanation);node.append(text);
        const reviews=record.reviews?.length||0,schedule=[reviews&&`복습 ${reviews}회`,record.reviewDueAt&&`다음 ${dayText(record.reviewDueAt)}`].filter(Boolean).join(' · ');
        if(schedule)links.append(el('span','chat-mine-schedule',schedule));
        const fix=button('고치기',()=>this.edit(item),'chat-link');fix.setAttribute('aria-label',`내 설명 고치기 · ${at} 질문`);links.append(fix);
      }
      if(!this.inline(item)&&item.answers?.length){
        const open=this.expanded.has(item.key),toggle=button(open?'AI 제안 접기':'AI 제안 보기',()=>{if(open)this.expanded.delete(item.key);else this.expanded.add(item.key);this.renderLog();this.focusMine(item.key,open?'AI 제안 보기':'AI 제안 접기');},'chat-link');
        toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',`${open?'AI 제안 접기':'AI 제안 보기'} · ${at} 질문`);links.append(toggle);
      }
      if(record){const details=button('자세히',()=>this.openDetails(record),'chat-link');details.setAttribute('aria-label',`자세히 · ${at} 질문 기록 (근거·이력·Markdown)`);links.append(details);}
      if(record?.history?.some(entry=>{const previous=(entry.record||entry).explanation;return previous&&previous!==record.explanation;}))links.append(button('이전 설명 복원…',()=>this.openDetails(record,true),'chat-link'));
      if(unanswered(item)){const retry=button('다시 묻기',()=>void this.send(item.question.text,{id:item.question.id,threadId:item.threadId,seconds:item.seconds}),'chat-link');retry.setAttribute('aria-label',`다시 묻기 · ${at} 질문`);links.append(retry);}
      node.append(links);return node;
    }
    const form=el('form','chat-mine-edit'),id=`mine-${item.key.replace(/[^A-Za-z0-9_-]/g,'-')}`,label=el('label','chat-mine-label');
    label.htmlFor=id;label.append('내 설명 ',el('span','muted','AI 답과 따로 저장돼요'));
    const draft=this.readDrafts()[item.key],text=el('textarea');text.id=id;text.rows=3;text.maxLength=12000;text.value=(typeof draft==='string'?draft:draft?.text)??record?.explanation??'';text.placeholder='내 말로 한두 문장';
    let base=record,revision=draft===undefined||typeof draft==='string'?record?.revision:draft.revision;
    // A first explanation starts with no help level chosen: only the learner knows how much of the AI answer they used
    // (H8). Fixing an explanation keeps its stored level.
    const help=el('select'),unchosen=new Option('도움 정도 고르기','');unchosen.disabled=true;help.setAttribute('aria-label','이 설명의 AI 도움 정도');
    help.append(unchosen);for(const [value,name] of Object.entries(HELP))help.append(new Option(name,value));help.value=draft?.help||(record?.explanation?record.help:'');
    // This is the draft the form currently represents, whether restored or typed here.
    let expected=JSON.stringify(draft);
    const draftNotice=el('p','notice chat-mine-notice');draftNotice.setAttribute('role','status');
    const stash=()=>{
      const next={text:text.value,help:help.value,revision:revision??1};
      if(this.saveDraft(item.key,next,expected)){
        expected=JSON.stringify(next);draftNotice.textContent='';
      }else if(!draftNotice.textContent){
        draftNotice.textContent='다른 창에서 초안이 바뀌어 이 입력은 임시 저장되지 않았습니다. 새로고침하거나 닫기 전에 저장하거나 복사하세요.';
      }
    };
    text.addEventListener('input',stash);help.addEventListener('change',stash);
    const notice=el('p','notice chat-mine-notice');notice.setAttribute('role','status');notice.id=`${id}-notice`;help.setAttribute('aria-describedby',notice.id);
    const row=el('div','chat-mine-row'),save=button('저장',null,'primary');save.type='submit';
    row.append(help,el('span','muted',record?.reviewDueAt?`복습 ${dayText(record.reviewDueAt)}`:'저장하면 내일 복습에 나와요'),button('닫기',()=>{this.editing.delete(item.key);this.renderLog();this.focusMine(item.key);}),save);
    form.append(label,text,row,notice,draftNotice);
    form.addEventListener('submit',event=>{event.preventDefault();if(!text.value.trim()){notice.textContent='한 문장이라도 내 말로 적어 주세요.';return;}
      if(!help.value){notice.textContent='이 설명에 AI 답을 얼마나 참고했는지 먼저 골라 주세요.';this.reveal(notice);help.focus({preventScroll:true});return;}
      void busy(save,async()=>{text.readOnly=true;help.disabled=true;try{await this.saveExplanation({...item,record:base},text.value,help.value,revision);if(expected!==undefined)this.saveDraft(item.key,undefined,expected);this.editing.delete(item.key);this.render();this.focusMine(item.key);tell(this.notice,'내 설명을 저장했습니다. AI 답과 따로 보관하고 복습에 나옵니다.',{done:true});}
        catch(error){notice.textContent=apiErrorMessage(error);
          if(error.status===409){const compare=button('최신 저장본 확인',async()=>{try{
            const latest=await this.latestExplanation(item.key);if(!latest)throw new Error('기록을 찾을 수 없습니다. 초안은 유지했습니다.');
            notice.replaceChildren(document.createTextNode(`최신 설명: ${latest.explanation||'(아직 없음)'} `),button('비교했어요 · 이 초안으로 저장 준비',()=>{base=latest;revision=latest.revision;stash();notice.textContent='초안을 확인한 뒤 저장하세요.';}));
          }catch(err){notice.textContent=err.message;}});notice.append(' ',compare);}
        }finally{text.readOnly=false;help.disabled=false;}});});
    node.append(form);return node;
  }
  /** The inline recall card of a due record: recall first, its explanation only on request, saved through the review route. */
  recall(item){
    const node=el('div','chat-mine chat-recall'),id=item.record.id;
    node.append(recallForm(item.record,{draft:this.recalls.get(id)||'',onDraft:text=>{this.recalls.set(id,text);this.clearSaved();},onReload:()=>this.reload(),
      onReview:async body=>{
        const state=await this.saveReview(body);this.recalls.delete(id);
        const record=state.records.find(row=>row.id===id);
        tell(this.notice,`회상을 저장했습니다${record?.reviewDueAt?` · 다음 복습 ${dayText(record.reviewDueAt)}`:''}.`,{done:true});this.saved=this.notice.textContent;this.savedPaused=!this.isPlaying();this.focusMine(item.key);
      }}));
    const quote=!this.untitled(item)&&this.quote(item);if(quote)node.append(quote);
    return node;
  }
  /** A saved recall's notice stays only until the learner moves on: another recall typed, playback, or another lecture. */
  clearSaved(){if(this.saved&&this.notice.textContent===this.saved)this.notice.textContent='';this.saved=null;}
  edit(item){this.editing.add(item.key);this.renderLog();const text=this.nodes.get(`${item.key}:mine`)?.node.querySelector('textarea');if(text){this.reveal(text.closest('.chat-mine'),'nearest');text.focus({preventScroll:true});}}
  /** Focus after a re-render: the control with `label` when given (a toggle), else the first one under the question. */
  focusMine(key,label){const buttons=[...(this.nodes.get(`${key}:mine`)?.node.querySelectorAll('button')||[])];(buttons.find(node=>node.textContent===label)||buttons[0])?.focus({preventScroll:true});}
  readDrafts(){try{return JSON.parse(localStorage.getItem(DRAFTS_KEY)||'{}')||{};}catch{return this.drafts;}}
  saveDraft(key,draft,expected){
    // Don't overwrite or clear a version another window wrote after our baseline.
    const drafts=this.readDrafts();
    if(JSON.stringify(drafts[key])!==expected)return false;
    if(draft===undefined)delete drafts[key];else drafts[key]=draft;
    this.drafts=drafts;
    try{localStorage.setItem(DRAFTS_KEY,JSON.stringify(drafts));}catch{}
    return true;
  }
  /** Stores every lecture's unsent question, the open lecture's from the box. */
  saveQuestions(){
    if(this.lectureId){if(this.input.value)this.questions.set(this.lectureId,{text:this.input.value,anchor:this.anchor,unsent:this.unsent,questionId:this.questionId});else this.questions.delete(this.lectureId);}
    try{localStorage.setItem(QUESTIONS_KEY,JSON.stringify(Object.fromEntries(this.questions)));}catch{}
  }
  chip(seconds,label,target=seconds){const chip=button(formatTime(seconds),()=>this.seek(target),'chat-time');chip.setAttribute('aria-label',label);chip.title=label;return chip;}
  /**
   * Time references inside an AI answer preview that moment's English and Korean sentence on hover or focus. A reference is
   * a whole second, so it goes to the sentence the tutor was shown under that label (cueAt with cited), not the one before.
   */
  fill(node,text,cite=false){
    node.replaceChildren(...textSegments(text).map(part=>{
      if(!part.label)return document.createTextNode(part.text);
      const cue=cite?this.cueAt(part.seconds,{cited:true}):null;
      const chip=this.chip(part.seconds,`${part.label}로 이동`,Number.isFinite(cue?.start)?cue.start+0.02:part.seconds);
      if(cite){chip.removeAttribute('title');const show=()=>this.showCite(chip,part.seconds),hide=()=>this.hideCite(chip);chip.addEventListener('pointerenter',show);chip.addEventListener('focus',show);chip.addEventListener('pointerleave',hide);chip.addEventListener('blur',hide);chip.addEventListener('keydown',event=>{if(event.key==='Escape'&&!this.cite.hidden){event.stopPropagation();hide();}});}
      return chip;
    }));
  }
  showCite(chip,seconds){
    const cue=this.cueAt(seconds,{cited:true}),card=this.cite;
    const head=el('p','cite-head',`${formatTime(seconds)} · 강의 원문`),en=el('p','cite-en',cue?.en||'이 시각에는 영어 자막이 없습니다.');en.lang='en';
    card.replaceChildren(head,en,el('p','cite-ko',cue?.ko||'이 문장의 한국어 번역은 아직 없습니다.'),el('p','cite-hint','눌러서 이 장면으로 이동'));
    card.hidden=false;chip.setAttribute('aria-describedby',card.id);chip.classList.add('citing');this.citing=chip;
    const box=this.root.getBoundingClientRect(),at=chip.getBoundingClientRect(),height=card.offsetHeight;
    let top=at.bottom-box.top+6;if(top+height>this.root.clientHeight-8)top=Math.max(8,at.top-box.top-height-6);
    card.style.top=`${top}px`;
  }
  hideCite(chip=this.citing){if(!chip||chip!==this.citing)return;this.cite.hidden=true;chip.removeAttribute('aria-describedby');chip.classList.remove('citing');this.citing=null;}
  /** Scrolls only the log, never the page or the fullscreen stage. */
  reveal(node,align='nearest'){
    if(!node||!this.log.contains(node))return;
    const box=this.log.getBoundingClientRect(),at=node.getBoundingClientRect();
    if(align==='center')this.log.scrollTop+=at.top-box.top-(box.height-at.height)/2;
    else if(at.bottom>box.bottom)this.log.scrollTop+=Math.min(at.bottom-box.bottom,at.top-box.top);
    else if(at.top<box.top)this.log.scrollTop-=box.top-at.top;
  }
  writing(){const active=document.activeElement;return this.log.contains(active)&&active.matches('textarea');}
  liveNode(){const live=this.streaming;if(!live)return null;const item=this.items().find(row=>row.live===live);return item&&this.nodes.get(item.key)?.node;}
  async loadModels(){
    if(this.models)return;
    try{
      const {models}=await this.api('/api/learning/chat/models');this.models=models;
      let saved='';try{saved=localStorage.getItem(CHAT_MODEL_KEY)||localStorage.getItem('mit6100-ai-model')||'';}catch{}
      this.modelSelect.replaceChildren(...models.map(row=>new Option(row.name,row.id)));if(models.some(row=>row.id===saved))this.modelSelect.value=saved;
      if(!models.length)this.notice.textContent='이 계정에서 사용할 수 있는 모델이 없습니다.';
      this.renderLog();
    }catch(error){
      this.modelSelect.replaceChildren(new Option('ChatGPT 연결 필요',''));this.notice.textContent=error.message;
      if(error.code==='not_connected'||error.code==='plan_disabled')this.notice.append(' ',button('연결 설정 열기',()=>this.openSettings()));
      else this.notice.append(' ',button('다시 불러오기',()=>{this.notice.textContent='';void this.loadModels();}));
    }
  }
  /** retry: {id, threadId, seconds} of a stored question to ask again; the server then reuses that question and its record. */
  async send(text=this.input.value,retry=null){
    const question=text.trim(),context=this.capture();
    if(!question||this.streaming)return;
    if(!context||context.lectureId!==this.lectureId){this.notice.textContent='강의가 열리면 다시 보내 주세요.';return;}
    if(!this.modelSelect.value){this.notice.textContent='ChatGPT에 연결하고 답변 모델을 고른 뒤 질문하세요. 적은 질문은 그대로 있습니다.';await this.loadModels();return;}
    const fromBox=!retry&&text===this.input.value,seconds=retry?retry.seconds:questionSeconds(fromBox?this.anchor:null,this.time()),paused=this.autoPause.checked&&this.isPlaying();if(paused)this.pause();
    const controller=new AbortController(),withTranscript=this.sendTranscript.input.checked,withNotes=this.sendNotes.input.checked&&!this.sendNotes.input.disabled;
    // The id is kept while a question waits in the box after a failed send, so sending it again cannot record it twice.
    const questionId=retry?.id||(fromBox&&this.questionId)||crypto.randomUUID(),threadId=retry?retry.threadId:this.threadId;
    this.streaming={threadId,lectureId:context.lectureId,question,seconds,model:this.modelSelect.value,text:'',started:false,retry:!!retry,messageId:questionId,controller};
    if(fromBox){this.input.value='';this.anchor=null;this.unsent=false;this.questionId=null;this.saveQuestions();}this.fit();
    this.paused=paused?{seconds:this.time(),text:`영상을 ${formatTime(this.time())}에서 멈췄습니다. 답을 읽고 다시 재생하세요.`}:null;
    this.notice.textContent=this.paused?.text||'';this.render();this.reveal(this.liveNode());
    try{await this.stream('/api/learning/chat',{threadId,questionId,lectureId:context.lectureId,seconds,text:question,model:this.modelSelect.value,transcript:withTranscript,notes:withNotes},{signal:controller.signal,onEvent:(event,data)=>this.onEvent(event,data)});}
    catch(error){
      const started=this.streaming?.started;
      const here=context.lectureId===this.lectureId;
      if(here)this.notice.textContent=controller.signal.aborted?'답변을 멈췄습니다.':error.message;
      // A question the server never stored goes back into the box, still tied to the time it was asked at.
      if(!started&&!retry){
        if(here&&!this.input.value){this.input.value=question;this.anchor=fromBox?seconds:null;this.unsent=true;this.questionId=questionId;this.fit();}
        if(!here&&!this.questions.has(context.lectureId))this.questions.set(context.lectureId,{text:question,anchor:fromBox?seconds:null,unsent:true,questionId});
        this.saveQuestions();
      }
      if(here&&(error.code==='not_connected'||error.code==='plan_disabled'))this.notice.append(' ',button('연결 설정 열기',()=>this.openSettings()));
    }finally{this.streaming=null;this.render();}
  }
  onEvent(event,data){
    const live=this.streaming;if(!live)return;
    if(event==='start'){
      this.applyThread(data.thread,data.revision,data.record);live.started=true;live.threadId=data.thread.id;live.messageId=data.questionId;
      if(this.lectureId===data.thread.lectureId){this.threadId=data.thread.id;this.startNew=false;}this.render();if(!this.writing())this.reveal(this.liveNode());
    }
    if(event==='delta'){
      live.text+=data.text;if(!this.streamText?.isConnected)return;
      // Follow the answer only while its end is in view and the learner is not writing an explanation.
      const node=this.liveNode(),box=this.log.getBoundingClientRect(),follow=node&&!this.writing()&&node.getBoundingClientRect().bottom<=box.bottom+80;
      this.fill(this.streamText,live.text,true);if(follow)this.reveal(node);
    }
    if(event==='done'){this.applyThread(data.thread,data.revision,data.record);if(live.lectureId===this.lectureId&&data.status==='stopped')this.notice.textContent='답변을 멈췄습니다. 받은 부분까지 저장했습니다.';}
    if(event==='error'){if(data.thread)this.applyThread(data.thread,data.revision,data.record);if(live.lectureId===this.lectureId)this.notice.textContent=data.message;}
  }
  async stop(){
    const live=this.streaming;if(!live)return;
    if(!live.started){live.controller.abort();return;}
    try{await this.api('/api/learning/chat/stop',{threadId:live.threadId});}catch(error){this.notice.textContent=error.message;live.controller.abort();}
  }

  async copy(text){try{await navigator.clipboard.writeText(text);this.notice.textContent='답변을 복사했습니다.';}catch{this.notice.textContent='복사하지 못했습니다. 답변을 드래그해 직접 복사하세요.';}}
}
