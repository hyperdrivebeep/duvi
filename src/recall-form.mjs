import {HELP} from './learning-model.mjs';
import {el,button,field,busy} from './learning-dom.mjs';
/**
 * The recall form of a due record: recall without looking, the help used, the next interval (1/3/7 days, 3 by default),
 * saved through onReview; the earlier explanation opens only on request. A 409 keeps the input and offers onReload.
 */
export function recallForm(record,{onReview,onReload}){
  const form=el('form'),reflection=field('보지 않고 회상 · 새 문제에 적용 · 달라진 생각','reflection',{required:true}),help=field('이번 복습의 도움','help',{options:HELP}),interval=field('다음 복습 간격','interval',{options:{'1':'1일 뒤','3':'3일 뒤','7':'7일 뒤'}});interval.input.value='3';
  const submit=button('복습 기록 저장',null,'primary');submit.type='submit';const notice=el('p','notice');notice.setAttribute('role','status');form.append(reflection.wrap,help.wrap,interval.wrap,submit,notice);
  form.addEventListener('submit',event=>{event.preventDefault();if(!reflection.input.value.trim()){notice.textContent='회상하거나 보류한 이유를 적어주세요.';return;}void busy(submit,async()=>{try{await onReview({id:record.id,reflection:reflection.input.value,help:help.input.value,intervalDays:Number(interval.input.value)});notice.textContent='복습을 저장했습니다.';}catch(error){notice.textContent=error.message+' 입력은 유지됩니다.';if(error.status===409)notice.append(button('최신 기록 확인 · 입력 유지',async()=>{try{await onReload();notice.textContent='최신 상태를 확인했습니다. 입력을 검토하고 다시 저장하세요.';}catch(error){notice.textContent=error.message;}}));}});});
  const reveal=el('details');reveal.append(el('summary','','내 이전 설명 확인'),el('p','learning-preserve',record.explanation||'질문만 저장한 기록입니다.'),el('p','learning-preserve',record.result||''));
  return [form,reveal];
}
