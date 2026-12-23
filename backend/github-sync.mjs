import path from 'node:path';
import {mkdir, readdir, rm, rename, stat, realpath, writeFile, utimes} from 'node:fs/promises';
import {createHash, randomUUID} from 'node:crypto';
import {atomicJSON} from './vault.mjs';
import {AppError} from './chatgpt-auth.mjs';
import * as v from './learning-validation.mjs';
import {syncOwner, load} from './sync-files.mjs';
import {runGit, gitError} from './git-command.mjs';

// Sync through the learner's own private GitHub repository (user decision 2026-12-24). The repository holds the same files
// as a sync folder (sync-files.mjs). A managed copy in Duvi's app-data folder keeps a bare repository and one folder per
// fetched commit; uploads build the commit with plumbing commands (no checkout, no filters, no hooks), stage only this PC's
// files and never force-push. Upload and download run only on the learner's click.
export const DUVI_CODE_REPOSITORY = 'hyperdrivebeep/duvi';
/** Production transport: HTTPS to github.com only. Tests inject a local bare repository; no request field reaches this. */
export const GITHUB = Object.freeze({protocol:'https', url:repository => `https://github.com/${repository}.git`});
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/, NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;
const BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/, COMMIT = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const SNAPSHOTS = 3, MAX_FILES = 6000, BATCH_BYTES = 32*1024*1024;
const exists = file => stat(file).then(() => true, error => {if (error.code === 'ENOENT') return false; throw error;});

/** owner/name exactly: no URL, option, path or .git suffix, and never the Duvi code repository. */
export function repositoryName(value) {
  const [owner, name, ...rest] = typeof value === 'string' ? value.split('/') : [];
  if (rest.length || !OWNER.test(owner ?? '') || !NAME.test(name ?? '') || /\.git$/i.test(name) || name.includes('..'))
    v.invalid('저장소는 사용자이름/저장소이름으로만 적어 주세요. 예: my-name/duvi-data (https:// 주소나 .git 없이)');
  if (value.toLowerCase() === DUVI_CODE_REPOSITORY) v.invalid('Duvi 코드 저장소에는 개인 기록을 올릴 수 없습니다. 따로 만든 비공개 저장소를 적으세요.');
  return value;
}
async function files(folder) {
  const rows = await readdir(folder, {recursive:true, withFileTypes:true});
  return rows.filter(row => row.isFile()).map(row => path.relative(folder, path.join(row.parentPath, row.name)).split(path.sep).join('/'));
}

