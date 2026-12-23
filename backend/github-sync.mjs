import path from 'node:path';
import {rm, rename, utimes} from 'node:fs/promises';
import {createHash, randomUUID} from 'node:crypto';
import {atomicJSON} from './vault.mjs';
import {AppError} from './chatgpt-auth.mjs';
import * as v from './learning-validation.mjs';
import {load} from './sync-files.mjs';
import {runGit, gitError, TIMEOUT_MS} from './git-command.mjs';
import {ManagedCopy, exists} from './managed-copy.mjs';

// Sync through the learner's own private GitHub repository (user decision 2026-12-24). The repository holds the same files
// as a sync folder (sync-files.mjs), kept in a managed copy (managed-copy.mjs). Upload and download run only on the learner's
// click; an upload stages only this PC's files, is refused unless the repository is confirmed private right before every push,
// and is never forced.
export const DUVI_CODE_REPOSITORY = 'hyperdrivebeep/duvi';
/**
 * Production transport: HTTPS to github.com. Duvi's own Git configuration and the URL check before every push keep Git on this
 * address. Tests inject a local repository; no request field reaches this.
 */
export const GITHUB = Object.freeze({protocol:'https', url:repository => `https://github.com/${repository}.git`});
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/, NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;
// A push stopped by the time limit, a cancel or a broken connection may still have reached GitHub.
const UNKNOWN = new Set(['git_timeout', 'git_cancelled', 'network', 'git_failed']);

/** owner/name exactly: no URL, option, path or .git suffix, and never the Duvi code repository. */
export function repositoryName(value) {
  const [owner, name, ...rest] = typeof value === 'string' ? value.split('/') : [];
  if (rest.length || !OWNER.test(owner ?? '') || !NAME.test(name ?? '') || /\.git$/i.test(name) || name.includes('..'))
    v.invalid('저장소는 사용자이름/저장소이름으로만 적어 주세요. 예: my-name/duvi-data (https:// 주소나 .git 없이)');
  if (value.toLowerCase() === DUVI_CODE_REPOSITORY) v.invalid('Duvi 코드 저장소에는 개인 기록을 올릴 수 없습니다. 따로 만든 비공개 저장소를 적으세요.');
  return value;
}

