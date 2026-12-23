import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rename,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import os from 'node:os';
import path from 'node:path';
import {LectureLibrary,youtubePlaylistId,PLAYLIST_LIMIT} from '../library.mjs';
import {createServer} from '../http-server.mjs';
import {TranslationService} from '../chatgpt-translate.mjs';
import {atomicJSON,atomicWrite} from '../vault.mjs';

const ids=['VMj-3S1tku0','PaCmpygFfXo','TCH_1BHY58I'];
const url='https://www.youtube.com/playlist?list=PLtestPlaylist123';
const srt='1\n00:00:01,000 --> 00:00:03,000\nHello.\n\n2\n00:00:04,000 --> 00:00:06,000\nWorld.\n';
const playlist=()=>({title:'신경망 기초',channel:'Course author',entries:ids.map((id,index)=>({id,title:`Lecture ${index+1}`,duration:120}))});
async function fixture(t,options={}){
  const root=await mkdtemp(path.join(os.tmpdir(),'duvi-library-'));
  t.after(()=>rm(root,{recursive:true,force:true}));await mkdir(path.join(root,'data'));
  await writeFile(path.join(root,'data/catalog.json'),JSON.stringify([{number:1}]));
  await writeFile(path.join(root,'data/1.json'),JSON.stringify({number:1,title:'MIT lecture',cues:[{start:0,end:3,en:'Hello.'}]}));
  const library=new LectureLibrary({root,playlistMetadata:async()=>playlist(),fetcher:async()=>Response.json({title:'Imported title'}),...options});
  return {root,library};
}

test('concurrent JSON writers in separate processes do not share temp files',async t=>{
  const {root}=await fixture(t),dir=path.join(root,'library'),file=path.join(dir,'lecture.json');
  const vault=new URL('../vault.mjs',import.meta.url).href,run=promisify(execFile);
  const worker=`
    import {atomicJSON} from ${JSON.stringify(vault)};
    const [file,writer]=process.argv.slice(1);
    await Promise.all(Array.from({length:12},(_,index)=>
      atomicJSON(file,{writer,index,body:writer.repeat(256*1024)})));
  `;
  const results=await Promise.allSettled(['a','b'].map(writer=>
    run(process.execPath,['--input-type=module','--eval',worker,file,writer],{timeout:10000})));
  for(const result of results)if(result.status==='rejected')throw result.reason;
  const {writer,index,body}=JSON.parse(await readFile(file,'utf8'));
  assert.ok(['a','b'].includes(writer)&&Number.isInteger(index)&&index>=0&&index<12);
  assert.equal(body,writer.repeat(256*1024));
  assert.deepEqual(await readdir(dir),['lecture.json']);
});

test('a failed JSON replacement removes its temporary file',async t=>{
  const {root}=await fixture(t),file=path.join(root,'lecture.json');
  await mkdir(file);
  await assert.rejects(atomicJSON(file,{ready:true}));
  assert.deepEqual((await readdir(root)).sort(),['data','lecture.json']);
});

test('Windows atomic replacement succeeds after two transient EPERM failures',async t=>{
  const {root}=await fixture(t),file=path.join(root,'accounts.dpapi');
  const eperm=Object.assign(new Error('injected EPERM'),{code:'EPERM'}),temps=[];
  await writeFile(file,'previous ciphertext');
  await atomicWrite(file,'new ciphertext',{platform:'win32',renameFile:async(temp,dest)=>{
    temps.push(temp);
    if(temps.length<=2)throw eperm;
    await rename(temp,dest);
  }});
  assert.equal(temps.length,3);
  assert.equal(new Set(temps).size,1);
  assert.equal(await readFile(file,'utf8'),'new ciphertext');
  await assert.rejects(readFile(temps[0]),{code:'ENOENT'});
});

test('Windows atomic replacement stops after five EPERM failures and removes its temp file',async t=>{
  const {root}=await fixture(t),file=path.join(root,'accounts.dpapi');
  const eperm=Object.assign(new Error('injected EPERM'),{code:'EPERM'}),temps=[];
  await writeFile(file,'previous ciphertext');
  await assert.rejects(atomicWrite(file,'new ciphertext',{platform:'win32',renameFile:async temp=>{
    temps.push(temp);
    if(temps.length>5)throw new Error('retry limit exceeded');
    throw eperm;
  }}),error=>error===eperm);
  assert.equal(temps.length,5);
  assert.equal(new Set(temps).size,1);
  assert.equal(await readFile(file,'utf8'),'previous ciphertext');
  assert.deepEqual((await readdir(root)).sort(),['accounts.dpapi','data']);
});

