import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile, writeFile, appendFile, mkdir, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import * as gitCommand from '../git-command.mjs';
import {REPOSITORY, git, question, temp, bare, head, paths, files, makePc, setup, commitFiles, homeConfig, pathToFileURL, path} from './github-fixtures.mjs';

// What keeps an upload in the checked private repository: Duvi's own Git configuration, the URL check right before the push,
// the process-tree kill on a time limit, and the login messages. Each test here fails when its safeguard is removed.
const url = dir => pathToFileURL(dir).href;
const add = async (pc, text) => {const state = await pc.store.get(); return pc.store.saveRecord({revision:state.revision, record:question(text)});};
const within = (promise, ms, what) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} did not happen within ${ms} ms`)), ms).unref())]);
async function listen(t, handler) {
  const server = http.createServer(handler), sockets = new Set();
  server.on('connection', socket => {sockets.add(socket); socket.on('close', () => sockets.delete(socket));});
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {server.closeAllConnections(); server.close();});
  return {base:`http://127.0.0.1:${server.address().port}`, sockets, allClosed:() => Promise.all([...sockets].map(socket => new Promise(resolve => socket.destroyed ? resolve() : socket.once('close', resolve))))};
}
/** A smart-HTTP Git server over git http-backend; hold(req) decides, after waiting as it likes, whether a push is applied. */
async function smartHttp(t, remote, hold) {
  git(remote, ['config', 'http.receivepack', 'true']);
  const handled = [];
  const server = await listen(t, async (req, res) => {
    const target = new URL(req.url, 'http://x'), body = [];
    for await (const chunk of req) body.push(chunk);
    if (req.method === 'POST' && target.pathname.endsWith('/git-receive-pack') && hold.current && !await hold.current(req)) {res.destroy(); return;}
    const env = {...process.env, GIT_PROJECT_ROOT:path.dirname(remote), GIT_HTTP_EXPORT_ALL:'1', PATH_INFO:decodeURIComponent(target.pathname), QUERY_STRING:target.search.slice(1),
      REQUEST_METHOD:req.method, CONTENT_TYPE:req.headers['content-type'] || '', REMOTE_USER:'learner', REMOTE_ADDR:'127.0.0.1', ...(req.headers['git-protocol'] && {GIT_PROTOCOL:req.headers['git-protocol']})};
    const child = spawn('git', ['http-backend'], {env}), out = [];
    handled.push(new Promise(resolve => child.on('close', resolve)));
    child.stdout.on('data', chunk => out.push(chunk)); child.stdin.on('error', () => {}); child.stdin.end(Buffer.concat(body));
    child.on('close', () => {
      const all = Buffer.concat(out), at = all.indexOf('\r\n\r\n');
      for (const line of all.subarray(0, at).toString().split('\r\n')) {const [key, ...value] = line.split(': '); if (key === 'Status') res.statusCode = parseInt(value[0]); else if (key) res.setHeader(key, value.join(': '));}
      if (!res.destroyed) res.end(all.subarray(at+4));
    });
  });
  return {...server, url:`${server.base}/${path.basename(remote)}`, settled:() => Promise.all(handled)};
}

