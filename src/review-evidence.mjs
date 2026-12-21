import {el,button} from './learning-dom.mjs';
import {completionSummary,addedResources} from './learning-model.mjs';
import {NO_EVIDENCE,evidenceSummary,evidenceLog,markSummary,shortDate} from './quiz-model.mjs';
import {sourceChip} from './quiz-view.mjs';

// The parts of the former 돌아보기 the 오늘 hub keeps below its own lists: what I marked myself, kept apart from what my
// records show, and one time-ordered evidence log. A missing kind of evidence reads '아직 증거 없음', never a 0.
export const SELF_MARK_NOTE='자기 표시입니다. 이해나 숙달을 뜻하지 않습니다.';
const GROUPS=[['all','전체'],['records','질문·설명'],['quiz','확인 문제'],['repo','커밋·테스트']];
export function linkButton(text,action){return button(text,action,'review-link');}

export function selfMark(roadmap,progress){
  const box=el('div','review-self'),summary=completionSummary(roadmap,progress),added=completionSummary(roadmap,progress,addedResources(roadmap));
  box.append(el('p','review-muted','내가 완료로 표시한 것'));
  box.append(el('p','review-big',summary.done?`${summary.done} / ${summary.total}`:'아직 완료 표시 없음'));
  if(!summary.done)box.append(el('p','review-muted',`처음 계획한 로드맵 자료 ${summary.total}개`));
  if(added.total)box.append(el('p','review-muted',`새로 더한 자료 ${added.done} / ${added.total}`));
  box.append(el('p','review-muted',SELF_MARK_NOTE));
  return box;
}

/** 기록이 보여 주는 것: one row per kind of evidence with the link that opens its list. `due` is the scoped review text. */
export function evidenceCounts({state,evidence,evidenceError},api,{due,showLog}){
  const s=evidenceSummary(state,evidence),box=el('div','review-counts'),table=el('table');
  box.append(el('h3','','기록이 보여 주는 것'));
  const row=(label,value,action)=>{const tr=el('tr');const cell=el('td');if(action)cell.append(action);tr.append(el('th','',label),el('td',value===NO_EVIDENCE?'review-muted':'',value),cell);table.append(tr);};
  row('질문 기록',s.records?`${s.records.total}개 (열린 질문 ${s.records.open}, 내 설명 ${s.records.explained})`:NO_EVIDENCE,linkButton('기록 보기',()=>api.open({kind:'records'})));
  row('확인 문제',s.attempts?`${s.attempts.total}회 풂 (${markSummary(s.attempts.marks)})`:NO_EVIDENCE,linkButton('푼 기록 보기',()=>showLog('quiz')));
  if(evidenceError)row('커밋·테스트','✕ '+evidenceError,linkButton('저장소 설정',()=>api.open({kind:'sources'})));
  else if(evidence===undefined)row('커밋·테스트','저장소 기록을 읽는 중…');
  else if(s.repos==='unconfigured')row('커밋·테스트',evidence?.message||'설정된 저장소 없음',linkButton('저장소 설정',()=>api.open({kind:'sources'})));
  else row('커밋·테스트',s.repos?`커밋 ${s.repos.commits}개, 테스트 결과 ${s.repos.testFiles}개 (통과 ${s.repos.passed}, 실패 ${s.repos.failed})`:NO_EVIDENCE,linkButton('목록 보기',()=>showLog('repo')));
  row('복습',due||'오늘 예정된 복습 없음',linkButton('복습하기',()=>api.open({kind:'review'})));
  box.append(table);return box;
}

/** 근거 기록 전체, closed until asked for; `filter` picks one kind. */
export function evidenceLogSection({state,evidence},api,{filter,open,onFilter,lectureName,now}){
  const section=el('details','review-log'),rows=evidenceLog(state,evidence,{lectureName,now}).filter(row=>filter==='all'||row.group===filter);
  section.open=open;section.append(el('summary','','근거 기록 전체 (최근 순)'));
  const filters=el('div','review-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label','근거 종류');
  for(const [id,label] of GROUPS){const tab=button(label,()=>onFilter(id),'review-filter');tab.setAttribute('aria-pressed',String(filter===id));filters.append(tab);}
  section.append(filters);
  if(!rows.length)section.append(el('p','review-muted',NO_EVIDENCE));
  else{
    const table=el('table'),top=el('tr');for(const text of ['날짜','종류','내용','출처'])top.append(el('th','',text));table.append(top);
    for(const row of rows){const tr=el('tr'),source=el('td');if(row.source)source.append(sourceChip(api,row.source.label,row.source.target));tr.append(el('td','review-num',shortDate(row.at)),el('td','',row.kind),el('td','',row.text),source);table.append(tr);}
    section.append(table);
  }
  section.append(el('p','review-muted','커밋과 테스트 결과는 이 PC의 저장소 기록을 읽기만 합니다. Duvi는 코드를 실행하거나 올리지 않습니다.'));
  return section;
}
