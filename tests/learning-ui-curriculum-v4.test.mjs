import test from 'node:test';
import assert from 'node:assert/strict';
import {ROADMAP} from '../src/learning-roadmap.mjs';
import {studyCards, stageCheck, missingPrerequisites, requiredPhaseCards, nextStudyStep, stageProgress} from '../src/curriculum-v4-model.mjs';
import {checkCompatibility, validateCurriculum, checkSpecLinks, PHASE0_WATCHING} from '../scripts/validate-curriculum-v5.mjs';
import {parseCurriculumV5} from '../scripts/import-curriculum-v5.mjs';
import {resourceProgressId, resourceCompleted, nextResource} from '../src/learning-model.mjs';
import {renderRoadmap} from '../src/learning-map-view.mjs';
import {all, byTag, createRoot, installDom, settle} from './fake-dom.mjs';
import mapData from '../src/concept-map-data.json' with {type: 'json'};

test('v5 keeps the 227 keys, saved statuses, first two weeks and next tasks; only either-or partners change completion', () => {
  assert.deepEqual(checkCompatibility(ROADMAP), {legacy: 227, added: 108, viaPartner: ['python-venv', 'video-oG1t3qlzq14', 'video-M0fX15_-xrY']});
});

const phase = id => ROADMAP.phases.find(item => item.id === `learning-phase-${id}`);
const resource = id => ROADMAP.phases.flatMap(item => item.resources).find(item => item.id === id);
const completeButton = (root, id) => all(root, node => node.getAttribute?.('aria-label') === `${resource(id).title} 완료 표시`)[0];

test('the parallel big-picture stage never becomes the next task and has its own next-video line', t => {
  t.after(installDom());
  const root = createRoot(), hero = () => root.children[0];
  const update = renderRoadmap(root, {roadmap: ROADMAP, state: {progress: {}}});
  assert.equal(byTag(hero(), 'h3')[0].textContent, resource('mit-1').title);
  assert.match(hero().textContent, new RegExp(`큰 그림: 다음 영상 · ${resource('v5-3b1b-llm-brief').title}`));
  update({progress: PHASE0_WATCHING});
  assert.equal(byTag(hero(), 'h3')[0].textContent, resource('mit-1').title);
  assert.match(hero().textContent, new RegExp(`큰 그림: 다음 영상 · ${resource('v5-3b1b-llm-brief').title}`));
  assert.equal(all(root, node => node.dataset.phaseId).find(node => node.open)?.dataset.phaseId, 'learning-phase-1');
});

test('stage 0 is guided by one 큰 그림 line: the first uncompleted item in section-4 order, and no 권장 line of its own', t => {
  t.after(installDom());
  const stage0 = phase('0').resources, progress = {};
  // The first four done, a later video started, recommended items further down (Nonsquare matrices, item 16).
  for (const item of stage0.slice(0, 4)) progress[resourceProgressId(ROADMAP, item)] = {completed: true};
  progress[resourceProgressId(ROADMAP, stage0[9])] = {status: 'watching'};
  assert.equal(stage0[15].level, 'recommended');
  const root = createRoot(), update = renderRoadmap(root, {roadmap: ROADMAP, state: {progress}});
  const line = () => all(root, node => node.className === 'learning-parallel-next')[0].textContent;
  assert.equal(line(), `큰 그림: 다음 영상 · ${stage0[4].title}`);
  const section = id => all(root, node => node.dataset.phaseId === `learning-phase-${id}`)[0];
  assert.equal(all(section('0'), node => node.className === 'learning-recommended-next').length, 0);
  assert.equal(all(section('2'), node => node.className === 'learning-recommended-next').length, 1);
  // Completing the first open item moves the line to the next one in order, whatever its level.
  progress[resourceProgressId(ROADMAP, stage0[4])] = {completed: true};
  for (const item of stage0.slice(5, 15)) progress[resourceProgressId(ROADMAP, item)] = {completed: true};
  update({progress});
  assert.equal(line(), `큰 그림: 다음 영상 · ${stage0[15].title}`);
});