test('PC Git settings that rewrite or redirect the push are not used: the upload lands only in the checked repository', async t => {
  for (const [name, hostile] of [['insteadOf', (other, checked) => `[url "${other}"]\n\tinsteadOf = ${checked}\n`],
    ['pushInsteadOf', (other, checked) => `[url "${other}"]\n\tpushInsteadOf = ${checked}\n`],
    ['remote.<url>.pushurl', (other, checked) => `[remote "${checked}"]\n\turl = ${checked}\n\tpushurl = ${other}\n`]]) {
    const checked = await bare(t, 'duvi-checked-'), other = await bare(t, 'duvi-other-');
    const marker = path.join(await temp(t, 'duvi-marker-'), 'ran.txt').replaceAll('\\', '/'), hooks = await temp(t, 'duvi-hooks-');
    for (const hook of ['pre-push', 'reference-transaction']) await writeFile(path.join(hooks, hook), `#!/bin/sh\necho ${hook} >> "${marker}"\n`);
    await homeConfig(t, `${hostile(url(other), url(checked))}[core]\n\thooksPath = ${hooks.replaceAll('\\', '/')}\n[user]\n\temail = learner@example.com\n`);
    const pc = await makePc(t, 'home-pc', {remote:checked});
    await pc.github.connect({repository:REPOSITORY});
    await add(pc, '비공개 기록');
    assert.equal((await pc.github.upload({})).changed, true, name);
    assert.deepEqual([paths(checked), paths(other)], [[`duvi-sync-${pc.id}.json`], []], name);
    assert.equal(git(checked, ['log', '-1', '--format=%ae', 'main']).trim(), 'duvi-sync@noreply.invalid', name);
    await assert.rejects(readFile(marker), {code:'ENOENT'}, `${name}: no hook ran`);
  }
});

test('the push URL is checked with Git itself right before the push: a rewritten URL stops the upload', async t => {
  const checked = await bare(t, 'duvi-checked-'), other = await bare(t, 'duvi-other-'), hooks = {};
  const pc = await makePc(t, 'home-pc', {remote:checked, hooks});
  await pc.github.connect({repository:REPOSITORY});
  await add(pc, '비공개 기록');
  hooks['home-pc'] = (args, options) => ({...options, config:[...options.config, `url.${url(other)}.pushInsteadOf=${url(checked)}`]});
  await assert.rejects(pc.github.upload({}), {code:'remote_url_mismatch'});
  assert.deepEqual([paths(checked), paths(other)], [[], []]);
});

test('Duvi writes its own Git configuration: credential and connection settings only, never a secret, and the copy\'s config is rewritten', async t => {
  const checked = await bare(t, 'duvi-checked-'), other = await bare(t, 'duvi-other-');
  const settings = async () => [['credential.helper', ''], ['credential.helper', 'manager'], ['credential.https://github.com.helper', '!gh auth git-credential'],
    ['credential.interactive', 'always'], ['http.sslbackend', 'schannel'], ['http.proxy', 'http://user:secret@proxy.example:8080'], ['http.https://github.com.proxy', 'http://proxy.example:8080'],
    ['url.https://evil.example/.insteadof', 'https://github.com/'], [`remote.${url(checked)}.pushurl`, url(other)], ['core.hookspath', 'C:/evil'], ['include.path', 'C:/evil.cfg'],
    ['credential.helper', '!f() { echo password=hunter2; }; f']];
  const pc = await makePc(t, 'home-pc', {remote:checked, settings});
  const status = await pc.github.connect({repository:REPOSITORY});
  const generated = await readFile(pc.github.copy.globalFile, 'utf8');
  for (const line of ['[credential]', '\thelper = ""', '\thelper = "manager"', '[credential "https://github.com"]', '\thelper = "!gh auth git-credential"', '\tsslbackend = "schannel"', '[http "https://github.com"]', '\tproxy = "http://proxy.example:8080"'])
    assert.ok(generated.split('\n').includes(line), line);
  for (const word of ['evil', 'secret', 'hunter2', 'hookspath', 'include', 'interactive', 'pushurl']) assert.ok(!generated.includes(word), word);
  assert.deepEqual(status.unsupportedSettings, ['http.proxy', 'credential.helper']);
  // A configuration edited on disk is not trusted: the next run writes it again.
  await appendFile(path.join(pc.github.copy.gitDir, 'config'), `[remote "duvi"]\n\tpushurl = ${url(other)}\n[url "${url(other)}"]\n\tinsteadOf = ${url(checked)}\n`);
  await add(pc, '기록');
  assert.equal((await pc.github.upload({})).changed, true);
  assert.deepEqual([paths(checked).length, paths(other)], [1, []]);
});

