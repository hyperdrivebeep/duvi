import path from 'node:path';
import {readdir, opendir} from 'node:fs/promises';
import {digest, directory, load, save, lectureLabel} from './sync-files.mjs';
import {quizSet, QUIZ_VERSION} from './learning-quiz.mjs';
import {keys} from './learning-validation.mjs';
import {validKey} from '../src/lecture-limits.mjs';

// Check-question sets (확인 문제) travel as quizzes/<deviceId>/<lectureId>.json, validated like a saved set. Older Duvi
// versions never read this directory.
const LIMIT = 526;
const invalid = () => {throw new Error('확인 문제 파일의 형식 또는 내용 검증에 실패했습니다.');};
const lectureFile = name => name.endsWith('.json') && validKey(name.slice(0,-5));
const time = value => Date.parse(value) || 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Per segment: a missing segment is added; when both differ the later generated one wins; otherwise the local one stays. */
export function mergeQuizSet(local, incoming) {
  const segments = new Map(local.segments.map(row => [row.id, row]));
  const counts = {added:0, updated:0, kept:0};
  for (const row of incoming.segments) {
    const mine = segments.get(row.id);
    if (!mine) {segments.set(row.id, row); counts.added++;}
    else if (same(mine, row)) continue;
    else if (time(row.generatedAt) > time(mine.generatedAt)) {segments.set(row.id, row); counts.updated++;}
    else counts.kept++;
  }
  return {segments:[...segments.values()].sort((a,b) => a.start-b.start), ...counts};
}
function packet(raw, key) {
  keys(raw, ['version','hash','set']);
  if (raw.version !== 1 || raw.hash !== digest(raw.set)) invalid();
  const set = quizSet(raw.set);
  if (set.lecture !== key) invalid();
  return set;
}

export class QuizSync {
  /** quiz: the LearningQuiz whose file(), update() and running generations (active) this PC uses. */
  constructor(root, quiz) {Object.assign(this, {root, quiz});}
  async publish(folder, device, check) {
    const result = {quizzesWritten:0, quizWarnings:[]};
    const local = await directory(this.root, ['quizzes']);
    if (!local) return result;
    let target;
    for (const name of (await readdir(local)).filter(lectureFile).sort()) {
      const key = name.slice(0,-5);
      try {
        const set = quizSet(await load(path.join(local, name)));
        if (set.lecture !== key) invalid();
        if (!set.segments.length) continue;
        target ??= await check(await directory(await check(await directory(folder, ['quizzes'], true)), [device], true));
        const file = path.join(target, name), value = {version:1, hash:digest(set), set};
        if (same(await load(file).catch(() => null), value)) continue;
        await save(file, value);
        result.quizzesWritten++;
      } catch {result.quizWarnings.push(`${lectureLabel(key)}의 확인 문제를 검증하거나 저장할 수 없어 제외했습니다.`);}
    }
    return result;
  }
  /** Without a plan: counts what would change and returns the plan. With the preview's plan: re-checks both files and writes. */
  async receive(folder, device, preview) {
    const summary = {quizzesAdded:0, quizzesUpdated:0, quizzesKept:preview?.kept || 0, quizWarnings:[...(preview?.warnings || [])]};
    // plan.kept counts only lectures that are not selected: the commit counts the selected ones again.
    const selected = [];
    let remote = null, names = [], unselectedKept = 0;
    try {
      remote = await directory(folder, ['quizzes', device]);
      if (preview) names = preview.selected.map(row => row.name);
      else if (remote) {
        for await (const {name} of await opendir(remote)) {
          if (!lectureFile(name)) continue;
          if (names.length === LIMIT) {summary.quizWarnings.push(`한 기기의 확인 문제는 한 번에 최대 ${LIMIT}개 강의까지만 확인합니다.`); break;}
          names.push(name);
        }
        names.sort();
      }
    } catch {summary.quizWarnings.push('확인 문제 폴더를 읽을 수 없습니다. 전송이 끝난 뒤 다시 확인하세요.'); names = [];}
    for (const [i, name] of names.entries()) {
      const key = name.slice(0,-5);
      try {
        const raw = await load(path.join(remote, name)), incoming = packet(raw, key);
        const mine = await load(this.quiz.file(key)), localHash = mine && digest(mine);
        if (preview && (preview.selected[i].hash !== raw.hash || preview.selected[i].localHash !== localHash)) throw new Error('changed');
        const local = mine ? quizSet(mine) : {version:QUIZ_VERSION, lecture:key, segments:[]};
        const merged = mergeQuizSet(local, incoming);
        summary.quizzesKept += merged.kept;
        if (!merged.added && !merged.updated) {unselectedKept += merged.kept; continue;}
        if (this.quiz.active.has(key)) throw Object.assign(new Error(), {code:'busy'});
        if (preview) {
          // The replaced local file is kept first, like the translation it would replace.
          if (mine && merged.updated) await save(path.join(await directory(this.root, ['learning','before-sync-quizzes'], true), name), mine);
          await this.quiz.update(key, set => {set.segments = mergeQuizSet(set, incoming).segments;});
        } else selected.push({name, hash:raw.hash, localHash});
        summary.quizzesAdded += merged.added;
        summary.quizzesUpdated += merged.updated;
      } catch (e) {
        const reason = e.code === 'busy' ? '이 강의의 확인 문제를 만드는 중입니다. 다 만든 뒤 다시 미리보기 하세요.' :
          '파일 손상, 지원하지 않는 형식 또는 읽기·쓰기 오류입니다. 학습 기록은 그대로 합칩니다.';
        summary.quizWarnings.push(`${lectureLabel(key)}의 확인 문제를 건너뜁니다. ${reason}`);
      }
    }
    return {summary, plan:{selected, warnings:summary.quizWarnings, kept:unselectedKept}};
  }
}
