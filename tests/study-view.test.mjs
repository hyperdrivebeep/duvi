import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {revealsControls,holdsControls,hideControls,setupStudyView,captionFollowLine} from '../src/study-view.mjs';
import {transcriptStep} from '../src/transcript-keys.mjs';
import {cueAt,cueBefore} from '../src/core.mjs';

test('in a gap between sentences the 대본 Tab stop is the sentence before the gap, not the first line',()=>{
  const cues=[{start:0,end:4},{start:2155,end:2158.6},{start:2163.3,end:2170}];
  assert.equal(cueAt(cues,2160),-1,'2160 s (36:00) falls between two sentences');
  assert.equal(cueBefore(cues,2160),1);assert.equal(cueBefore(cues,2156),1);assert.equal(cueBefore(cues,2163.3),2);
  assert.equal(cueBefore([{start:5,end:6}],1),-1,'before the first sentence there is none');
});

function studyFixture(t,heights=[]){
  const nodes=new Map();
  const observers=[];
  const $=id=>{
    if(!nodes.has(id))nodes.set(id,{dataset:{},style:{getPropertyValue(){return '';},setProperty(){},removeProperty(){}},
      classList:{remove(){}},setAttribute(){},querySelector(){},querySelectorAll:()=>[],
      addEventListener(){},selectedOptions:[]});
    return nodes.get(id);
  };
  const rows=heights.map((_,index)=>({getBoundingClientRect:()=>({height:heights[index]}),listeners:{},
    addEventListener(type,listener){(this.listeners[type]??=[]).push(listener);}}));
  const dock=$('captionDock'),dockProperties=new Map();
  dock.style.setProperty=(key,value)=>dockProperties.set(key,value);
  $('stage').querySelectorAll=()=>rows;
  $('stage').querySelector=selector=>({'.caption-dock':dock,'.captions':$('captions'),
    '.media-slot':{getBoundingClientRect:()=>({height:400}),querySelector:()=>({paused:true,addEventListener(){}})}}[selector]);
  $('studySettingsPanel').parentElement=$('studySettingsParent');
  const prefs=new Map([['duvi-caption-placement','"top"']]);
  for(const [key,value] of Object.entries({document:{getElementById:$,documentElement:{scrollHeight:800},querySelectorAll:()=>[],addEventListener(){}},innerHeight:800,
    ResizeObserver:class {constructor(callback){observers.push(callback);}observe(){}},getComputedStyle:node=>({lineHeight:node.lineHeight}),matchMedia:()=>({matches:true}),addEventListener(){},requestAnimationFrame(){},
    localStorage:{getItem:key=>prefs.get(key)??null,setItem:(key,value)=>prefs.set(key,value)}})){
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):delete globalThis[key]);
  }
  return {$,view:setupStudyView({}),dockProperties,observers,rows};
}
test('a capped caption shows the spoken line by elapsed time, one line of context when three fit, never past its end',()=>{
  assert.deepEqual([0,0.3,0.6,0.99,1.2].map(progress=>captionFollowLine({lines:4,shown:2,progress})),[0,1,2,2,2]);
  assert.deepEqual([0,0.4,0.5,1].map(progress=>captionFollowLine({lines:5,shown:3,progress})),[0,1,1,2]);
  assert.equal(captionFollowLine({lines:3,shown:3,progress:0.9}),0);
  assert.equal(captionFollowLine({lines:2,shown:3,progress:0.9}),0);
});
test('scrolling a caption row by hand holds both rows for the rest of the sentence; the next sentence starts at the top and follows',t=>{
  const {view,rows}=studyFixture(t,[57,66]);
  Object.assign(rows[0],{clientHeight:57,scrollTop:0,lastElementChild:{lineHeight:'28.5px',offsetHeight:114}});
  Object.assign(rows[1],{clientHeight:66,scrollTop:0,lastElementChild:{lineHeight:'33px',offsetHeight:99}});
  const tops=()=>rows.map(row=>row.scrollTop);
  view.followCaptions(0.6);assert.deepEqual(tops(),[57,33]);
  rows[1].listeners.keydown[0]({key:'a'});view.followCaptions(0.2);assert.deepEqual(tops(),[0,0]);
  rows[0].listeners.wheel[0]();rows[0].scrollTop=28.5;view.followCaptions(0.9);assert.deepEqual(tops(),[28.5,0]);
  view.startSentence();assert.deepEqual(tops(),[0,0]);
  view.followCaptions(0.6);assert.deepEqual(tops(),[57,33]);
  rows[1].listeners.keydown[0]({key:'PageDown'});view.followCaptions(0.2);assert.deepEqual(tops(),[57,33]);
  rows[0].clientWidth=760;view.startSentence();rows[0].listeners.pointerdown[0]({offsetX:765});view.followCaptions(0.6);assert.deepEqual(tops(),[0,0]);
});
test('a plain click or tap on a row, or a wheel or Space over a row that fits, keeps following; a wheel over an overflowing row holds',t=>{
  const {view,rows}=studyFixture(t,[57,66]);
  Object.assign(rows[0],{clientHeight:57,clientWidth:760,scrollTop:0,lastElementChild:{lineHeight:'28.5px',offsetHeight:114}});
  Object.assign(rows[1],{clientHeight:66,clientWidth:760,scrollTop:0,lastElementChild:{lineHeight:'33px',offsetHeight:66}});
  const tops=()=>rows.map(row=>row.scrollTop);
  rows[0].listeners.pointerdown[0]({offsetX:300});rows[1].listeners.pointerdown[0]({offsetX:300});
  rows[1].listeners.wheel[0]();rows[1].listeners.keydown[0]({key:' '});
  view.followCaptions(0.6);assert.deepEqual(tops(),[57,0]);
  rows[0].listeners.wheel[0]();view.followCaptions(0.2);assert.deepEqual(tops(),[57,0]);
});
test('a touch drag, ArrowDown, Home, End and Space on an overflowing caption row hold it for the sentence like the wheel does',t=>{
  const {view,rows}=studyFixture(t,[57,66]);
  Object.assign(rows[0],{clientHeight:57,scrollTop:0,lastElementChild:{lineHeight:'28.5px',offsetHeight:114}});
  Object.assign(rows[1],{clientHeight:66,scrollTop:0,lastElementChild:{lineHeight:'33px',offsetHeight:99}});
  const tops=()=>rows.map(row=>row.scrollTop);
  const holds=[()=>rows[0].listeners.touchmove[0](),...['ArrowDown','Home','End',' '].map(key=>()=>rows[1].listeners.keydown[0]({key}))];
  for(const hold of holds){view.startSentence();hold();view.followCaptions(0.6);assert.deepEqual(tops(),[0,0]);}
  view.startSentence();view.followCaptions(0.6);assert.deepEqual(tops(),[57,33]);
});
test('a partly shown line does not count as visible and rounded heights still count whole lines, so the last line is reached',t=>{
  const {view,rows}=studyFixture(t,[72,85]);
  // 72px shows 2.5 of 4 lines: the sentence end scrolls to the row's real bottom instead of stopping one line short.
  Object.assign(rows[0],{clientHeight:72,scrollTop:0,lastElementChild:{lineHeight:'28.5px',offsetHeight:114}});
  // A three-line row rounded down to 85px still shows three lines, and 113px of text (subpixel rounding) is four lines.
  Object.assign(rows[1],{clientHeight:85,scrollTop:0,lastElementChild:{lineHeight:'28.5px',offsetHeight:113}});
  view.followCaptions(0.3);assert.deepEqual(rows.map(row=>row.scrollTop),[28.5,0]);
  view.followCaptions(0.99);assert.deepEqual(rows.map(row=>row.scrollTop),[42,28]);
});
test('each caption row longer than its cap scrolls by whole lines to the spoken part, a fitting row stays at the top',t=>{
  const {view,rows}=studyFixture(t,[57,99]);
  Object.assign(rows[0],{clientHeight:57,scrollTop:0,lastElementChild:{lineHeight:'28.5px',offsetHeight:114}});
  Object.assign(rows[1],{clientHeight:99,scrollTop:33,lastElementChild:{lineHeight:'33px',offsetHeight:99}});
  view.followCaptions(0.6);
  assert.deepEqual(rows.map(row=>row.scrollTop),[57,0]);
});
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