test('stage 0, new in v5, is labelled a new stage; the other stages keep the earlier guidance label', t => {
  t.after(installDom());
  const root = createRoot();
  renderRoadmap(root, {roadmap: ROADMAP, state: {progress: {}}});
  const title = id => byTag(all(root, node => node.dataset.phaseId === `learning-phase-${id}`)[0], 'summary')[0].children[0].textContent;
  assert.match(title('0'), /\(새 단계\) · 추정 /);
  assert.doesNotMatch(title('0'), /기존 안내/);
  for (const id of ['1', '5', '8']) assert.match(title(id), /\(기존 안내\) · 추정 /, id);
});

test('only core resources gate the next task and stage completion; recommended ones get a non-blocking line', t => {
  t.after(installDom());
  const root = createRoot(), progress = {};
  // stanford-orientation is optional (its v3 description already said so) and stays open.
  for (const item of phase('1').resources.filter(entry => entry.level === 'core')) progress[resourceProgressId(ROADMAP, item)] = {completed: true};
  assert.equal(resource('stanford-orientation').level, 'optional');
  progress['v5-3b1b-log'] = {status: 'watching'};
  const update = renderRoadmap(root, {roadmap: ROADMAP, state: {progress}});
  assert.equal(byTag(root.children[0], 'h3')[0].textContent, resource('video-5jwXThH6fg4').title);
  assert.equal(nextResource(ROADMAP, progress)?.id, 'video-5jwXThH6fg4');
  const section = all(root, node => node.dataset.phaseId === 'learning-phase-2')[0];
  const line = all(section, node => node.className === 'learning-recommended-next')[0];
  assert.match(line.textContent, /^권장: 다음 자료 · Logarithm Fundamentals/);
  for (const item of phase('2').resources.filter(entry => entry.level === 'core')) progress[resourceProgressId(ROADMAP, item)] = {completed: true};
  for (const card of requiredPhaseCards(ROADMAP, phase('2'))) progress[card.id] = {completed: true};
  update({progress});
  assert.match(section.children[0].textContent, /✓ 핵심 7\/7 · 처음 계획한 자료 6\/6 · 새로 더한 자료 1\/2/);
  assert.equal(line.hidden, false);
  progress['v5-3b1b-log'] = {status: 'watching', completed: true};
  update({progress});
  assert.equal(line.hidden, true);
});

const coreThrough = (id, progress = {}) => {
  for (const stage of ROADMAP.phases.filter(item => !item.parallel)) {
    for (const item of stage.resources.filter(entry => entry.level === 'core')) progress[resourceProgressId(ROADMAP, item)] = {completed: true};
    if (stage.id === `learning-phase-${id}`) break;
  }
  return progress;
};

test('a core in-app exercise gates its stage and, as the next task, has a usable action instead of a link', t => {
  t.after(installDom());
  const progress = coreThrough('1');
  for (const item of phase('2').resources.filter(entry => entry.level === 'core' && entry.id !== 'v5-ex-p2-handcalc')) progress[resourceProgressId(ROADMAP, item)] = {completed: true};
  const root = createRoot(), opened = [];
  renderRoadmap(root, {roadmap: ROADMAP, state: {progress}, onOpen: item => opened.push(item.id)});
  const hero = root.children[0];
  assert.equal(byTag(hero, 'h3')[0].textContent, resource('v5-ex-p2-handcalc').title);
  assert.doesNotMatch(hero.textContent, /주소 확인 필요/);
  const action = byTag(hero, 'button').find(node => node.textContent === '앱 안 과제 · 이 단계에서 보기');
  action.click();
  assert.deepEqual(opened, ['v5-ex-p2-handcalc']);
  assert.doesNotMatch(hero.textContent, /video-[\w-]{11}/, 'learners see video titles, not resource ids');
  const section = all(root, node => node.dataset.phaseId === 'learning-phase-2')[0];
  assert.doesNotMatch(section.children[0].textContent, /✓/);
  const row = all(section, node => node.className === 'learning-resource').find(node => byTag(node, 'h4')[0].textContent === resource('v5-ex-p2-handcalc').title);
  assert.match(row.textContent, /앱 안 과제 · 직접 해 본 뒤 완료로 표시/);
  assert.equal(byTag(row, 'a').length, 0);
});

