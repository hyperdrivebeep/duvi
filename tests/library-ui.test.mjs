import test from 'node:test';
import assert from 'node:assert/strict';
import {LibraryUI} from '../src/library-ui.mjs';
import {all, createRoot, installDom} from './fake-dom.mjs';

function harness(t){
  const originalDocument=globalThis.document,originalOption=globalThis.Option;
  const select={value:'A',replaceChildren(){this.value='';}};
  globalThis.document={getElementById:()=>select};
  globalThis.Option=class{constructor(label,value){this.label=label;this.value=value;}};
  t.after(()=>{globalThis.document=originalDocument;globalThis.Option=originalOption;});
  const empty=[];
  const ui=Object.create(LibraryUI.prototype);Object.assign(ui,{rows:[],folders:[],refreshVersion:0,empty:false,render(){},onEmpty:(value,leftovers)=>{empty.push(value);ui.leftovers=leftovers;},lastOpened:()=>null});
  return {ui,select,empty};
}
test('lecture files left without a lecture list are reported with the empty state, not as a truly empty PC',async t=>{
  const {ui,empty}=harness(t);
  ui.api=async route=>route==='/api/library'?[]:route==='/api/library/leftovers'?{files:2}:{folders:[]};
  await ui.refresh();assert.deepEqual([empty,ui.leftovers],[[true],2]);
});
test('after a restore into an empty app the lecture marked as last opened opens, else the first; a normal refresh opens nothing',async t=>{
  const {ui,select}=harness(t),opened=[];
  ui.load=async key=>{opened.push(key);};
  const rows=[{number:'A',title:'A'},{number:'B',title:'B'}];
  ui.api=async route=>route==='/api/library'?rows:{folders:[]};
  ui.empty=true;ui.lastOpened=()=>'B';await ui.refreshOpening('');
  assert.deepEqual([opened,select.value],[['B'],'B']);
  ui.empty=true;ui.lastOpened=()=>'gone';await ui.refreshOpening('');
  assert.deepEqual(opened,['B','A']);
  await ui.refreshOpening('A');assert.deepEqual(opened,['B','A'],'nothing opens when the library was not empty');
});
test('an empty library is reported as empty; a failed load is an error, never an empty library',async t=>{
  const {ui,empty}=harness(t);
  ui.api=async route=>route==='/api/library'?[]:route==='/api/library/leftovers'?{files:0}:{folders:[]};
  assert.deepEqual(await ui.refresh(),[]);assert.deepEqual(empty,[true]);
  ui.api=async route=>{if(route==='/api/library')throw Object.assign(new Error('처리 중 오류가 발생했습니다.'),{status:500});return {folders:[]};};
  await assert.rejects(ui.refresh(),{status:500});assert.deepEqual(empty,[true],'no empty state from a failure');
  ui.api=async route=>route==='/api/library'?[{number:'1',title:'A'}]:{folders:[]};
  await ui.refresh();assert.deepEqual(empty,[true,false]);
});
test('background refresh keeps a lecture selected while library requests were in flight',async t=>{
  const {ui,select}=harness(t);let release;
  const gate=new Promise(resolve=>release=resolve);
  ui.api=async route=>{await gate;return route==='/api/library'?[{number:'A',title:'A'},{number:'B',title:'B'}]:{folders:[]};};
  const refresh=ui.refresh('A');select.value='B';release();await refresh;
  assert.equal(select.value,'B');
});
test('late older refresh cannot replace a newer folder and lecture snapshot',async t=>{
  const {ui}=harness(t);let release;const gate=new Promise(resolve=>release=resolve);
  ui.api=async route=>{await gate;return route==='/api/library'?[{number:'A',title:'old'}]:{folders:[]};};
  const older=ui.refresh('A');
  ui.api=async route=>route==='/api/library'?[{number:'A',title:'new'}]:{folders:[{id:'new'}]};
  await ui.refresh('A');release();await older;
  assert.equal(ui.rows[0].title,'new');assert.equal(ui.folders[0].id,'new');
});


// One stage with a legacy core and a legacy optional reading, a v5-added core in-app exercise (no lecture, no URL)
// and a v5-added recommended item.
const roadmap = {phases: [{id: 'learning-phase-9', title: '9. 시험 단계', resources: [
  {id: 'core-a', title: '핵심 A', level: 'core', url: 'https://example.org/a'},
  {id: 'optional-b', title: '선택 B', level: 'optional', url: 'https://example.org/b'},
  {id: 'v5-c', title: '추가 핵심 실습 C', level: 'core', addedIn: 5},
  {id: 'v5-d', title: '추가 권장 D', level: 'recommended', addedIn: 5, url: 'https://example.org/d'},
]}]};

