import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import path from 'node:path';
import {LearningStore} from '../learning.mjs';
import {LearningSync} from '../learning-sync.mjs';
import {GitHubSync, repositoryName} from '../github-sync.mjs';
import {gitError} from '../git-command.mjs';
import {MAX_BYTES} from '../learning-validation.mjs';
import {REPOSITORY, git, cache, segment, quizSetOf, question, temp, put, setup, blob, commitFiles, files, pull} from './github-fixtures.mjs';

const LEARNER_EMAIL = 'learner@example.com', TOKEN = 'ghp_FAKEFAKEFAKEFAKEFAKE';
const attempt = id => ({id, lectureId:'1', segmentId:'s0', itemId:'s0-q', item:{type:'recall', prompt:'질문', answer:'모범 답', source:{kind:'transcript', ref:'00:10'}, quote:'', concepts:[]},
  evidence:'ai_unverified', prediction:'내 답', confidence:'medium', result:'right', grading:'self', explanation:'', createdAt:'2026-11-18T00:00:00.000Z',
  updatedAt:'2026-11-18T00:00:00.000Z', revision:1, reviewDueAt:'2026-11-21T00:00:00.000Z'});

test('repository names are owner/name only, never a URL, option, path or the Duvi code repository', async t => {
  for (const value of ['https://github.com/learner/duvi-data', 'learner/duvi-data.git', '--upload-pack=x/y', 'learner', 'learner/duvi/data', '../duvi-data',
    'learner/..', 'learner/-x', '-learner/x', 'learner /x', 'git@github.com:learner/x', 'learner/x?y', 'HyperDriveBeep/Duvi', 'hyperdrivebeep/duvi', '', 7])
    assert.throws(() => repositoryName(value), {code:'invalid_learning'}, String(value));
  assert.equal(repositoryName('my-name/duvi-data'), 'my-name/duvi-data');
  const {a} = await setup(t);
  await assert.rejects(a.github.connect({repository:'hyperdrivebeep/duvi'}), {code:'invalid_learning'});
  await assert.rejects(a.github.connect({repository:REPOSITORY, url:'file:///x'}), {code:'invalid_learning'});
  assert.equal((await a.github.status()).repository, REPOSITORY);
});

test('two PCs exchange records, attempts, progress, positions, translations and quiz sets through the repository', async t => {
  const {a, b, tick, paths, remote, state} = await setup(t);
  const previous = {email:process.env.GIT_AUTHOR_EMAIL, token:process.env.GH_TOKEN};
  process.env.GIT_AUTHOR_EMAIL = LEARNER_EMAIL; process.env.GH_TOKEN = TOKEN;
  t.after(() => {for (const [key, value] of [['GIT_AUTHOR_EMAIL', previous.email], ['GH_TOKEN', previous.token]]) if (value === undefined) delete process.env[key]; else process.env[key] = value;});
  await put(a.root, 'translations/1.json', cache);
  await put(a.root, 'quizzes/1.json', quizSetOf(segment('s0', '2026-11-17T00:00:00.000Z', '집에서 만든 문제')));
  let saved = await a.store.saveRecord({revision:0, record:question('왜 0부터 세나요?')});
  saved = await a.store.setProgress({revision:saved.revision, resourceId:'mit-1', status:'watching', completed:true});
  await a.store.write(current => {current.attempts.push(attempt('try-1'));});
  const positions = {1:{seconds:42, updatedAt:Date.parse('2026-11-17T23:00:00.000Z')}};

  const up = await a.github.upload({positions});
  assert.deepEqual([up.changed, up.records, up.attempts, up.translationsWritten, up.quizzesWritten, up.positionCount], [true, 1, 1, 1, 1, 1]);
  assert.deepEqual(paths().sort(), [`duvi-sync-${a.id}.json`, `positions/${a.id}.json`, `quizzes/${a.id}/1.json`, `translations/${a.id}/1.json`]);
  assert.equal(up.lastUploadAt, '2026-11-18T00:00:00.000Z');

  const listed = await b.github.download();
  assert.deepEqual(listed.peers.map(peer => [peer.deviceName, peer.records]), [['home-pc', 1]]);
  const {plan, state:merged, summary, positions:received} = await pull(b, a);
  assert.deepEqual([plan.summary.added, plan.summary.attemptsAdded, plan.summary.translationsAdded, plan.summary.quizzesAdded, plan.summary.positionCount], [1, 1, 1, 1, 1]);
  assert.equal(merged.records[0].question, '왜 0부터 세나요?');
  assert.equal(merged.progress['mit-1'].completed, true);
  assert.deepEqual(merged.attempts.map(row => row.id), ['try-1']);
  assert.deepEqual(received, positions);
  assert.equal(summary.quizzesAdded, 1);
  assert.deepEqual(JSON.parse(await readFile(path.join(b.root, 'translations/1.json'), 'utf8')), cache);
  assert.equal(JSON.parse(await readFile(path.join(b.root, 'quizzes/1.json'), 'utf8')).segments[0].items[0].prompt, '집에서 만든 문제');

  // The reverse direction: B adds a record and a quiz segment of its own.
  tick();
  await b.store.saveRecord({revision:merged.revision, record:question('사무실 질문')});
  await b.quiz.update('1', set => {set.segments.push(segment('s600', '2026-11-18T00:00:00.000Z', '사무실 문제'));});
  const back = await b.github.upload({});
  assert.equal(back.changed, true);
  const {state:returned} = await pull(a, b);
  assert.deepEqual(returned.records.map(row => row.question).sort(), ['사무실 질문', '왜 0부터 세나요?']);
  assert.deepEqual(JSON.parse(await readFile(path.join(a.root, 'quizzes/1.json'), 'utf8')).segments.map(row => row.id), ['s0', 's600']);

  // Commits carry the neutral identity only; neither the learner's e-mail nor a token is in a commit or a response.
  const log = git(remote, ['log', '--format=%an|%ae|%cn|%ce|%B', 'main']);
  assert.deepEqual([...new Set(log.trim().split('\n').filter(Boolean))], ['Duvi sync|duvi-sync@noreply.invalid|Duvi sync|duvi-sync@noreply.invalid|Duvi sync']);
  const everything = JSON.stringify([up, listed, plan, back, log, git(remote, ['log', '-p', '--format=%H', 'main'])]);
  for (const secret of [LEARNER_EMAIL, TOKEN]) assert.ok(!everything.includes(secret), secret);
  // The visibility check is unauthenticated.
  for (const {options} of state.requests) assert.ok(!Object.keys(options.headers).some(key => /authorization/i.test(key)));
});

