# Prototype Instructions

User selected the first displayed design on 2026-10-09: ../study-ui-research/concept-1.png. Preserve its left lecture library, wide video, separate English/Korean caption regions, and quiet blue/white styling. This is a general lecture app, not an MIT-only product. Keep all implementation, copied data, and tests here; do not modify ../mit-dual-player or its running server/account vault. Use the existing vanilla JavaScript media and translation behavior; Vite only bundles this frontend. Real media and thumbnails take precedence over generated mock content.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

## Lecture organization

On 2026-11-16 the user requested project-like lecture folders and importing an entire
YouTube playlist into a folder in its original order. Preserve the existing player
and bilingual captions. Keep folders and imported lectures on this PC, retain
lecture data when a folder is deleted, and show caption failures without dropping
videos from a playlist. See DESIGN.md for sidebar and dialog primitives.

## Product identity

The user also requested matching English/Korean sentence boundaries on 2026-11-16.
Keep aligned English cues and Korean translations in the same atomic cache, keep
source caption data intact, and never reuse index-keyed translations after changing
sentence boundaries. Sentence navigation and repeat must use the displayed units.

On 2026-11-16 the user selected compact subtitles outside the video as the default
fullscreen layout, after research of YouTube and bilingual players. Keep the full
transcript in an optional right panel, auto-hide controls, offer an overlay option,
and do not insist on a fixed subtitle position. Preserve aligned sentence pairs
and the playing media when toggling layouts.

The user selected **Duvi (듀비)** on 2026-10-09 and authorized publishing this app in a public GitHub repository. Use Duvi for the product name and 내 강의 for its lecture library. Keep credentials, imported lecture data, generated translations, logs, and local build artifacts out of Git. Redacted QA evidence may be committed under docs/qa-evidence (user decision 2026-11-19); personal data, credentials, lecture/translation data and raw logs stay out. Preserve the existing local vault path so branding changes do not disconnect accounts.

## Learning and discovery direction

Curriculum v5 (2026-12-13, DEC-026: the user allowed re-staging and reordering the 227 existing
resources and adding resources freely, provided every change is reported) replaces v4's "keep the 13
stages, lecture grouping and order" clauses. It adds the parallel stage 0 (big picture) that never sets
the next task or gates a card, per-resource core/recommended/optional levels (only core counts toward
stage completion, the next task and card gates), and either-or pairs. Protect legacy resource IDs, URLs,
lecture IDs and progress keys; keep the first two weeks and stage 1 unchanged. Report every stage move,
reorder, demotion and addition. Prioritize independent performance over elapsed time; E01 is the first
required v4 exercise. Weekly hours are a pacing reference, never an exercise cap. See
docs/LEARNING_CURRICULUM.md and docs/CURRICULUM_V4_APPLY.md. `npm run validate:curriculum -- <CURRICULUM_V5.md>`
(or `CURRICULUM_V5_SPEC=<path>`) checks the contract against the canonical document; never commit that local path.

The learning product direction and implementation boundaries are documented in docs/LEARNING_DESIGN.md. The local roadmap, timestamped records, revision history, review scheduling, Markdown export, and backup/restore now have source implementations. Distinguish source implementation, automated checks, and observed browser/live-service behavior; never report one as proof of another.

The first action is **학습 로드맵 → MIT 1강 시작하기**, then MIT Python Lecture 2 and 3 in order. Keep the canonical roadmap URL and commit in src/learning-roadmap.mjs; do not silently create a competing schedule. Curriculum preparation follows setup, reuses existing lectures, and must not imply captions are downloaded or learning is complete.

Help the learner distinguish observations, selection, variables and assumptions; compare alternatives; propose discriminating tests; and record changed explanations. A question or first-person explanation is enough to start; evidence/assumption/experiment fields remain optional. Preserve the original explanation, revision history, help level and review history. AI assistance is optional, explicitly requested, source-grounded, and labeled as a suggestion. Watch time, self-marked progress and AI approval never certify mastery. Keep the wide video, aligned bilingual captions, and stable media instance.

Keep backend/learning/, local lecture/translation data, browser drafts and downloaded backups private and out of the Duvi code repository. Code distribution and personal-data backup are separate operations. Restore requires a validated preview and explicit conflict policy; credentials are excluded. Do not publish notes, run learner code, or push to external repositories as an automatic learning action.

