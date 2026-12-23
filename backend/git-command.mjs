import {spawn, execFile} from 'node:child_process';
import {once} from 'node:events';
import {AppError} from './chatgpt-auth.mjs';

// Git for the GitHub sync: no shell, fixed arguments, no prompts, English messages, a time limit. Git's own output is never
// shown, returned or logged: it can name local paths. Credentials stay with the Git credential helper set up on this PC.
export const SYNC_IDENTITY = Object.freeze({name:'Duvi sync', email:'duvi-sync@noreply.invalid'});
export const TIMEOUT_MS = 120000;
const MAX_OUTPUT = 96*1024*1024;
const MESSAGES = {
  git_missing:['이 PC에 Git이 없습니다. Git for Windows(git-scm.com)를 설치한 뒤 Duvi를 다시 시작하세요.', 503],
  network:['GitHub에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.', 503],
  git_timeout:['GitHub 응답이 너무 늦어 멈췄습니다. 인터넷 연결을 확인하고 다시 시도하세요.', 504],
  git_cancelled:['작업을 멈췄습니다.', 409],
  github_login:['이 PC의 Git이 GitHub에 로그인되어 있지 않습니다.', 401],
  github_access:['GitHub에 로그인은 되어 있지만 저장소를 찾지 못했거나 이 계정에 권한이 없습니다.', 403],
  remote_moved:['다른 PC가 같은 저장소에 동시에 올렸습니다. 잠시 뒤 다시 올리세요.', 409],
  push_rejected:['GitHub가 올리기를 거절했습니다. 아무것도 올라가지 않았습니다. 저장소의 보호 규칙이나 권한을 확인하세요.', 409],
  git_failed:['Git 작업에 실패했습니다. 잠시 뒤 다시 시도하세요. 계속 실패하면 연결을 끊었다가 다시 연결하세요.', 502],
};
export function gitError(code) {const [message, status] = MESSAGES[code]; return new AppError(message, code, status);}
/** The failure kind from Git's C-locale text (LC_ALL=C), checked in this order. */
export function classify(error, stderr) {
  if (error.code === 'ENOENT') return 'git_missing';
  const text = String(stderr);
  if (/\[rejected\]|non-fast-forward|fetch first|cannot lock ref|incorrect old value/i.test(text)) return 'remote_moved';
  // The server refused the update itself (a protected branch, a hook): nothing went in.
  if (/\[remote rejected\]/i.test(text)) return 'push_rejected';
  // No usable credential: none stored, prompts disabled (also Git Credential Manager without interaction), or rejected.
  if (/terminal prompts disabled|could not read (?:username|password)|unable to get password|user interactivity has been disabled|cannot prompt because|authentication failed|invalid username or (?:password|token)|returned error: 401/i.test(text)) return 'github_login';
  // Signed in, but the repository is missing or this account may not use it.
  if (/repository not found|repository '[^']*' not found|permission to \S+ denied|returned error: 40[34]/i.test(text)) return 'github_access';
  if (/could not resolve host|failed to connect|couldn't connect|connection (?:refused|reset|timed out)|timed out|network is unreachable|ssl|schannel|proxy/i.test(text)) return 'network';
  return 'git_failed';
}
/** The environment without the caller's GIT_* variables (which could redirect the repository, identity or config). */
function environment(extra) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(?:GIT_|LANGUAGE$|LC_)/i.test(key)));
  return {...env, LC_ALL:'C', GIT_TERMINAL_PROMPT:'0', GCM_INTERACTIVE:'never',
    GIT_AUTHOR_NAME:SYNC_IDENTITY.name, GIT_AUTHOR_EMAIL:SYNC_IDENTITY.email, GIT_COMMITTER_NAME:SYNC_IDENTITY.name, GIT_COMMITTER_EMAIL:SYNC_IDENTITY.email, ...extra};
}
/** Ends the child and every process it started (git-remote-https, a credential helper) and waits until the child has exited. */
async function endTree(child) {
  const exited = child.exitCode !== null || child.signalCode !== null ? null : once(child, 'exit');
  if (process.platform === 'win32') await new Promise(resolve => execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], {windowsHide:true}, () => resolve()));
  else try {process.kill(-child.pid, 'SIGKILL');} catch (error) {if (error.code !== 'ESRCH') throw error;}
  await exited;
}
/**
 * Runs git with `-c` settings before args; stdout as text, or as a Buffer with binary: true. Rejects with a gitError. On the
 * time limit or an abort of `signal` the whole process tree is ended first, so nothing of the command keeps running.
 */
export function runGit(args, {config = [], input = '', env = {}, binary = false, timeout = TIMEOUT_MS, signal} = {}) {
  if (signal?.aborted) return Promise.reject(gitError('git_cancelled'));
  return new Promise((resolve, reject) => {
    const child = spawn('git', [...config.flatMap(entry => ['-c', entry]), ...args],
      {env:environment(env), windowsHide:true, detached:process.platform !== 'win32', stdio:['pipe', 'pipe', 'pipe']});
    const out = [], err = [];
    let size = 0, stopped = null;
    const stop = code => {
      if (stopped) return;
      stopped = code;
      endTree(child).then(() => reject(gitError(code)), reject);
    };
    const timer = setTimeout(() => stop('git_timeout'), timeout);
    const abort = () => stop('git_cancelled');
    signal?.addEventListener('abort', abort, {once:true});
    child.stdout.on('data', chunk => {size += chunk.length; if (size > MAX_OUTPUT) stop('git_failed'); else out.push(chunk);});
    child.stderr.on('data', chunk => {if (err.length < 64) err.push(chunk);});
    child.stdin.on('error', () => {});
    child.on('error', error => {clearTimeout(timer); signal?.removeEventListener('abort', abort); if (!stopped) {stopped = 'error'; reject(gitError(classify(error, '')));}});
    child.on('close', code => {
      clearTimeout(timer); signal?.removeEventListener('abort', abort);
      if (stopped) return;
      const stdout = Buffer.concat(out);
      if (code === 0) resolve(binary ? stdout : stdout.toString('utf8'));
      else reject(gitError(classify({}, Buffer.concat(err).toString('utf8'))));
    });
    child.stdin.end(input);
  });
}
