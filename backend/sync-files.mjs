import path from 'node:path';
import {readFile, lstat, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {atomicWrite} from './vault.mjs';
import {MAX_BYTES} from './learning-validation.mjs';
import {validKey} from '../src/lecture-limits.mjs';

export const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
// The shared sync layout. Each PC writes only the files named after its own device ID.
const LAYOUT = [/^duvi-sync-([A-Za-z0-9-]{1,64})\.json$/, /^positions\/([A-Za-z0-9-]{1,64})\.json$/,
  /^translations\/([A-Za-z0-9-]{1,64})\/([^/]+)\.json$/, /^quizzes\/([A-Za-z0-9-]{1,64})\/([^/]+)\.json$/];
/** How a lecture is named in sync messages when its title may be missing on this PC: never a bare number before "강의". */
export const lectureLabel = key => String(key).startsWith('yt_') ? `YouTube 영상 ${String(key).slice(3)}` : `MIT 강의 ${key}`;
/** The device that owns a file of the sync layout ('/'-separated relative path), or null for any other path. */
export function syncOwner(relative) {
  for (const pattern of LAYOUT) {
    const match = pattern.exec(relative);
    if (match && (match[2] === undefined || validKey(match[2]))) return match[1];
  }
  return null;
}
const invalid = () => {throw new Error('지원하지 않는 동기화 파일입니다.');};
async function info(file) {
  try {return await lstat(file);} catch (e) {if (e.code !== 'ENOENT') throw e; return null;}
}
export async function directory(parent, parts, create=false) {
  for (const part of parts) {
    parent = path.join(parent, part);
    if (create) await mkdir(parent).catch(e => {if (e.code !== 'EEXIST') throw e;});
    const details = await info(parent);
    if (!details) return null;
    if (!details.isDirectory() || details.isSymbolicLink()) invalid();
  }
  return parent;
}
export async function load(file) {
  const details = await info(file);
  if (!details) return null;
  if (!details.isFile() || details.isSymbolicLink() || details.size > MAX_BYTES) invalid();
  const bytes = await readFile(file);
  if (bytes.length > MAX_BYTES) invalid();
  const value = JSON.parse(bytes);
  if (!value) invalid();
  return value;
}
export async function save(file, value) {
  const bytes = JSON.stringify(value);
  if (Buffer.byteLength(bytes) > MAX_BYTES) invalid();
  await atomicWrite(file, bytes);
}
