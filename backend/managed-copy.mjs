import path from 'node:path';
import {mkdir, readdir, rm, stat, realpath, writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {atomicWrite} from './vault.mjs';
import {AppError} from './chatgpt-auth.mjs';
import * as v from './learning-validation.mjs';
import {syncOwner} from './sync-files.mjs';
import {gitError} from './git-command.mjs';
import {pcSettings, duviConfig, repositoryConfig} from './git-config.mjs';

// The managed copy of the learner's repository in Duvi's app-data folder: a bare repository plus folders written from its
// commits. Every run uses Duvi's own Git configuration (git-config.mjs) and rewrites the copy's config first, so neither this
// PC's settings nor a file edited on disk can change where Git connects or pushes. Commits are built with plumbing commands
// (no checkout, no filters, no hooks).
const BRANCH = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,99}$/, COMMIT = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const SNAPSHOTS = 3, MAX_FILES = 6000, BATCH_BYTES = 32*1024*1024;
export const exists = file => stat(file).then(() => true, error => {if (error.code === 'ENOENT') return false; throw error;});
async function files(folder) {
  const rows = await readdir(folder, {recursive:true, withFileTypes:true});
  return rows.filter(row => row.isFile()).map(row => path.relative(folder, path.join(row.parentPath, row.name)).split(path.sep).join('/'));
}