test('the first-day MIT 1 guidance follows the main path, so a finished big-picture video does not hide it', t => {
  t.after(installDom());
  const root = createRoot();
  renderRoadmap(root, {roadmap: ROADMAP, state: {progress: {'video-aircAruvnKk': {completed: true}}}});
  assert.equal(byTag(root.children[0], 'h3')[0].textContent, resource('mit-1').title);
  assert.match(root.children[0].textContent, /print\(2 \+ 3\)/);
});

test('a stage whose core is done counts as complete even with optional items open, so its exit check comes first', () => {
  const step = nextStudyStep(ROADMAP, coreThrough('5'));
  assert.deepEqual([step.kind, step.item.id], ['check', 'v4-check-learning-phase-5']);
});

test('a stage\'s check and the next task wait for its required v4 cards, not only its core resources', () => {
  // Stage 5's core is done, every exit check is confirmed and every earlier required card is done; only E01 is open.
  const progress = coreThrough('5');
  for (const stage of ROADMAP.phases) progress[stageCheck(stage).id] = {completed: true};
  for (const stage of ROADMAP.phases.slice(0, ROADMAP.phases.indexOf(phase('5')))) for (const card of requiredPhaseCards(ROADMAP, stage)) progress[card.id] = {completed: true};
  const stage5 = () => stageProgress(ROADMAP, progress, phase('5'));
  const next = () => { const step = nextStudyStep(ROADMAP, progress); return [step.kind, step.phase.id, step.item.id]; };
  assert.equal(stage5().complete, false);
  assert.equal(stage5().primary, '핵심 9/9 · 필수 과제 0/1');
  assert.deepEqual(next(), ['card', 'learning-phase-5', 'v4-e01']);
  progress['v4-e01'] = {completed: true};
  assert.equal(stage5().complete, true);
  assert.equal(stage5().primary, '✓ 핵심 9/9 · 필수 과제 1/1');
  assert.deepEqual(next().slice(0, 2), ['resource', 'learning-phase-5b']);
});

test('stage headers lead with the core count, and a check never disagrees with the counts beside it', t => {
  t.after(installDom());
  const progress = coreThrough('5c');
  delete progress['v5-ex-p5c-handcalc'];
  const root = createRoot(), update = renderRoadmap(root, {roadmap: ROADMAP, state: {progress}});
  const section = id => all(root, node => node.dataset.phaseId === `learning-phase-${id}`)[0];
  const header = id => all(section(id), node => node.className === 'learning-phase-count')[0].textContent;
  const meter = id => { const bar = byTag(section(id), 'progress')[0]; return [bar.value, bar.max]; };
  const consistent = () => {
    for (const node of all(root, item => item.className === 'learning-stage-core')) {
      const counts = [...node.textContent.matchAll(/(\d+)\/(\d+)/g)];
      assert.equal(node.textContent.startsWith('✓ '), counts.every(([, done, total]) => done === total), node.textContent);
    }
  };
  // Stage 5: every core item done, E01 open, two legacy optional items open (python-venv completes through its partner).
  assert.equal(header('5'), '핵심 9/9 · 필수 과제 0/1 · 처음 계획한 자료 10/12');
  // Stage 5c: its core in-app exercise is the one open core item.
  assert.match(header('5c'), /^핵심 15\/16 · 필수 과제 0\/2 · 처음 계획한 자료 \d+\/\d+ · 새로 더한 자료 0\/\d+$/);
  // The stage bar follows the core count, not the legacy one (10/12 in stage 5).
  assert.deepEqual([meter('5'), meter('5c')], [[9, 9], [15, 16]]);
  consistent();
  for (const id of ['v4-e01', 'v4-e03', 'v4-e04', 'v5-ex-p5c-handcalc']) progress[id] = {completed: true};
  update({progress});
  assert.equal(header('5'), '✓ 핵심 9/9 · 필수 과제 1/1 · 처음 계획한 자료 10/12');
  assert.match(header('5c'), /^✓ 핵심 16\/16 · 필수 과제 2\/2 · 처음 계획한 자료 \d+\/\d+ · 새로 더한 자료 1\/\d+$/);
  assert.deepEqual(meter('5c'), [16, 16]);
  consistent();
});

