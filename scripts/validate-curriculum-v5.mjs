// Curriculum v5 compatibility contract (R-031 section 6, condition 6) and the v4 card checks.
// npm run validate:curriculum -- <path-to-CURRICULUM_V5.md>   (or set CURRICULUM_V5_SPEC to that path)
// The canonical document lives in another repository, so its path is never committed here. The CLI re-parses
// section 4 and requires it to equal src/curriculum-v5-data.json; without the document it fails instead of
// skipping. npm test runs the same checks against the committed data only.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {ROADMAP, VIDEO_METADATA} from '../src/learning-roadmap.mjs';
import {studyCards, stageCheck, nextStudyStep} from '../src/curriculum-v4-model.mjs';
import {
  orderedResources, legacyResources, addedResources, progressStatus, resourceCompleted, resourceProgressId,
  completionSource, nextResource, parallelNext,
} from '../src/learning-model.mjs';
import {parseCurriculumV5} from './import-curriculum-v5.mjs';
import v5 from '../src/curriculum-v5-data.json' with {type: 'json'};
import fixture from '../tests/fixtures/curriculum-v3-progress.json' with {type: 'json'};
import mit from './mit-sources.json' with {type: 'json'};

// R-031 section 3: what v5 changes relative to roadmap v4 (the fixture's stage layout).
const STAGE_SIZES = [34, 16, 8, 26, 6, 35, 8, 12, 34, 33, 31, 50, 27, 15];
const MOVES = [
  'video-aircAruvnKk 5b→0', 'video-IHZwWFHWa-w 5b→0', 'video-Ilg3gGewQ5U 5b→0', 'video-WUvTyaaNkzM 2→0', 'video-9vKqVkMQHKk 2b→0',
  'video-S0_qX4VJhMQ 2b→0', 'video-YG15m2VwSjA 2→0', 'video-tIeHLnjs5U8 5b→0', 'video-fNk_zzaMoSs 2→0', 'video-k7RM-ot2NWY 2→0',
  'video-kYB8IZa5AuE 2→0', 'video-XkY2DOUCWMU 2b→0', 'video-Ip3X9LOh2dk 2b→0', 'video-uQhTuRlWMxw 2b→0', 'video-LyGKycYT2v0 2→0',
  'video-PFDu9oVAE-g 2b→0', 'video-wjZofJX0v4M 5c→0', 'video-eMlx5fFNoYc 5c→0', 'video-HZGCoVF3YvM 2b→0', 'video-zeJD6dqJ5lo 2b→0',
  'video-cy8r7WSuT1I 2b→0', 'video-v68zYyaEmEA 2b→0', 'video-5jwXThH6fg4 2b→2', 'video-Z5myJ8dg_rM 2b→2', 'python-venv 5b→5',
  'video-APOPm01BVrk 5b→5', 'video-AMdG7IjgSPM 5b→5', 'pytorch-install 5b→5',
];
const REORDERED = 39, DEMOTED = ['mit-recursion', 'video-Dicw8GDuEc8', 'video-87GhCIQudEA'];
// Optional because their v3 descriptions already said so ("선택(v3 설명 유지)", not a demotion).
const OPTIONAL_PER_V3 = [
  'stanford-orientation', 'video-FgakZw6K1QQ', 'video-gXbThCXjZFM', 'video-RwH2UzC2rIo', 'video-AMdG7IjgSPM', 'weng-vae', 'video-t3YJ5hKiMQ0',
  'scaling-kaplan', 'scaling-chinchilla', 'video-5eqRuVp65eY', 'video-9zKuYvjFFS8', 'video-sOPDGQjFcuM', 'video-iv-5mZ_9CPY',
];
const ALTERNATIVES = {
  'video-APOPm01BVrk': 'python-venv', 'video-GB9ByFAIAH4': 'numpy-basics', 'video-oG1t3qlzq14': 'pytorch-broadcasting',
  'video-M0fX15_-xrY': 'pytorch-autograd', 'video-DbeIqrwb_dE': 'pytorch-autograd', 'video-OSqIP-mOWOI': 'pytorch-model',
  'video-PXOzkkB5eH0': 'pytorch-data', 'video-9L9jEOwRrCg': 'pytorch-save', 'video-1SZocGaCAr8': 'pytorch-reproducibility',
};
const NEW_LEVELS = {core: 4, recommended: 55, optional: 49};
// SHA-256 of section 4 at glorious-purpose 363f5b11 (stage id, then id/level/either-or/block per resource, in order),
// so npm test pins order and levels without the canonical document. Recompute it when the pin moves.
const SECTION4_SHA256 = '5b1e2bced5e9b9a1b1d07fd9c73e0a110afb154e207c1e7031add20b29dc33af';
export const section4Summary = phases => createHash('sha256').update(JSON.stringify(phases.map(phase =>
  [phase.id, phase.resources.map(item => [item.id, item.level, item.alternativeOf ?? null, item.block ?? null])]))).digest('hex');
