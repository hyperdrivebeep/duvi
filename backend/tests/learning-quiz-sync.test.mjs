import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {LearningStore} from '../learning.mjs';
import {LearningSync} from '../learning-sync.mjs';
import {LearningQuiz} from '../learning-quiz.mjs';

// Quiz sets through a sync folder: quizzes/<deviceId>/<lectureId>.json, merged per segment.
const segment = (id, generatedAt, prompt) => ({id, start:Number(id.slice(1)), end:Number(id.slice(1))+600, sourceHash:'b'.repeat(64), alignmentRevision:null, generatedAt,
  model:'gpt-test', promptVersion:'duvi-quiz-v3', mock:false, dropped:0,
  items:[{id:`${id}-q`, type:'recall', prompt, answer:'모범 답', source:{kind:'transcript', ref:'00:10'}, quote:'', concepts:[], evidence:'ai_unverified'}]});
const set = (...segments) => ({version:1, lecture:'1', segments});
async function temp(t, prefix) {
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix));
  t.after(() => rm(directory, {recursive:true, force:true}));
  return directory;
}
async function pcs(t) {
  const folder = await temp(t, 'duvi-cloud-');
  const make = async name => {
    const root = await temp(t, `duvi-${name}-`), store = new LearningStore({root}), quiz = new LearningQuiz({root, store});
    const sync = new LearningSync({store, hostname:name, quiz});
    await sync.setFolder({folder});
    return {root, store, quiz, sync, id:(await sync.get()).deviceId,
      write:async value => {await mkdir(path.join(root, 'quizzes'), {recursive:true}); await writeFile(path.join(root, 'quizzes', '1.json'), JSON.stringify(value));},
      read:async () => JSON.parse(await readFile(path.join(root, 'quizzes', '1.json'), 'utf8'))};
  };
  return {folder, a:await make('home-pc'), b:await make('office-pc')};
}
async function pull(target, source) {
  const plan = await target.sync.preview({deviceId:source.id});
  return {plan, ...await target.sync.commit({revision:plan.revision, token:plan.token})};
}

test('a missing segment is added; when both differ the later generated one wins and the replaced file is kept first', async t => {
  const {a, b} = await pcs(t);
  await a.write(set(segment('s0', '2026-12-20T00:00:00.000Z', '새로 만든 s0'), segment('s600', '2026-12-01T00:00:00.000Z', '오래된 s600')));
  const local = set(segment('s0', '2026-12-10T00:00:00.000Z', '예전 s0'), segment('s600', '2026-12-15T00:00:00.000Z', '이 PC의 새 s600'), segment('s1200', '2026-12-15T00:00:00.000Z', '이 PC만'));
  await b.write(local);
  assert.equal((await a.sync.export()).quizzesWritten, 1);
  assert.equal((await a.sync.export()).quizzesWritten, 0, 'an unchanged set is not written again');
  const {plan, summary} = await pull(b, a);
  assert.deepEqual([plan.summary.quizzesAdded, plan.summary.quizzesUpdated, plan.summary.quizzesKept], [0, 1, 1]);
  assert.deepEqual([summary.quizzesAdded, summary.quizzesUpdated, summary.quizzesKept], [0, 1, 1]);
  assert.deepEqual((await b.read()).segments.map(row => row.items[0].prompt), ['새로 만든 s0', '이 PC의 새 s600', '이 PC만']);
  assert.deepEqual(JSON.parse(await readFile(path.join(b.root, 'learning', 'before-sync-quizzes', '1.json'), 'utf8')), local);
});

test('a set is not replaced while its generation runs, damaged sets are skipped with a reason, and records still merge', async t => {
  const {folder, a, b} = await pcs(t);
  await a.store.saveRecord({revision:0, record:{resourceId:'mit-1', lectureId:'1', question:'기록', anchor:null}});
  await a.write(set(segment('s0', '2026-12-20T00:00:00.000Z', '다른 PC 문제')));
  await a.sync.export();
  b.quiz.active.set('1', new AbortController());
  const busy = await pull(b, a);
  assert.match(busy.summary.quizWarnings.join(' '), /만드는 중/);
  await assert.rejects(readFile(path.join(b.root, 'quizzes', '1.json')), {code:'ENOENT'});
  assert.equal(busy.state.records.length, 1);
  b.quiz.active.clear();

  const file = path.join(folder, 'quizzes', a.id, '1.json'), packet = JSON.parse(await readFile(file, 'utf8'));
  for (const damage of [value => {value.set.segments[0].items[0].prompt = '몰래 바꿈';}, value => {value.set.segments[0].secret = 1; value.hash = 'x';}, value => {value.version = 2;}]) {
    const candidate = structuredClone(packet); damage(candidate);
    await writeFile(file, JSON.stringify(candidate));
    const {summary} = await pull(b, a);
    assert.match(summary.quizWarnings.join(' '), /확인 문제를 건너뜁니다/);
    await assert.rejects(readFile(path.join(b.root, 'quizzes', '1.json')), {code:'ENOENT'});
  }
});

test('a local set changed between preview and merge is left alone', async t => {
  const {a, b} = await pcs(t);
  await a.write(set(segment('s0', '2026-12-20T00:00:00.000Z', '다른 PC 문제')));
  await a.sync.export();
  const plan = await b.sync.preview({deviceId:a.id});
  assert.equal(plan.summary.quizzesAdded, 1);
  const mine = set(segment('s0', '2026-12-21T00:00:00.000Z', '그사이 만든 문제'));
  await b.write(mine);
  const {summary} = await b.sync.commit({revision:plan.revision, token:plan.token});
  assert.equal(summary.quizzesAdded, 0);
  assert.match(summary.quizWarnings.join(' '), /건너뜁니다/);
  assert.deepEqual(await b.read(), mine);
});