export class ManagedCopy {
  /** gitSettings() → this PC's [name, value] Git settings; transport.url(repository) is the only address Git may use. */
  constructor({base, transport, git, gitSettings, timeoutMs}) {
    Object.assign(this, {base, transport, git, timeoutMs});
    this.gitSettings = gitSettings ?? (() => pcSettings(this.git));
    this.unsupported = [];
  }
  get gitDir() {return path.join(this.base, 'repo.git');}
  get hooks() {return path.join(this.base, 'no-hooks');}
  get globalFile() {return path.join(this.base, 'global.gitconfig');}
  config() {
    return [`core.hooksPath=${this.hooks}`, 'core.symlinks=false', 'core.fsmonitor=false', 'core.autocrlf=false', 'commit.gpgSign=false',
      'gc.auto=0', 'maintenance.auto=false', 'transfer.fsckObjects=true', 'fetch.recurseSubmodules=false', 'credential.interactive=never',
      'protocol.allow=never', `protocol.${this.transport.protocol}.allow=always`];
  }
  run(args, {env, ...options} = {}) {
    return this.git([`--git-dir=${this.gitDir}`, ...args], {...options, config:this.config(), timeout:this.timeoutMs,
      env:{GIT_CONFIG_NOSYSTEM:'1', GIT_CONFIG_GLOBAL:this.globalFile, ...env}});
  }
  /** Before every operation: Duvi's global config from this PC's allowed settings, the bare repository and its own config. */
  async prepare(repository) {
    await mkdir(this.hooks, {recursive:true});
    const {text, skipped} = duviConfig(await this.gitSettings());
    await atomicWrite(this.globalFile, text);
    this.unsupported = skipped;
    if (!await exists(path.join(this.gitDir, 'HEAD'))) await this.run(['init', '--bare', '--quiet', '--template=', this.gitDir]);
    await atomicWrite(path.join(this.gitDir, 'config'), repositoryConfig(this.transport.url(repository)));
  }
  /** Leftovers of interrupted work and all but the newest downloaded snapshots. Runs inside the caller's lock. */
  async clean() {
    const snapshots = [];
    for (const name of await readdir(this.base)) {
      const file = path.join(this.base, name);
      if (/^(?:work|tmp|index)-/.test(name)) await rm(file, {recursive:true, force:true});
      else if (name.startsWith('snap-')) snapshots.push({file, time:(await stat(file)).mtimeMs});
    }
    for (const {file} of snapshots.sort((a,b) => b.time-a.time).slice(SNAPSHOTS)) await rm(file, {recursive:true, force:true});
  }
  /** Git itself must resolve both the fetch and the push address of the copy's remote to exactly the expected URL. */
  async verifyRemote(repository, signal) {
    const expected = this.transport.url(repository);
    const urls = await Promise.all([['remote', 'get-url', '--all', 'duvi'], ['remote', 'get-url', '--push', '--all', 'duvi']].map(args => this.run(args, {signal})));
    if (urls.some(text => text.trim() !== expected))
      throw new AppError('Git 설정이 올리거나 받을 주소를 바꾸고 있어 멈췄습니다. 아무것도 보내지 않았습니다. 연결을 끊었다가 다시 연결하세요.', 'remote_url_mismatch', 409);
  }
  /** A network Git command; login and access failures name this repository and the one-line login command. */
  async remoteRun(repository, args, options) {
    try {return await this.run(args, options);}
    catch (error) {
      if (error.code === 'github_login') throw new AppError(`이 PC의 Git이 GitHub에 로그인되어 있지 않습니다. 명령 창(PowerShell)에서 아래 한 줄을 실행해 열리는 GitHub 로그인을 마친 뒤 다시 누르세요.`, 'github_login', 401, {command:`git ls-remote ${this.transport.url(repository)}`});
      if (error.code === 'github_access') throw new AppError(`GitHub에 로그인은 되어 있지만 ${repository} 저장소를 찾지 못했거나 로그인한 계정에 권한이 없습니다. 저장소 이름과 로그인한 GitHub 계정을 확인하세요.`, 'github_access', 403);
      throw error;
    }
  }
  /** Default branch and its head (null for an empty repository), read with this PC's Git credentials. */
  async remote(repository, signal) {
    await this.verifyRemote(repository, signal);
    const text = await this.remoteRun(repository, ['ls-remote', '--symref', 'duvi'], {signal});
    const branch = /^ref: refs\/heads\/(\S+)\tHEAD$/m.exec(text)?.[1] ?? 'main';
    if (!BRANCH.test(branch) || branch.includes('..')) throw gitError('git_failed');
    const head = text.split(/\r?\n/).find(row => row.endsWith(`\trefs/heads/${branch}`))?.split('\t')[0] ?? null;
    if (head !== null && !COMMIT.test(head)) throw gitError('git_failed');
    return {branch, head};
  }
  async fetch(repository, {branch, head}, signal) {
    if (!head) return null;
    await this.remoteRun(repository, ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--recurse-submodules=no', 'duvi', `+refs/heads/${branch}:refs/duvi/remote`], {signal});
    return (await this.run(['rev-parse', '--verify', 'refs/duvi/remote^{commit}'], {signal})).trim();
  }
  /** Pushes a commit after checking the address once more; it is never forced. */
  async push(repository, commit, branch, signal) {
    await this.verifyRemote(repository, signal);
    await this.remoteRun(repository, ['push', '--quiet', 'duvi', `${commit}:refs/heads/${branch}`], {signal});
  }
  /**
   * Whether the fetched remote head contains the commit. Right after the fetch a commit that is on the remote is in the copy, so
   * one the copy does not know (the copy was deleted meanwhile) is not on the remote.
   */
  async contains(commit) {
    if ((await this.run(['cat-file', '--batch-check'], {input:`${commit}\n`})).trim().endsWith(' missing')) return false;
    return (await this.run(['for-each-ref', `--contains=${commit}`, '--format=%(refname)', 'refs/duvi/remote'])).trim() !== '';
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
  async treeOf(commit) {return (await (commit ? this.run(['rev-parse', `${commit}^{tree}`]) : this.run(['mktree']))).trim();}
  async allowlisted(before, after, device) {
    const changed = (await this.run(['diff-tree', '-r', '-z', '--name-only', '--no-renames', before, after])).split('\0').filter(Boolean);
    if (changed.some(file => syncOwner(file) !== device)) throw new AppError('올릴 파일에 이 PC의 동기화 파일이 아닌 것이 섞여 올리지 않았습니다. 연결을 끊었다가 다시 연결한 뒤 올리세요.', 'sync_allowlist', 500);
  }
  async commit(tree, parent) {return (await this.run(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', 'Duvi sync'])).trim();}
}
