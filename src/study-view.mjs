/**
 * Tab reveals the fullscreen controls from anywhere, the transcript and note fields included. No other key does: arrows
 * scroll an overflowing caption row and move in the transcript, and letters are lecture keys. A pointer reveals them
 * except while typing or pointing in the notes panel, or resting on the handle (it would vanish under the pointer).
 */
export function revealsControls(event){
  if(event.type==='keydown')return event.key==='Tab';
  return !event.target?.closest?.('input:not([type=checkbox]):not([type=radio]):not([type=range]),textarea,[contenteditable=true],.transcript-panel,#showStudyControls');
}
/** Keyboard focus in the toolbar holds fullscreen controls open; focus a mouse click leaves on a toolbar button (대본, 질문하기) does not. */
export function holdsControls(active){return !!active&&(active.matches(':focus-visible')||!active.matches('button'));}
/** Hiding the toolbar would drop the focus a click left on its button, and that focusout reveals the toolbar again; move focus to the stage first. */
export function hideControls(stage,toolbar,handle){
  if(toolbar.contains(document.activeElement))stage.focus({preventScroll:true});
  stage.classList.add('controls-hidden');handle.setAttribute('aria-expanded','false');
}
/**
 * The first line a capped caption row shows while its sentence plays: the line being spoken by elapsed time, with one
 * line above it when three lines fit, never scrolled past the sentence's last lines.
 */
export function captionFollowLine({lines,shown,progress}){
  const spoken=Math.min(lines-1,Math.floor(Math.max(0,progress)*lines));
  return Math.max(0,Math.min(lines-shown,spoken-Math.floor((shown-1)/2)));
}
/**
 * The lecture stage: one media instance, captions, the side panel (질문 / 개념 / 확인 문제 / 대본) and fullscreen.
 * The panel is always beside the lecture in the normal view; only fullscreen can close it.
 */