export class GitHubSync {
  /** sync: the LearningSync whose export, peers and preview run against the managed copy. */
  constructor({sync, store, stateDirectory, fetcher = fetch, transport = GITHUB, withAssets = callback => callback(), now = () => Date.now(), git = runGit, writer = atomicJSON}) {
    Object.assign(this, {sync, store, fetcher, transport, withAssets, now, git, writer});
    // Kept apart from sync-state.json, whose strict keys older versions check.
    this.file = path.join(store.root, 'learning', 'github-sync.json');
    // One managed copy per Duvi data folder, outside the data folder and outside any repository work tree.
    this.base = stateDirectory ? path.join(stateDirectory, 'github-sync', createHash('sha256').update(store.root).digest('hex').slice(0,16)) : null;
    this.queue = Promise.resolve(); this.snapshot = null;
  }
  get gitDir() {return path.join(this.base, 'repo.git');}
  get hooks() {return path.join(this.base, 'no-hooks');}
  config() {
    return [`core.hooksPath=${this.hooks}`, 'core.symlinks=false', 'core.fsmonitor=false', 'core.autocrlf=false', 'commit.gpgSign=false',
      'gc.auto=0', 'maintenance.auto=false', 'transfer.fsckObjects=true', 'fetch.recurseSubmodules=false', 'credential.interactive=never',
      'protocol.allow=never', `protocol.${this.transport.protocol}.allow=always`];
  }
  run(args, options = {}) {return this.git([`--git-dir=${this.gitDir}`, ...args], {...options, config:this.config()});}
  /** Git work is serialized; upload takes the asset gate only while writing this PC's files, never around network calls. */
  locked(callback) {const operation = this.queue.then(callback); this.queue = operation.catch(() => {}); return operation;}
  async settings() {
    const saved = await load(this.file);
    if (!saved) return {version:1, repository:null, lastUploadAt:null};
    v.keys(saved, ['version','repository','lastUploadAt']);
    return {version:1, repository:saved.repository === null ? null : repositoryName(saved.repository), lastUploadAt:saved.lastUploadAt === null ? null : v.date(saved.lastUploadAt)};
  }
  async status() {const {repository, lastUploadAt} = await this.settings(); return {available:!!this.base, repository, lastUploadAt};}
  async repo() {
    if (!this.base) throw new AppError('이 실행 방식에서는 GitHub 동기화를 쓸 수 없습니다.', 'github_unavailable', 501);
    await mkdir(this.hooks, {recursive:true});
    if (!await exists(path.join(this.gitDir, 'HEAD'))) await this.git(['init', '--bare', '--quiet', '--template=', this.gitDir], {config:this.config()});
  }
  /** Leftovers of interrupted work and all but the newest downloaded snapshots. Runs inside the lock. */
  async clean() {
    const snapshots = [];
    for (const name of await readdir(this.base)) {
      const file = path.join(this.base, name);
      if (/^(?:work|tmp|index)-/.test(name)) await rm(file, {recursive:true, force:true});
      else if (name.startsWith('snap-')) snapshots.push({file, time:(await stat(file)).mtimeMs});
    }
    for (const {file} of snapshots.sort((a,b) => b.time-a.time).slice(SNAPSHOTS)) await rm(file, {recursive:true, force:true});
  }
  async connected() {
    const settings = await this.settings();
    if (!settings.repository) throw new AppError('먼저 GitHub 저장소를 연결하세요.', 'github_not_connected', 409);
    await this.repo(); await this.clean();
    return settings;
  }
  async connect(body) {
    v.keys(body, ['repository']);
    const repository = body.repository === '' || body.repository === null ? null : repositoryName(body.repository);
    return this.locked(async () => {
      const saved = await this.settings();
      // A different repository starts from an empty copy; disconnecting removes the copy of the private data.
      if (repository !== saved.repository && this.base) {await rm(this.base, {recursive:true, force:true}); this.snapshot = null;}
      if (repository) {await this.repo(); await this.privacy(repository, '연결하지');}
      await this.writer(this.file, {version:1, repository, lastUploadAt:repository === saved.repository ? saved.lastUploadAt : null});
      return this.status();
    });
  }
  /**
   * The gate before connecting and before every push: an unauthenticated API request must answer 404 (private, or absent) and an
   * authenticated ls-remote must then succeed (the repository exists and this PC can reach it). 200 means public; any other
   * answer or a network error means not confirmed. There is no override.
   */
  async privacy(repository, refused = '올리지') {
    let response;
    try {
      response = await this.fetcher(`https://api.github.com/repos/${repository}`, {headers:{accept:'application/vnd.github+json', 'user-agent':'Duvi', 'x-github-api-version':'2022-11-28'},
        redirect:'manual', signal:AbortSignal.timeout(15000)});
    } catch {throw new AppError(`저장소가 비공개인지 확인하지 못해 ${refused} 않았습니다. 인터넷 연결을 확인하고 다시 시도하세요.`, 'privacy_unconfirmed', 503);}
    await response.body?.cancel().catch(() => {});
    if (response.status === 200) throw new AppError(`${repository} 저장소가 공개(Public) 상태라 ${refused} 않았습니다. GitHub의 저장소 Settings에서 Change visibility로 Private로 바꾼 뒤 다시 시도하세요.`, 'public_repository', 409);
    if (response.status !== 404) throw new AppError(`저장소가 비공개인지 확인하지 못해 ${refused} 않았습니다(GitHub 응답 ${response.status}). 잠시 뒤 다시 시도하세요.`, 'privacy_unconfirmed', 503);
    return this.remote(repository);
  }
  /** Default branch and its head (null for an empty repository), read with this PC's Git credentials. */
  async remote(repository) {
    let text;
    try {text = await this.run(['ls-remote', '--symref', this.transport.url(repository)]);}
    catch (error) {
      if (error.code !== 'github_login') throw error;
      throw new AppError(`GitHub 로그인 정보가 없거나, ${repository} 저장소가 없거나, 이 PC의 GitHub 계정으로 접근할 수 없습니다. 저장소 이름을 확인하세요. 로그인하려면 명령 창에서 git ls-remote https://github.com/${repository} 를 한 번 실행해 열리는 GitHub 로그인을 마친 뒤 다시 시도하세요.`, 'github_login', 401);
    }
    const lines = text.split(/\r?\n/), branch = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(text)?.[1] ?? 'main';
    if (!BRANCH.test(branch) || branch.includes('..')) throw gitError('git_failed');
    const head = lines.find(row => row.endsWith(`\trefs/heads/${branch}`))?.split('\t')[0] ?? null;
    if (head !== null && !COMMIT.test(head)) throw gitError('git_failed');
    return {branch, head};
  }
  async fetch(repository, {branch, head}) {
    if (!head) return null;
    await this.run(['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--recurse-submodules=no', this.transport.url(repository), `+refs/heads/${branch}:refs/duvi/remote`]);
    return (await this.run(['rev-parse', '--verify', 'refs/duvi/remote^{commit}'])).trim();
  }
  /** Writes the commit's sync-layout files into an empty folder. Links, submodules, other paths and oversized files are left out. */
  async materialize(commit, target) {
    await mkdir(target, {recursive:true});
    if (!commit) return;
    const wanted = [];
    for (const row of (await this.run(['ls-tree', '-r', '-l', '-z', '--full-tree', commit])).split('\0')) {
      const tab = row.indexOf('\t'), [mode, type, sha, size] = row.slice(0, tab).split(/\s+/), file = row.slice(tab+1);
      if (tab < 0 || type !== 'blob' || mode !== '100644' || !syncOwner(file) || !(Number(size) <= v.MAX_BYTES)) continue;
      if (wanted.length === MAX_FILES) break;
      wanted.push({sha, file, size:Number(size)});
    }
    for (let i = 0; i < wanted.length;) {
      const batch = [];
      for (let bytes = 0; i < wanted.length && (!batch.length || bytes+wanted[i].size <= BATCH_BYTES); i++) {bytes += wanted[i].size; batch.push(wanted[i]);}
      const output = await this.run(['cat-file', '--batch'], {input:batch.map(row => row.sha).join('\n')+'\n', binary:true});
      let at = 0;
      for (const row of batch) {
        const end = output.indexOf(10, at), [sha, type, size] = output.subarray(at, end).toString('utf8').split(' ');
        if (sha !== row.sha || type !== 'blob' || Number(size) !== row.size) throw gitError('git_failed');
        const file = path.join(target, ...row.file.split('/'));
        await mkdir(path.dirname(file), {recursive:true});
        await writeFile(file, output.subarray(end+1, end+1+row.size));
        at = end+2+row.size;
      }
    }
  }
  /** A folder created under the managed copy must stay inside it (no link out). */
  async inside(folder) {
    const real = await realpath(folder), relative = path.relative(await realpath(this.base), real);
    if (relative.startsWith('..') || path.isAbsolute(relative) || !(await stat(real)).isDirectory()) v.invalid('동기화 작업 폴더를 확인할 수 없습니다.');
    return real;
  }
  /** The parent's tree with this PC's files of the folder written over it, without touching any work tree or filter. */
  async tree(parent, folder, device) {
    const env = {GIT_INDEX_FILE:path.join(this.base, `index-${randomUUID()}`)};
    try {
      await this.run(parent ? ['read-tree', parent] : ['read-tree', '--empty'], {env});
      const mine = (await files(folder)).filter(file => syncOwner(file) === device);
      if (mine.length) {
        const shas = (await this.run(['hash-object', '-w', '--no-filters', '--stdin-paths'], {input:mine.map(file => path.join(folder, file)).join('\n')+'\n'})).trim().split(/\r?\n/);
        await this.run(['update-index', '--add', '--index-info'], {env, input:mine.map((file, i) => `100644 ${shas[i]}\t${file}\n`).join('')});
      }
      return (await this.run(['write-tree'], {env})).trim();
    } finally {await rm(env.GIT_INDEX_FILE, {force:true});}
  }
  async allowlisted(before, after, device) {
    const changed = (await this.run(['diff-tree', '-r', '-z', '--name-only', '--no-renames', before, after])).split('\0').filter(Boolean);
    if (changed.some(file => syncOwner(file) !== device)) throw new AppError('올릴 파일에 이 PC의 동기화 파일이 아닌 것이 섞여 올리지 않았습니다. 연결을 끊었다가 다시 연결한 뒤 올리세요.', 'sync_allowlist', 500);
  }
  async uploaded(repository) {await this.writer(this.file, {version:1, repository, lastUploadAt:new Date(this.now()).toISOString()});}
  upload(body = {}) {
    return this.locked(async () => {
      const {repository} = await this.connected(), {deviceId} = await this.store.exclusive(() => this.sync.settings());
      let remote = await this.privacy(repository);
      for (let attempt = 1;; attempt++) {
        const parent = await this.fetch(repository, remote), work = path.join(this.base, `work-${randomUUID()}`);
        try {
          await this.materialize(parent, work);
          const result = await this.withAssets(() => this.sync.exportTo(work, folder => this.inside(folder), body));
          const before = (await (parent ? this.run(['rev-parse', `${parent}^{tree}`]) : this.run(['mktree']))).trim();
          const tree = await this.tree(parent, work, deviceId);
          if (tree === before) {await this.uploaded(repository); return {...result, changed:false, ...await this.status()};}
          await this.allowlisted(before, tree, deviceId);
          const commit = (await this.run(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'Duvi sync'])).trim();
          // Directly before the push: still private, still reachable and still at the commit this upload builds on.
          const latest = await this.privacy(repository);
          if (latest.head !== parent) {if (attempt < 2) {remote = latest; continue;} throw gitError('remote_moved');}
          try {await this.run(['push', '--quiet', this.transport.url(repository), `${commit}:refs/heads/${latest.branch}`]);}
          catch (error) {if (error.code !== 'remote_moved' || attempt >= 2) throw error; remote = await this.privacy(repository); continue;}
          await this.uploaded(repository);
          return {...result, changed:true, ...await this.status()};
        } finally {await rm(work, {recursive:true, force:true});}
      }
    });
  }
  /** Fetches the repository into a snapshot folder and lists the other PCs; nothing merges here. */
  download() {
    return this.locked(async () => {
      const {repository} = await this.connected(), {deviceId} = await this.store.exclusive(() => this.sync.settings());
      const commit = await this.fetch(repository, await this.remote(repository)), folder = path.join(this.base, `snap-${commit || 'empty'}`);
      // clean() keeps the newest snapshots by file time, so a reused one is touched with the real clock.
      if (await exists(folder)) {const at = new Date(); await utimes(folder, at, at);}
      else {const temp = path.join(this.base, `tmp-${randomUUID()}`); await this.materialize(commit, temp); await rename(temp, folder);}
      this.snapshot = {repository, folder};
      return {...await this.status(), ...await this.sync.peers(folder, deviceId)};
    });
  }
  /** The last download as a LearningSync source: preview and merge use the same checks as a sync folder. */
  source() {
    return {check:folder => this.inside(folder),
      current:async () => {const {repository} = await this.settings(), snapshot = this.snapshot; return snapshot?.repository === repository && await exists(snapshot.folder) ? snapshot.folder : null;},
      required:() => new AppError('먼저 "다른 PC 기록 받기"를 누르세요.', 'github_download_required', 409),
      changed:'그사이 저장소에서 다시 받았거나 연결이 바뀌었습니다. 다시 미리보기 하세요.'};
  }
  preview(body) {return this.sync.previewFrom(this.source(), body);}
}
