import {el,button} from './learning-dom.mjs';
import {formatTime} from './learning-model.mjs';
const dayText=value=>new Date(value).toLocaleDateString('ko-KR',{month:'long',day:'numeric'});
/**
 * "오늘 복습 2 · 이 강의 1 · 다른 강의 1": every number says which lectures it counts. A non-zero "다른 강의 n" is the
 * button that lists those items (`others`), so the path to them costs no extra line.
 */
function countLine(name,here,other,{list,toggles}){
  const line=el('p','today-count');line.append(el('strong','',`${name} ${here+other}`),` · 이 강의 ${here} · `);
  if(!other){line.append(`다른 강의 0`);return line;}
  const toggle=button(`다른 강의 ${other}`,()=>{list.hidden=!list.hidden;for(const node of toggles)node.setAttribute('aria-expanded',String(!list.hidden));},'chat-link today-others-toggle');
  toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',list.id);toggles.push(toggle);line.append(toggle);return line;
}
/**
 * The 오늘 block at the top of the 질문 tab (alternative A): the return (days since the last study and where it stopped),
 * today's reviews and open questions with their scope, the roadmap's next task, and one primary action. The return line and
 * 이어 보기 describe a lecture not yet played in this visit, so they leave once it plays. Facts that are unknown are left out.
 * view: {returning, scope, next, resume, played}; actions: {resume, reviewFirst, openItem, lectureName}.
 */
export function renderToday(root,{returning,scope,next,resume,played},actions){
  const parts=[],{here,other,others}=scope,due=here.due+other.due;
  if(returning&&!played){
    const line=el('p','today-return');
    if(returning.days>0)line.append(el('span','',`${returning.days}일 만에 돌아왔어요 · 마지막 ${dayText(returning.at)}`));
    if(Number.isFinite(returning.seconds)){
      const place=el('span','today-stop'),here=returning.here;
      const name=here?el('span','today-stop-name','이 강의'):button(actions.lectureName(returning.lectureId),()=>actions.openItem({lectureId:returning.lectureId,seconds:returning.seconds}),'chat-link today-stop-name');
      place.append(name,el('span','today-stop-time',`${formatTime(returning.seconds)}에서 멈춤`));line.append(place);
    }
    if(line.childNodes.length)parts.push(line);
  }
  const rows=el('ul','today-others'),list={list:rows,toggles:[]};rows.id='todayOthers';rows.hidden=true;
  if(due||here.open||other.open)parts.push(countLine('오늘 복습',here.due,other.due,list),countLine('열린 질문',here.open,other.open,list));
  if(others.length){
    for(const item of others){
      const row=el('li'),open=button(`${formatTime(item.seconds)} · ${actions.lectureName(item.lectureId)}`,()=>actions.openItem(item),'chat-link');
      open.setAttribute('aria-label',`${actions.lectureName(item.lectureId)} ${formatTime(item.seconds)} 열기 · ${item.due?'오늘 복습':'열린 질문'}`);
      row.append(open,el('span','today-item-state',`${item.due?'◉ 오늘 복습':'○ 열린 질문'} · ${item.title}`));rows.append(row);
    }
    parts.push(rows);
  }
  if(next){const line=el('p','today-next');line.append(el('span','','로드맵 다음 할 일 '),next);parts.push(line);}
  const row=el('div','today-actions'),primary=resume!==null&&!played;
  if(primary)row.append(button(`▷ ${formatTime(resume)}부터 이어 보기`,actions.resume,'primary'));
  if(due)row.append(button(`복습 ${due}개 먼저`,actions.reviewFirst,primary?'':'primary'));
  if(row.childNodes.length)parts.push(row);
  root.replaceChildren(...parts);root.hidden=!parts.length;
}
