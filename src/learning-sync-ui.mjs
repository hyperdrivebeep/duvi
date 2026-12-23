import {el,button,busy,tell} from './learning-dom.mjs';
const dateText=value=>value?new Date(value).toLocaleString('ko-KR'):'';
// Counts of lectures read as "n개 강의", never "n강" (which reads as lecture number n).
const lectures=count=>`${count??0}개 강의`;
const excerpt=text=>text?`“${text.length>120?`${text.slice(0,120)}…`:text}”`:'설명 없음 (질문만)';
/** Skipped translations grouped by reason, in first-seen order: one line per reason with the lecture names behind 자세히. */
export function skippedGroups(skipped=[]){
  const groups=new Map();for(const {name,reason} of skipped){if(!groups.has(reason))groups.set(reason,[]);groups.get(reason).push(name);}
  return [...groups].map(([reason,names])=>({reason,names}));
}
const skippedText=group=>`강의 ${group.names.length}개의 번역을 건너뜁니다. ${group.reason}`;
export function syncSummaryLines(summary){
  return [
    `새로 들어오는 기록 ${summary.added}개`,
    `다른 PC에서 더 고친 기록 ${summary.updated}개 (그쪽 내용으로 바꿈)`,
    `이 PC가 더 최신인 기록 ${summary.kept}개 (그대로 둠)`,
    `두 PC에서 따로 고친 기록 ${summary.conflicts.length}개 (나중에 고친 쪽을 현재 값으로, 다른 쪽은 수정 이력에 보관)`,
    `학습 상태·완료 표시 새로 ${summary.progressAdded}개 · 더 최신으로 ${summary.progressUpdated}개`,
    `질문하기 대화 새로 ${summary.chatsAdded??0}개 · 양쪽 메시지를 합친 대화 ${summary.chatsUpdated??0}개`,
    `확인 문제 푼 기록 새로 ${summary.attemptsAdded??0}개 · 설명을 더 고친 기록 ${summary.attemptsUpdated??0}개`,
    `확인 문제: 새 구간 ${summary.quizzesAdded??0}개 · 더 나중에 만든 쪽으로 바꿀 구간 ${summary.quizzesUpdated??0}개 · 이 PC 것을 그대로 둘 구간 ${summary.quizzesKept??0}개`,
    `한국어 번역: 새로 가져옴 ${lectures(summary.translationsAdded)} · 바꿈 ${lectures(summary.translationsUpdated)} · 이 PC 번역을 그대로 둠 ${lectures(summary.translationsKept)}`,
    `상대 PC의 이어보기 위치: ${lectures(summary.positionCount)} (더 최근에 본 위치만 적용하며 지금 재생 중인 강의는 제외)`,
    ...(summary.positionWarning?[summary.positionWarning]:[]),
    ...(summary.translationWarnings??[]),
    ...(summary.quizWarnings??[]),
  ];
}
const exported=result=>`기록 ${result.records}개 · 질문하기 대화 ${result.chats}개 · 학습 상태·완료 표시 ${result.progress}개 · 확인 문제 푼 기록 ${result.attempts??0}개 · 이어보기 위치 ${lectures(result.positionCount)} · 새로 쓰거나 바뀐 번역 ${lectures(result.translationsWritten)} · 확인 문제 ${lectures(result.quizzesWritten)}`;
const warnings=result=>[result.positionWarning,...(result.translationWarnings??[]),...(result.quizWarnings??[])].filter(Boolean).join(' ');
/** The 백업·동기화 screen's multi-PC part: the learner's private GitHub repository first, then the cloud-folder method. */
export class LearningSyncUI{
  constructor(root,{api,onImported,resumeSync}){Object.assign(this,{api,onImported,resumeSync});this.root=el('section','learning-sync');root.append(this.root);void this.load();}
  async load(){
    try{const [status,github]=await Promise.all([this.api('/api/learning/sync'),this.api('/api/learning/sync/github')]);this.render(status,github);}
    catch(error){this.root.replaceChildren(el('h3','','여러 PC에서 이어 공부하기'),el('p','notice',error.message));}
  }
  render(status,github){
    this.status=status;this.root.replaceChildren(el('h3','','여러 PC에서 이어 공부하기'),
      el('p','muted','새 PC에서는 먼저 같은 강의와 영어 자막을 준비하세요. 처음 한 번은 위의 전체 백업으로 강의 목록과 폴더까지 옮기면 편합니다. 그다음 아래 두 방법 중 하나로 학습 기록을 주고받습니다.'),
      el('p','muted',`이 PC: ${status.deviceName} · 기기 ID ${status.deviceId.slice(0,8)}`));
    this.github=el('div','learning-sync-method');this.folder=el('div','learning-sync-method');this.root.append(this.github,this.folder);
    this.renderGitHub(github);this.renderFolder(status);
  }
  renderGitHub(github){
    const part=this.github;part.replaceChildren(el('h4','','GitHub 비공개 저장소로 주고받기'),
      el('p','muted','GitHub에 비공개(Private) 저장소를 하나 만들고(예: duvi-data) 두 PC에서 같은 저장소를 연결하세요. 이 PC의 Git에 이미 저장된 GitHub 로그인을 그대로 씁니다. Duvi는 토큰이나 비밀번호를 묻거나 저장하지 않습니다.'));
    const notice=el('p','notice'),help=el('p','learning-sync-help');notice.setAttribute('role','status');this.githubNotice=notice;
    // An error that comes with a command (the GitHub login line) shows it on its own line, ready to copy.
    const say=(text,options)=>{help.replaceChildren();tell(notice,text,options);};
    // A pressed button is disabled while it works, so the browser drops focus to the page; only then does it come back to the button.
    // A learner who moved to another field meanwhile keeps that field, and a redraw that moved focus on (a successful connect) wins.
    const act=(node,action)=>busy(node,action).then(()=>{const now=document.activeElement;if(part.contains(node)&&(!now||now===document.body))node.focus();});
    const fail=error=>{say(error.message);if(error.details?.command)help.append(el('span','','명령 창(PowerShell)에 붙여 넣을 한 줄: '),el('code','',error.details.command));};
    if(!github?.available){part.append(el('p','notice','이 실행 방식에서는 GitHub 동기화를 쓸 수 없습니다. 아래 클라우드 폴더 방법을 쓰세요.'));return;}
    const wrap=el('label','learning-field'),input=el('input');input.type='text';input.name='githubRepository';input.className='learning-text-input';input.placeholder='예: my-name/duvi-data';input.value=github.repository||'';input.autocomplete='off';input.spellcheck=false;
    wrap.append(el('span','','저장소 (사용자이름/저장소이름)'),input);
    // Connecting or disconnecting redraws this part; focus moves to the next thing to do instead of falling to the page.
    const change=async(repository,done)=>{this.renderGitHub(await this.api('/api/learning/sync/github/connect',{repository}));tell(this.githubNotice,done,{done:true});this.githubNext.focus();};
    const connect=button(github.repository?'저장소 바꾸기':'연결',()=>act(connect,async()=>{
      say('저장소가 비공개인지, 이 PC에서 접근할 수 있는지 확인하는 중입니다.');
      try{await change(input.value.trim(),'연결했습니다. 비공개 저장소이고 이 PC의 GitHub 로그인으로 접근할 수 있습니다.');}catch(error){fail(error);}
    }),github.repository?'':'primary');
    const actions=el('div','learning-actions');actions.append(connect);
    if(github.repository){
      const disconnect=button('연결 끊기',()=>act(disconnect,async()=>{try{await change('','연결을 끊고 이 PC에 받아 둔 복사본을 지웠습니다. GitHub 저장소는 그대로입니다.');}catch(error){fail(error);}}));
      actions.append(disconnect);
    }
    part.append(wrap,actions);
    if(github.unsupportedSettings?.length)part.append(el('p','notice',`이 PC의 Git 설정 중 ${github.unsupportedSettings.join(', ')}에는 비밀번호가 들어 있을 수 있어 Duvi가 쓰지 않습니다. 이 설정이 GitHub 로그인이나 프록시에 필요하면 올리기·받기가 실패할 수 있습니다.`));
    this.githubNext=input;
    if(!github.repository){part.append(notice,help);return;}
    const lastText=state=>`연결됨: ${state.repository} · ${state.lastUploadAt?`이 PC에서 마지막으로 올린 시각 ${dateText(state.lastUploadAt)}`:'이 PC에서는 아직 올리지 않았습니다'}${state.pending?' · 지난번 올리기가 들어갔는지 아직 확인하지 못했습니다. 다시 올리면 먼저 확인합니다':''}`;
    let state=github;const last=el('p','',lastText(state));
    const previous={landed:'지난번 올리기는 저장소에 들어가 있었습니다. ',not_landed:'지난번 올리기는 들어가지 않았습니다. '};
    const upload=button('이 PC 기록 올리기',()=>act(upload,async()=>{
      say('올리는 중입니다. 저장소가 비공개인지 먼저 확인합니다.');
      try{
        const result=await this.api('/api/learning/sync/github/upload',{positions:this.resumeSync.snapshot()});
        state=result;last.textContent=lastText(state);
        say(`${previous[result.previousUpload]??''}${result.changed?`올렸습니다: ${exported(result)}. 다른 PC에서 "다른 PC 기록 받기"를 누르세요.`:'지난번에 올린 뒤 바뀐 내용이 없어 새로 올리지 않았습니다. 저장소에는 이 PC의 최신 기록이 있습니다.'} ${warnings(result)}`.trim(),{done:true});
      }catch(error){if(error.code==='upload_unknown'){state={...state,pending:true};last.textContent=lastText(state);}fail(error);}
    }),'primary');
    this.githubNext=upload;
    const download=button('다른 PC 기록 받기',()=>act(download,async()=>{
      say('저장소에서 받는 중입니다.');
      try{
        const result=await this.api('/api/learning/sync/github/download',{});
        this.peerList(peers,result.peers,{verb:'올림',onPreview:peer=>this.preview(peer,{route:'/api/learning/sync/github/preview',box:this.githubPreview,notice})});
        say(result.peers.length?'받았습니다. 아직 아무것도 합치지 않았습니다. 아래에서 미리보기로 확인한 뒤 합치세요.':'저장소에 아직 다른 PC의 기록이 없습니다. 다른 PC에서 먼저 "이 PC 기록 올리기"를 누르세요.',{done:true});
      }catch(error){fail(error);}
    }));
    const sent=el('details','learning-sync-scope'),list=el('ul');sent.append(el('summary','','보내는 것과 보내지 않는 것'),list);
    for(const line of [`보냄: 이 PC 이름(${this.status.deviceName})과 기기 ID(${this.status.deviceId}), 질문·설명·수정 이력, 복습, 완료 표시, 질문하기 대화, 확인 문제와 푼 기록, 이어보기 위치, 이미 만든 한국어 번역`,
      '보내지 않음: 영상, 강의 목록, ChatGPT 로그인 정보, 저장하지 않은 초안, 로그',
      '저장소에서 나중에 지운 기록도 GitHub의 커밋 기록에는 남습니다. 저장소를 나중에 공개로 바꾸면 이미 올린 기록도 모두 공개됩니다. 공개 저장소에는 올리지 않습니다.',
      '자동으로 올리거나 받지 않습니다. 누를 때만 주고받습니다.'])list.append(el('li','',line));
    const peers=el('div');this.githubPreview=el('section','learning-backup-preview');
    const buttons=el('div','learning-actions');buttons.append(upload,download);
    part.append(last,buttons,notice,help,sent,peers,this.githubPreview);
  }
  renderFolder(status){
    const part=this.folder;part.replaceChildren(el('h4','','클라우드 폴더로 주고받기'),
      el('p','muted','두 PC에서 같은 OneDrive·Google Drive 폴더를 선택하세요. 위와 같은 기록을 옮깁니다. 영상·계정 정보·초안·로그는 공유하지 않습니다. Git 저장소 안의 폴더는 쓸 수 없습니다.'));
    this.notice=el('p','notice');this.notice.setAttribute('role','status');
    const wrap=el('label','learning-field'),title=el('span','','동기화 폴더 (전체 경로)'),input=el('input');input.type='text';input.name='syncFolder';input.placeholder='예: C:\\Users\\나\\OneDrive\\Duvi-sync';input.value=status.folder||'';input.className='learning-text-input';wrap.append(title,input);
    const save=button('폴더 저장',()=>busy(save,async()=>{try{this.status=await this.api('/api/learning/sync/folder',{folder:input.value.trim()});this.renderFolder(this.status);tell(this.notice,'동기화 폴더를 저장했습니다.',{done:true});}catch(error){tell(this.notice,error.message);}}));
    const actions=el('div','learning-actions');actions.append(save);
    if(status.folder){
      const push=button('이 PC 기록을 동기화 폴더로 내보내기',()=>busy(push,async()=>{try{const result=await this.api('/api/learning/sync/export',{positions:this.resumeSync.snapshot()});tell(this.notice,`내보냈습니다: ${exported(result)}. 클라우드 동기화가 끝난 뒤 다른 PC에서 가져오세요. ${warnings(result)}`.trim(),{done:true});}catch(error){tell(this.notice,error.message);}}),'primary');
      const refresh=button('다른 PC 파일 다시 찾기',()=>this.load());actions.append(push,refresh);
    }
    part.append(wrap,actions,this.notice);
    if(status.folderError)part.append(el('p','notice',status.folderError));
    if(!status.folder)return;
    const peers=el('div');this.previewBox=el('section','learning-backup-preview');part.append(peers,this.previewBox);
    this.peerList(peers,status.peers,{verb:'내보냄',onPreview:peer=>this.preview(peer,{route:'/api/learning/sync/preview',box:this.previewBox,notice:this.notice}),
      empty:'아직 다른 PC의 파일이 없습니다. 다른 PC에서 같은 폴더를 정하고 "내보내기"를 누르세요.'});
  }
  peerList(target,peers,{verb,onPreview,empty=''}){
    target.replaceChildren(el('h4','','다른 PC의 기록'));
    if(!peers.length){if(empty)target.append(el('p','learning-empty',empty));else target.replaceChildren();return;}
    const list=el('ul','learning-sync-peers');
    for(const peer of peers){
      const row=el('li');
      if(peer.error){row.append(el('span','notice',`${peer.deviceId.slice(0,8)} · ${peer.error}`));list.append(row);continue;}
      row.append(el('strong','',peer.deviceName===this.status.deviceName?`${peer.deviceName} (기기 ID ${peer.deviceId.slice(0,8)})`:peer.deviceName),el('span','muted',` · ${dateText(peer.exportedAt)} ${verb} · 기록 ${peer.records}개 `));
      const preview=button('합치기 전에 미리보기',()=>busy(preview,()=>onPreview(peer)));row.append(preview);list.append(row);
    }
    target.append(list);
  }
  async preview(peer,{route,box,notice}){
    // Reading the other PC's translations can take seconds: say so at once instead of leaving only a disabled button.
    box.replaceChildren(el('p','muted','미리보기를 만드는 중입니다. 번역이 많으면 몇 초 걸립니다.'));
    try{
      const plan=await this.api(route,{deviceId:peer.deviceId});
      box.replaceChildren();
      const heading=el('h4','',`${plan.deviceName}의 기록 합치기 미리보기`);heading.tabIndex=-1;box.append(heading);
      const list=el('ul');for(const line of syncSummaryLines(plan.summary))list.append(el('li','',line));
      for(const group of skippedGroups(plan.summary.translationSkipped)){
        const item=el('li','',skippedText(group)),more=el('details'),names=el('ul');more.append(el('summary','','자세히'),names);
        for(const name of group.names)names.append(el('li','',name));item.append(more);list.append(item);
      }
      box.append(list);
      if(plan.summary.conflicts.length){
        const details=el('details'),items=el('ul','learning-sync-conflicts'),who=side=>side==='incoming'?plan.deviceName:'이 PC';
        details.append(el('summary','','따로 고친 기록 확인 · 어느 PC 설명이 남는지'));
        for(const row of plan.summary.conflicts){
          const item=el('li');
          item.append(el('strong','',row.question),el('p','',`남는 설명: ${who(row.stays)}에서 쓴 것 · ${excerpt(row.kept)}`),
            el('p','muted',`수정 이력으로 옮김: ${who(row.stays==='incoming'?'local':'incoming')}에서 쓴 것 · ${excerpt(row.moved)}`));
          items.append(item);
        }
        details.append(items);box.append(details);
      }
      box.append(el('p','muted','미리보기는 10분간 유효합니다. 같은 강의에 두 번역이 있으면 문장 구분이 같은 경우에만 더 많이 번역한 쪽을 씁니다. 분량도 같으면 나중에 만든 쪽을 씁니다. 확인 문제는 구간마다 더 나중에 만든 쪽을 씁니다. 교체 전 번역과 확인 문제는 이 PC에 보관합니다.'));
      const confirm=el('label','learning-confirm'),checkbox=el('input');checkbox.type='checkbox';confirm.append(checkbox,document.createTextNode('위 내용을 확인했습니다.'));
      const apply=button('확인한 내용으로 합치기',()=>busy(apply,async()=>{
        if(!checkbox.checked){tell(notice,'미리보기 확인에 체크하세요.');return;}
        try{
          const result=await this.api('/api/learning/sync/import',{revision:plan.revision,token:plan.token});
          let positions;
          try{positions=`이어보기 위치 ${lectures(this.resumeSync.merge(result.positions))}를 적용했습니다.`;}
          catch{positions='이어보기 위치를 브라우저에 저장하지 못했습니다.';}
          box.replaceChildren();await this.onImported();
          const s=result.summary;
          tell(notice,`${plan.deviceName}의 기록을 합쳤습니다. 새 기록 ${s.added}개 · 바꾼 기록 ${s.updated}개 · 따로 고친 기록 ${s.conflicts.length}개 · 질문하기 대화 새로 ${s.chatsAdded}개, 합친 대화 ${s.chatsUpdated}개 · 학습 상태·완료 표시 새로 ${s.progressAdded}개, 더 최신으로 ${s.progressUpdated}개 · 확인 문제 푼 기록 새로 ${s.attemptsAdded??0}개 · 확인 문제 새 구간 ${s.quizzesAdded??0}개, 바꾼 구간 ${s.quizzesUpdated??0}개. 한국어 번역 ${lectures(s.translationsAdded+s.translationsUpdated)}를 가져왔습니다. ${positions} 강의를 다시 열어 확인하세요. ${[s.positionWarning,...s.translationWarnings,...skippedGroups(s.translationSkipped).map(skippedText),...(s.quizWarnings??[])].filter(Boolean).join(' ')}`.trim(),{done:true});
        }
        catch(error){tell(notice,error.message+' 미리보기를 다시 확인하세요.');}
      }),'primary');
      box.append(confirm,apply);
      // The preview appears below the peer list, often under the fold: bring it into view and move focus to it.
      heading.focus({preventScroll:true});box.scrollIntoView({block:'start'});
    }catch(error){box.replaceChildren();tell(notice,error.message);}
  }
}
