import test from 'node:test';
import assert from 'node:assert/strict';
import {captionStatus,renderCaptionControls} from '../src/caption-status.mjs';

function state(options={},lecture={}){
  return captionStatus({lecture:{player:'youtube',cues:[{},{}],...lecture},count:0,current:0,aiReady:true,...options});
}

test('initial caption preparation and retry are not failures',()=>{
  assert.equal(state({},{cues:[],captionStatus:'pending'}).english,'영어 자막 준비 중');
  assert.equal(state({preparing:true},{cues:[],captionStatus:'failed'}).english,'영어 자막 준비 중');
  assert.equal(state({preparing:true},{captionStatus:'ready'}).english,'영어 자막 준비 중');
  assert.equal(state({preparing:true},{captionStatus:'ready'}).canTranslate,false);
  assert.equal(state({},{cues:[],captionStatus:'failed'}).english,'영어 자막 실패');
  assert.equal(state({checkError:'network'},{cues:[],captionStatus:'pending'}).english,'영어 자막 미준비');
  assert.equal(state({},{cues:[],captionStatus:'unavailable'}).english,'영어 자막 이용 불가');
  assert.equal(state({},{cues:[],captionStatus:'pending'}).canTranslate,false);
});

test('ready English is independent of whether the Korean cache has loaded or has entries',()=>{
  assert.deepEqual(state(),{english:'영어 자막 준비됨',korean:'한국어 저장 없음',canTranslate:true,showInFullscreen:false});
  assert.equal(state({count:null}).korean,'한국어 저장 확인 중');
  assert.equal(state({count:undefined}).korean,'한국어 저장 확인 불가');
  assert.equal(state({count:1}).korean,'한국어 1 / 2문장 저장됨');
  assert.equal(state({count:1,saved:'번역됨'}).canTranslate,false);
  assert.equal(state({current:-1}).canTranslate,false);
  assert.equal(state({running:true}).canTranslate,false);
  assert.equal(state({aiReady:false}).canTranslate,false);
  assert.match(state({aiReady:false}).korean,/ChatGPT 계정·모델 필요/);
  assert.equal(state({},{player:'native'}),null);
});

test('fullscreen status is reserved for failures, not preparation or missing login',()=>{
  for(const options of [{count:undefined},{chrome:true,availability:'unavailable'},
    {chrome:true,availability:'unknown'},{translationFailed:true}])assert.equal(state(options).showInFullscreen,true);
  for(const options of [{count:null},{aiReady:false},{running:true},{chrome:true,availability:'checking'}]){
    assert.equal(state(options).showInFullscreen,false);
  }
  for(const captionStatus of ['failed','unavailable']){
    assert.equal(state({},{cues:[],captionStatus}).showInFullscreen,true);
    assert.equal(state({preparing:true},{cues:[],captionStatus}).showInFullscreen,false);
  }
  assert.equal(state({checkError:'network'},{cues:[],captionStatus:'pending'}).showInFullscreen,true);
  assert.equal(state({},{cues:[],captionStatus:'pending'}).showInFullscreen,false);
});

test('inline and settings caption controls share status, range, and availability',()=>{
  const control=()=>({attrs:{},getAttribute(key){return this.attrs[key];},setAttribute(key,value){this.attrs[key]=value;}});
  const context={dataset:{}},info={},button=control(),stop={},settings={group:{},info:{},button:control(),stop:{},panel:{},opener:{}};
  const paint=(state,text,label,canStop=false)=>renderCaptionControls({state,text,label,context,info,button,settings,stop,canStop});
  const label='현재 구간 번역 (00:14–00:19)';
  paint(state(),'영어 자막 준비됨',label);
  assert.equal(context.dataset.error,'false');
  assert.equal(settings.group.hidden,false);
  assert.equal(settings.info.textContent,info.textContent);
  assert.equal(settings.button.getAttribute('aria-label'),label);
  assert.equal(button.getAttribute('aria-label'),label);
  assert.equal(settings.button.disabled,false);
  assert.equal(settings.stop.hidden,true);
  paint(state({running:true}),'번역 중',label,true);
  assert.equal(stop.hidden,false);
  assert.equal(settings.stop.hidden,false);
  paint(state({translationFailed:true,running:true}),'번역 오류',label);
  assert.equal(context.dataset.error,'true');
  assert.equal(info.textContent,'번역 오류');
  assert.equal(settings.info.textContent,'번역 오류');
  assert.equal(settings.button.disabled,true);
  assert.equal(button.disabled,true);
  assert.equal(stop.hidden,true);
  assert.equal(settings.stop.hidden,true);
  paint(null);
  assert.equal(context.hidden,true);
  assert.equal(settings.group.hidden,true);
});

test('Chrome local translation is enabled only when its Translator can be used',()=>{
  for(const availability of ['available','downloadable','downloading']){
    assert.equal(state({chrome:true,aiReady:false,availability}).canTranslate,true);
    assert.equal(state({chrome:true,availability,working:true}).canTranslate,false);
  }
  for(const availability of ['unavailable','checking','unknown']){
    assert.equal(state({chrome:true,availability}).canTranslate,false);
    assert.match(state({chrome:true,availability}).korean,/Chrome 번역/);
  }
});
test('the inline translate and stop buttons keep keyboard focus on the status line',()=>{
  const ownerDocument={activeElement:null};
  const control=()=>({ownerDocument,disabled:false,hidden:false,focus(){ownerDocument.activeElement=this;},
    getAttribute(){},setAttribute(){}});
  const settings={group:{},panel:{hidden:true},info:{},button:control(),stop:control(),opener:control()};
  const context={dataset:{}},info=control(),button=control(),stop=control();
  const paint=(canTranslate,canStop,startingSection=false)=>renderCaptionControls({
    state:{canTranslate,showInFullscreen:false},text:'영어 자막 준비됨',label:'번역',context,info,button,settings,stop,canStop,startingSection
  });
  button.focus();
  paint(false,false,true);
  assert.equal(ownerDocument.activeElement,info,'the status line holds focus while the section starts');
  paint(false,true,true);
  assert.equal(ownerDocument.activeElement,stop);
  paint(true,false);
  assert.equal(ownerDocument.activeElement,button);
  stop.focus();
  paint(false,false);
  assert.equal(ownerDocument.activeElement,info);
});
test('settings focus follows an asynchronous section start and stop without stealing focus',()=>{
  const ownerDocument={activeElement:null};
  const control=()=>({ownerDocument,disabled:false,hidden:false,focus(){ownerDocument.activeElement=this;},
    getAttribute(){},setAttribute(){}});
  const settings={group:{},panel:{hidden:false},info:{},button:control(),stop:control(),opener:control()};
  const context={dataset:{}},info={},button=control(),stop=control();
  const paint=(canTranslate,canStop,startingSection=false)=>renderCaptionControls({
    state:{canTranslate,showInFullscreen:true},text:'전체 오류 문구',label:'번역',context,info,button,settings,stop,canStop,startingSection
  });
  settings.button.focus();
  paint(false,false,true);
  assert.equal(ownerDocument.activeElement,settings.opener);
  paint(false,true,true);
  assert.equal(ownerDocument.activeElement,settings.stop);
  paint(true,false);
  assert.equal(ownerDocument.activeElement,settings.button);
  assert.equal(info.title,'전체 오류 문구');
  paint(false,false,true);
  const elsewhere=control();elsewhere.focus();
  paint(false,true);
  assert.equal(ownerDocument.activeElement,elsewhere);
  settings.stop.focus();
  paint(false,false);
  assert.equal(ownerDocument.activeElement,settings.opener);
});