export const PHASE0_WATCHING = {'video-aircAruvnKk': {status: 'watching'}};

const short = id => id.replace('learning-phase-', '');
const keys = ({id, lectureId, url, progressId}) => ({id, ...(lectureId !== undefined && {lectureId}), url, progressId});
const byId = (a, b) => a.id.localeCompare(b.id);

/** Fewest legacy items that must move inside each stage to reach the v5 order (stage size minus its longest kept run). */
function reorderCount(roadmap) {
  let total = 0;
  for (const phase of roadmap.phases) {
    const before = fixture.phases.find(item => item.id === phase.id)?.resources.map(item => item.id) || [];
    const kept = phase.resources.map(item => before.indexOf(item.id)).filter(index => index >= 0);
    const tails = [];
    for (const value of kept) {
      let low = 0, high = tails.length;
      while (low < high) { const mid = (low + high) >> 1; if (tails[mid] < value) low = mid + 1; else high = mid; }
      tails[low] = value;
    }
    total += kept.length - tails.length;
  }
  return total;
}

export function checkCompatibility(roadmap, data = v5) {
  const legacy = legacyResources(roadmap), before = fixture.phases.flatMap(phase => phase.resources);
  // (a) The 227 ids, lecture ids, URLs and progress keys are the same set.
  assert.deepEqual(legacy.map(resource => keys({...resource, progressId: resourceProgressId(roadmap, resource)})).sort(byId), before.map(keys).sort(byId));
  // (b) Each saved status reads back unchanged. Derived completion differs only where an either-or partner holds the mark.
  const viaPartner = [];
  for (const saved of before) {
    const resource = legacy.find(item => item.id === saved.id), mark = fixture.progress[saved.progressId];
    assert.equal(progressStatus(mark), saved.activity, saved.id);
    assert.equal(mark?.completed === true, saved.completed, saved.id);
    if (resourceCompleted(roadmap, fixture.progress, resource) === saved.completed) continue;
    const source = completionSource(roadmap, fixture.progress, resource);
    assert.ok(source && (source.id === resource.alternativeOf || source.alternativeOf === resource.id), `${saved.id} changed without a partner`);
    viaPartner.push(saved.id);
  }
  // (c) The first two weeks are unchanged.
  assert.deepEqual(roadmap.firstTwoWeeks, fixture.firstTwoWeeks);
  // (d) Next task: empty record, the v3 fixture, and a stage-0 video in progress.
  for (const [progress, expected] of [[{}, 'mit-1'], [fixture.progress, fixture.next], [PHASE0_WATCHING, 'mit-1']]) {
    assert.equal(nextResource(roadmap, progress)?.id, expected);
    assert.deepEqual([nextStudyStep(roadmap, progress)?.kind, nextStudyStep(roadmap, progress)?.item.id], ['resource', expected]);
  }
  assert.equal(parallelNext(roadmap, {})?.id, 'v5-3b1b-llm-brief');
  // "큰 그림: 다음 영상" is the first uncompleted stage-0 item in section-4 order; a started video does not jump it.
  assert.equal(parallelNext(roadmap, PHASE0_WATCHING)?.id, 'v5-3b1b-llm-brief');
  // (e) Stage membership, order, levels, either-or pairs and blocks equal section 4 ...
  assert.deepEqual(roadmap.phases.map(({id, title, weeks, resources}) => ({
    id, title, weeks, resources: resources.map(({id, level, alternativeOf, block}) => ({id, level, ...(alternativeOf && {alternativeOf}), ...(block && {block})})),
  })), data.phases);
  assert.equal(section4Summary(roadmap.phases), SECTION4_SHA256, 'stage order or levels differ from the pinned section 4');
  // ... and the change summary of section 3, measured against the v4 layout.
  assert.deepEqual(roadmap.phases.map(phase => phase.resources.length), STAGE_SIZES);
  assert.deepEqual(roadmap.phases.filter(phase => phase.parallel).map(phase => phase.id), ['learning-phase-0']);
  const v4Stage = new Map(fixture.phases.flatMap(phase => phase.resources.map(item => [item.id, phase.id])));
  const moves = roadmap.phases.flatMap(phase => phase.resources.filter(item => v4Stage.has(item.id) && v4Stage.get(item.id) !== phase.id)
    .map(item => `${item.id} ${short(v4Stage.get(item.id))}→${short(phase.id)}`));
  assert.deepEqual(moves.sort(), [...MOVES].sort());
  assert.equal(reorderCount(roadmap), REORDERED);
  assert.deepEqual(legacy.filter(item => item.level === 'optional' && !item.alternativeOf).map(item => item.id).sort(), [...DEMOTED, ...OPTIONAL_PER_V3].sort());
  assert.equal(legacy.filter(item => item.level === 'core').length, 202);
  assert.deepEqual(Object.fromEntries(orderedResources(roadmap).filter(item => item.alternativeOf).map(item => [item.id, item.alternativeOf])), ALTERNATIVES);
  for (const [video, documentId] of Object.entries(ALTERNATIVES)) {
    const pair = [video, documentId].map(id => orderedResources(roadmap).find(item => item.id === id));
    assert.deepEqual(pair.map(item => item.level), ['optional', 'core'], video);
  }
  return {legacy: legacy.length, added: addedResources(roadmap).length, viaPartner};
}

