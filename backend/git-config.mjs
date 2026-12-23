// Duvi's own global Git configuration for the GitHub sync. Git runs with GIT_CONFIG_NOSYSTEM=1 and GIT_CONFIG_GLOBAL pointing at
// a file written from an allowlist of this PC's settings: credential helpers (also URL-scoped, such as gh's) and the proxy and
// certificate settings needed to connect. Nothing that can change where Git connects or pushes (url.*, remote.*, include*) and
// nothing that runs code on its own (core.*, filters, hooks) is copied. A value that carries a secret is never written.
const ALLOWED = [/^credential\.(?:.+\.)?[a-z0-9]+$/,
  /^http\.(?:.+\.)?(?:proxy|proxyauthmethod|proxysslcainfo|proxysslcert|proxysslkey|proxysslcertpasswordprotected|sslcainfo|sslcapath|sslbackend|sslcert|sslkey|sslcertpasswordprotected|sslversion|schannelcheckrevoke|schannelusesslcainfo)$/];
// Forced by Duvi on the command line; a copy would only be overridden.
const FORCED = new Set(['credential.interactive']);
/** A password in a URL (user:password@), an assignment of a secret, or a GitHub token. */
const SECRET = /:\/\/[^/\s@]*:[^/\s@]*@|(?:password|passwd|token|secret)\s*[=:]|\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]{10,}/i;
// What a credential helper may carry a password in. When its program name is certain only the arguments are checked, so helpers
// such as libsecret or keepassxc travel; otherwise the whole command is. Kept broad: a helper left out only needs a login another way.
const HELPER_SECRET = /pass|token|secret|bearer|authorization|(?:^|\s)-p(?:\s|=|$)/i;
/**
 * Conservative, without parsing URLs: any key with user info ('@' in its URL part), any proxy value with '@', any credential helper
 * that may hold a password, or any value that looks like a secret is left out.
 */
/**
 * A helper's arguments: what follows its program name (quoted or plain, after an optional '!'). null when the program name is not
 * certain, and the whole command is checked instead (fail closed): shell syntax (; & | $( backtick), an unclosed quote, a NAME=value
 * assignment first, or env.
 */
function helperArguments(value) {
  const command = value.replace(/^!/, '').trim(), quote = command[0];
  if (/[;&|`]|\$\(/.test(command)) return null;
  if (quote === '"' || quote === "'") {const end = command.indexOf(quote, 1); return end < 0 ? null : command.slice(end+1);}
  const space = command.search(/\s/), program = space < 0 ? command : command.slice(0, space);
  if (program.includes('=') || program === 'env') return null;
  return space < 0 ? '' : command.slice(space);
}
function withheld(key, name, value) {
  return key.includes('@') || (name === 'proxy' && value.includes('@')) || (name === 'helper' && HELPER_SECRET.test(helperArguments(value) ?? value)) || SECRET.test(value);
}

/** This PC's settings from its system and global files (includes followed), in Git's order: [name, value] pairs. */
export async function pcSettings(run) {
  const entries = [];
  for (const scope of ['--system', '--global']) {
    let text;
    // A missing file is no settings; a missing Git is reported by the next command.
    try {text = await run(['config', scope, '--includes', '--list', '-z']);}
    catch (error) {if (error.code === 'git_missing') throw error; continue;}
    for (const row of text.split('\0')) {
      if (!row) continue;
      const end = row.indexOf('\n');
      entries.push(end < 0 ? [row, ''] : [row.slice(0, end), row.slice(end+1)]);
    }
  }
  return entries;
}
const quote = text => `"${text.replace(/[\\"]/g, c => `\\${c}`).replace(/\n/g, '\\n').replace(/\t/g, '\\t')}"`;
/** The file text and the settings left out for a possible secret, named only by section and name (http.proxy), never by URL or value. */
export function duviConfig(entries) {
  const lines = [], skipped = [];
  let header = '';
  for (const [key, value] of entries) {
    if (FORCED.has(key) || !ALLOWED.some(pattern => pattern.test(key))) continue;
    const first = key.indexOf('.'), last = key.lastIndexOf('.'), section = key.slice(0, first), name = key.slice(last+1);
    if (withheld(key, name, value)) {skipped.push(`${section}.${name}`); continue;}
    const next = first < last ? `[${section} ${quote(key.slice(first+1, last))}]` : `[${section}]`;
    if (next !== header) {lines.push(next); header = next;}
    lines.push(`\t${name} = ${quote(value)}`);
  }
  return {text:lines.length ? `${lines.join('\n')}\n` : '', skipped:[...new Set(skipped)]};
}
/** The managed copy's own configuration, written before every run: a bare repository with one remote. */
export function repositoryConfig(remoteUrl) {
  return `[core]\n\trepositoryformatversion = 0\n\tfilemode = false\n\tbare = true\n[remote "duvi"]\n\turl = ${quote(remoteUrl)}\n`;
}
