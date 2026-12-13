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
  const ui=Object.create(LibraryUI.prototype);Object.assign(ui,{rows:[],folders:[],refreshVersion:0,render(){}});
  return {ui,select};
}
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


// One stage with a legacy core and a legacy optional reading, and one v5-added core and recommended item.
const roadmap = {phases: [{id: 'learning-phase-9', title: '9. 시험 단계', resources: [
  {id: 'core-a', title: '핵심 A', level: 'core', url: 'https://example.org/a'},
  {id: 'optional-b', title: '선택 B', level: 'optional', url: 'https://example.org/b'},
  {id: 'v5-c', title: '추가 핵심 C', level: 'core', addedIn: 5},
  {id: 'v5-d', title: '추가 권장 D', level: 'recommended', addedIn: 5, url: 'https://example.org/d'},
]}]};

/** The rendered folder row's text. Each call restores its own fake DOM. */
function folderRow(progress) {
  const restore = installDom();
  try {
    const nodes = new Map(), byId = id => nodes.get(id) || nodes.set(id, Object.assign(createRoot(), {value: ''})).get(id);
    document.getElementById = byId;
    document.querySelectorAll = () => [];
    const ui = Object.create(LibraryUI.prototype);
    Object.assign(ui, {rows: [], folders: [{id: 'learning-phase-9', name: '9. 시험 단계', lectureIds: []}], collapsed: new Set(), learning: {roadmap, progress}});
    ui.render();
    return all(byId('libraryList'), node => node.className === 'folder-learning-progress')[0].children[0].textContent;
  } finally { restore(); }
}

test('a stage folder row counts legacy and v5-added resources apart and checks only when the core is done', () => {
  assert.equal(folderRow({}), '기존 자료 0/2개 완료 · 0% · 추가 자료 0/2');
  // Every core item done, the optional and recommended ones open: the stage is complete.
  assert.equal(folderRow({'core-a': {completed: true}, 'v5-c': {completed: true}}), '✓ 기존 자료 1/2개 완료 · 50% · 추가 자료 1/2');
  // All legacy items done but the added core exercise open: not complete.
  assert.equal(folderRow({'core-a': {completed: true}, 'optional-b': {completed: true}}), '기존 자료 2/2개 완료 · 100% · 추가 자료 0/2');
});

test('the folder row\'s fake DOM is gone once the row is read', () => {
  const before = globalThis.document;
  folderRow({});
  folderRow({'core-a': {completed: true}});
  assert.equal(globalThis.document, before);
});