test('the recommended line never suggests an optional item and stage 6 shows its A–E blocks and level labels', t => {
  t.after(installDom());
  const root = createRoot();
  renderRoadmap(root, {roadmap: ROADMAP, state: {progress: {'v5-mit6s191-rnn': {completed: true}}}});
  const section = id => all(root, node => node.dataset.phaseId === `learning-phase-${id}`)[0];
  const line = all(section('5c'), node => node.className === 'learning-recommended-next')[0];
  assert.equal(line.textContent, `권장: 다음 자료 · ${resource('v5-vi-elbo').title}`);
  assert.deepEqual(all(section('6'), node => node.className === 'learning-block').map(node => node.textContent),
    ['A. 강화학습 기초(Silver)', 'B. 심층 강화학습', 'C. 월드모델', 'D. 목표 없는 탐색', 'E. 사후학습 강화학습 논쟁과 관점 글']);
  const label = id => all(root, node => node.className === 'muted learning-level' && node.parentNode && byTag(node.parentNode, 'h4')[0].textContent === resource(id).title)[0]?.textContent;
  assert.equal(label('v5-silver-l6'), '권장 · 막지 않음 · 새로 더한 자료');
  assert.equal(label('video-M0fX15_-xrY'), `선택 · 택일(짝: 「${resource('pytorch-autograd').title}」) · 둘 중 하나를 끝내면 둘 다 완료`);
  assert.equal(label('stanford-orientation'), '선택');
});

test('cancelling an either-or item\'s own mark leaves its row disabled while the partner still completes it', async t => {
  t.after(installDom());
  const root = createRoot();
  let progress = {'pytorch-autograd': {completed: true}, 'video-M0fX15_-xrY': {completed: true}}, update;
  const onComplete = async item => {
    const own = progress[item.id]?.completed === true;
    progress = {...progress, [item.id]: {completed: !own}};
    update({progress});
  };
  update = renderRoadmap(root, {roadmap: ROADMAP, state: {progress}, onComplete});
  const video = completeButton(root, 'video-M0fX15_-xrY');
  assert.equal(video.textContent, '✓ 완료 · 취소');
  video.click(); await settle();
  assert.equal(video.textContent, '✓ 짝 자료로 완료');
  assert.equal(video.disabled, true);
});

test('completing either side of an either-or pair completes the pair, and only the marked side can be cancelled', t => {
  t.after(installDom());
  const byVideo = {'video-M0fX15_-xrY': {completed: true}};
  assert.equal(resourceCompleted(ROADMAP, byVideo, resource('pytorch-autograd')), true);
  assert.equal(resourceCompleted(ROADMAP, byVideo, resource('video-DbeIqrwb_dE')), false);
  const byDocument = {'pytorch-autograd': {completed: true}};
  for (const id of ['video-M0fX15_-xrY', 'video-DbeIqrwb_dE']) assert.equal(resourceCompleted(ROADMAP, byDocument, resource(id)), true, id);
  const root = createRoot();
  renderRoadmap(root, {roadmap: ROADMAP, state: {progress: byVideo}});
  assert.equal(completeButton(root, 'video-M0fX15_-xrY').textContent, '✓ 완료 · 취소');
  assert.equal(completeButton(root, 'pytorch-autograd').textContent, '✓ 짝 자료로 완료');
  assert.equal(completeButton(root, 'pytorch-autograd').disabled, true);
  assert.equal(completeButton(root, 'video-DbeIqrwb_dE').textContent, '완료로 표시');
});