/** The rendered folder row: its primary count, the whole line and the meter. Each call restores its own fake DOM. */
function folderRow(progress) {
  const restore = installDom();
  try {
    const nodes = new Map(), byId = id => nodes.get(id) || nodes.set(id, Object.assign(createRoot(), {value: ''})).get(id);
    document.getElementById = byId;
    document.querySelectorAll = () => [];
    const ui = Object.create(LibraryUI.prototype);
    Object.assign(ui, {rows: [], folders: [{id: 'learning-phase-9', name: '9. 시험 단계', lectureIds: []}], collapsed: new Set(), learning: {roadmap, progress}});
    ui.render();
    const row = all(byId('libraryList'), node => node.className === 'folder-learning-progress')[0], meter = row.children[1];
    return {primary: row.children[0].textContent, line: row.textContent, meter: [meter.value, meter.max]};
  } finally { restore(); }
}

test('a stage folder row leads with the core count its check is derived from; legacy and added totals follow', () => {
  assert.deepEqual(folderRow({}), {primary: '핵심 0/2', line: '핵심 0/2 · 처음 계획한 자료 0/2 · 새로 더한 자료 0/2', meter: [0, 2]});
  // Every core item done while the legacy optional and added recommended items stay open: complete, 2/2.
  assert.deepEqual(folderRow({'core-a': {completed: true}, 'v5-c': {completed: true}}),
    {primary: '✓ 핵심 2/2', line: '✓ 핵심 2/2 · 처음 계획한 자료 1/2 · 새로 더한 자료 1/2', meter: [2, 2]});
  // Every legacy item done but the added core exercise open: no check, and the core count says why.
  assert.deepEqual(folderRow({'core-a': {completed: true}, 'optional-b': {completed: true}}),
    {primary: '핵심 1/2', line: '핵심 1/2 · 처음 계획한 자료 2/2 · 새로 더한 자료 0/2', meter: [1, 2]});
});

test('the folder row\'s fake DOM is gone once the row is read', () => {
  const before = globalThis.document;
  folderRow({});
  folderRow({'core-a': {completed: true}});
  assert.equal(globalThis.document, before);
});

/** The folder dialog's nodes by id, a LibraryUI editing `folder`, and the API calls it makes. */
function folderDialog(folder,folders){
  const restore=installDom(),nodes=new Map(),calls=[];
  const byId=id=>nodes.get(id)||nodes.set(id,Object.assign(createRoot(),{id,hidden:false,disabled:false})).get(id);
  document.getElementById=byId;
  const ui=Object.create(LibraryUI.prototype);
  Object.assign(ui,{editingFolder:folder,folders,api:async(route,body)=>{calls.push([route,body]);return {};},refresh:async()=>[],closeDialog:id=>calls.push(['close',id])});
  return {ui,byId,calls,restore};
}
test('폴더 삭제 asks first: 취소 sends nothing and returns to the manage state; only the confirm button deletes',async()=>{
  const folder={id:'f1',name:'MIT Python',lectureIds:['1','2','3']},{ui,byId,calls,restore}=folderDialog(folder,[folder,{id:'f2',name:'다른 폴더',lectureIds:['3']}]);
  try{
    ui.askDeleteFolder(true);
    assert.equal(byId('folderDeleteConfirm').hidden,false);assert.equal(byId('folderActions').hidden,true);assert.equal(byId('folderName').disabled,true);
    assert.equal(document.activeElement,byId('cancelDeleteFolder'),'focus lands on 취소, not on the delete');
    assert.match(byId('folderDeleteDetail').textContent,/3/);assert.match(byId('folderDeleteDetail').textContent,/2/);
    ui.askDeleteFolder(false);
    assert.equal(byId('folderDeleteConfirm').hidden,true);assert.equal(byId('folderActions').hidden,false);assert.equal(byId('folderName').disabled,false);
    assert.equal(document.activeElement,byId('deleteFolder'));assert.deepEqual(calls,[]);
    ui.askDeleteFolder(true);await ui.deleteFolder();
    assert.deepEqual(calls,[['/api/folders/delete',{id:'f1'}],['close','folderDialog']]);
  }finally{restore();}
});
