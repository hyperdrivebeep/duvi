import test from 'node:test';
import assert from 'node:assert/strict';
import {MediaPlayer,youtubePlayerVars,youtubeStallURL} from '../src/media.mjs';
test('late readiness, state, speed, autoplay and errors from a destroyed YouTube player are ignored',async t=>{
  const embeds=[];
  class FakePlayer{
    constructor(_,options){this.events=options.events;embeds.push(this);}
    pauseVideo(){}
    destroy(){this.destroyed=true;}
  }
  for(const [name,value] of Object.entries({window:{YT:{Player:FakePlayer}},YT:{Player:FakePlayer},
    document:{createElement:()=>({})},setInterval:()=>0,location:{origin:'http://localhost'}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  const native=Object.assign(new EventTarget(),{pause(){},load(){},removeAttribute(){}});
  const player=new MediaPlayer(native,{replaceChildren(){}});
  const observed=[];
  for(const name of ['timeupdate','ratechange','playblocked','error'])player.addEventListener(name,()=>observed.push(name));
  const first=player.load({player:'youtube',youtubeId:'first'});await Promise.resolve();
  const second=player.load({player:'youtube',youtubeId:'second'});await Promise.resolve();
  const [old,current]=embeds;
  assert.equal(old.destroyed,true);
  old.events.onReady();await first;assert.equal(player.ready,false);
  current.events.onReady();await second;assert.equal(player.ready,true);
  old.events.onStateChange({data:1});old.events.onPlaybackRateChange();old.events.onAutoplayBlocked();old.events.onError({data:153});
  assert.equal(player.ready,true);assert.equal(player.paused,true);assert.equal(player.lastError,'');assert.deepEqual(observed,[]);
  current.events.onStateChange({data:1});current.events.onPlaybackRateChange();current.events.onAutoplayBlocked();current.events.onError({data:150});
  assert.equal(player.ready,false);assert.match(player.lastError,/150/);
  assert.deepEqual(observed,['timeupdate','ratechange','playblocked','error']);
});
test('the supported embed parameters retain YouTube identity and do not force captions',()=>{
  const origin='http://127.0.0.1:6202';
  assert.deepEqual(youtubePlayerVars(origin),{origin,enablejsapi:1,playsinline:1,controls:0,fs:0,rel:0,iv_load_policy:3,disablekb:1,cc_lang_pref:'en'});
});

test('the embed captions module is turned off each time it loads, only for the current player',async t=>{
  const embeds=[];
  class FakePlayer{
    constructor(_,options){this.events=options.events;this.modules=['captions'];this.calls=[];embeds.push(this);}
    getOptions(){return [...this.modules];}
    setOption(...args){this.calls.push(['setOption',...args]);}
    unloadModule(name){this.calls.push(['unloadModule',name]);this.modules=this.modules.filter(m=>m!==name);}
    pauseVideo(){}
    destroy(){}
  }
  for(const [name,value] of Object.entries({window:{YT:{Player:FakePlayer}},YT:{Player:FakePlayer},
    document:{createElement:()=>({})},setInterval:()=>0,location:{origin:'http://localhost'}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  const native=Object.assign(new EventTarget(),{pause(){},load(){},removeAttribute(){}});
  const player=new MediaPlayer(native,{replaceChildren(){}});
  const first=player.load({player:'youtube',youtubeId:'first'});await Promise.resolve();
  const second=player.load({player:'youtube',youtubeId:'second'});await Promise.resolve();
  const [old,current]=embeds;
  old.events.onReady();current.events.onReady();await first;await second;
  old.events.onApiChange();
  assert.deepEqual(old.calls,[]);
  assert.deepEqual(current.calls,[],'a late event from the replaced player does nothing');
  const off=[['setOption','captions','track',{}],['unloadModule','captions']];
  current.events.onApiChange();
  assert.deepEqual(current.calls,off);
  current.events.onApiChange();
  assert.deepEqual(current.calls,off,'nothing to do once the module is gone');
  current.modules.push('captions');current.events.onApiChange();
  assert.deepEqual(current.calls,[...off,...off],'a reloaded module is turned off again');
});

async function stallFixture(t,{provider='youtube',position=0,visibility='visible'}={}){
  let now=0;
  const timers=new Map(),embeds=[],notices=[],diagnostics=[];
  class FakePlayer{
    constructor(_,options){this.events=options.events;this.time=position;this.plays=0;this.seeks=[];embeds.push(this);queueMicrotask(this.events.onReady);}
    playVideo(){this.plays++;this.events.onStateChange({data:3});}
    pauseVideo(){}
    getCurrentTime(){return this.time;}
    getDuration(){return 600;}
    setPlaybackRate(){}
    setVolume(){}
    mute(){}
    unMute(){}
    seekTo(value){this.seeks.push(value);}
    destroy(){this.destroyed=true;}
  }
  for(const [name,value] of Object.entries({window:{YT:{Player:FakePlayer}},YT:{Player:FakePlayer},
    document:{createElement:()=>({}),visibilityState:visibility},setInterval:()=>0,location:{origin:'http://localhost'}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true,writable:true});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  t.mock.method(console,'info',(...args)=>diagnostics.push(args));
  const native=Object.assign(new EventTarget(),{pause(){},play(){},load(){},removeAttribute(){},currentTime:position,duration:600,readyState:2,seekable:[{}]});
  const player=new MediaPlayer(native,{replaceChildren(){}},{
    now:()=>now,schedule:(callback,delay)=>{timers.set(callback,now+delay);return callback;},cancel:callback=>timers.delete(callback)
  });
  player.addEventListener('stallchange',()=>notices.push(player.stall));
  await player.load({number:'lecture-1',player:provider,youtubeId:provider==='youtube'?'aircAruvnKk':undefined,videoUrl:'/mit.mp4'});
  return {player,native,embeds,notices,diagnostics,timers,advance(ms){
    now+=ms;
    for(const [callback,at] of timers)if(at<=now){timers.delete(callback);callback();}
  }};
}
test('stall fires once at eight seconds at 0:00, only after play is requested',async t=>{
  const f=await stallFixture(t,{visibility:'hidden'});
  f.advance(8000);assert.deepEqual(f.notices,[]);
  await f.player.play();f.advance(7999);assert.deepEqual(f.notices,[]);
  f.advance(1);f.advance(8000);
  assert.deepEqual(f.notices,[{provider:'youtube',youtubeId:'aircAruvnKk',position:0,visibilityState:'hidden'}]);
  assert.deepEqual(f.diagnostics,[['Duvi playback stall',{lectureId:'lecture-1',provider:'youtube',visibilityState:'hidden',elapsedMs:8000}]]);
});
for(const provider of ['native','youtube'])test(`${provider} replay ignores the old endpoint, retries at zero and allows normal advance`,async t=>{
  const f=await stallFixture(t,{provider,position:600});
  const sample=time=>{
    if(provider==='youtube'){f.embeds.at(-1).time=time;f.player.dispatchEvent(new Event('timeupdate'));}
    else{f.native.currentTime=time;f.native.dispatchEvent(new Event('timeupdate'));}
  };
  const finish=()=>{
    sample(600);
    if(provider==='youtube')f.embeds.at(-1).events.onStateChange({data:0});
    else{f.native.ended=true;f.native.dispatchEvent(new Event('ended'));}
  };
  finish();await f.player.play();f.advance(8000);
  assert.equal(f.player.stall?.position,0);
  await f.player.retryStall();
  if(provider==='youtube'){
    f.embeds.at(-1).events.onStateChange({data:1});
    assert.deepEqual(f.embeds.at(-1).seeks,[]);
  }else assert.equal(f.native.currentTime,600,'retry did not seek in the freshly loaded source');
  f.player.pause();finish();await f.player.play();sample(0);
  if(provider==='native')for(const event of ['seeking','seeked'])f.native.dispatchEvent(new Event(event));
  assert.equal(f.player.playRequested,true,'a rewind to the start is not progress');
  sample(.6);f.advance(8000);
  assert.equal(f.player.stall,null);
});
for(const event of ['seeking','seeked'])test(`external native ${event} cancels an armed attempt`,async t=>{
  const f=await stallFixture(t,{provider:'native',position:120});await f.player.play();
  f.native.currentTime=10;f.native.dispatchEvent(new Event(event));f.advance(8000);
  assert.equal(f.player.stall,null);
});
test('a backward YouTube time jump cancels the attempt',async t=>{
  const f=await stallFixture(t,{position:120});await f.player.play();
  f.embeds[0].time=10;f.player.dispatchEvent(new Event('timeupdate'));f.advance(8000);
  assert.equal(f.player.stall,null);
});
test('native play event arms without a Duvi play call',async t=>{
  const f=await stallFixture(t,{provider:'native',position:12});
  f.native.dispatchEvent(new Event('play'));f.advance(8000);
  assert.equal(f.player.stall?.position,12);
});
test('YouTube autoplay blocked clears the attempt before emitting its own notice',async t=>{
  const f=await stallFixture(t);await f.player.play();
  let reported=0;f.player.addEventListener('playblocked',()=>{reported++;assert.equal(f.player.playRequested,false);});
  f.embeds[0].events.onAutoplayBlocked();f.advance(8000);
  assert.equal(reported,1);assert.equal(f.player.stall,null);
  f.embeds[0].events.onStateChange({data:3});f.advance(8000);assert.ok(f.player.stall);
});
test('stall does not fire when time advances past half a second',async t=>{
  const f=await stallFixture(t);await f.player.play();
  f.embeds[0].time=.6;f.player.dispatchEvent(new Event('timeupdate'));
  assert.equal(f.timers.size,0);f.advance(8000);assert.deepEqual(f.notices,[]);
});
test('stall does not fire after the Duvi pause request',async t=>{
  const f=await stallFixture(t);await f.player.play();f.player.pause();
  f.advance(8000);assert.deepEqual(f.notices,[]);
});
test('iframe play arms a resume-position stall, and real advance clears it',async t=>{
  const f=await stallFixture(t,{position:125.9});
  f.embeds[0].events.onStateChange({data:3});f.advance(8000);
  assert.equal(f.notices[0]?.position,125.9);
  f.embeds[0].time=126.5;f.player.dispatchEvent(new Event('timeupdate'));
  assert.deepEqual(f.notices,[f.notices[0],null]);
});
test('retry recreates the embed at the requested time, plays and re-arms',async t=>{
  const f=await stallFixture(t,{position:150});await f.player.play();f.advance(8000);
  await f.player.retryStall();
  assert.equal(f.notices[1],null);
  assert.equal(f.embeds[0].destroyed,true);assert.equal(f.embeds[1].plays,1);
  f.embeds[1].events.onStateChange({data:1});assert.deepEqual(f.embeds[1].seeks,[150]);
  f.advance(7999);assert.equal(f.notices.length,2);
  f.advance(1);assert.equal(f.notices[2]?.position,150);
});
test('YouTube stall link points to the original video and requested second',()=>{
  assert.equal(youtubeStallURL({provider:'youtube',youtubeId:'aircAruvnKk',position:125.9}),'https://www.youtube.com/watch?v=aircAruvnKk&t=125s');
  assert.equal(youtubeStallURL({provider:'youtube',youtubeId:'aircAruvnKk',position:0}),'https://www.youtube.com/watch?v=aircAruvnKk&t=0s');
});
test('MIT stall has no YouTube link even when a YouTube thumbnail ID is present',async t=>{
  const f=await stallFixture(t,{provider:'native'});await f.player.play();f.advance(8000);
  assert.equal(youtubeStallURL({...f.notices[0],youtubeId:'aircAruvnKk'}),null);
});
test('stall ignores a timer from a stale player generation',async t=>{
  const f=await stallFixture(t);await f.player.play();
  // Isolate the generation check from the ordinary cancellation path.
  f.player.version++;
  f.advance(8000);assert.deepEqual(f.notices,[]);
});
test('lecture switch clears a visible stall and does not arm a new one',async t=>{
  const f=await stallFixture(t);await f.player.play();f.advance(8000);
  await f.player.load({number:'lecture-2',player:'youtube',youtubeId:'next'});
  f.advance(8000);assert.deepEqual(f.notices,[f.notices[0],null]);assert.equal(f.player.stall,null);
});
test('user seek, iframe pause, player error and destroy each cancel a stall attempt',async t=>{
  const f=await stallFixture(t);const [embed]=f.embeds;
  await f.player.play();f.player.currentTime=30;f.advance(8000);assert.deepEqual(f.notices,[]);
  await f.player.play();embed.events.onStateChange({data:2});f.advance(8000);assert.deepEqual(f.notices,[]);
  await f.player.play();f.advance(8000);assert.ok(f.player.stall);
  embed.events.onError({data:153});assert.equal(f.player.stall,null);
  await f.player.load({number:'next',player:'youtube',youtubeId:'next'});
  await f.player.play();f.player.destroy();f.advance(8000);assert.equal(f.notices.length,2);
});
test('YouTube uses the shared play, pause, seek, speed and volume adapter without loading captions',async()=>{
  const saved={window:globalThis.window,document:globalThis.document,YT:globalThis.YT,setInterval:globalThis.setInterval,location:globalThis.location};
  const calls=[];let vars;
  class FakePlayer{
    constructor(_,options){this.events=options.events;vars=options.playerVars;queueMicrotask(options.events.onReady);}
    playVideo(){calls.push('play');this.events.onStateChange({data:1});}pauseVideo(){calls.push('pause');}
    seekTo(...args){calls.push(['seek',...args]);this.events.onStateChange({data:3});}
    setPlaybackRate(rate){calls.push(['rate',rate]);}getPlaybackRate(){return 1.25;}
    getAvailablePlaybackRates(){return [1,1.25,1.5];}
    setVolume(volume){calls.push(['volume',volume]);}mute(){calls.push('mute');}unMute(){calls.push('unmute');}
  }
  try{
    const origin='http://127.0.0.1:6202';
    Object.assign(globalThis,{window:{YT:{Player:FakePlayer}},YT:{Player:FakePlayer},document:{createElement:()=>({})},setInterval:()=>0,location:{origin}});
    const native=Object.assign(new EventTarget(),{pause(){},load(){},removeAttribute(){}});
    const player=new MediaPlayer(native,{replaceChildren(){}});
    await player.load({player:'youtube',youtubeId:'aircAruvnKk'});
    assert.equal(vars.origin,origin);assert.equal(vars.enablejsapi,1);
    assert.deepEqual(vars,youtubePlayerVars(origin));assert.equal(Object.hasOwn(vars,'cc_load_policy'),false);
    await player.play();player.currentTime=21;assert.equal(player.paused,false);
    player.currentTime=31;player.youtube.events.onStateChange({data:1});player.pause();player.playbackRate=1.25;
    player.volume=.5;player.muted=true;
    assert.equal(player.playbackRate,1.25);assert.deepEqual(player.availableRates,[1,1.25,1.5]);
    assert.deepEqual(calls,['play',['seek',21,true],['seek',31,true],'pause',['rate',1.25],['volume',50],'unmute','mute']);
  }finally{Object.assign(globalThis,saved);}
});
test('native poster upgrades only to a real widescreen thumbnail for the current lecture',async()=>{
  const saved={Image:globalThis.Image,setInterval:globalThis.setInterval},images=[];
  try{
    globalThis.Image=class{get src(){return this.url;}set src(value){this.url=value;images.push(this);}};
    globalThis.setInterval=()=>0;
    const native=Object.assign(new EventTarget(),{pause(){}});
    const player=new MediaPlayer(native,{});
    await player.load({youtubeId:'first',videoUrl:'/first.mp4'});
    assert.match(native.poster,/first\/hqdefault/);
    assert.match(images[0]?.url??'',/first\/maxresdefault/);
    Object.assign(images[0],{naturalWidth:120,naturalHeight:90});images[0].onload();
    assert.match(native.poster,/first\/hqdefault/);
    await player.load({youtubeId:'missing',videoUrl:'/missing.mp4'});
    images[1].onerror?.();
    assert.match(native.poster,/missing\/hqdefault/);
    await player.load({youtubeId:'second',videoUrl:'/second.mp4'});
    await player.load({youtubeId:'third',videoUrl:'/third.mp4'});
    Object.assign(images[2],{naturalWidth:1280,naturalHeight:720});images[2].onload();
    assert.match(native.poster,/third\/hqdefault/);
    Object.assign(images[3],{naturalWidth:1280,naturalHeight:720});images[3].onload();
    assert.match(native.poster,/third\/maxresdefault/);
  }finally{Object.assign(globalThis,saved);}
});
test('cold YouTube resume keeps the poster until playback, then seeks to the requested cue',async()=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document,oldYT=globalThis.YT,oldTimer=globalThis.setInterval;
  let fake;
  class FakePlayer{constructor(_,options){fake=this;this.events=options.events;this.seeks=[];this.state=2;queueMicrotask(()=>options.events.onReady());}pauseVideo(){this.state=2;}playVideo(){this.state=1;this.events.onStateChange({data:1});}seekTo(time){this.seeks.push(time);}getPlayerState(){return this.state;}getCurrentTime(){return 0;}destroy(){}}
  try{
    globalThis.window={YT:{Player:FakePlayer}};globalThis.YT=window.YT;globalThis.document={createElement:()=>({})};globalThis.setInterval=()=>0;
    const native=new EventTarget();Object.assign(native,{pause(){},load(){},removeAttribute(){},paused:true});
    const player=new MediaPlayer(native,{replaceChildren(){}});
    // load() also reads location.origin, only to configure the official iframe.
    const oldLocation=globalThis.location;globalThis.location={origin:'http://127.0.0.1:6103'};
    try{await player.load({player:'youtube',youtubeId:'aircAruvnKk'});player.currentTime=75;assert.deepEqual(fake.seeks,[]);assert.equal(player.currentTime,75);assert.equal(player.paused,true);await player.play();assert.deepEqual(fake.seeks,[75]);assert.equal(player.paused,false);}finally{player.destroy();globalThis.location=oldLocation;}
  }finally{globalThis.window=oldWindow;globalThis.document=oldDocument;globalThis.YT=oldYT;globalThis.setInterval=oldTimer;}
});
test('a seek while a started YouTube video is paused is reported until it plays, and a later play is not paused again',async()=>{
  const saved={window:globalThis.window,document:globalThis.document,YT:globalThis.YT,setInterval:globalThis.setInterval,location:globalThis.location,now:Date.now};
  let fake,clock=1000;
  // Like the embed, a paused player keeps reporting the old time after seekTo and jumps only once it plays.
  class FakePlayer{constructor(_,options){fake=this;this.events=options.events;this.state=2;this.time=623;this.target=null;queueMicrotask(()=>options.events.onReady());}pauseVideo(){this.state=2;}playVideo(){this.state=1;if(this.target!=null){this.time=this.target;this.target=null;}this.events.onStateChange({data:1});}seekTo(time){if(this.state===1)this.time=time;else this.target=time;}getPlayerState(){return this.state;}getCurrentTime(){return this.time;}destroy(){}}
  try{
    globalThis.window={YT:{Player:FakePlayer}};globalThis.YT=window.YT;globalThis.document={createElement:()=>({})};globalThis.setInterval=()=>0;globalThis.location={origin:'http://127.0.0.1:6103'};Date.now=()=>clock;
    const native=new EventTarget();Object.assign(native,{pause(){},load(){},removeAttribute(){},paused:true});
    const player=new MediaPlayer(native,{replaceChildren(){}});
    await player.load({player:'youtube',youtubeId:'VMj-3S1tku0'});await player.play();player.pause();
    player.currentTime=614;clock+=5000;
    assert.equal(player.paused,true);assert.equal(player.currentTime,614);
    // Pressing play in YouTube's own controls later must not be paused again by the earlier seek.
    fake.playVideo();assert.equal(player.paused,false);assert.equal(player.currentTime,614);
    fake.time=620;assert.equal(player.currentTime,620);
  }finally{Object.assign(globalThis,{window:saved.window,document:saved.document,YT:saved.YT,setInterval:saved.setInterval,location:saved.location});Date.now=saved.now;}
});