const target=(matches,extra={})=>({type:'pointermove',...extra,target:{closest:selector=>matches(selector)?{}:null}});
test('Tab reveals fullscreen controls from anywhere, the transcript and note fields included; arrows, letters and Space do not',()=>{
  for(const where of [()=>false,selector=>selector.includes('textarea'),selector=>selector.includes('.transcript-panel')])
    assert.equal(revealsControls(target(where,{type:'keydown',key:'Tab'})),true);
  for(const key of ['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','r','k',' ','PageDown'])
    assert.equal(revealsControls(target(()=>false,{type:'keydown',key})),false);
});
test('in the 대본 list ↑/↓ move one line and stop at the ends, Home/End jump to them; Tab, ←/→, Enter and letters are not its keys',()=>{
  assert.deepEqual(['ArrowUp','ArrowDown','Home','End'].map(key=>transcriptStep(key,4,10)),[3,5,0,9]);
  assert.deepEqual([transcriptStep('ArrowUp',0,10),transcriptStep('ArrowDown',9,10)],[0,9]);
  for(const key of ['Tab','ArrowLeft','ArrowRight','Enter',' ','r','PageDown'])assert.equal(transcriptStep(key,4,10),null);
  assert.equal(transcriptStep('ArrowDown',0,0),null);
});
test('a pointer reveals fullscreen controls except while typing, in the notes panel, or resting on the handle',()=>{
  assert.equal(revealsControls(target(()=>false)),true);
  assert.equal(revealsControls({type:'pointerdown',target:null}),true);
  for(const part of ['textarea','.transcript-panel','#showStudyControls'])assert.equal(revealsControls(target(selector=>selector.includes(part))),false);
});
test('FS-1: the fullscreen toolbar is a grid band and hiding hides only its buttons; the handle sits at the band\'s left',async()=>{
  const css=await readFile(new URL('../src/study-view.css',import.meta.url),'utf8');
  const rule=selector=>css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.*+?^${}()|[\]\\>]/g,'\\$&')}\\{([^}]*)\\}`))?.[1];
  assert.match(rule('.study-focus>.toolbar'),/grid-row:1/);
  assert.doesNotMatch(rule('.study-focus>.toolbar'),/position:absolute/);
  assert.match(rule('.study-focus.controls-hidden>.toolbar>*'),/visibility:hidden/);
  assert.equal(rule('.study-focus.controls-hidden>.toolbar'),undefined);
  assert.match(rule('.study-focus .study-controls-handle'),/left:/);
  assert.doesNotMatch(rule('.study-focus .study-controls-handle'),/right:/);
  const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
  const handle=html.match(/<button id="showStudyControls"[^>]*>.*?<\/button>/)[0];
  assert.match(handle,/aria-controls="studyToolbar"/);
  assert.doesNotMatch(handle,/data-lucide="settings"/);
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
