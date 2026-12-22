import {HELP} from './learning-model.mjs';
import {el,button,busy,tell} from './learning-dom.mjs';
const INTERVALS=['1','3','7'],DEFAULT_INTERVAL='3';
let forms=0;
/**
 * The recall form of a due record, shared by the review dialog and the lecture panel: recall without looking, the next
 * interval (1/3/7 days, 3 by default), the help used, saved through onReview. The earlier explanation opens only on
 * request (내 이전 설명 열기). An empty recall or a failed save keeps the input and says why next to the button;
 * a 409 also offers onReload. `draft`/`onDraft` let a re-rendered form keep what was typed. With `hideEarlier` the earlier
 * explanation (and its toggle) is not in the page until a recall has been typed: recall comes before the answer (the 오늘 hub).
 */
export function recallForm(record,{onReview,onReload,draft='',onDraft=()=>{},hideEarlier=false}){
  const id=`recall-${++forms}`,form=el('form','recall-form'),label=el('label','recall-label','보지 않고 먼저 떠올려 보세요');label.htmlFor=id;
  const text=el('textarea');text.id=id;text.rows=2;text.maxLength=12000;text.value=draft;text.placeholder='내 말로 한두 줄 · 새 문제에 적용해도 좋아요';
  text.addEventListener('input',()=>onDraft(text.value));
  const interval=el('fieldset','recall-interval'),legend=el('legend','','다음 복습');interval.append(legend);
  const radios=INTERVALS.map(days=>{
    const option=el('label'),input=el('input');input.type='radio';input.name=`${id}-interval`;input.value=days;input.checked=days===DEFAULT_INTERVAL;
    option.append(input,el('span','',`${days}일`));interval.append(option);return input;
  });
  const submit=button('회상 저장');submit.type='submit';
  const row=el('div','recall-row');row.append(interval,submit);
  const notice=el('p','notice recall-notice');notice.setAttribute('role','status');
  const help=el('select');help.setAttribute('aria-label','이번 회상의 도움');for(const [value,name] of Object.entries(HELP)){const option=el('option','',name);option.value=value;help.append(option);}help.value=Object.keys(HELP)[0];
  const earlier=el('div','recall-earlier');earlier.hidden=true;
  earlier.append(el('p','recall-earlier-label','내 이전 설명'),el('p','learning-preserve',record.explanation||'질문만 저장한 기록입니다.'));
  if(record.result)earlier.append(el('p','learning-preserve',record.result));
  const reveal=button('내 이전 설명 열기',()=>{earlier.hidden=!earlier.hidden;reveal.textContent=earlier.hidden?'내 이전 설명 열기':'내 이전 설명 닫기';reveal.setAttribute('aria-expanded',String(!earlier.hidden));},'recall-reveal');
  reveal.setAttribute('aria-expanded','false');
  const more=el('div','recall-more');more.append(help);
  form.append(label,text,row,notice,more);
  const showEarlier=()=>{more.append(reveal);form.append(earlier);};
  if(!hideEarlier)showEarlier();
  else text.addEventListener('input',()=>{if(text.value.trim()&&!earlier.parentNode)showEarlier();});
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(!text.value.trim()){notice.textContent='떠올린 내용이나 보류한 이유를 한 줄이라도 적어 주세요.';text.focus();return;}
    const intervalDays=Number(radios.find(input=>input.checked).value);
    void busy(submit,async()=>{
      notice.textContent='';
      try{await onReview({id:record.id,reflection:text.value,help:help.value,intervalDays});tell(notice,'회상을 저장했습니다.',{done:true});}
      catch(error){
        notice.textContent=error.message+' 입력은 유지됩니다.';
        if(error.status===409)notice.append(' ',button('최신 기록 확인 · 입력 유지',async()=>{try{await onReload();notice.textContent='최신 상태를 확인했습니다. 입력을 검토하고 다시 저장하세요.';}catch(error){notice.textContent=error.message;}}));
      }
    });
  });
  return form;
}
