import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {LearningUI} from '../src/learning-ui.mjs';
import {ROADMAP} from '../src/learning-roadmap.mjs';
import {lectureResource,lectureActionLabel} from '../src/learning-model.mjs';
import {renderRoadmap} from '../src/learning-map-view.mjs';
import {setupStudyView} from '../src/study-view.mjs';
import {createRoot,installDom,all} from './fake-dom.mjs';

function setupPage(t,options={}){
  const restore=installDom();
  t.after(restore);
  const nodes=new Map(), styles=new Map(), sizes=new Map();
  const get=id=>{
    if(!nodes.has(id)){
      const node=createRoot(),classes=new Set();
      Object.assign(node,{id,selectedOptions:[],
        focus(){if(!this.inert)document.activeElement=this;},
        contains(child){for(;child;child=child.parentElement)if(child===this)return true;return false;},
        classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),toggle(k,on){if(on)classes.add(k);else classes.delete(k);}},
        style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},
        querySelectorAll:()=>[],querySelector:get
      });
      Object.defineProperty(node,'parentElement',{get:()=>node.parentNode});
      const append=node.append.bind(node);
      node.append=child=>{if(child.parentNode)child.parentNode.childNodes.splice(child.parentNode.childNodes.indexOf(child),1);append(child);};
      nodes.set(id,node);
    }
    return nodes.get(id);
  };
  const body=get('body'),stage=get('stage'),dialog=get('learningDialog'),header=get('.dialog-header');
  body.append(stage);body.append(dialog);body.append(get('openLearning'));stage.append(get('studyFullscreen'));
  get('settingsWrap').append(get('studySettingsPanel'));
  const events=new EventTarget();
  Object.assign(document,{body,activeElement:body,getElementById:get,querySelectorAll:()=>[],
    querySelector:selector=>selector==='dialog[open]'&&dialog.open?dialog:null,
    addEventListener:events.addEventListener.bind(events)});
  dialog.showModal=()=>{dialog.open=true;dialog.focus();};
  dialog.close=()=>{dialog.open=false;body.focus();dialog.dispatch('close');};
  stage.requestFullscreen=()=>Promise.reject(new Error('native fullscreen unavailable'));
  for(const [key,value] of Object.entries({
    Option:function(){return document.createElement('option');},
    localStorage:{getItem:()=>null,setItem(){}},matchMedia:()=>({matches:true}),
    MutationObserver:class{observe(){}},addEventListener(){},requestAnimationFrame(){},
    ResizeObserver:class{constructor(callback){this.callback=callback;}observe(node){sizes.set(node,this.callback);}}
  })){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key];});
  }
  const ui=new LearningUI({capture:()=>null,player:{isPlaying:()=>false},closeLibrary(){},...options});
  return {ui,stage,dialog,header,styles,sizes,get,esc(){
    const event=Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'});
    events.dispatchEvent(event);
    if(!event.defaultPrevented&&dialog.open)dialog.close();
  }};
}

test('the roadmap keeps its named close button in a sticky header within the scrolling dialog', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('../src/learning.css', import.meta.url), 'utf8');
  const roadmap = html.match(/<dialog id="learningDialog"[^>]*>(.*?)<\/dialog>/s)?.[1];
  assert.ok(roadmap);
  assert.match(roadmap, /^<header class="dialog-header">.*?<button id="closeLearning" aria-label="학습 로드맵 닫기">닫기<\/button><\/header>/s);
  assert.match(css, /#learningDialog\s*>\s*\.dialog-header\s*\{[^}]*position:\s*sticky\b[^}]*top:\s*0\b/);
  assert.match(css, /^#learningDialog\s*\{[^}]*scroll-padding-top:\s*calc\(var\(--roadmap-header-height,/m);
});

test('H2: the roadmap action says 시작하기 before a lecture is started and 이어서 공부하기 once it is (an activity status or saved playback)',t=>{
  const mit1=lectureResource(ROADMAP,'1');
  assert.equal(lectureActionLabel(ROADMAP,{},mit1),'MIT 1강 시작하기');
  assert.equal(lectureActionLabel(ROADMAP,{'mit-1':{status:'watching'}},mit1),'MIT 1강 이어서 공부하기');
  assert.equal(lectureActionLabel(ROADMAP,{},mit1,{1:127}),'MIT 1강 이어서 공부하기');
  assert.equal(lectureActionLabel(ROADMAP,{},mit1,{1:3}),'MIT 1강 시작하기','a few seconds saved is not a start');
  t.after(installDom());
  const primary=positions=>{const root=createRoot();renderRoadmap(root,{roadmap:ROADMAP,state:{progress:{}},positions});return all(root,node=>node.className==='primary').map(node=>node.textContent);};
  assert.deepEqual(primary({}),['MIT 1강 시작하기']);assert.deepEqual(primary({1:127}),['MIT 1강 이어서 공부하기']);
});