On 2026-12-24 the user asked "깃허브에서 처리하게 하면 안되나" and approved the proposal with "ㄱㄱ": learning data may sync through the learner's own **private**
GitHub repository (for example duvi-data, never the Duvi code repository); this replaced only the former "out of Git" wording
above with "out of the Duvi code repository". Upload happens only on the learner's 올리기 click and is refused unless the repository is confirmed private right
before every push (GitHub's JSON 404 to an unauthenticated API request plus an authenticated ls-remote; public or unconfirmed
stops, no override). Duvi's Git never uses the PC's Git config as is: it runs with its own generated config (credential helpers
and proxy/certificate settings only, never a secret) and checks that Git resolves the push URL to exactly
https://github.com/<owner>/<name>.git right before the push (review of PR #68, 2026-12-24); a public
repository stays forbidden. Download is previewed and merged only on confirmation, as before. Quiz sets sync too; ChatGPT
login, credentials and videos are never uploaded; Duvi never reads, stores or shows a GitHub token. The cloud-folder method stays.
See docs/MULTI_DEVICE_SYNC.md.

## Work location and records (2026-12-05)

The user decided that Duvi work happens in a session opened in this repository, not in the
glorious-purpose working copy. Keep Duvi status in docs/STATUS.md (update it when work lands),
redacted measurements in docs/qa-evidence/, and durable product decisions here. Agents doing
Duvi work, including spawned workers and reviewers, must not write to the glorious-purpose
working copy (no wiki lines, no `.omo/` evidence); local-only reports and raw captures stay in a local folder outside this repository.

## Verification

Run `npm test`, `npm run test:chat-dom`, and `npm run build`. The Chrome DOM suite is
not included in `npm test`; run it separately. Override the default Chrome executable
with `CHROME_BIN` if Chrome is installed elsewhere.

## Task-first frontend evidence

On 2026-11-17 the user requested visible lecture completion, phase progress and
the next task at a glance. Keep Duvi lecture-first: external documents are linked
reading/practice tasks, not an embedded document manager. Explicit completion is
reversible and separate from activity status, playback position and mastery.
Never show reading-only curriculum phases as empty folders asking for videos.

The user prefers a working, understandable task flow in the frontend and evidence from that flow. Start with the learner's first click and resulting action, not an API inventory or implementation explanation. For feature work, verify the actual UI at normal scale and a small viewport, including playback/caption continuity; document what was exercised and what remains unverified. Automated tests and source review supplement that evidence, but do not replace a browser observation or establish that the learner understood a lesson. Respect an explicitly limited documentation/integration assignment rather than changing another agent's UI or starting a server outside its scope.

## Fullscreen and desktop scope

On 2026-11-18 the user said the lecture fullscreen is the core screen ("거기가 핵심임")
and limited this round to desktop (no phone design or QA). Verify feature work in
fullscreen at 1280 and 1536 px: video and both caption regions without clipping or
overlap, question entry beside the video with auto-pause, transcript seek, keyboard
navigation, and time/draft kept across exit and re-entry. A YouTube iframe swallows
pointer moves, so hidden fullscreen controls must stay reachable without them.

On 2026-11-18 the user asked for real-time answers while watching, "like using GPT
as a side chat", instead of a question that is only saved. Keep the 질문하기 chat
beside the video (normal and fullscreen) streaming answers through the learner's own
ChatGPT connection, with conversations kept per lecture in local learning state.
The answer is labelled as an AI suggestion (AI 제안). Since 2026-11-24 a question is
recorded automatically when it is sent (see below). `DUVI_CHAT_MOCK=1` is a QA-only
stand-in and must never be enabled by default or reported as real answer quality.
`DUVI_UPSTREAM_URL=http://127.0.0.1:<port>/` (QA only, loopback only, off by default) sends the chat's and
quiz's real request bodies to a local stub with a stand-in token, to check that what the UI says is sent is sent.

On 2026-11-21 the user approved the B+ learning-screen direction ("좋다 duvi는 구현하거라";
docs/design/2026-11-19-notebook-ui, section B+). Keep the wide video and two caption lines,
Duvi's single seek bar under the video with question markers (filled = my explanation, hollow =
open question; a marker seeks and pauses), the 질문하기 panel as one lecture-time-ordered stream
("이 강의 · 시간순") with a 지금 line and 전체/열린 질문 filters (대본 is the panel's own tab since
2026-11-24), citation previews on time chips inside AI answers, the learner's explanation written under
its question and saved apart from the AI answer, the question time captured when typing starts, and
"보낼 자료" checks that change what the server sends. (The library sidebar and on-demand panel of B+ were replaced by
shell A on 2026-11-24.)