// A section-4 shaped fixture: a DOI with parentheses (as v5-boden-1998) and a video with a segment.
const DOI = 'https://doi.org/10.1016/S0004-3702(98)00055-1';
const sectionFour = (doiLink = `[열기](${DOI})`) => [
  '## 4. 단계별 자료', '### 9. 시험 단계 (`learning-phase-9`, 1주) — 2개',
  '| 순서 | ID | 변경 | 종류 | 성격 | 등급 | 제목 | 비고 |', '|---|---|---|---|---|---|---|---|',
  `| 1 | \`v5-doi\` | 새 자료 | 읽기 | 논문 | 선택 | DOI 논문 | ${doiLink} — 괄호가 든 DOI. |`,
  '| 2 | `v5-clip` | 새 자료 | 영상 | 직관 | 권장 | 구간 영상 | [열기](https://www.youtube.com/watch?v=abcdefghijk) · 구간 1:00–2:00 — 한 구간만. |',
  '## 5. 다음', '## 부록', '| `v5-clip` | video | 200 | abcdefghijk · 구간 영상 · 채널 |',
].join('\n');
const linkedRoadmap = (url, videoId = 'abcdefghijk') => ({phases: [{id: 'learning-phase-9', resources: [
  {id: 'v5-doi', addedIn: 5, kind: 'reading', url},
  {id: 'v5-clip', addedIn: 5, kind: 'video', lectureId: `yt_${videoId}`, url: `https://www.youtube.com/watch?v=${videoId}`},
]}]});

test('the importer keeps a parenthesised URL whole and rejects a link it cannot read', () => {
  const {resources} = parseCurriculumV5(sectionFour());
  assert.equal(resources['v5-doi'].url, DOI);
  assert.deepEqual([resources['v5-clip'].youtubeId, resources['v5-clip'].segment], ['abcdefghijk', '1:00–2:00']);
  assert.throws(() => parseCurriculumV5(sectionFour('[열기](https://doi.org/10.1016/S0004-3702(98)')), /Malformed link at v5-doi/);
});

test('validation compares every new reading URL and video id with its section-4 link', () => {
  assert.equal(checkSpecLinks(sectionFour(), linkedRoadmap(DOI)), 2);
  assert.throws(() => checkSpecLinks(sectionFour(), linkedRoadmap('https://doi.org/10.1016/S0004-3702(98')), /v5-doi/);
  assert.throws(() => checkSpecLinks(sectionFour(), linkedRoadmap(DOI, 'zyxwvutsrqp')), /v5-clip/);
});

test('v4 exercises have unique IDs and reachable, classified prerequisites', () => {
  assert.equal(validateCurriculum(ROADMAP).required, 10);
});

test('v4 cards link to every mapped concept and open the matching ID', t => {
  t.after(installDom());
  const root = createRoot(), opened = [];
  renderRoadmap(root, {roadmap: ROADMAP, state: {progress: {}}, onOpenConcept: id => opened.push(id)});
  const cards = all(root, node => node.dataset.v4Card);
  const expected = mapData.concepts.flatMap(concept => concept.resources
    .filter(id => id.startsWith('v4-')).map(id => [id, `${concept.name} · 개념 지도`, concept.id]));
  assert.ok(expected.length > 0);
  assert.equal(cards.flatMap(card => byTag(card, 'button')).filter(button => button.textContent.endsWith(' · 개념 지도')).length, expected.length);
  for (const [cardId, label, conceptId] of expected) {
    const card = cards.find(node => node.dataset.v4Card === cardId);
    assert.ok(card, cardId);
    const button = byTag(card, 'button').find(node => node.textContent === label);
    assert.ok(button, `${cardId}: ${label}`);
    button.click();
    assert.equal(opened.at(-1), conceptId);
  }
  assert.equal(opened.length, expected.length);
});

test('E01 reads explicit stage and card marks; later architecture exercises wait for E01', () => {
  const cards = studyCards(ROADMAP);
  const e01 = cards.find(card => card.id === 'v4-e01');
  const e03 = cards.find(card => card.id === 'v4-e03');
  const progress = {'mit-1': {completed: true}};
  assert.equal(missingPrerequisites(ROADMAP, e01, progress).length, 6);
  for (const phase of ROADMAP.phases) progress[stageCheck(phase).id] = {completed: true};
  for (const id of e01.cardPrerequisites) progress[id] = {completed: true};
  assert.deepEqual(missingPrerequisites(ROADMAP, e01, progress), []);
  assert.deepEqual(missingPrerequisites(ROADMAP, e03, progress), [e01]);
  progress[e01.id] = {completed: true};
  assert.deepEqual(missingPrerequisites(ROADMAP, e03, progress), []);
});