test('Escape closes the open dialog before it can exit fallback fullscreen',async t=>{
  const {ui,stage,dialog,get,esc}=setupPage(t);
  const view=setupStudyView({});
  try{
    await get('fullscreen').onclick({currentTarget:get('fullscreen')});
    ui.modal(dialog);
    esc();
    assert.equal(dialog.open,false);
    assert.equal(stage.classList.contains('study-focus'),true);
    esc();
    assert.equal(stage.classList.contains('study-focus'),false);
  }finally{await view.exit();}
});

test('closing the roadmap returns focus to the fallback fullscreen stage if its opener is unavailable',t=>{
  const {ui,stage,dialog,get}=setupPage(t);
  stage.classList.add('study-focus');
  ui.opener=get('openLearning');
  ui.opener.isConnected=true;
  ui.opener.inert=true;
  ui.modal(dialog);
  assert.equal(dialog.parentElement,stage);
  get('closeLearning').onclick();
  assert.equal(document.activeElement,stage);
  assert.equal(dialog.parentElement,document.body);
});

test('the lecture header shows a partner-completed either-or lecture as done and toggles only the lecture\'s own mark',async t=>{
  const lectureId='yt_M0fX15_-xrY',sent=[];
  let progress={'pytorch-autograd':{status:'not_started',completed:true}};
  const api=async(route,body)=>{
    if(route==='/api/learning/roadmap')return ROADMAP;
    if(route==='/api/learning/progress'){sent.push(body);progress={...progress,[body.resourceId]:{status:body.status,completed:body.completed}};}
    return {revision:sent.length,records:[],progress,chats:[]};
  };
  const {ui}=setupPage(t,{api,capture:()=>({lectureId,title:'The Fundamentals of Autograd',seconds:0})});
  // Only the lecture header is under test; the chat and stream panels need a fuller DOM.
  ui.sync=()=>ui.renderPanel();
  Object.assign(ui,{roadmap:ROADMAP,loaded:true,state:{revision:0,records:[],progress,chats:[]}});
  ui.renderPanel();
  const [header]=ui.completeButtons;
  assert.equal(header.textContent,'✓ 짝 자료로 완료');
  assert.equal(header.disabled,true);
  const video=lectureResource(ROADMAP,lectureId);
  await ui.complete(video);
  assert.deepEqual(sent.at(-1),{revision:0,resourceId:'video-M0fX15_-xrY',status:'not_started',completed:true});
  assert.equal(header.textContent,'✓ 강의 완료 · 취소');
  assert.equal(header.disabled,false);
  await ui.complete(video);
  assert.equal(sent.at(-1).completed,false);
  assert.equal(header.textContent,'✓ 짝 자료로 완료');
  assert.equal(header.disabled,true);
});

test('opening a reading or an in-app exercise shows its own roadmap row instead of trying to load a lecture',async t=>{
  const {ui}=setupPage(t,{onOpen:async()=>{throw new Error('이 강의는 아직 준비되지 않았습니다.');}});
  const opened=[];ui.roadmap=ROADMAP;ui.open=async(...args)=>{opened.push(args);};
  const find=id=>ROADMAP.phases.flatMap(stage=>stage.resources).find(item=>item.id===id);
  await ui.openResource(find('v5-ex-p5c-handcalc'));await ui.openResource(find('bayes-1'));
  assert.deepEqual(opened,[['roadmap','v5-ex-p5c-handcalc'],['roadmap','bayes-1']]);
  assert.equal(ui.resourceError||'','');
});

test('open(roadmap, item) focuses that item\'s own row and, moved from inside the dialog, still returns focus to the first opener',async t=>{
  const {ui,get}=setupPage(t);
  // Only open/select/focus are under test: the roadmap renders into a content node the fake DOM can query.
  const content=get('learningContent');delete content.querySelectorAll;delete content.querySelector;delete content.append;
  ui.sync=()=>{};ui.refresh=async()=>{Object.assign(ui,{roadmap:ROADMAP,loaded:true,state:{revision:0,records:[],progress:{},chats:[]}});};
  const opener=get('openLearning');opener.isConnected=true;opener.focus();
  await ui.open('roadmap');
  content.querySelectorAll('button')[0].focus();
  await ui.open('roadmap','v5-ex-p5c-handcalc');
  const row=document.activeElement,stage=row.closest('[data-phase-id]');
  assert.equal(row.dataset.resourceId,'v5-ex-p5c-handcalc');
  assert.equal(stage.dataset.phaseId,'learning-phase-5c');
  assert.equal(stage.open,true);
  assert.deepEqual(row.scrolledIntoView,{block:'center'});
  get('closeLearning').onclick();
  assert.equal(document.activeElement,opener);
});

test('the scroll inset follows the header height when its subtitle wraps',t=>{
  const {header,sizes,styles}=setupPage(t);
  let height=100;
  header.getBoundingClientRect=()=>({height});
  const resized=sizes.get(header);
  resized();
  assert.equal(styles.get('--roadmap-header-height'),'100px');
  height=136;
  resized();
  assert.equal(styles.get('--roadmap-header-height'),'136px');
});
