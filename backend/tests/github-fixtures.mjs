// Shared fixtures of the GitHub sync tests: two isolated data roots ("PCs"), each with its own app-data folder, and a local bare
// repository reached through the injected transport. Visibility comes from an injected fetch.
import {mkdtemp, mkdir, rm, writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import os from 'node:os';
import path from 'node:path';
import {LearningStore} from '../learning.mjs';
import {LearningSync} from '../learning-sync.mjs';
import {LearningQuiz} from '../learning-quiz.mjs';
import {GitHubSync} from '../github-sync.mjs';
import {runGit} from '../git-command.mjs';
import {fingerprint, PROMPT_VERSION} from '../chatgpt-translate.mjs';

export const REPOSITORY = 'learner/duvi-data';
const IDENTITY = {GIT_AUTHOR_NAME:'fixture', GIT_AUTHOR_EMAIL:'fixture@example.com', GIT_COMMITTER_NAME:'fixture', GIT_COMMITTER_EMAIL:'fixture@example.com'};
export const git = (cwd, args, input) => execFileSync('git', args, {cwd, input, encoding:'utf8', env:{...process.env, ...IDENTITY}});
export const source = {number:1, cues:[{start:0, end:4, en:'Hello.'}, {start:4, end:8, en:'Goodbye.'}]};
export const cache = {version:1, lecture:1, sourceHash:fingerprint(source), promptVersion:PROMPT_VERSION, updatedAt:'2026-11-01T00:00:00.000Z',
  translations:{0:{ko:'안녕하세요.', model:'test', updatedAt:'2026-11-01T00:00:00.000Z'}, 1:{ko:'안녕히 가세요.', model:'test', updatedAt:'2026-11-01T00:00:00.000Z'}}};
export const segment = (id, generatedAt, prompt) => ({id, start:Number(id.slice(1)), end:Number(id.slice(1))+600, sourceHash:'a'.repeat(64), alignmentRevision:null, generatedAt,
  model:'gpt-test', promptVersion:'duvi-quiz-v3', mock:false, dropped:0,
  items:[{id:`${id}-q`, type:'recall', prompt, answer:'모범 답', source:{kind:'transcript', ref:'00:10'}, quote:'', concepts:[], evidence:'ai_unverified'}]});
export const quizSetOf = (...segments) => ({version:1, lecture:'1', segments});
export const question = text => ({resourceId:'mit-1', lectureId:'1', question:text, anchor:null});
/** GitHub's own JSON answer for a repository it does not show to an anonymous request. */
export const notFound = () => new Response(JSON.stringify({message:'Not Found', documentation_url:'https://docs.github.com/rest', status:'404'}), {status:404, headers:{'content-type':'application/json; charset=utf-8'}});

export async function temp(t, prefix) {
  const directory = await mkdtemp(path.join(os.tmpdir(), prefix));
  t.after(() => rm(directory, {recursive:true, force:true, maxRetries:5, retryDelay:100}));
  return directory;
}
export async function put(root, file, value) {
  await mkdir(path.dirname(path.join(root, file)), {recursive:true});
  await writeFile(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
}
export async function bare(t, prefix = 'duvi-remote-') {
  const remote = await temp(t, prefix);
  git(remote, ['init', '--bare', '--quiet', '--initial-branch=main']);
  return remote;
}
export const head = remote => git(remote, ['for-each-ref', '--format=%(objectname)', 'refs/heads/main']).trim();
export const paths = remote => head(remote) ? git(remote, ['ls-tree', '-r', '--name-only', 'main']).trim().split('\n').filter(Boolean) : [];
/** Visibility answers (404 = GitHub's JSON "Not Found") with every request recorded. */
export function visibility() {
  const state = {visibility:404, requests:[]};
  state.fetcher = async (url, options) => {
    state.requests.push({url, options});
    if (state.visibility === 'network') throw new TypeError('fetch failed');
    return state.visibility === 404 ? notFound() : new Response(null, {status:state.visibility});
  };
  return state;
}
/**
 * One PC. settings stands in for this PC's Git configuration (system and global); hooks[name] runs before each Git call and
 * may change its options; transport defaults to the bare repository at `remote`.
 */
export async function makePc(t, name, {remote, state = visibility(), hooks = {}, transport, settings = async () => [], timeoutMs, clock = () => Date.parse('2026-11-18T00:00:00.000Z')}) {
  const root = await temp(t, `duvi-${name}-`), store = new LearningStore({root, now:clock}), quiz = new LearningQuiz({root, store});
  const sync = new LearningSync({store, now:clock, hostname:name, quiz});
  const wrapped = async (args, options) => {const changed = await hooks[name]?.(args, options); return runGit(args, changed || options);};
  const github = new GitHubSync({sync, store, stateDirectory:await temp(t, `duvi-app-${name}-`), fetcher:state.fetcher, now:clock, git:wrapped, gitSettings:settings, timeoutMs,
    transport:transport || {protocol:'file', url:() => pathToFileURL(remote).href}});
  await put(root, 'data/1.json', source);
  return {root, store, quiz, sync, github, id:(await sync.get()).deviceId};
}
/** Two PCs sharing one bare repository, both connected. */
export async function setup(t, {readme = false} = {}) {
  const remote = await bare(t);
  if (readme) commitFiles(remote, [{path:'README.md', content:'# my data\n'}]);
  const state = visibility(), hooks = {};
  let clock = Date.parse('2026-11-18T00:00:00.000Z');
  const now = () => clock;
  const a = await makePc(t, 'home-pc', {remote, state, hooks, clock:now}), b = await makePc(t, 'office-pc', {remote, state, hooks, clock:now});
  await a.github.connect({repository:REPOSITORY});
  await b.github.connect({repository:REPOSITORY});
  return {remote, state, hooks, a, b, tick:(ms = 60000) => {clock += ms;}, head:() => head(remote), paths:() => paths(remote)};
}
export function blob(dir, content) {return git(dir, ['hash-object', '-w', '--stdin'], content).trim();}
function writeTree(dir, entries) {
  const lines = [], groups = new Map();
  for (const entry of entries) {
    const [first, ...rest] = entry.path.split('/');
    if (rest.length) {if (!groups.has(first)) groups.set(first, []); groups.get(first).push({...entry, path:rest.join('/')});}
    else lines.push(`${entry.mode || '100644'} blob ${blob(dir, entry.content)}\t${first}`);
  }
  for (const [name, children] of groups) lines.push(`040000 tree ${writeTree(dir, children)}\t${name}`);
  return git(dir, ['mktree'], lines.join('\n')+'\n').trim();
}
/** A commit written straight into the bare repository (what another client or a hostile push could leave there). */
export function commitFiles(dir, entries) {
  const parent = head(dir);
  const commit = git(dir, ['commit-tree', writeTree(dir, entries), ...(parent ? ['-p', parent] : []), '-m', 'fixture']).trim();
  git(dir, ['update-ref', 'refs/heads/main', commit]);
  return commit;
}
/** The files of the branch with their contents. */
export function files(dir) {
  return git(dir, ['ls-tree', '-r', 'main']).trim().split('\n').map(line => {const [meta, file] = line.split('\t'); return {path:file, mode:meta.split(' ')[0], content:git(dir, ['cat-file', 'blob', meta.split(' ')[2]])};});
}
export async function pull(target, from) {
  await target.github.download();
  const plan = await target.github.preview({deviceId:from.id});
  return {plan, ...await target.sync.commit({revision:plan.revision, token:plan.token})};
}
/** Sets HOME (and USERPROFILE) to a folder holding `text` as the global Git configuration, for the rest of the test. */
export async function homeConfig(t, text) {
  const home = await temp(t, 'duvi-home-'), saved = {HOME:process.env.HOME, USERPROFILE:process.env.USERPROFILE, XDG_CONFIG_HOME:process.env.XDG_CONFIG_HOME};
  await writeFile(path.join(home, '.gitconfig'), text);
  Object.assign(process.env, {HOME:home, USERPROFILE:home, XDG_CONFIG_HOME:path.join(home, 'xdg')});
  t.after(() => {for (const [key, value] of Object.entries(saved)) if (value === undefined) delete process.env[key]; else process.env[key] = value;});
  return home;
}
export {pathToFileURL, path};