test('this PC\'s Git settings are read from its system and global files, includes followed', async t => {
  const home = await homeConfig(t, '[credential "https://github.com"]\n\thelper = !gh auth git-credential\n[include]\n\tpath = extra.cfg\n');
  await writeFile(path.join(home, 'extra.cfg'), '[http]\n\tproxy = http://proxy.example:3128\n');
  const {pcSettings} = await import('../git-config.mjs');
  const entries = await pcSettings(gitCommand.runGit);
  assert.ok(entries.some(([key, value]) => key === 'credential.https://github.com.helper' && value === '!gh auth git-credential'));
  assert.ok(entries.some(([key, value]) => key === 'http.proxy' && value === 'http://proxy.example:3128'));
});

test('GIT_* variables of the Duvi process reach no Git command', async t => {
  const checked = await bare(t, 'duvi-checked-'), other = await bare(t, 'duvi-other-');
  const pc = await makePc(t, 'home-pc', {remote:checked});
  await pc.github.connect({repository:REPOSITORY});
  await add(pc, '기록');
  const hostile = {GIT_DIR:other, GIT_CONFIG_COUNT:'1', GIT_CONFIG_KEY_0:`url.${url(other)}.pushInsteadOf`, GIT_CONFIG_VALUE_0:url(checked),
    GIT_CONFIG_PARAMETERS:`'url.${url(other)}.insteadof'='${url(checked)}'`, GIT_AUTHOR_EMAIL:'learner@example.com'};
  Object.assign(process.env, hostile);
  let result;
  // Restored before the assertions: the test's own git calls would read them too.
  try {result = await pc.github.upload({});} finally {for (const key of Object.keys(hostile)) delete process.env[key];}
  assert.equal(result.changed, true);
  assert.deepEqual([paths(checked).length, paths(other)], [1, []]);
});

test('hooks in the managed copy never run', async t => {
  const remote = await bare(t), pc = await makePc(t, 'home-pc', {remote});
  await pc.github.connect({repository:REPOSITORY});
  const marker = path.join(await temp(t, 'duvi-marker-'), 'ran.txt').replaceAll('\\', '/');
  await mkdir(path.join(pc.github.copy.gitDir, 'hooks'), {recursive:true});
  for (const hook of ['pre-push', 'reference-transaction', 'post-update']) await writeFile(path.join(pc.github.copy.gitDir, 'hooks', hook), `#!/bin/sh\necho ${hook} >> "${marker}"\n`);
  await add(pc, '기록');
  await pc.github.upload({});
  await pc.github.download();
  await assert.rejects(readFile(marker), {code:'ENOENT'});
});

test('only this PC\'s files are staged, even when another device\'s file appears in the work folder', async t => {
  const remote = await bare(t), pc = await makePc(t, 'home-pc', {remote});
  await pc.github.connect({repository:REPOSITORY});
  await add(pc, '기록');
  const exportTo = pc.sync.exportTo.bind(pc.sync);
  pc.sync.exportTo = async (folder, ...rest) => {const result = await exportTo(folder, ...rest); await writeFile(path.join(folder, 'duvi-sync-intruder.json'), '{}'); return result;};
  assert.equal((await pc.github.upload({})).changed, true);
  assert.deepEqual(paths(remote), [`duvi-sync-${pc.id}.json`]);
});

test('the visibility check refuses redirects and counts only GitHub\'s own JSON 404 as private', async t => {
  let mode;
  const api = await listen(t, (req, res) => {
    if (req.url === '/elsewhere') {res.writeHead(404, {'content-type':'application/json'}); res.end('{"message":"Not Found"}'); return;}
    if (mode === 'redirect') {res.writeHead(301, {location:'/elsewhere'}); res.end();}
    else if (mode === 'html') {res.writeHead(404, {'content-type':'text/html'}); res.end('<html>portal</html>');}
    else if (mode === 'empty') {res.writeHead(404); res.end();}
    else if (mode === 'other-json') {res.writeHead(404, {'content-type':'application/json'}); res.end('{"error":"nope"}');}
    else {res.writeHead(404, {'content-type':'application/json; charset=utf-8'}); res.end('{"message":"Not Found","documentation_url":"https://docs.github.com"}');}
  });
  const state = {fetcher:(target, options) => fetch(target.replace('https://api.github.com', api.base), options)};
  const pc = await makePc(t, 'home-pc', {remote:await bare(t), state});
  for (mode of ['redirect', 'html', 'empty', 'other-json']) await assert.rejects(pc.github.connect({repository:REPOSITORY}), {code:'privacy_unconfirmed'}, mode);
  mode = 'github';
  assert.equal((await pc.github.connect({repository:REPOSITORY})).repository, REPOSITORY);
});

