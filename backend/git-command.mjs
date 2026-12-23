import {execFile} from 'node:child_process';
import {AppError} from './chatgpt-auth.mjs';

// Git for the GitHub sync: no shell, fixed arguments, no prompts, a time limit. Git's own output is never shown, returned or
// logged: it can name local paths. Credentials stay with the Git credential helper already set up on this PC.
export const SYNC_IDENTITY = Object.freeze({name:'Duvi sync', email:'duvi-sync@noreply.invalid'});
const TIMEOUT_MS = 120000, MAX_OUTPUT = 96*1024*1024;
const MESSAGES = {
  git_missing:['이 PC에 Git이 없습니다. Git for Windows(git-scm.com)를 설치한 뒤 Duvi를 다시 시작하세요.', 503],
  network:['GitHub에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.', 503],
  github_login:['GitHub 로그인 정보가 없거나 이 저장소에 접근할 권한이 없습니다.', 401],
  remote_moved:['다른 PC가 같은 저장소에 동시에 올렸습니다. 잠시 뒤 다시 올리세요.', 409],
  git_failed:['Git 작업에 실패했습니다. 잠시 뒤 다시 시도하세요. 계속 실패하면 연결을 끊었다가 다시 연결하세요.', 502],
};
export function gitError(code) {const [message, status] = MESSAGES[code]; return new AppError(message, code, status);}
function classify(error, stderr) {
  if (error.code === 'ENOENT') return 'git_missing';
  if (error.killed) return 'network';
  const text = String(stderr);
  if (/\[rejected\]|non-fast-forward|fetch first|cannot lock ref/i.test(text)) return 'remote_moved';
  if (/could not resolve host|failed to connect|couldn't connect|connection (?:refused|reset|timed out)|timed out|network is unreachable|ssl|schannel|proxy/i.test(text)) return 'network';
  if (/authentication failed|could not read (?:username|password)|terminal prompts disabled|repository not found|permission to .* denied|returned error: 40[134]|access denied/i.test(text)) return 'github_login';
  return 'git_failed';
}
/** The environment without the caller's GIT_* variables (which could redirect the repository, identity or config). */
function environment(extra) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_/i.test(key)));
  return {...env, GIT_TERMINAL_PROMPT:'0', GCM_INTERACTIVE:'never',
    GIT_AUTHOR_NAME:SYNC_IDENTITY.name, GIT_AUTHOR_EMAIL:SYNC_IDENTITY.email, GIT_COMMITTER_NAME:SYNC_IDENTITY.name, GIT_COMMITTER_EMAIL:SYNC_IDENTITY.email, ...extra};
}
/** Runs git with `-c` settings before args; stdout as text, or as a Buffer with binary: true. Rejects with a gitError. */
export function runGit(args, {config = [], input = '', env = {}, binary = false} = {}) {
  return new Promise((resolve, reject) => {
    const child = execFile('git', [...config.flatMap(entry => ['-c', entry]), ...args],
      {env:environment(env), timeout:TIMEOUT_MS, windowsHide:true, maxBuffer:MAX_OUTPUT, encoding:'buffer'},
      (error, stdout, stderr) => error ? reject(gitError(classify(error, stderr))) : resolve(binary ? stdout : stdout.toString('utf8')));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}