test('an unchanged upload makes no commit, and only this PC\'s files are ever staged', async t => {
  const {a, b, head, remote} = await setup(t);
  await a.store.saveRecord({revision:0, record:question('하나')});
  await a.github.upload({});
  const first = head();
  assert.equal((await a.github.upload({})).changed, false);
  assert.equal(head(), first);
  await b.github.upload({});
  const changed = git(remote, ['diff-tree', '-r', '--name-only', '--no-commit-id', 'main']).trim().split('\n');
  assert.deepEqual(changed, [`duvi-sync-${b.id}.json`]);
  // The guard itself: a tree that touches another PC's file is refused.
  const empty = git(remote, ['hash-object', '-t', 'tree', '--stdin'], '').trim();
  await assert.rejects(b.github.copy.allowlisted(empty, git(remote, ['rev-parse', `${first}^{tree}`]).trim(), b.id), {code:'sync_allowlist'});
});

test('public, rate-limited and unreachable visibility checks all block the upload with nothing pushed', async t => {
  const {a, state, head} = await setup(t);
  await a.store.saveRecord({revision:0, record:question('비공개')});
  for (const [visibility, code] of [[200, 'public_repository'], [403, 'privacy_unconfirmed'], [429, 'privacy_unconfirmed'], ['network', 'privacy_unconfirmed'], [301, 'privacy_unconfirmed']]) {
    state.visibility = visibility;
    await assert.rejects(a.github.upload({}), {code}, String(visibility));
    assert.equal(head(), '');
  }
  assert.equal((await a.github.status()).lastUploadAt, null);
  // Connecting to a public repository is refused too.
  state.visibility = 200;
  await assert.rejects(a.github.connect({repository:'learner/other'}), {code:'public_repository'});
  assert.equal((await a.github.status()).repository, REPOSITORY);
});

test('a repository made public after one upload refuses the next one', async t => {
  const {a, state, head} = await setup(t);
  await a.store.saveRecord({revision:0, record:question('첫 기록')});
  await a.github.upload({});
  const first = head();
  state.visibility = 200;
  const saved = await a.store.get();
  await a.store.saveRecord({revision:saved.revision, record:question('두 번째')});
  await assert.rejects(a.github.upload({}), {code:'public_repository'});
  assert.equal(head(), first);
});

test('the gate runs again directly before the push: a change of visibility during an upload stops it', async t => {
  const {a, state, head, hooks} = await setup(t);
  await a.store.saveRecord({revision:0, record:question('도중에')});
  hooks['home-pc'] = args => {if (args.includes('commit-tree')) state.visibility = 200;};
  await assert.rejects(a.github.upload({}), {code:'public_repository'});
  assert.equal(head(), '');
});

test('a repository with only a README keeps it; an interrupted upload leaves local data alone and can be retried', async t => {
  const {a, hooks, head, paths} = await setup(t, {readme:true});
  const readme = head();
  await a.store.saveRecord({revision:0, record:question('README 옆에')});
  const before = await readFile(a.store.file, 'utf8');
  let fail = true;
  hooks['home-pc'] = args => {if (args.includes('push') && fail) {fail = false; throw gitError('network');}};
  await assert.rejects(a.github.upload({}), {code:'upload_unknown'});
  assert.equal(head(), readme);
  assert.equal(await readFile(a.store.file, 'utf8'), before);
  const retried = await a.github.upload({});
  assert.deepEqual([retried.changed, retried.previousUpload], [true, 'not_landed']);
  assert.deepEqual(paths().sort(), ['README.md', `duvi-sync-${a.id}.json`]);
  assert.ok(!(await readdir(a.github.base)).some(name => /^(?:work|index)-/.test(name)), 'no leftovers after the retry');
});