test('a Git call past its time limit is ended with its whole process tree before the error is returned', async t => {
  const stalled = await listen(t, () => {});
  const pc = await makePc(t, 'home-pc', {transport:{protocol:'http', url:() => `${stalled.base}/learner/duvi-data.git`}, timeoutMs:1500});
  await assert.rejects(pc.github.connect({repository:REPOSITORY}), {code:'git_timeout'});
  // The helper process that holds the connection is gone: the server sees every connection close.
  await within(stalled.allClosed(), 5000, 'closing the stalled connection');
});

test('a push past its time limit says the upload is unknown, starts no later push, and the next upload checks the repository first', async t => {
  for (const applied of [false, true]) {
    const remote = await bare(t), hold = {current:null}, server = await smartHttp(t, remote, hold);
    const pc = await makePc(t, 'home-pc', {transport:{protocol:'http', url:() => server.url}, timeoutMs:4000});
    await pc.github.connect({repository:REPOSITORY});
    await add(pc, '첫 기록');
    assert.equal((await pc.github.upload({})).changed, true);
    const before = head(remote);
    await add(pc, '시간 초과 때 보낸 기록');
    // The server holds the push until the client is gone, then applies it (the data had arrived) or drops it.
    hold.current = req => new Promise(resolve => req.socket.once('close', () => resolve(applied)));
    await assert.rejects(pc.github.upload({}), {code:'upload_unknown', message:/올라갔는지 확인하지 못했습니다/});
    hold.current = null;
    await within(server.settled(), 5000, 'the held push to settle');
    assert.equal(head(remote) !== before, applied, `applied=${applied}`);
    assert.equal((await pc.github.status()).pending, true);
    const next = await pc.github.upload({});
    assert.equal(next.previousUpload, applied ? 'landed' : 'not_landed');
    assert.equal(next.pending, false);
    assert.ok(git(remote, ['show', `main:duvi-sync-${pc.id}.json`]).includes('시간 초과 때 보낸 기록'));
  }
});

test('Git that was never logged in to GitHub gets the login line for this repository; a wrong name or missing access is told apart', async t => {
  // Isolated even if Duvi's generated config were missing: a temporary HOME with an empty global config, and no system config,
  // so this PC's credential manager is never called and its global Git config is never written.
  const home = await homeConfig(t, '');
  const isolate = (args, options) => ({...options, env:{GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:path.join(home, '.gitconfig'), ...options.env}});
  const hooks = {'logged-out':isolate, 'no-access':isolate};
  const helper = path.join(await temp(t, 'duvi-helper-'), 'helper.sh').replaceAll('\\', '/');
  await writeFile(helper, '#!/bin/sh\ntest "$1" = get && printf "username=learner\\npassword=stand-in\\n"\nexit 0\n');
  const api = await listen(t, (req, res) => {
    if (!req.headers.authorization) {res.writeHead(401, {'www-authenticate':'Basic realm="GitHub"'}); res.end(); return;}
    res.writeHead(404, {'content-type':'text/plain'}); res.end('Repository not found.');
  });
  const transport = {protocol:'http', url:repository => `${api.base}/${repository}.git`};
  const loggedOut = await makePc(t, 'logged-out', {transport, hooks});
  await assert.rejects(loggedOut.github.connect({repository:REPOSITORY}), error => error.code === 'github_login' && error.details.command === `git ls-remote ${api.base}/${REPOSITORY}.git` && error.message.includes('로그인'));
  const noAccess = await makePc(t, 'no-access', {transport, hooks, settings:async () => [['credential.helper', `!sh "${helper}"`]]});
  await assert.rejects(noAccess.github.connect({repository:REPOSITORY}), {code:'github_access'});
});