const videoPrerequisites = () => Object.fromEntries([
  ...ROADMAP.phases.map(phase => stageCheck(phase).id),
  ...studyCards(ROADMAP).map(card => card.id),
].map(id => [id, {completed: true}]));
const videoLocations = root => all(root, node => node.dataset.v4Video);

test('v4 video locations are all locked without progress', t => {
  t.after(installDom());
  const root = createRoot();
  renderRoadmap(root, {roadmap: ROADMAP, state: {progress: {}}});
  const rows = videoLocations(root);
  assert.equal(rows.length, 87);
  for (const row of rows) {
    assert.match(row.textContent, /선수 확인 대기/);
    assert.equal(byTag(row, 'button').length, 0);
    assert.equal(byTag(row, 'a').length, 0);
  }
});

test('v4 video locations unlock with one open button and one named original link each', t => {
  t.after(installDom());
  const root = createRoot();
  const update = renderRoadmap(root, {roadmap: ROADMAP, state: {progress: {}}});
  update({progress: videoPrerequisites()});
  const rows = videoLocations(root);
  assert.equal(rows.length, 87);
  for (const row of rows) {
    const id = row.dataset.v4Video, {title} = ROADMAP.curriculumV4.videos[id];
    const buttons = byTag(row, 'button'), links = byTag(row, 'a');
    assert.equal(buttons.length, 1, id);
    assert.equal(buttons[0].textContent, `${title} · Duvi에서 열기`);
    assert.equal(links.length, 1, id);
    assert.equal(new URL(links[0].href).searchParams.get('v'), id);
    assert.equal(links[0].target, '_blank');
    assert.equal(links[0].getAttribute('aria-label'), `${title} · YouTube 원본 (새 탭)`);
    assert.doesNotMatch(row.textContent, /선수 확인 대기/);
  }
  update({progress: {}});
  for (const row of rows) {
    assert.equal(byTag(row, 'button').length, 0);
    assert.equal(byTag(row, 'a').length, 0);
  }
});

test('v4 video open passes only the video ID for a full video and never writes progress', async t => {
  t.after(installDom());
  const root = createRoot(), open = [], writes = [];
  renderRoadmap(root, {
    roadmap: ROADMAP, state: {progress: videoPrerequisites()},
    onOpen: (...args) => { open.push(args); },
    onProgress: (...args) => { writes.push(['progress', ...args]); },
    onComplete: (...args) => { writes.push(['complete', ...args]); },
  });
  const rows = videoLocations(root);
  for (const id of ['lTFAB6QmwHM', 'ci3muJMEYho']) {
    const row = rows.find(node => node.dataset.v4Video === id);
    byTag(row, 'button')[0].click();
  }
  await settle();
  assert.deepEqual(open, [[{videoId: 'lTFAB6QmwHM'}], [{videoId: 'ci3muJMEYho', start: 437}]]);
  assert.deepEqual(writes, []);
});

function withRoadmap(run, through='5') {
  const restore = installDom();
  const root = createRoot(), progress = {};
  const finish = id => { progress[id] = {completed:true}; };
  for (const phase of ROADMAP.phases) {
    phase.resources.forEach(resource => finish(resourceProgressId(ROADMAP, resource)));
    if (phase.id === `learning-phase-${through}`) break;
  }
  try {
    const update = renderRoadmap(root, {roadmap:ROADMAP, state:{progress}});
    const hero = () => root.children[0];
    const heading = id => all(root, node => node.dataset.phaseId === `learning-phase-${id}`)[0].children[0];
    run({root, progress, finish, hero, heading, update: () => update({progress})});
  } finally { restore(); }
}

test('E01 card points to the offline kit and preserves the conclusion tag', () => withRoadmap(({root}) => {
  const card = all(root, node => node.dataset.v4Card === 'v4-e01')[0];
  assert.match(card.textContent, /exercises\/e01/);
  assert.match(card.textContent, /\[가설 의존\] Q-018/);
  assert.doesNotMatch(card.textContent, /자동 채점기는 없습니다/);
}));

