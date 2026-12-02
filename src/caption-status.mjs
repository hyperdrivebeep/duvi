export function captionStatus({lecture, preparing, checkError, count, chrome, availability, aiReady, running, working, current, saved, translationFailed}){
  if(lecture?.player!=='youtube')return null;
  const ready=lecture.cues.length>0;
  const english=preparing?'영어 자막 준비 중':ready?'영어 자막 준비됨':
    lecture.captionStatus==='failed'?'영어 자막 실패':
    lecture.unavailable||lecture.captionStatus==='unavailable'?'영어 자막 이용 불가':
    lecture.captionStatus==='pending'&&!checkError?'영어 자막 준비 중':'영어 자막 미준비';
  if(!ready)return {english,korean:'',canTranslate:false,showInFullscreen:!!translationFailed||
    !preparing&&(!!checkError||!!lecture.unavailable||['failed','unavailable'].includes(lecture.captionStatus))};
  const korean=count===null?'한국어 저장 확인 중':count===undefined?'한국어 저장 확인 불가':
    count?`한국어 ${count} / ${lecture.cues.length}문장 저장됨`:'한국어 저장 없음';
  const hint=chrome?(availability==='unavailable'?'Chrome 번역 이용 불가':
    availability==='checking'?'Chrome 번역 지원 확인 중':availability==='unknown'?'Chrome 번역 지원 확인 불가':''):!aiReady?'ChatGPT 계정·모델 필요':'';
  return {english,korean:hint?`${korean} · ${hint}`:korean,
    canTranslate:!preparing&&current>=0&&!saved&&(chrome?!working&&['available','downloadable','downloading'].includes(availability):aiReady&&!running),
    showInFullscreen:!!translationFailed||count===undefined||!!chrome&&['unavailable','unknown'].includes(availability)};
}

// Browsers drop focus as soon as the focused control is hidden or disabled. Hand it to the sibling control, or to
// `fallback` while a section start is still waiting for the job, and finish that handoff only if focus stayed there.
function keepFocus(pair,{active,canTranslate,canStop,startingSection}){
  const {button,stop,fallback}=pair;
  if(active===button&&!canTranslate){
    pair.pendingStopFocus=startingSection&&!canStop;
    (canStop?stop:fallback).focus({preventScroll:true});
  }else if(active===stop&&!canStop){
    (canTranslate?button:fallback).focus({preventScroll:true});
  }else if(pair.pendingStopFocus){
    if(canStop&&active===fallback)stop.focus({preventScroll:true});
    if(canStop||!startingSection||active!==fallback)pair.pendingStopFocus=false;
  }
}

export function renderCaptionControls({state,text,label,context,info,button,settings,stop,canStop,startingSection}){
  const active=settings.opener.ownerDocument?.activeElement;
  const translateFocused=active===settings.button,stopFocused=active===settings.stop;
  context.hidden=settings.group.hidden=!state;
  stop.hidden=settings.stop.hidden=!state||!canStop;
  info.title=state?.showInFullscreen?text:'';
  if(!state){
    settings.pendingStopFocus=context.pendingStopFocus=false;
    if(!settings.panel.hidden&&(translateFocused||stopFocused))settings.opener.focus({preventScroll:true});
    return;
  }
  context.dataset.error=String(state.showInFullscreen);
  for(const node of [info,settings.info])if(node.textContent!==text)node.textContent=text;
  for(const control of [button,settings.button]){
    control.disabled=!state.canTranslate;
    if(control.getAttribute('aria-label')!==label)control.setAttribute('aria-label',label);
  }
  const facts={active,canTranslate:state.canTranslate,canStop,startingSection};
  // The inline pair keeps focus on the status text, which is focusable only from script (tabindex=-1).
  keepFocus(Object.assign(context,{button,stop,fallback:info}),facts);
  if(settings.panel.hidden){settings.pendingStopFocus=false;return;}
  keepFocus(Object.assign(settings,{fallback:settings.opener}),facts);
}