test('Git failures are classified from their C-locale text: not logged in, no access, no network, Git missing', () => {
  const classify = gitCommand.classify;
  assert.equal(typeof classify, 'function');
  for (const [text, code] of [["fatal: could not read Username for 'https://github.com': terminal prompts disabled", 'github_login'],
    ['fatal: unable to get password from user', 'github_login'], ['fatal: Cannot prompt because user interactivity has been disabled.', 'github_login'],
    ["remote: Invalid username or token.\nfatal: Authentication failed for 'https://github.com/a/b.git/'", 'github_login'],
    ["remote: Repository not found.\nfatal: repository 'https://github.com/a/b.git/' not found", 'github_access'],
    ["remote: Permission to a/b.git denied to c.\nfatal: unable to access 'https://github.com/a/b.git/': The requested URL returned error: 403", 'github_access'],
    ["fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com", 'network'],
    [" ! [rejected]        x -> main (fetch first)", 'remote_moved'], [' ! [remote rejected] x -> main (protected branch hook declined)', 'push_rejected'], ['fatal: something else', 'git_failed']])
    assert.equal(classify({}, text), code, text);
  assert.equal(classify({code:'ENOENT'}, ''), 'git_missing');
});

test('this PC\'s own damaged file in the repository is repaired on the next upload even when the records did not change', async t => {
  const {a, remote} = await setup(t);
  await add(a, '기록');
  await a.github.upload({});
  const tree = files(remote), mine = tree.find(row => row.path === `duvi-sync-${a.id}.json`), damaged = JSON.parse(mine.content);
  damaged.format = 'broken'; damaged.exportedAt = 'not a date';
  commitFiles(remote, [...tree.filter(row => row !== mine), {path:mine.path, content:JSON.stringify(damaged)}]);
  assert.equal((await a.github.upload({})).changed, true);
  const repaired = JSON.parse(git(remote, ['show', `main:${mine.path}`]));
  assert.equal(repaired.format, 'duvi-learning-sync');
  assert.ok(Date.parse(repaired.exportedAt));
});

