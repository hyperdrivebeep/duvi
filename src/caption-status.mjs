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

export function renderCaptionControls({state,text,label,context,info,button,settings,stop,canStop,startingSection}){
  // Browsers can drop focus as soon as the active control is hidden or disabled.
  const active=settings.opener.ownerDocument?.activeElement;
  const translateFocused=active===settings.button,stopFocused=active===settings.stop;
  context.hidden=settings.group.hidden=!state;
  stop.hidden=settings.stop.hidden=!state||!canStop;
  info.title=state?.showInFullscreen?text:'';
  if(!state){
    settings.pendingStopFocus=false;
    if(!settings.panel.hidden&&(translateFocused||stopFocused))settings.opener.focus({preventScroll:true});
    return;
  }
  context.dataset.error=String(state.showInFullscreen);
  for(const node of [info,settings.info])if(node.textContent!==text)node.textContent=text;
  for(const control of [button,settings.button]){
    control.disabled=!state.canTranslate;
    if(control.getAttribute('aria-label')!==label)control.setAttribute('aria-label',label);
  }
  if(settings.panel.hidden){settings.pendingStopFocus=false;return;}
  if(translateFocused&&!state.canTranslate){
    settings.pendingStopFocus=startingSection&&!canStop;
    (canStop?settings.stop:settings.opener).focus({preventScroll:true});
  }else if(stopFocused&&!canStop){
    (state.canTranslate?settings.button:settings.opener).focus({preventScroll:true});
  }else if(settings.pendingStopFocus){
    // Only finish an asynchronous handoff if focus is still where we left it.
    if(canStop&&active===settings.opener)settings.stop.focus({preventScroll:true});
    if(canStop||!startingSection||active!==settings.opener)settings.pendingStopFocus=false;
  }
}