test('v4 main flow: completed legacy stage 5 leads to its check, earlier prerequisites, E01, then 5B', () => withRoadmap(({finish, hero, progress, update}) => {
  const title = () => byTag(hero(), 'h3')[0].textContent;
  // A later started lecture cannot jump the stage boundary.
  progress['python-venv'] = {status:'watching'};
  update();
  assert.match(title(), /^5\..*직접 수행 확인/);
  assert.match(hero().textContent, /E01/);
  finish('v4-check-learning-phase-5'); update();
  assert.match(title(), /^3B\..*직접 수행 확인/);
  finish('v4-check-learning-phase-3b');
  const cards = studyCards(ROADMAP);
  for (const id of ['v4-i-stat', 'v4-i-eq', 'v4-i-pair', 'v4-i-reg']) {
    update();
    assert.equal(title(), cards.find(card => card.id === id).title);
    finish(id);
  }
  update(); assert.match(title(), /^1\..*직접 수행 확인/);
  finish('v4-check-learning-phase-1'); update();
  assert.equal(title(), cards.find(card => card.id === 'v4-e01').title);
  finish('v4-e01'); update();
  assert.equal(title(), ROADMAP.phases.find(phase => phase.id === 'learning-phase-5b').resources[0].title);
}));

test('v4 stage 8 lists and recommends I-CAP before E07', () => withRoadmap(({root, finish, hero, update}) => {
  const phase8 = all(root, node => node.dataset.phaseId === 'learning-phase-8')[0];
  const cardIds = all(phase8, node => node.dataset.v4Card).map(node => node.dataset.v4Card);
  assert.deepEqual(cardIds.filter(id => ['v4-i-cap', 'v4-e07'].includes(id)), ['v4-i-cap', 'v4-e07']);

  for (const phase of ROADMAP.phases) finish(stageCheck(phase).id);
  const required = studyCards(ROADMAP).filter(card => card.level === 'required');
  for (const card of required) if (!['v4-i-cap', 'v4-e07'].includes(card.id)) finish(card.id);
  const nextTitle = () => byTag(hero(), 'h3')[0].textContent;
  update();
  assert.equal(nextTitle(), required.find(card => card.id === 'v4-i-cap').title);
  finish('v4-i-cap'); update();
  assert.equal(nextTitle(), required.find(card => card.id === 'v4-e07').title);
}, '8'));

test('v4 stage lists put every same-stage prerequisite before its required dependent', () => withRoadmap(({root}) => {
  for (const phase of ROADMAP.phases) {
    const required = (ROADMAP.curriculumV4.phases[phase.id] || []).filter(card => card.level === 'required');
    const section = all(root, node => node.dataset.phaseId === phase.id)[0];
    const positions = new Map(all(section, node => node.dataset.v4Card).map((node, index) => [node.dataset.v4Card, index]));
    for (const card of required) {
      assert.ok(positions.has(card.id), `${phase.id}: missing required card ${card.id}`);
      for (const id of card.cardPrerequisites || []) {
        if (!required.some(candidate => candidate.id === id)) continue;
        assert.ok(positions.get(id) < positions.get(card.id), `${phase.id}: ${id} must precede ${card.id}`);
      }
    }
  }
}));

test('v4 stage headers count only their required cards and update when a card is marked', () => withRoadmap(({finish, heading, update}) => {
  assert.match(heading('3b').textContent, /필수 과제 0\/4/);
  assert.match(heading('5').textContent, /필수 과제 0\/1/);
  assert.doesNotMatch(heading('5b').textContent, /필수 과제/);
  finish('v4-i-stat'); finish('v4-i-mult'); finish('v4-check-learning-phase-5'); finish('v4-e01'); update();
  assert.match(heading('3b').textContent, /필수 과제 1\/4/);
  assert.match(heading('5').textContent, /필수 과제 1\/1/);
}));

test('overall progress keeps the 227 legacy headline and counts v5 additions and required cards separately', () => withRoadmap(({finish, hero, update}) => {
  const progressText = () => hero().children[0].textContent;
  assert.match(progressText(), /처음 계획한 자료 118\/227.*새로 더한 자료 27\/108.*필수 과제 0\/10/);
  finish('v4-e01'); finish('v4-check-learning-phase-5'); finish('v4-i-mult'); update();
  assert.match(progressText(), /처음 계획한 자료 118\/227.*새로 더한 자료 27\/108.*필수 과제 1\/10/);
}));
