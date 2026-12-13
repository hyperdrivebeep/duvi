// Convert section 4 of the canonical CURRICULUM_V5.md (R-031) into the app's stage order and new resources.
// node scripts/import-curriculum-v5.mjs <path-to-CURRICULUM_V5.md>
// The canonical tables write " / " for the " | " of a YouTube title; curriculum-v5-youtube-titles.json restores them.
import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

// "선택(v3 설명 유지)": an existing resource whose v3 description already said optional (R-031 section 3).
const LEVEL = {핵심: 'core', 권장: 'recommended', 선택: 'optional', '선택(택일)': 'optional', '선택(v3 설명 유지)': 'optional'};
const KIND = {영상: 'video', 읽기: 'reading', 실습: 'exercise'};

/** The "where" part of a new resource's note: `[열기](URL)`, optionally followed by ` · 구간 …`. The URL may contain
 * balanced parentheses (DOI 10.1016/S0004-3702(98)00055-1); any other shape fails instead of being cut short. */
export function openLink(where, id) {
  const match = where.match(/^\[열기\]\((https:\S+)\)(?: · 구간 (.+))?$/);
  const depth = [...(match?.[1] || '')].reduce((open, char) => open < 0 ? open : open + (char === '(') - (char === ')'), 0);
  if (!match || depth !== 0) throw new Error(`Malformed link at ${id}: ${where}`);
  return {url: match[1], segment: match[2]};
}

/** Stage order, level, either-or pairs and block headings of section 4, plus the new resources it adds. */
export function parseCurriculumV5(markdown, youtubeTitles = {}) {
  const originalTitle = (youtubeId, title) => {
    const original = youtubeTitles[youtubeId];
    if (original === undefined) return title;
    if (original.replace(/ \| /g, ' / ') !== title) throw new Error(`${youtubeId}: "${original}" differs from "${title}" beyond the separator`);
    return original;
  };
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex(line => line.startsWith('## 4.')), end = lines.findIndex(line => line.startsWith('## 5.'));
  const appendix = new Map();
  for (const line of lines.slice(lines.findIndex(item => item.startsWith('## 부록')))) {
    const match = line.match(/^\| `([\w-]+)` \| video \| 200 \| (.+) \|$/);
    if (!match) continue;
    const parts = match[2].split(' · ');
    appendix.set(match[1], {youtubeId: parts[0], title: parts.slice(1, -1).join(' · '), channel: parts.at(-1)});
  }
  const phases = [], resources = {};
  let phase = null, block = null;
  for (const line of lines.slice(start, end)) {
    const heading = line.match(/^### (.+?) \(`(learning-phase-\w+)`, (.+)\) — (\d+)개$/);
    if (heading) {
      phase = {id: heading[2], title: heading[1], weeks: heading[3], count: Number(heading[4]), resources: []};
      phases.push(phase); block = null; continue;
    }
    const subheading = line.match(/^#### (.+)$/);
    if (subheading) { block = subheading[1]; continue; }
    if (!phase || !/^\| \d+ \|/.test(line)) continue;
    const cells = line.slice(2, -2).split(' | ');
    if (cells.length !== 8) throw new Error(`Unexpected row: ${line}`);
    const [order, idCell, change, kind, , level, title, note] = cells;
    const id = idCell.replace(/`/g, '');
    if (Number(order) !== phase.resources.length + 1) throw new Error(`Order gap at ${id}`);
    if (!LEVEL[level]) throw new Error(`Unknown level ${level} at ${id}`);
    const alternativeOf = change.match(/`([\w-]+)`와 택일/)?.[1];
    if ((level === '선택(택일)') !== Boolean(alternativeOf)) throw new Error(`Either-or mismatch at ${id}`);
    phase.resources.push({id, level: LEVEL[level], ...(alternativeOf && {alternativeOf}), ...(block && {block})});
    if (change !== '새 자료') continue;
    const [where, ...why] = note.split(' — ');
    const description = why.join(' — ');
    if (KIND[kind] === 'exercise') { resources[id] = {title, kind: 'exercise', description}; continue; }
    const {url, segment} = openLink(where, id);
    if (KIND[kind] === 'video') {
      const metadata = appendix.get(id), youtubeId = new URL(url).searchParams.get('v');
      if (metadata?.youtubeId !== youtubeId) throw new Error(`Appendix metadata does not match ${id}`);
      resources[id] = {kind: 'video', youtubeId, title: originalTitle(youtubeId, metadata.title), channel: metadata.channel, ...(segment && {segment}), description};
    } else resources[id] = {kind: 'reading', title, url, ...(segment && {segment}), description};
  }
  for (const item of phases) if (item.resources.length !== item.count) throw new Error(`${item.id} lists ${item.resources.length}, heading says ${item.count}`);
  const unused = Object.keys(youtubeTitles).filter(youtubeId => !Object.values(resources).some(item => item.youtubeId === youtubeId));
  if (unused.length) throw new Error(`Titles for videos the document does not add: ${unused.join(', ')}`);
  return {
    source: 'PROJECT_WIKI/10_RESEARCH/CURRICULUM_V5.md section 4 and appendix',
    phases: phases.map(({count, ...item}) => item),
    resources,
  };
}

if (process.argv[1] && path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1])) {
  if (!process.argv[2]) throw new Error('Pass the canonical CURRICULUM_V5.md path');
  const {titles} = JSON.parse(await readFile(new URL('./curriculum-v5-youtube-titles.json', import.meta.url), 'utf8'));
  const data = parseCurriculumV5(await readFile(process.argv[2], 'utf8'), titles);
  await writeFile(new URL('../src/curriculum-v5-data.json', import.meta.url), `${JSON.stringify(data, null, 2)}\n`);
}