On 2026-12-13 the user chose A for captions longer than the line cap: while playing, an overflowing caption
row follows the sentence one whole line at a time. Scrolling an overflowing row by hand (wheel, touch drag, its
scrollbar, PageUp/PageDown/Home/End/arrow keys or Space on the focused row) pauses following for both rows until
the sentence changes or restarts (repeat loop, 다시, 이전 on the first sentence, its 대본 line, or a jump back within
it); a plain click or tap does not pause it. Paused video keeps the learner's position. Font size, video size and
the 3/2-line cap are unchanged.

## App shell A and automatic question records (2026-11-24)

On 2026-11-24 the user chose alternative A of docs/design/2026-11-24-app-redesign (branch
design/app-redesign) as the app structure, with alternative C's concept map + progress table as
the 개념 지도 screen. Keep a narrow rail (Duvi, 강의, 개념 지도, 확인 문제, 오늘, 설정) in the same
place on every screen, current item by neutral fill and weight. 내 강의 is a panel opened from the
lecture header's ☰ 내 강의 button. The lecture screen keeps the wide video, single seek bar and both
caption lines in the first viewport at 1280×800 and 1536×864, with a 372px side panel (380px in
fullscreen) whose tabs are 질문 / 개념 / 확인 문제 / 대본, with counts when known (질문 n, 확인 문제 n).
`#view-quiz`, `#view-review` and `#lectureQuiz` show the check-question and review modules (below);
`#view-map` shows the concept map. On 2026-11-26 the user chose A+B: the first view is the domain overview
with counts of real between-domain prerequisite edges, then selecting a concept shows its direct prerequisite
and dependent concepts. Keep the full graph, progress table and inspector available, with real records, quiz attempts
and repository evidence or "아직 증거 없음". Lecture concepts and linked v4 cards open the direct-connections view.
Never invent relation types. The lecture screen does not scroll
at 1280×800 or 1536×864: the sentence toolbar is one row (이전 · 다시 · 다음, 질문하기, ⚙ speed, ⛶), and
speed, auto pause and fullscreen caption place/size live in the ⚙ popover. Fullscreen top controls are one
row (이전 · 다시 · 다음, 질문하기, 패널, ⚙, 나가기; 패널 was 대본 until 2026-12-22, it reopens the last tab) and 강의 완료로 표시 is in fullscreen's ⚙. Under the question
composer keep only the auto-record line and a closed "⋯ 보낼 설정" disclosure whose summary states what is
sent (model, 보낼 때 멈추기, 새 대화 and the 보낼 자료 checks are inside it). DESIGN.md §13–15.
Questions are recorded automatically when they are sent: the question becomes an open-question
learning record at the time typing started, the AI answer is attached when it completes, and the
기록 tab and the 기록으로 저장 button were removed. The full record editor opens from a question's
자세히. User decision (confirmed 2026-11-24): an automatically recorded question has no review date
until the learner writes their own explanation; the first explanation schedules the review the
same way the explanation-save path does (next day). Visual rules: no left accent bars, no nested
bordered boxes, no repeated coloured pills, accent only for the primary action, current position
and links, status by glyph and text, text at least 14px.

On 2026-11-29 the user asked for one playback row directly below the video:
MIT and YouTube share a full-lecture seek slider with question markers, without a
separate time strip or ten-minute selector. Use labelled compact icon buttons and
keep question hit targets separate from seeking. Keep the stall notice below the row
and YouTube captions outside the iframe.

On 2026-12-02 the user approved: the inline 현재 구간 번역/번역 중지 keep keyboard focus (status text
holds it while a section starts); fullscreen docked captions scroll within three lines instead of
shrinking the video; the MIT overlay option formerly "영상 위 · 상단" is "영상 위쪽 여백", placed below
the fullscreen toolbar with at least 8px clearance and, since 2026-12-04, never over the video
(the bottom-aligned video yields height when the band above it is shorter than the captions). Browser QA: launch the throwaway Chrome with
`--disable-blink-features=AutomationControlled`; with `navigator.webdriver` set, the YouTube embed
stops near 1:00 (error 5) and cannot start or seek past it, which is not a Duvi defect.

On 2026-12-01 the user asked that the embed's own captions never duplicate Duvi's
captions or cover the lecture after play, seek, lecture change or fullscreen. The
player turns them off whenever the embed (re)loads its captions module. YouTube's
title, share and logo overlays cannot be disabled by parameters; do not cover or
crop the iframe to hide them.

