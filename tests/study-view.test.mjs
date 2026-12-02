import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {revealsControls,holdsControls,hideControls,setupStudyView} from '../src/study-view.mjs';

function studyFixture(t,heights=[]){
  const nodes=new Map();
  const observers=[];
  const $=id=>{
    if(!nodes.has(id))nodes.set(id,{dataset:{},style:{getPropertyValue(){return '';},setProperty(){},removeProperty(){}},
      classList:{remove(){}},setAttribute(){},querySelector(){},querySelectorAll:()=>[],
      addEventListener(){},selectedOptions:[]});
    return nodes.get(id);
  };
  const rows=heights.map((_,index)=>({getBoundingClientRect:()=>({height:heights[index]})}));
  const dock=$('captionDock'),dockProperties=new Map();
  dock.style.setProperty=(key,value)=>dockProperties.set(key,value);
  $('stage').querySelectorAll=()=>rows;
  $('stage').querySelector=selector=>({'.caption-dock':dock,'.captions':$('captions'),
    '.media-slot':{getBoundingClientRect:()=>({height:400})}}[selector]);
  $('studySettingsPanel').parentElement=$('studySettingsParent');
  const prefs=new Map([['duvi-caption-placement','"top"']]);
  for(const [key,value] of Object.entries({document:{getElementById:$,documentElement:{scrollHeight:800},querySelectorAll:()=>[],addEventListener(){}},innerHeight:800,
    ResizeObserver:class {constructor(callback){observers.push(callback);}observe(){}},matchMedia:()=>({matches:true}),addEventListener(){},requestAnimationFrame(){},
    localStorage:{getItem:key=>prefs.get(key)??null,setItem:(key,value)=>prefs.set(key,value)}})){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key]);
  }
  return {$,view:setupStudyView({}),dockProperties,observers};
}
test('dock holds the tallest caption heights as spare space after both captions and status',t=>{
  const heights=[57,66],{dockProperties,observers}=studyFixture(t,heights);
  const [holdCaptions]=observers;
  holdCaptions();
  assert.equal(dockProperties.get('--caption-spare'),'0px');
  heights.splice(0,2,28.5,33);holdCaptions();
  assert.equal(dockProperties.get('--caption-spare'),'61.5px');
  heights.splice(0,2,85.5,33);holdCaptions();
  assert.equal(dockProperties.get('--caption-spare'),'33px');
});
test('desktop yields to caption overflow up to 160px, then caps inner caption rows',t=>{
  const {$,observers}=studyFixture(t,[85.5,99]);
  const mediaCaps=[];
  $('stage').style.setProperty=(key,value)=>mediaCaps.push([key,value]);
  observers[0]();
  document.documentElement.scrollHeight=880;
  observers[0]();
  assert.equal($('captionDock').dataset.tight,undefined);
  document.documentElement.scrollHeight=1007;
  observers[0]();
  assert.equal($('captionDock').dataset.tight,'true');
  assert.deepEqual(mediaCaps,[['--media-fit','320px'],['--media-fit','240px']]);
});
test('YouTube forces the actual stage to dock subtitles without overwriting the native placement',t=>{
  const {$,view}=studyFixture(t);
  view.setMedia(false);assert.equal($('stage').dataset.captionPlacement,'top');
  view.setMedia(true);assert.equal($('stage').dataset.captionPlacement,'dock');
  view.setMedia(false);assert.equal($('stage').dataset.captionPlacement,'top');
});
test('the video overlay fullscreen button is hidden only for YouTube, leaving its separate entry',async t=>{
  const {$,view}=studyFixture(t);
  view.setMedia(true);
  assert.equal($('videoFullscreen').hidden,true);
  assert.equal(typeof $('fullscreen').onclick,'function');
  view.setMedia(false);assert.equal($('videoFullscreen').hidden,false);
  const css=await readFile(new URL('../src/study-view.css',import.meta.url),'utf8');
  assert.match(css,/\.video-fullscreen\[hidden\][^{]*\{display:none\}/);
});

const target=matches=>({target:{closest:selector=>matches(selector)?{}:null}});
test('typing in a note field keeps fullscreen controls hidden; other keys reveal them',()=>{
  assert.equal(revealsControls(target(selector=>selector.includes('textarea'))),false);
  assert.equal(revealsControls(target(()=>false)),true);
  assert.equal(revealsControls({target:null}),true);
});
test('the top-edge reveal band leaves the notes panel column uncovered',async()=>{
  const css=await readFile(new URL('../src/study-view.css',import.meta.url),'utf8');
  const panelWidth=css.match(/\.stage\.study-focus\.has-transcript\{grid-template-columns:minmax\(0,1fr\) (\d+px)\}/)[1];
  assert.match(css,new RegExp(`\\.study-focus\\.has-transcript\\.controls-hidden::after\\{right:${panelWidth}\\}`));
});
test('pointing or clicking in the notes panel keeps fullscreen controls hidden',()=>{
  assert.equal(revealsControls(target(selector=>selector.includes('.transcript-panel'))),false);
});
test('only keyboard focus or a non-button control in the toolbar holds fullscreen controls open',()=>{
  const focused=({tag,visible})=>({matches:selector=>selector===':focus-visible'?visible:selector==='button'&&tag==='button'});
  assert.equal(holdsControls(focused({tag:'button',visible:false})),false);
  assert.equal(holdsControls(focused({tag:'button',visible:true})),true);
  assert.equal(holdsControls(focused({tag:'select',visible:false})),true);
  assert.equal(holdsControls(null),false);
});
test('hiding the toolbar after a click on its button stays hidden instead of the lost focus revealing it again',()=>{
  const classes=new Set(),attributes={},saved=globalThis.document,button={};
  // Like the page: focus leaving a toolbar button fires focusout, whose handler reveals the toolbar.
  const stage={classList:{add:name=>classes.add(name),remove:name=>classes.delete(name)},focus(){if(document.activeElement===button)classes.delete('controls-hidden');document.activeElement=stage;}};
  const toolbar={contains:node=>node===button},handle={setAttribute:(name,value)=>{attributes[name]=value;}};
  try{
    globalThis.document={activeElement:button};
    hideControls(stage,toolbar,handle);
    assert.equal(classes.has('controls-hidden'),true);assert.equal(document.activeElement,stage);assert.equal(attributes['aria-expanded'],'false');
  }finally{globalThis.document=saved;}
});