test('when another PC pushes during an upload, the upload builds on it once and keeps both', async t => {
  const {a, b, hooks, paths, remote} = await setup(t);
  await a.store.saveRecord({revision:0, record:question('집')});
  await b.store.saveRecord({revision:0, record:question('사무실')});
  let raced = false;
  hooks['office-pc'] = async args => {if (args.includes('push') && !raced) {raced = true; await a.github.upload({});}};
  assert.equal((await b.github.upload({})).changed, true);
  assert.deepEqual(paths().sort(), [`duvi-sync-${a.id}.json`, `duvi-sync-${b.id}.json`].sort());
  assert.equal(git(remote, ['rev-list', '--count', 'main']).trim(), '2', 'no force push: both commits remain');
});

test('hostile repository content is never written outside the copy and records still merge', async t => {
  const {a, b, remote} = await setup(t);
  await a.store.saveRecord({revision:0, record:question('정상 기록')});
  await put(a.root, 'quizzes/1.json', quizSetOf(segment('s0', '2026-11-17T00:00:00.000Z', '문제')));
  await a.github.upload({});
  const tree = files(remote);
  const quiz = tree.find(row => row.path.startsWith('quizzes/')), damaged = JSON.parse(quiz.content);
  damaged.set.segments[0].items[0].prompt = '바뀐 문제';
  commitFiles(remote, [...tree.filter(row => row !== quiz), {path:quiz.path, content:JSON.stringify(damaged)},
    {path:'duvi-sync-evil-link.json', mode:'120000', content:'../../../outside.json'},
    {path:'duvi-sync-bad-json.json', content:'{not json'},
    {path:'positions/evil-exec.json', mode:'100755', content:'{}'},
    {path:`translations/${a.id}/1.json`, content:'x'.repeat(MAX_BYTES+1)},
    {path:'.gitattributes', content:'* filter=evil\n'}, {path:'notes/secret.txt', content:'not sync'}]);
  const listed = await b.github.download(), snapshot = b.github.snapshot.folder;
  assert.deepEqual(listed.peers.map(peer => peer.deviceId).sort(), ['bad-json', a.id].sort());
  assert.ok(listed.peers.find(peer => peer.deviceId === 'bad-json').error);
  const written = (await readdir(snapshot, {recursive:true})).map(name => name.split(path.sep).join('/')).sort();
  assert.deepEqual(written, ['duvi-sync-bad-json.json', `duvi-sync-${a.id}.json`, 'quizzes', `quizzes/${a.id}`, `quizzes/${a.id}/1.json`].sort());
  const {plan, state} = await pull(b, a);
  assert.match(plan.summary.quizWarnings.join(' '), /확인 문제를 건너뜁니다/);
  assert.equal(state.records[0].question, '정상 기록');
  await assert.rejects(readFile(path.join(b.root, 'quizzes/1.json')), {code:'ENOENT'});

  // A tree entry named ".." is refused by Git's object checks before anything is written.
  const evil = git(remote, ['mktree'], `100644 blob ${blob(remote, '{}')}\tx.json\n`).trim();
  const commit = git(remote, ['commit-tree', git(remote, ['mktree'], `040000 tree ${evil}\t..\n`).trim(), '-m', 'evil']).trim();
  git(remote, ['update-ref', 'refs/heads/main', commit]);
  await assert.rejects(b.github.download(), {code:'git_failed'});
});

test('preview needs a download, and a new download with other content invalidates an open preview', async t => {
  const {a, b} = await setup(t);
  await assert.rejects(b.github.preview({deviceId:a.id}), {code:'github_download_required'});
  await a.store.saveRecord({revision:0, record:question('첫')});
  await a.github.upload({});
  await b.github.download();
  const plan = await b.github.preview({deviceId:a.id});
  const saved = await a.store.get();
  await a.store.saveRecord({revision:saved.revision, record:question('둘')});
  await a.github.upload({});
  await b.github.download();
  await assert.rejects(b.sync.commit({revision:plan.revision, token:plan.token}), {code:'import_conflict'});
  assert.equal((await b.store.get()).records.length, 0);
});

test('disconnecting removes the managed copy; GitHub sync is unavailable without an app-data folder', async t => {
  const {a} = await setup(t);
  await a.store.saveRecord({revision:0, record:question('복사본')});
  await a.github.upload({});
  assert.equal((await a.github.connect({repository:''})).repository, null);
  await assert.rejects(readdir(a.github.base), {code:'ENOENT'});
  await assert.rejects(a.github.upload({}), {code:'github_not_connected'});
  const root = await temp(t, 'duvi-none-'), store = new LearningStore({root});
  const none = new GitHubSync({sync:new LearningSync({store}), store});
  assert.equal((await none.status()).available, false);
  await assert.rejects(none.connect({repository:REPOSITORY}), {code:'github_unavailable'});
});