On 2026-12-02 the user approved adjacent English/Korean captions with the
no-jump reserve below their compact status row. In YouTube fullscreen the row
is visually hidden except for failures; keep its live region available and the
status and current-section translation in ⚙, without covering the iframe.

## Redesign selection (2026-12-20)

On 2026-12-20 the user chose the conditional recommendation of the 2026-12-18 redesign
(local design folder outside Git, 2026-12-18 redesign, critique-r2) and confirmed it in this repository's
session. Normal screen: alternative A is the base (today block at the top of the 질문 tab, inline recall
inside the time-ordered stream, one concept-connection line); from B only the quote label "질문 시각의 자막 ·
answer's evidence is not this" (질문 시각의 자막 · 답의 근거 아님) and the visual separation of 내 설명 and AI 제안;
the side panel stays 372px (B's 440px note column is not adopted). C's 오늘 hub (5/15/45-minute groups,
concepts covered per field, roadmap column) replaces the current 돌아보기 view; renaming the rail item is
reported, not done. Fullscreen: FS-1 (the toolbar band keeps its space when the controls hide, so the video
does not move; the reveal handle sits top-left with an icon other than ⚙; Tab reveals the controls, also from the
transcript). Evidence marks are display only: ❝ lecture quote, △ same as AI suggestion · answer unverified,
● self-graded, ▶ execution result, ✕ different. Not approved and not to be implemented (the first item superseded on 2026-12-22, see below): the 7-day interval of an
unverified match, merging check questions into the review list, and review scheduling for records saved without
AI. Progress, grading and review-interval logic stay unchanged (the check-question review interval was superseded on
2026-12-22, see "Check questions and review evidence"); numbers carry their scope (이 강의 n · 다른 강의 m).

On 2026-12-22, answering the redesign report's recommendations with "이거대로 다 하고", the user accepted them: the rail item
돌아보기 is renamed 오늘 (same place, same 오늘 hub); the video keeps pausing when a question is sent, not when typing starts
(the 2026-12-18 guardrail P-24 is superseded); and the pre-existing defects are fixed: deleting a folder asks first, closing
the record editor with unsaved edits asks first, the side panel reopens on the tab last used, the transcript is one Tab stop
(arrow keys move inside it), Escape closes 내 강의, a saved-completion notice does not linger, and one question shows one
time everywhere. Of the three learning rules left out of the redesign, the user chose one on 2026-12-22: a right answer that
only matches an unverified AI answer (evidence ai_unverified) is scheduled at most 3 days ahead instead of 7. Merging check
questions into the review list and scheduling records saved without AI stay not approved.
On 2026-12-22, after the persona QA, the user chose "한 번 다시 듣기" for the 다시 button: pressing 다시 (or R) plays the
current sentence once from its start, also when the video is paused, and does not turn on a loop. The sentence loop stays
available as a separate, labelled toggle in the ⚙ popover (normal and fullscreen); auto pause is unchanged.

## Check questions and review evidence

On 2026-11-24 the user chose the redesign and answered its defaults: check questions (확인 문제) are
generated only on an explicit, previewed request through the learner's ChatGPT connection, and each answer
carries its evidence: real output of the question's fixed code, a verbatim quote, the learner's own
confirmation, or "AI 제안 · 정답 미검증". Running problem code is opt-in and off by default (lead decision 2026-11-25:
independent reviews kept finding escape paths, so the isolation is defence in depth, not a guarantee); it is on only when
the server starts with `DUVI_QUIZ_CODE_EXECUTION=1`. When off nothing is spawned and coded questions stay "AI 제안 ·
정답 미검증" with the reason 코드 실행 꺼짐, and the quiz screen says so. Recorded decision (2026-11-25): before execution may default to
ON or get a UI switch, it needs OS-level isolation (a separate user or a container, no network) and a new independent
review. Items saved as `executed` while execution was on stay `executed` after it is turned off (the switch applies at
generation only). When on, only fixed problem code runs, once at generation, in Pyodide inside a
separate Node process started with `--permission`, read access to the Pyodide package only (no write, child-process,
worker, addon, WASI or inspector grant), `--disallow-code-generation-from-strings`, `--no-experimental-sqlite` and
`--no-addons`, killed on timeout or cancel (cancel saves nothing). Treat that code as untrusted (its prompt includes
third-party captions) and assume it can reach JavaScript in that process: the Python layer (blocked imports, removed
os/posix calls, emptied Pyodide modules) is bypassable. On Node 24.19 the permission model does not cover file writes by
node:sqlite (measured), so that module is disabled by flag. After Pyodide loads, a lockdown leaves only an allowlist of
built-ins (no file, socket, process or debugger access) and of process functions; every other built-in throws and is
frozen, and no module can be loaded any more. The child's stdin/stdout/stderr are ignored (only IPC is a pipe) and
replaced by discarding in-memory streams after setup, and any active handle class is locked, so no internal Pipe/TCP
class can reach host named pipes (measured after df874f9 reached them, including UNC paths). The network and process signals are closed by that lockdown, not by the
OS. Problem code that names interpreter internals (gc, importlib, meta_path, pyodide, js, ctypes, ...) is not run and
stays "AI 제안 · 정답 미검증"; that is an evidence-quality check, not a boundary. If the isolated process cannot run, the answer stays "AI 제안 · 정답 미검증" and nothing runs unisolated.
The guarantees are only what backend/tests/learning-quiz.test.mjs checks (docs/LEARNING_DESIGN.md, 실행 경계);
learner-written code or answers are never run. The learner's
repositories (default from `DUVI_EVIDENCE_REPOS` or the local, gitignored `backend/learning/sources.json`,
e.g. a glorious-purpose clone; never a hard-coded path) are read-only: Duvi reads files, `git log` and test
result files and never runs, writes or pushes there. 오늘 (formerly 돌아보기) keeps self-marks apart from evidence and shows
"아직 증거 없음" instead of a zero. Links from these screens open the existing places (lecture at a time,
the roadmap dialog's tabs, 설정's read-only repository list) and never rebuild the lecture stage, so
media, time and drafts survive. Details: docs/LEARNING_DESIGN.md.

On 2026-12-22 the user accepted all four recommendations of the check-question research ("다 대안대로"; local report
outside Git, sections 3, 4, 6, 7). New sets (prompt `duvi-quiz-v2`, one generation request, only on the learner's explicit
request) quote the principle from the transcript but change the numbers and situation; at most 2 recall items per segment,
the rest apply, find-the-error, discriminate or warrant (how the given evidence relates to the conclusion; since 2026-12-23,
`duvi-quiz-v3`, fixed options decided in this order so exactly one applies: 주어진 근거와 어긋난다 (at least one part of the
conclusion conflicts with a given fact, even if another part is not mentioned) / 주어진 근거로는 부족하다 (no part conflicts and
at least one part is not supported) / 주어진 근거로 충분하다 (every part supported); an unmentioned part is never by itself a
conflict; single-idea conclusions are preferred, a compound one only when this order gives one clear verdict; sets saved with the earlier labels 내려도 된다 / 내리면 안 된다 / 더 알아야 한다 keep them; the
verdict varies; withhold is no longer generated); at least 2 short-answer items; distractors are
plausible mistakes with a one-line reason per option, shown after answering as AI 제안; an optional thinking question shows
before answering; items go from predicting or completing to explaining or designing, carry no AI difficulty label, and a
segment that teaches no code, calculation or experiment gets fewer items. Deterministic checks then drop and count (never
repair) items whose key alone is the longest option by a clear margin, whose question or thinking question holds the answer
or repeats a word only the key has, that nearly copy a transcript sentence, or that have duplicate options; there is no
second model call. Review interval (one rule, `reviewPlan` in backend/learning-quiz.mjs; corrected after the PR #65 review):
a right answer climbs one rung of 3, 7, 14, 21 days only when it is given on or after the previous attempt's reviewDueAt
(original and variant share one ladder); the first earned rung is 3 (low or medium confidence) or 7 (high), after 3 comes 7
whatever the confidence, and no rung is skipped. An early right answer (for example again right after seeing the answer,
also right after a wrong one) changes nothing and keeps the previous reviewDueAt; a wrong answer resets to 1 day; a right
answer that matches an unverified AI answer or that the learner graded keeps the earned rung but is due in 3 days and never
climbs. Attempts are replayed in createdAt then id order, stored reviewDueAt values are never rewritten, and the result says
why in plain Korean. The same request asks for one review variant per item (changed numbers or situation, own answer and evidence,
same checks); a due review shows the variant, then the original, alternating, inside the 확인 문제 screen (check questions
are still not merged into the record review list). The question kinds follow practice research whose evidence is mostly
weak or expert opinion; nothing here claims they raise skill. Saved `duvi-quiz-v1` questions (withhold, predict) still load,
grade, sync and restore. Attempts with the new fields cannot be read by an older Duvi, so PCs that sync must be updated
together; an already released version cannot be changed, and this version's own message for unknown fields says to update.