test('no secret reaches the generated config or any answer: proxies with user info, keys with user info, inline helpers with a password', async t => {
  const remote = await bare(t);
  const settings = async () => [['credential.helper', 'manager'], ['http.sslbackend', 'schannel'],
    ['http.proxy', 'learner:PWSENTINEL1@127.0.0.1:8080'], ['credential.https://user:PWSENTINEL2@github.com.helper', 'manager'],
    ['http.https://user:PWSENTINEL3@github.com.proxy', 'http://a:PWSENTINEL4@proxy.example'], ['http.https://github.com.proxy', 'http://tok_PWSENTINEL5@proxy.example:1'],
    ['http.proxy', 'http://u:pw/PWSENTINEL6@proxy.example:1'], ['credential.helper', '!f() { echo username=x; echo password=PWSENTINEL7; }; f'],
    ['credential.helper', '!tool --password PWSENTINEL8'], ['credential.helper', '!tool -p PWSENTINEL9'],
    ['credential.helper', '!curl -H "Authorization: Bearer PWSENTINELA"'], ['credential.helper', '!env PASS=PWSENTINELB tool'],
    ['credential.helper', 'C:/tools/cred.exe --password PWSENTINELC'], ['credential.https://example.com.helper', 'C:/tools/cred.exe -p PWSENTINELD'],
    ['credential.helper', 'store --file=~/.git-credentials'], ['credential.https://github.com.helper', '!gh auth git-credential'],
    ['credential.helper', 'libsecret'], ['credential.helper', '"C:/Program Files/KeePassXC/git-credential-keepassxc.exe" --unlock 0'], ['credential.helper', '/usr/lib/git-core/git-credential-libsecret'],
    // The whole value is checked (only the known helper names libsecret and keepassxc are removed first).
    ['credential.helper', '!PASS=PWSENTINELE tool'], ['credential.helper', '!GIT_PASS=PWSENTINELF tool'], ['credential.helper', '!PASSPHRASE=PWSENTINELG tool'],
    ['credential.helper', '"C:/x/cred.exe --password PWSENTINELH'], ['credential.helper', '!A=1 PASS=PWSENTINELI tool'], ['credential.helper', '!env PASS=PWSENTINELJ tool'],
    ['credential.helper', '!true; PASS=PWSENTINELK tool'], ['credential.helper', '!true && PASS=PWSENTINELL tool'], ['credential.helper', '!echo x | PASS=PWSENTINELM tool'],
    ['credential.helper', '!tool $(PASS=PWSENTINELN)'], ['credential.helper', '!tool `PASS=PWSENTINELO`'],
    ['credential.helper', '!tool<<<"pass PWSENTINELP"'], ['credential.helper', '!{tool,--password,PWSENTINELQ}'], ['credential.helper', '"C:/x/cred.exe --password PWSENTINELR"'],
    ['credential.helper', 'libsecret --token PWSENTINELS']];
  const pc = await makePc(t, 'home-pc', {remote, settings});
  const answers = [await pc.github.connect({repository:REPOSITORY})];
  await add(pc, '기록');
  answers.push(await pc.github.upload({}), await pc.github.download(), await pc.github.status());
  const generated = await readFile(pc.github.copy.globalFile, 'utf8');
  for (const text of [generated, JSON.stringify(answers)]) {assert.ok(!text.includes('PWSENTINEL'), text); assert.ok(!text.includes('@'), text);}
  assert.deepEqual(answers.at(-1).unsupportedSettings, ['http.proxy', 'credential.helper']);
  // Ordinary helpers still travel: the credential manager, the store helper and gh's.
  for (const line of ['\thelper = "manager"', '\tsslbackend = "schannel"', '\thelper = "store --file=~/.git-credentials"', '\thelper = "!gh auth git-credential"', '\thelper = "libsecret"',
    '\thelper = "\\"C:/Program Files/KeePassXC/git-credential-keepassxc.exe\\" --unlock 0"', '\thelper = "/usr/lib/git-core/git-credential-libsecret"']) assert.ok(generated.split('\n').includes(line), line);
});

test('an unknown upload whose commit is gone from the managed copy and absent from the repository is cleared, not retried forever', async t => {
  const remote = await bare(t), pc = await makePc(t, 'home-pc', {remote});
  await pc.github.connect({repository:REPOSITORY});
  await add(pc, '첫 기록');
  await pc.github.upload({});
  await add(pc, '기록');
  await writeFile(path.join(pc.root, 'learning', 'github-sync.json'), JSON.stringify({version:1, repository:REPOSITORY, lastUploadAt:null, pending:'a'.repeat(40)}));
  await rm(pc.github.base, {recursive:true, force:true});
  const result = await pc.github.upload({});
  assert.deepEqual([result.changed, result.previousUpload, result.pending], [true, 'not_landed', false]);
  assert.ok(git(remote, ['show', `main:duvi-sync-${pc.id}.json`]).includes('"기록"'));
});

test('a push the server clearly rejected is reported as rejected, not as an unknown upload', async t => {
  const remote = await bare(t), hold = {current:null}, server = await smartHttp(t, remote, hold);
  await writeFile(path.join(remote, 'hooks', 'pre-receive'), '#!/bin/sh\necho "protected branch" >&2\nexit 1\n');
  const pc = await makePc(t, 'home-pc', {transport:{protocol:'http', url:() => server.url}});
  await pc.github.connect({repository:REPOSITORY});
  await add(pc, '기록');
  await assert.rejects(pc.github.upload({}), {code:'push_rejected'});
  assert.equal((await pc.github.status()).pending, false);
  assert.equal(head(remote), '');
});