export class GitHubSync {
  /** sync: the LearningSync whose export, peers and preview run against the managed copy. */
  constructor({sync, store, stateDirectory, fetcher = fetch, transport = GITHUB, withAssets = callback => callback(), now = () => Date.now(), git = runGit, gitSettings, timeoutMs = TIMEOUT_MS, writer = atomicJSON}) {
    Object.assign(this, {sync, store, fetcher, withAssets, now, writer});
    // Kept apart from sync-state.json, whose strict keys older versions check.
    this.file = path.join(store.root, 'learning', 'github-sync.json');
    // One managed copy per Duvi data folder, outside the data folder and outside any repository work tree.
    this.base = stateDirectory ? path.join(stateDirectory, 'github-sync', createHash('sha256').update(store.root).digest('hex').slice(0,16)) : null;
    this.copy = new ManagedCopy({base:this.base, transport, git, gitSettings, timeoutMs});
    this.queue = Promise.resolve(); this.snapshot = null;
  }
  /** Git work is serialized; upload takes the asset gate only while writing this PC's files, never around network calls. */
  locked(callback) {const operation = this.queue.then(callback); this.queue = operation.catch(() => {}); return operation;}
  async settings() {
    const saved = await load(this.file);
    if (!saved) return {version:1, repository:null, lastUploadAt:null, pending:null};
    v.keys(saved, ['version','repository','lastUploadAt','pending']);
    if (saved.pending != null && !/^[0-9a-f]{40,64}$/.test(saved.pending)) v.invalid();
    return {version:1, repository:saved.repository === null ? null : repositoryName(saved.repository), lastUploadAt:saved.lastUploadAt === null ? null : v.date(saved.lastUploadAt), pending:saved.pending ?? null};
  }
  async status() {
    const {repository, lastUploadAt, pending} = await this.settings();
    return {available:!!this.base, repository, lastUploadAt, pending:!!pending, unsupportedSettings:this.copy.unsupported};
  }
  async prepare(repository) {
    if (!this.base) throw new AppError('이 실행 방식에서는 GitHub 동기화를 쓸 수 없습니다.', 'github_unavailable', 501);
    await this.copy.prepare(repository);
  }
  async connected() {
    const settings = await this.settings();
    if (!settings.repository) throw new AppError('먼저 GitHub 저장소를 연결하세요.', 'github_not_connected', 409);
    await this.prepare(settings.repository); await this.copy.clean();
    return settings;
  }
  async connect(body, {signal} = {}) {
    v.keys(body, ['repository']);
    const repository = body.repository === '' || body.repository === null ? null : repositoryName(body.repository);
    return this.locked(async () => {
      const saved = await this.settings(), same = repository === saved.repository;
      // A different repository starts from an empty copy; disconnecting removes the copy of the private data.
      if (!same && this.base) {await rm(this.base, {recursive:true, force:true}); this.snapshot = null;}
      if (repository) {await this.prepare(repository); await this.privacy(repository, '연결하지', signal);}
      await this.writer(this.file, {version:1, repository, lastUploadAt:same ? saved.lastUploadAt : null, pending:same ? saved.pending : null});
      return this.status();
    });
  }
  /**
   * The gate before connecting and before every push: an unauthenticated API request must get GitHub's own JSON "Not Found"
   * (private, or absent) and an authenticated ls-remote must then succeed (the repository exists and this PC can reach it).
   * 200 means public; a redirect, any other answer or a network error means not confirmed. There is no override.
   */
  async privacy(repository, refused = '올리지', signal) {
    let response;
    try {
      response = await this.fetcher(`https://api.github.com/repos/${repository}`, {headers:{accept:'application/vnd.github+json', 'user-agent':'Duvi', 'x-github-api-version':'2022-11-28'},
        redirect:'manual', signal:AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])])});
    } catch {throw new AppError(`저장소가 비공개인지 확인하지 못해 ${refused} 않았습니다. 인터넷 연결을 확인하고 다시 시도하세요.`, 'privacy_unconfirmed', 503);}
    let github = false;
    if (response.status === 404 && /^application\/json\b/i.test(response.headers.get('content-type') || '')) {
      try {github = (await response.json())?.message === 'Not Found';} catch {github = false;}
    } else await response.body?.cancel().catch(() => {});
    if (response.status === 200) throw new AppError(`${repository} 저장소가 공개(Public) 상태라 ${refused} 않았습니다. GitHub의 저장소 Settings에서 Change visibility로 Private로 바꾼 뒤 다시 시도하세요.`, 'public_repository', 409);
    if (!github) throw new AppError(response.status === 404 ? `저장소가 비공개인지 확인하지 못해 ${refused} 않았습니다. GitHub API가 아닌 곳의 응답입니다. 프록시나 네트워크를 확인하고 다시 시도하세요.`
      : `저장소가 비공개인지 확인하지 못해 ${refused} 않았습니다(GitHub 응답 ${response.status}). 잠시 뒤 다시 시도하세요.`, 'privacy_unconfirmed', 503);
    return this.copy.remote(repository, signal);
  }
  async uploaded(repository) {await this.writer(this.file, {version:1, repository, lastUploadAt:new Date(this.now()).toISOString(), pending:null});}
  upload(body = {}, {signal} = {}) {
    return this.locked(async () => {
      const saved = await this.connected(), {repository} = saved, {deviceId} = await this.store.exclusive(() => this.sync.settings());
      let remote = await this.privacy(repository, '올리지', signal), previousUpload;
      for (let attempt = 1;; attempt++) {
        const parent = await this.copy.fetch(repository, remote, signal), work = path.join(this.base, `work-${randomUUID()}`);
        // An earlier push whose outcome was unknown: the fetched repository says whether it arrived.
        if (saved.pending && !previousUpload) previousUpload = parent && await this.copy.contains(saved.pending) ? 'landed' : 'not_landed';
        try {
          await this.copy.materialize(parent, work);
          const result = await this.withAssets(() => this.sync.exportTo(work, folder => this.copy.inside(folder), body));
          const before = await this.copy.treeOf(parent), tree = await this.copy.tree(parent, work, deviceId);
          const done = async changed => {await this.uploaded(repository); return {...result, changed, ...(previousUpload && {previousUpload}), ...await this.status()};};
          if (tree === before) return done(false);
          await this.copy.allowlisted(before, tree, deviceId);
          const commit = await this.copy.commit(tree, parent);
          // Directly before the push: still private, still reachable and still at the commit this upload builds on.
          const latest = await this.privacy(repository, '올리지', signal);
          if (latest.head !== parent) {if (attempt < 2) {remote = latest; continue;} throw gitError('remote_moved');}
          try {await this.copy.push(repository, commit, latest.branch, signal);}
          catch (error) {
            if (error.code === 'remote_moved' && attempt < 2) {remote = await this.privacy(repository, '올리지', signal); continue;}
            if (!UNKNOWN.has(error.code)) throw error;
            await this.writer(this.file, {...await this.settings(), pending:commit});
            throw new AppError('올라갔는지 확인하지 못했습니다. 다음에 "이 PC 기록 올리기"를 누르면 저장소를 먼저 확인한 뒤 이어서 올립니다.', 'upload_unknown', 504);
          }
          return done(true);
        } finally {await rm(work, {recursive:true, force:true});}
      }
    });
  }
  /** Fetches the repository into a snapshot folder and lists the other PCs; nothing merges here. */
  download({signal} = {}) {
    return this.locked(async () => {
      const {repository} = await this.connected(), {deviceId} = await this.store.exclusive(() => this.sync.settings());
      const commit = await this.copy.fetch(repository, await this.copy.remote(repository, signal), signal), folder = path.join(this.base, `snap-${commit || 'empty'}`);
      // clean() keeps the newest snapshots by file time, so a reused one is touched with the real clock.
      if (await exists(folder)) {const at = new Date(); await utimes(folder, at, at);}
      else {const temp = path.join(this.base, `tmp-${randomUUID()}`); await this.copy.materialize(commit, temp); await rename(temp, folder);}
      this.snapshot = {repository, folder};
      return {...await this.status(), ...await this.sync.peers(folder, deviceId)};
    });
  }
  /** The last download as a LearningSync source: preview and merge use the same checks as a sync folder. */
  source() {
    return {check:folder => this.copy.inside(folder),
      current:async () => {const {repository} = await this.settings(), snapshot = this.snapshot; return snapshot?.repository === repository && await exists(snapshot.folder) ? snapshot.folder : null;},
      required:() => new AppError('먼저 "다른 PC 기록 받기"를 누르세요.', 'github_download_required', 409),
      changed:'그사이 저장소에서 다시 받았거나 연결이 바뀌었습니다. 다시 미리보기 하세요.'};
  }
  preview(body) {return this.sync.previewFrom(this.source(), body);}
}