/** The link of every new video or reading in section 4, cut out of the row by position rather than by the importer's
 * pattern, so a parser that truncates a URL cannot agree with itself. */
export function specLinks(markdown) {
  const lines = markdown.split(/\r?\n/), links = new Map();
  for (const line of lines.slice(lines.findIndex(item => item.startsWith('## 4.')), lines.findIndex(item => item.startsWith('## 5.')))) {
    const cells = line.slice(2, -2).split(' | ');
    if (!/^\| \d+ \|/.test(line) || cells[2] !== '새 자료' || cells[3] === '실습') continue;
    const id = cells[1].replace(/`/g, ''), where = cells[7].split(' — ')[0].replace(/ · 구간 .+$/, '');
    assert.ok(where.startsWith('[열기](') && where.endsWith(')'), `${id}: ${where}`);
    links.set(id, where.slice('[열기]('.length, -1));
  }
  return links;
}

/** Each new reading's URL, and each new video's YouTube id, equals its section-4 link. */
export function checkSpecLinks(markdown, roadmap) {
  const links = specLinks(markdown), linked = addedResources(roadmap).filter(item => item.kind !== 'exercise');
  assert.deepEqual(linked.map(item => item.id).sort(), [...links.keys()].sort(), 'new videos and readings differ from section 4');
  for (const item of linked) {
    const href = links.get(item.id);
    if (item.kind === 'reading') { assert.equal(item.url, href, item.id); continue; }
    const videoId = new URL(href).searchParams.get('v');
    assert.equal(item.lectureId, `yt_${videoId}`, item.id);
    assert.equal(new URL(item.url).searchParams.get('v'), videoId, item.id);
  }
  return links.size;
}

export function validateCurriculum(roadmap) {
  const resources = orderedResources(roadmap), cards = studyCards(roadmap);
  const phases = new Map(roadmap.phases.map((phase, index) => [phase.id, index]));
  const parallel = new Set(roadmap.phases.filter(phase => phase.parallel).map(phase => phase.id));
  const allIds = [...resources, ...cards, ...roadmap.phases.map(stageCheck)].map(item => item.id);
  assert.equal(new Set(allIds).size, allIds.length, 'unique progress keys');
  const lectures = resources.filter(item => item.lectureId).map(item => item.lectureId);
  assert.equal(new Set(lectures).size, lectures.length, 'one resource per lecture');
  // v5 additions: in-app exercises have no URL; videos are registered lectures with metadata.
  const added = addedResources(roadmap);
  assert.equal(added.length, 108);
  assert.deepEqual(Object.fromEntries(Object.keys(NEW_LEVELS).map(level => [level, added.filter(item => item.level === level).length])), NEW_LEVELS);
  for (const item of added) {
    assert.match(item.id, /^v5-/);
    if (item.kind === 'exercise') { assert.equal(item.url, undefined, item.id); assert.equal(item.lectureId, undefined, item.id); assert.equal(item.level, 'core', item.id); continue; }
    assert.equal(new URL(item.url).protocol, 'https:', item.id);
    if (item.kind === 'reading') { assert.equal(item.lectureId, undefined, item.id); continue; }
    assert.equal(item.kind, 'video', item.id);
    const metadata = VIDEO_METADATA[item.lectureId];
    assert.equal(item.lectureId, `yt_${metadata.youtubeId}`, item.id);
    assert.equal(new URL(item.url).searchParams.get('v'), metadata.youtubeId, item.id);
    assert.ok(metadata.title && metadata.channel, item.id);
  }
  assert.equal(added.filter(item => item.kind === 'exercise').length, 4);
  assert.equal(added.filter(item => item.kind === 'video').length, 73);
  assert.deepEqual(roadmap.curriculumV4.phases['learning-phase-1'], undefined);
  assert.deepEqual(Object.values(roadmap.curriculumV4.hours).reduce(([lo, hi], [a, b]) => [lo + a, hi + b], [0, 0]), [563, 753]);
  const assessable = cards.filter(card => ['study-card', 'exercise'].includes(card.kind));
  assert.equal(assessable.length, 31);
  assert.equal(assessable.filter(card => card.kind === 'exercise').length, 8);
  assert.equal(cards.find(card => card.id === 'v4-e01').level, 'required');
  const cardsById = new Map(cards.map(card => [card.id, card]));
  const placements = new Map(Object.entries(roadmap.curriculumV4.phases).flatMap(([phase, items]) => items.map(item => [item.id, phases.get(phase)])));
  const verifyChain = (card, previous = []) => {
    assert.ok(!previous.includes(card.id), `cycle at ${card.id}`);
    for (const id of card.cardPrerequisites || []) {
      const parent = cardsById.get(id);
      assert.ok(parent && placements.get(id) <= placements.get(card.id), `${card.id} -> ${id}`);
      if (card.level === 'required') assert.equal(parent.level, 'required', `${card.id} requires optional ${id}`);
      verifyChain(parent, [...previous, card.id]);
    }
  };
  for (const card of cards) {
    assert.match(card.id, /^v4-/);
    assert.ok(['required', 'recommended', 'optional'].includes(card.level) && card.reason);
    assert.ok(card.prerequisite?.length);
    assert.ok(card.prerequisite.every(id => phases.has(id) && !parallel.has(id) && phases.get(id) <= placements.get(card.id)), card.id);
    for (const id of card.resourceIds || []) assert.ok(cardsById.has(id), `${card.id} -> ${id}`);
    verifyChain(card);
  }
  const roadmapVideos = new Set([...mit.map(item => item.youtubeId),
    ...resources.flatMap(item => [item.lectureId?.match(/^yt_([\w-]{11})$/)?.[1], item.url?.match(/[?&]v=([\w-]{11})/)?.[1]])]);
  const {videos, topics} = roadmap.curriculumV4;
  const used = new Set();
  assert.ok(!topics['learning-phase-1'], 'first-stage videos unchanged');
  for (const [topic, links] of Object.entries(topics)) {
    assert.ok(phases.has(topic) || cardsById.has(topic), topic);
    assert.ok(links.length >= 1 && links.length <= 3, topic);
    assert.equal(new Set(links.map(link => link.videoId)).size, links.length, topic);
    for (const {videoId, minutes, range, prerequisite} of links) {
      assert.match(videoId, /^[\w-]{11}$/);
      assert.ok(!roadmapVideos.has(videoId), `duplicate video: ${videoId}`);
      assert.ok(Number.isFinite(minutes) && minutes > 0 && range);
      assert.ok(prerequisite.every(id => phases.has(id)));
      const video = videos[videoId], url = new URL(video.url);
      assert.equal(video.oembed.status, 200);
      assert.equal(url.origin, 'https://www.youtube.com');
      assert.equal(url.searchParams.get('v'), videoId);
      used.add(videoId);
    }
  }
  assert.deepEqual(used, new Set(Object.keys(videos)));
  return {cards: cards.length, required: cards.filter(card => card.level === 'required').length, videos: used.size};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const spec = process.argv[2] || process.env.CURRICULUM_V5_SPEC;
  if (!spec) {
    console.error('Pass the canonical CURRICULUM_V5.md: npm run validate:curriculum -- <path>, or set CURRICULUM_V5_SPEC.');
    process.exitCode = 1;
  } else {
    const {titles} = JSON.parse(await readFile(new URL('./curriculum-v5-youtube-titles.json', import.meta.url), 'utf8'));
    const markdown = await readFile(spec, 'utf8');
    assert.deepEqual(parseCurriculumV5(markdown, titles), v5, 'section 4 differs from src/curriculum-v5-data.json');
    const links = checkSpecLinks(markdown, ROADMAP);
    console.log('Curriculum v5:', checkCompatibility(ROADMAP), validateCurriculum(ROADMAP), `section 4 re-parsed and equal; ${links} links match`);
  }
}
