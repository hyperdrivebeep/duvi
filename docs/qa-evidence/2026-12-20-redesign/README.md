# 2026-12-20 전면 개편 구현 전·후

사용자가 2026-12-20에 고른 개편(AGENTS.md "Redesign selection")을 PR #52~#55로 구현하며 찍은 화면입니다.
시안 A(강의 화면·질문 탭)를 바탕으로 B의 인용 라벨과 내 설명/AI 제안 구분, C의 오늘 허브, 전체화면 FS-1,
근거 표시(❝ △ ● ▶ ✕)를 넣었습니다. 파일 이름은 `<트랙>-<before|after>-<번호>-<화면>-<폭>-<상태>.webp`이고,
before는 각 트랙을 시작하기 전 `main`, after는 그 트랙 브랜치입니다. 트랙 순서대로 병합됐으므로 앞 트랙의 after에는
뒤 트랙의 변경이 아직 없습니다(예: 강의 패널 after의 머리줄은 #55 전이라 "1/16", 전체화면 after의 보낼 자료 줄은 #54 전 문구).
병합된 최종 화면은 아래 "통합 확인" 절에 따로 둡니다.

## 어떻게 찍었나

- 격리 사본(저장소 `main`을 작업 폴더에 따로 꺼낸 것)과 별도 데이터 폴더. 학습 기록은 앱 API로 만든 예시 질문(복귀 학습자:
  1강 완료, 2강 보는 중, 오늘 복습 2·열린 질문 2)이고 실제 학습자 기록은 쓰지 않았습니다.
- 답변은 모의 공급자(`DUVI_CHAT_MOCK=1`, 화면에 "모의 답변 · 실제 ChatGPT 아님")입니다.
- 사용자 Chrome의 BrowserSkill 에이전트 창, CSS 뷰포트 에뮬레이션 1280×800 / 1536×864. 숨은 창이라 MIT 영상이
  재생되지 않아 시간이 00:00으로 보이는 화면이 있습니다(자막 줄은 그 시각의 문장).
- 전체화면은 앱 대체 모드(`#stage.study-focus`)입니다. 에이전트 창에서 `requestFullscreen`은
  "TypeError: Permissions check failed"로 거부되어 진짜 브라우저 전체화면은 보지 못했습니다.
- 원본 PNG를 WebP(품질 80)로 바꿨습니다. 화면에 로컬 경로·계정·개인 정보가 없는지 눈으로 확인했습니다.

## 짝

| 무엇 | before | after | 보이는 차이 |
|---|---|---|---|
| 전체화면 긴 자막 (FS-1) | fullscreen-fs1-before-03-fs-1536-shown-long | fullscreen-fs1-after-03-fs-1536-shown-long | before는 도구막대가 영상 위를 덮음. after는 도구막대가 영상 밖 띠에 있고 아래 띠에 키 안내 |
| 전체화면 숨김 (FS-1) | fullscreen-fs1-before-01-fs-{1280,1536}-hidden-short | fullscreen-fs1-after-01-fs-{1280,1536}-hidden-short | after는 띠 자리가 남아 영상 위치가 보임 상태와 같고 왼쪽 위에 "⌄ 컨트롤 보이기" |
| 전체화면 긴 자막 1280·패널 닫힘 | fullscreen-fs1-before-03-fs-1280-shown-long, -05-…-panelclosed | fullscreen-fs1-after-03-…, -05-… | 가림 48px(1280)·62px(1536) → 0px (작업자 측정) |
| 대본에서 Tab, 완료 뒤 초점 | — | fullscreen-fs1-after-07, -08 | 대본 초점에서 Tab으로 컨트롤이 나타남, ⚙ 완료 표시 뒤 초점이 ⚙에 남음 |
| 강의 화면 복귀 학습자 | lecture-panel-a-before-01/02-lecture-*-returning | lecture-panel-a-after-01/02-lecture-*-returning | after는 질문 탭 맨 위 오늘 블록("오늘 복습 2 · 이 강의 1 · 다른 강의 1"), 회상 카드, "질문 시각의 자막 · 답의 근거 아님", 개념 연결 줄, 보낼 자료 줄 |
| 회상 전 내 설명 | lecture-panel-a-before-03-lecture-1536-due-item-shows-explanation | lecture-panel-a-after-05/06-recall-1280-* | before는 오늘 복습 항목에 내 설명 본문이 보임. after는 회상 저장 뒤에만 열림 |
| 전체화면 패널 | lecture-panel-a-before-04/05-fullscreen-*-panel | lecture-panel-a-after-08-fullscreen-*-recall | 전체화면 패널에도 같은 회상 카드(1·3·7일, 기본 3일) |
| 시각 칩 (UI-01) | — | lecture-panel-a-after-11-ui01-… | AI 답 안의 시각 칩이 인용한 문장에 도착 |
| 돌아보기 → 오늘 허브 | today-hub-before-01/03/04-review-* | today-hub-after-01/03/04-today-* | 5·15·45분 묶음, 분야별 다룬 개념(숙달 아님), 로드맵 핵심 n/m |
| 허브 회상·즉시 갱신 (UI-03) | — | today-hub-after-06, -08 | 회상을 쓴 뒤에만 이전 설명이 열림, 완료 표시 뒤 숫자가 바로 바뀜 |
| 확인 문제 근거 표시 | fixes-evidence-before-02/03/04-*-1536 | fixes-evidence-after-02/03/04-*-1536 | "맞음 n/m" 대신 ❝ 원문에 인용 있음 · △ AI 제안 답과 같음 · 정답 미검증 등 종류별 |
| Markdown 내보내기 (UI-07) | — | fixes-evidence-after-07-record-markdown-1536-preview | 출처가 "1405초 · UUID" 대신 강의 제목 · mm:ss |

## 통합 확인 (병합된 main 9f35c12, `integration-*`)

PR 네 개를 모두 합친 앱을 다시 띄워 한 학습자 흐름으로 확인했습니다(격리 사본, 모의 답변, 에뮬레이션 1280×800 / 1536×864).

| 캡처 | 확인한 것 |
|---|---|
| integration-01/02-hub-*-returning | 돌아보기 자리의 오늘 허브: 5분 복습·15분 열린 질문·45분 이어 보기, 로드맵 핵심 n/m |
| integration-03-lecture-1536-after-resume | 허브의 이어 보기 → 같은 영상 요소가 1강 20:58(1258초)로 열림, 질문 탭 오늘 블록과 회상 카드가 첫 화면 안 |
| integration-05-lecture-1536-recall-saved | 회상 저장 직후 "오늘 복습 1 · 이 강의 0 · 다른 강의 1", "다음 복습 12월 23일"(기본 3일), 머리줄 "16개 중 1번째" |
| integration-07-lecture-1536-other-lecture-opened | "다른 강의 1" 목록에서 2강 13:50이 열림 |
| integration-11/12-fs-1280-*, 13-fs-1536-* | 전체화면 보임/숨김에서 영상 사각형이 같음(1280 [0,120,900×506], 1536 [18,60,1120×630]), 숨김 때 왼쪽 위 "⌄ 컨트롤 보이기" |
| integration-14-fs-1536-shown-tab | 대본 줄에 초점을 둔 채 Tab → 컨트롤이 나타남 |
| integration-15-fs-1536-longcaption-shown | 영어 181자 문장: 영상이 1061×597로 줄 뿐 자막과 겹치거나 잘리지 않음 |
| integration-17/18-fs-1536-recall-* | 전체화면 패널의 회상 카드(1·3·7일, 회상 저장이 첫 화면 안)와 저장 결과, 보낼 자료 줄 |
| integration-19-fs-1536-settings-open, 31-fs-1280-after-complete-escape | ⚙ 강의 완료 표시 뒤 Escape는 팝오버만 닫고 전체화면 유지 |
| integration-26-quiz-1536-marks-choice, 35-…-quiz-tab-marks, 37-map-1536-inspector-marks | 근거 표시: ❝ △ ● ✕가 결과·강의 탭·개념 지도 집계에 나옴(▶는 코드 실행이 꺼져 있어 관찰 못 함) |

통합 확인에서 찾은 개편 범위의 결함(회상 저장 안내가 다른 화면 뒤에도 남음, 원문 표식 문구가 화면마다 다름, 이어 보기 뒤 초점이
BODY로 떨어짐)은 PR #56에서 고쳤습니다. 개편 전부터 있던 것(폴더 삭제 확인 없음, 기록 편집기 닫기 때 확인 없음, 패널을 다시 열 때 탭
미복원, 입력 시작 시 영상 멈춤 없음)은 docs/STATUS.md에 후속 과제·결정 항목으로 적었습니다.

## 확인하지 않은 것

- 진짜 브라우저 전체화면, 실제 ChatGPT 답, 스크린 리더, 실제 200% 확대(640×400 대용만).
- 사람의 학습 효과. 화면이 의도대로 그려지고 동작한다는 증거일 뿐입니다.