export function setupStudyView({onTranscriptOpen,onChatOpen=()=>{},onQuizOpen=()=>{},onConceptsOpen=()=>{}}){
  const $=id=>document.getElementById(id),stage=$('stage'),toolbar=$('studyToolbar');
  // pinned: the handle 「컨트롤 보이기」 keeps the controls up while the video stays paused; playback lets them hide again.
  let opener=$('fullscreen'),hideTimer,entered=false,pinned=false;
  const outside=[];
  const dock=stage.querySelector('.caption-dock');
  const captions=stage.querySelector('.captions');
  const captionRows=[...stage.querySelectorAll('.captions .caption-row')];
  // Docked captions (fullscreen dock and the normal desktop view) keep the tallest height seen in the current layout, so
  // the video does not jump between sentences. In the normal view a sentence taller than the reserved caption space
  // would scroll the page; the video yields up to 160px, then each caption scrolls within two lines.
  const desktop=matchMedia('(min-width:1101px)'),slot=stage.querySelector('.media-slot');
  const tallest=captionRows.map(()=>0);
  let fullHeight;
  let topSpace=0;
  function holdCaptions(){
    if(entered&&stage.dataset.captionPlacement==='top'){
      // "영상 위쪽 여백" never covers the video: the slot keeps the tallest caption band seen clear above it, and the
      // bottom-aligned video shrinks only when the letterbox above it is shorter than that band.
      topSpace=Math.max(topSpace,dock.offsetTop+dock.offsetHeight-slot.offsetTop);
      stage.style.setProperty('--top-caption-space',`${topSpace}px`);
      return;
    }
    if(entered?stage.dataset.captionPlacement!=='dock':!desktop.matches)return;
    function reserveSpace(){
      let spare=0;
      captionRows.forEach((row,index)=>{
        const height=row.getBoundingClientRect().height;
        tallest[index]=Math.max(tallest[index],height);
        spare+=tallest[index]-height;
      });
      dock.style.setProperty('--caption-spare',`${spare}px`);
    }
    reserveSpace();
    if(entered)return;
    const height=slot.getBoundingClientRect().height;
    if(!height)return;
    fullHeight??=height;
    const floor=fullHeight-160;
    let over=document.documentElement.scrollHeight-innerHeight;
    if(height-over<floor&&!dock.dataset.tight){
      dock.dataset.tight='true';
      tallest.fill(0);
      reserveSpace();
      over=document.documentElement.scrollHeight-innerHeight;
    }
    if(over>0)stage.style.setProperty('--media-fit',`${Math.max(floor,height-over)}px`);
  }
  function resetCaptions(){
    fullHeight=undefined;tallest.fill(0);topSpace=0;delete dock.dataset.tight;
    dock.style.removeProperty('--caption-spare');stage.style.removeProperty('--media-fit');stage.style.removeProperty('--top-caption-space');
    requestAnimationFrame(holdCaptions);
  }
  // A sentence longer than its capped row follows playback by whole lines, so the learner need not scroll a caption while
  // the video plays. As in the 대본 panel, scrolling an overflowing row by hand (wheel, touch drag, its scrollbar, scroll
  // keys) hands the rest of that sentence to the learner; a plain click or tap, or input on a row that fits, does not.
  // The next sentence, or the same one restarted, starts at the top and follows again. Space on a focused row is the
  // browser's page-scroll key there (play/pause is K), so it counts as a scroll.
  let heldByLearner=false;
  for(const row of captionRows){
    const hold=()=>{if(row.lastElementChild.offsetHeight>row.clientHeight+1)heldByLearner=true;};
    for(const event of ['wheel','touchmove'])row.addEventListener(event,hold,{passive:true});
    row.addEventListener('pointerdown',event=>{if(event.offsetX>=row.clientWidth)hold();},{passive:true});
    row.addEventListener('keydown',event=>{if(['PageUp','PageDown','Home','End','ArrowUp','ArrowDown',' '].includes(event.key))hold();});
  }
  function startSentence(){heldByLearner=false;for(const row of captionRows)row.scrollTop=0;}
  function followCaptions(progress){
    if(heldByLearner)return;
    for(const row of captionRows){
      const text=row.lastElementChild,line=parseFloat(getComputedStyle(text).lineHeight);
      // A partly visible last line does not count as shown, and the row never scrolls past its end, so a row 2.5 lines
      // tall still reaches the sentence's last line.
      const shown=Math.max(1,Math.floor(row.clientHeight/line+0.05));
      const top=Math.min(captionFollowLine({lines:Math.round(text.offsetHeight/line),shown,progress})*line,Math.max(0,text.offsetHeight-row.clientHeight));
      if(row.scrollTop!==top)row.scrollTop=top;
    }
  }
  const captionSizes=new ResizeObserver(holdCaptions);
  captionSizes.observe(captions);
  for(const row of captionRows)captionSizes.observe(row);
  captionSizes.observe($('captionContext'));
  addEventListener('resize',resetCaptions);
  function isolate(active){
    if(active){
      for(let branch=stage;branch.parentElement;branch=branch.parentElement){
        for(const sibling of branch.parentElement.children){
          if(sibling===branch)continue;
          outside.push([sibling,sibling.inert]);sibling.inert=true;
        }
        if(branch.parentElement===document.body)break;
      }
    }else for(const [element,inert] of outside.splice(0))element.inert=inert;
  }
  const stored=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
  const persist=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
  function showControls(){
    clearTimeout(hideTimer);stage.classList.remove('controls-hidden');
    $('showStudyControls').setAttribute('aria-expanded','true');
    if(entered&&stage.dataset.media!=='youtube')hideTimer=setTimeout(()=>{
      if((toolbar.contains(document.activeElement)&&holdsControls(document.activeElement))||toolbar.matches(':hover')||!settings.hidden||pinned&&video.paused)return;
      hideControls(stage,toolbar,$('showStudyControls'));
    },2500);
  }
  function setActive(active){
    if(active===entered)return;
    // The ⚙ popover holds different settings in each mode; leaving or entering fullscreen (also by the browser's own Escape) closes it.
    setSettings(false);
    isolate(active);
    entered=active;stage.classList.toggle('study-focus',active);
    document.body.classList.toggle('study-focused',active);
    $('exitFullscreen').hidden=!active;
    $('fullscreen').setAttribute('aria-label',active?'전체화면 종료':'자막 포함 전체화면');
    // Below the desktop width the panel would leave the video about as tall as a long caption band, so fullscreen
    // starts with it closed there; 질문하기 and 대본 open it.
    if(active){$('studyKeyGuideLetters').hidden=!$('lectureLetterKeys').checked;if(!desktop.matches)showPanel(false);stage.focus({preventScroll:true});showControls();}
    else{clearTimeout(hideTimer);pinned=false;stage.classList.remove('controls-hidden');showPanel(true);opener.focus({preventScroll:true});}
    resetCaptions();
    // The 대본 lines change size with the layout, so the playing line is brought back into view (it was left above the list).
    if(!$('transcriptPanel').hidden&&selectedTab()==='transcript')onTranscriptOpen();
  }
  async function exit(){
    if(document.fullscreenElement===stage)await document.exitFullscreen();
    else setActive(false);
  }
  async function enter(event){
    if(entered){await exit();return;}
    opener=event.currentTarget;setActive(true);
    try{await stage.requestFullscreen();}catch{
      // Keep the same viewport-filling player when native fullscreen is unavailable.
    }
  }
  $('videoFullscreen').onclick=$('fullscreen').onclick=enter;
  $('exitFullscreen').onclick=exit;
  document.addEventListener('fullscreenchange',()=>{
    if(document.fullscreenElement===stage){if(!entered)setActive(true);}
    else if(entered)setActive(false);
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&entered&&!document.fullscreenElement&&!document.querySelector('dialog[open]')){event.preventDefault();exit();}
    if(entered&&revealsControls(event))showControls();
  });
  // A control disabled while focused (강의 완료 while it saves) drops focus to the page, so the next Escape would leave
  // fullscreen instead of closing the ⚙ popover. Once the browser has settled where focus went (it may be the YouTube
  // iframe), focus that fell to the page returns to ⚙ for a control inside its popover, otherwise to the stage.
  stage.addEventListener('focusout',event=>{
    if(!entered||event.relatedTarget)return;
    const fallback=settings.contains(event.target)?settingsButton:stage;
    setTimeout(()=>{if(entered&&document.activeElement===document.body)fallback.focus({preventScroll:true});});
  });
  const revealFromPointer=event=>{if(revealsControls(event))showControls();};
  stage.addEventListener('pointermove',revealFromPointer,{passive:true});
  stage.addEventListener('pointerdown',revealFromPointer,{passive:true});
  toolbar.addEventListener('focusin',showControls);
  toolbar.addEventListener('focusout',showControls);
  toolbar.addEventListener('pointerleave',showControls);
  // ⚙ holds the settings that do not need to be on screen while watching (speed, auto pause, caption place and size,
  // and in fullscreen 강의 완료), so the controls stay in one row.
  const settings=$('studySettingsPanel'),settingsButton=$('studySettings');
  function fitSettings(){
    if(settings.hidden||!entered||stage.dataset.media!=='youtube')return;
    // Without a desktop side panel, keep the scrollable popover below the iframe.
    const media=slot.querySelector('.youtube-wrap');
    const room=toolbar.getBoundingClientRect().top-(media||slot).getBoundingClientRect().bottom;
    settings.style.setProperty('--settings-room',`${Math.max(0,room)}px`);
  }
  const settingsSpace=new ResizeObserver(fitSettings);
  settingsSpace.observe(slot);settingsSpace.observe(toolbar);
  function setSettings(open,{focus=false}={}){
    settings.hidden=!open;settingsButton.setAttribute('aria-expanded',String(open));
    if(open)fitSettings();
    if(open&&focus)$('speed').focus();
    if(!open&&settings.contains(document.activeElement))settingsButton.focus({preventScroll:true});
  }
  settingsButton.onclick=()=>setSettings(settings.hidden);
  // Escape closes it from the ⚙ button or inside it. (In native fullscreen the browser's own Escape also leaves fullscreen.)
  settings.parentElement.addEventListener('keydown',event=>{if(event.key==='Escape'&&!settings.hidden){event.preventDefault();event.stopPropagation();setSettings(false);}});
  document.addEventListener('pointerdown',event=>{if(!settings.hidden&&!settings.parentElement.contains(event.target))setSettings(false);});
  const speedLabel=()=>{$('studySettingsLabel').textContent=$('speed').selectedOptions[0]?.textContent||'';};
  $('speed').addEventListener('change',speedLabel);speedLabel();
  $('showStudyControls').onclick=()=>{pinned=true;showControls();$('back').focus({preventScroll:true});};
  const video=slot.querySelector('video');
  video.addEventListener('play',()=>{if(!pinned)return;pinned=false;if(entered)showControls();});
  const size=stored('duvi-fullscreen-caption-size',22);
  $('captionSize').value=String([18,22,26,30].includes(size)?size:22);
  const updateSize=()=>{stage.style.setProperty('--fullscreen-caption-size',$('captionSize').value+'px');persist('duvi-fullscreen-caption-size',Number($('captionSize').value));resetCaptions();};
  $('captionSize').onchange=updateSize;updateSize();
  const placement=stored('duvi-caption-placement','dock');
  $('captionPlacement').value=['dock','bottom','top'].includes(placement)?placement:'dock';
  const applyPlacement=()=>{stage.dataset.captionPlacement=stage.dataset.media==='youtube'?'dock':$('captionPlacement').value;resetCaptions();};
  $('captionPlacement').onchange=()=>{persist('duvi-caption-placement',$('captionPlacement').value);applyPlacement();};
  function setMedia(youtube){
    stage.dataset.media=youtube?'youtube':'native';
    $('videoFullscreen').hidden=youtube;
    applyPlacement();showControls();
  }
  applyPlacement();
  function showPanel(open){
    $('transcriptPanel').hidden=!open;stage.classList.toggle('has-transcript',open);resetCaptions();
    $('studyTranscript').setAttribute('aria-expanded',String(open));
  }
  /** focus:false selects a tab without moving the keyboard into it (the first paint, a click on the tab itself). */
  function selectTab(name,{focus=true}={}){
    for(const tab of document.querySelectorAll('[data-stage-tab]')){const selected=tab.dataset.stageTab===name;tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;}
    for(const panel of document.querySelectorAll('[data-stage-panel]'))panel.hidden=panel.dataset.stagePanel!==name;
    if(name==='transcript')onTranscriptOpen();
    if(name==='chat')onChatOpen(focus);
    if(name==='quiz')onQuizOpen();
    if(name==='concepts')onConceptsOpen();
  }
  /** No name reopens the tab last used (C-14); 질문하기 and links to a question name 질문. */
  function openPanel(name,options){showPanel(true);selectTab(name??selectedTab()??'chat',options);}
  const selectedTab=()=>document.querySelector('[data-stage-tab][aria-selected=true]')?.dataset.stageTab;
  const tabs=[...document.querySelectorAll('[data-stage-tab]')];
  tabs.forEach((tab,index)=>{tab.onclick=()=>{selectTab(tab.dataset.stageTab,{focus:false});tab.focus();};tab.onkeydown=event=>{const target=event.key==='ArrowRight'?(index+1)%tabs.length:event.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:event.key==='Home'?0:event.key==='End'?tabs.length-1:null;if(target!==null){event.preventDefault();selectTab(tabs[target].dataset.stageTab,{focus:false});tabs[target].focus();}};});
  $('openQuestion').onclick=()=>openPanel('chat');
  $('studyTranscript').onclick=()=>{if($('transcriptPanel').hidden)openPanel(null,{focus:false});else showPanel(false);};
  $('closeTranscript').onclick=()=>{showPanel(false);showControls();$('studyTranscript').focus();};
  return {openPanel,exit,setMedia,startSentence,followCaptions,selectedTab};
}