test('playlist URL parser restricts protocol/host/credentials and accepts shared video links',()=>{
  assert.equal(youtubePlaylistId(url),'PLtestPlaylist123');
  assert.equal(youtubePlaylistId('https://youtu.be/VMj-3S1tku0?list=PLtestPlaylist123&index=4'),'PLtestPlaylist123');
  for(const bad of ['file:///etc/passwd?list=PLtestPlaylist123','https://youtube.com.evil.test/playlist?list=PLtestPlaylist123','https://user@youtube.com/playlist?list=PLtestPlaylist123','https://youtube.com/playlist?list=../../secrets','https://youtube.com/watch?v=VMj-3S1tku0'])assert.throws(()=>youtubePlaylistId(bad));
});
test('MIT migration, concurrent folder mutations, moves and delete preserve lecture data across restart',async t=>{
  const {root,library}=await fixture(t);
  assert.deepEqual((await library.folders.list()).folders[0].lectureIds,['1']);
  const [a,b]=await Promise.all([library.folders.create('Python'),library.folders.create('영어')]);
  assert.equal((await library.folders.list()).folders.length,3);
  await library.folders.move({lectureId:'1',fromFolderId:'mit-python',toFolderId:a.id});
  await library.folders.rename(a.id,'기초 Python');
  await library.folders.remove(a.id);
  const restarted=new LectureLibrary({root});
  assert.equal((await restarted.get(1)).title,'MIT lecture');
  assert.equal((await restarted.folders.list()).folders.some(f=>f.lectureIds.includes('1')),false);
  assert.ok((await restarted.folders.list()).folders.some(f=>f.id===b.id));
  await assert.rejects(library.folders.move({lectureId:'1',fromFolderId:'missing',toFolderId:b.id}),{code:'not_found'});
  assert.throws(()=>library.folders.create('   '));
});
test('playlist import preserves order, skips invalid entries, retains restricted videos and reuses duplicates',async t=>{
  const data=playlist();data.entries.splice(1,0,null);data.entries.push(data.entries[0]);data.entries[2].availability='private';
  const {root,library}=await fixture(t,{playlistMetadata:async()=>data});
  const first=await library.importPlaylist({url});
  assert.equal(first.added,3);assert.equal(first.skipped.length,1);
  assert.deepEqual(first.folder.lectureIds,ids.map(id=>'yt_'+id));
  assert.equal((await library.get('yt_'+ids[1])).unavailable,true);
  const second=await library.importPlaylist({url});
  assert.equal(second.folder.id,first.folder.id);assert.equal(second.added,0);assert.equal(second.reused,3);
  assert.equal((await new LectureLibrary({root}).list()).length,4);
  assert.equal((await library.get('yt_'+ids[0])).captionStatus,'pending');
});
test('import into existing folder appends in playlist order and preserves existing lectures',async t=>{
  const {library}=await fixture(t);const folder=await library.folders.create('내 수업');
  await library.folders.attach(folder.id,['1']);
  const result=await library.importPlaylist({url,folderId:folder.id});
  assert.deepEqual(result.folder.lectureIds,['1',...ids.map(id=>'yt_'+id)]);
  assert.equal(result.firstLectureId,'yt_'+ids[0]);
  await library.folders.move({lectureId:'1',fromFolderId:folder.id,toFolderId:folder.id});
  assert.deepEqual((await library.folders.list()).folders.find(f=>f.id===folder.id).lectureIds,result.folder.lectureIds);
});
test('unavailable, empty and oversized playlists leave folders and lectures untouched',async t=>{
  const {library}=await fixture(t);
  for(const entries of [[],Array.from({length:PLAYLIST_LIMIT+1},()=>({id:ids[0]}))]){
    library.playlistMetadata=async()=>({entries});await assert.rejects(library.importPlaylist({url}));
  }
  assert.equal((await library.folders.list()).folders.length,1);assert.equal((await library.list()).length,1);
});
test('importing an overlapping playlist restores its source order within an existing folder',async t=>{
  const {library}=await fixture(t);const result=await library.importPlaylist({url});
  const target=await library.folders.create('순서 확인');
  await library.folders.attach(target.id,['1','yt_'+ids[2],'yt_'+ids[0]]);
  const imported=await library.importPlaylist({url,folderId:target.id});
  assert.deepEqual(imported.folder.lectureIds,['1',...ids.map(id=>'yt_'+id)]);
  assert.equal((await library.folders.list()).folders.find(f=>f.id===result.folder.id).lectureIds.length,3);
});
test('caption failure preserves playlist membership and uploaded subtitles repair the lecture',async t=>{
  const {root,library}=await fixture(t,{metadata:async()=>({subtitles:{}})});
  const result=await library.importPlaylist({url});const key='yt_'+ids[0];
  await assert.rejects(library.prepareCaptions({lectureId:key}),{code:'no_english_captions'});
  assert.equal((await library.get(key)).captionStatus,'failed');
  const recovered=await library.prepareCaptions({lectureId:key,subtitleText:srt});
  assert.equal(recovered.lecture.cues.length,2);assert.equal(recovered.lecture.captionStatus,'ready');
  assert.equal(recovered.lecture.title,'Lecture 1');
  const duplicate=await library.importPlaylist({url});assert.equal(duplicate.folder.id,result.folder.id);
  assert.equal((await new LectureLibrary({root}).get(key)).cues.length,2);
});
test('simultaneous caption requests share extraction and folder writes do not lose changes',async t=>{
  let calls=0;
  const {library}=await fixture(t,{metadata:async()=>{calls++;await new Promise(resolve=>setTimeout(resolve,20));return {subtitles:{en:[{ext:'json3',url:'https://www.youtube.com/api/timedtext?v=test'}]}};},fetcher:async()=>Response.json({events:[{tStartMs:0,dDurationMs:2000,segs:[{utf8:'Hello.'}]}]})});
  const result=await library.importPlaylist({url});
  await Promise.all([library.prepareCaptions({lectureId:'yt_'+ids[0]}),library.prepareCaptions({lectureId:'yt_'+ids[0]}),library.folders.rename(result.folder.id,'동시에 저장')]);
  assert.equal(calls,1);assert.equal((await library.get('yt_'+ids[0])).cues.length,1);
});
test('automatic captions prefer the original English track over a YouTube translation',async t=>{
  const fetched=[];
  const {library}=await fixture(t,{metadata:async()=>({subtitles:{},automatic_captions:{
    en:[{ext:'json3',url:'https://www.youtube.com/api/timedtext?v=test&lang=fr&tlang=en'}],
    'en-orig':[{ext:'json3',url:'https://www.youtube.com/api/timedtext?v=test&lang=en'}]}}),
    fetcher:async url=>{fetched.push(String(url));return Response.json({events:[{tStartMs:0,dDurationMs:2000,segs:[{utf8:'Original.'}]}]});}});
  await library.importPlaylist({url});
  const {lecture}=await library.prepareCaptions({lectureId:'yt_'+ids[0]});
  assert.deepEqual(fetched,['https://www.youtube.com/api/timedtext?v=test&lang=en']);
  assert.equal(lecture.captionSource,'youtube-auto-captions');
});
test('manual captions still win, and a translated-only video keeps its translated track',async t=>{
  for(const [metadata,expected,source] of [
    [{subtitles:{en:[{ext:'json3',url:'https://www.youtube.com/api/timedtext?v=test&lang=en&kind=manual'}]},
      automatic_captions:{'en-orig':[{ext:'json3',url:'https://www.youtube.com/api/timedtext?v=test&lang=en'}]}},
      'https://www.youtube.com/api/timedtext?v=test&lang=en&kind=manual','youtube-captions'],
    [{subtitles:{},automatic_captions:{en:[{ext:'json3',url:'https://www.youtube.com/api/timedtext?v=test&lang=fr&tlang=en'}]}},
      'https://www.youtube.com/api/timedtext?v=test&lang=fr&tlang=en','youtube-auto-captions']]){
    const fetched=[];
    const {library}=await fixture(t,{metadata:async()=>metadata,
      fetcher:async url=>{fetched.push(String(url));return Response.json({events:[{tStartMs:0,dDurationMs:2000,segs:[{utf8:'Caption.'}]}]});}});
    await library.importPlaylist({url});
    const {lecture}=await library.prepareCaptions({lectureId:'yt_'+ids[0]});
    assert.deepEqual(fetched,[expected]);
    assert.equal(lecture.captionSource,source);
  }
});
test('translation refuses a playlist lecture without captions',async t=>{
  const {root,library}=await fixture(t);await library.importPlaylist({url});
  const auth={state:{activeId:'test'},models:async()=>[{id:'test'}]};
  const service=new TranslationService({auth,library,root,cacheDirectory:path.join(root,'translations')});
  await assert.rejects(service.start({number:'yt_'+ids[0],model:'test',scope:'sample'}),{code:'no_captions'});
  assert.equal(service.starting,false);
});
test('manual subtitle upload during automatic extraction is explicitly rejected, never discarded',async t=>{
  let finish;const gate=new Promise(resolve=>finish=resolve);
  const {library}=await fixture(t,{metadata:async()=>{await gate;return {subtitles:{en:[{ext:'json3',url:'https://www.youtube.com/api/timedtext?v=test'}]}};},fetcher:async()=>Response.json({events:[{tStartMs:0,dDurationMs:2000,segs:[{utf8:'Automatic.'}]}]})});
  await library.importPlaylist({url});const lectureId='yt_'+ids[0];
  const automatic=library.prepareCaptions({lectureId});
  const manual=Promise.resolve().then(()=>library.prepareCaptions({lectureId,subtitleText:srt}));
  const rejected=assert.rejects(manual,{code:'busy'});
  finish();await automatic;await rejected;
});
test('HTTP folder and playlist routes require session, same origin and CSRF',async t=>{
  const {root,library}=await fixture(t);
  const auth={publicState:()=>({accounts:[]})},translations={publicJob:()=>null};
  const port=6197,base=`http://127.0.0.1:${port}`,server=createServer({auth,translations,library,root,port});
  await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
  const session=await fetch(base+'/api/session');const cookie=session.headers.get('set-cookie').split(';')[0],{csrf}=await session.json();
  const headers={Cookie:cookie,Origin:base,'Content-Type':'application/json','X-CSRF-Token':csrf};
  const post=(route,body,extra={})=>fetch(base+route,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)});
  for(const route of ['/api/folders/create','/api/folders/rename','/api/folders/delete','/api/folders/move','/api/library/playlist','/api/library/captions'])assert.equal((await post(route,{}, {'X-CSRF-Token':'wrong'})).status,403);
  const folderResponse=await post('/api/folders/create',{name:'HTTP 폴더'});assert.equal(folderResponse.status,200);const folder=await folderResponse.json();
  const imported=await post('/api/library/playlist',{url,folderId:folder.id});assert.equal(imported.status,200);assert.equal((await imported.json()).total,3);
  assert.equal((await fetch(base+'/api/folders',{headers:{Cookie:cookie}})).status,200);
  assert.equal((await fetch(base+'/library/folders.json')).status,404);
});

test('a PC without a lecture list has an empty library, while a damaged list still fails', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'duvi-empty-library-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  assert.deepEqual(await new LectureLibrary({root}).list(), []);
  await mkdir(path.join(root, 'data'), {recursive:true});
  await writeFile(path.join(root, 'data/catalog.json'), '{not json');
  await assert.rejects(new LectureLibrary({root}).list(), SyntaxError);
});

test('lecture and caption files left without a lecture list are counted, so a missing list is not reported as an empty PC', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'duvi-leftovers-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const library = new LectureLibrary({root});
  assert.equal(await library.leftovers(), 0);
  await mkdir(path.join(root, 'data'), {recursive:true}); await mkdir(path.join(root, 'translations'), {recursive:true});
  await writeFile(path.join(root, 'data/1.json'), '{}'); await writeFile(path.join(root, 'translations/2.json'), '{}'); await writeFile(path.join(root, 'data/notes.txt'), '');
  assert.equal(await library.leftovers(), 2);
  await writeFile(path.join(root, 'data/catalog.json'), '[]');
  assert.equal(await library.leftovers(), 0);
});
