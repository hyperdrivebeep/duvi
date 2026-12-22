# 2026-12-22 3라운드 전·후 (#61~#64)

사용자 페르소나(Python 초보, 주 10~12시간, 여러 PC, 영어 강의를 한국어 자막으로)로 세 상황(첫날, 돌아온 날, 다른 PC)을 걸어 본
페르소나 QA에서 나온 문제 가운데, 사용자 결정이 필요 없는 것을 고친 화면입니다. 사용자가 고른 "다시 = 한 번 다시 듣기"(AGENTS.md
2026-12-22)도 들어 있습니다. 완료 뒤 주 버튼, 질문 시각에 다녀온 뒤의 이어 보기 지점, 다른 PC로 옮기는 입구는 사용자 답을
기다리고 있어 바꾸지 않았습니다.

## 어떻게 찍었나

- 격리 사본과 별도 데이터. 학습 기록은 앱 API로 만든 예시이고 실제 학습자 기록은 쓰지 않았습니다. 답변과 확인 문제는 모의 공급자입니다.
- 사용자 Chrome의 BrowserSkill 에이전트 창, CSS 뷰포트 에뮬레이션 1280×800 / 1536×864. 전체화면은 앱 대체 모드입니다.
- 파일 이름: `move-and-settings-…` = #61(백업·동기화·설정), `learning-copy-…` = #62(학습 화면).
- 동기화 화면의 PC 이름·기기 ID·폴더 경로는 회색 "가림" 상자로 덮었고, 백업 화면 2장은 PC 이름이 나오는 아래쪽을 잘라 냈습니다.
  PC 이름이 그대로 보이는 나머지 동기화·복원·이력 캡처는 넣지 않았습니다(로컬 원본에만 있음).

## 짝

| 무엇 | before | after | 보이는 차이 |
|---|---|---|---|
| 전체 백업 (#61) | move-and-settings-before-01-backup-1280-too-large | move-and-settings-after-01-backup-1280-downloaded | "16MB 이하로 나누어 보관하세요" 실패 → 내려받기 성공(한도 128MB, 29.5MB 파일로 다른 PC 복원까지 확인) |
| 동기화 미리보기 (#61) | — (가림 없는 원본만 있음) | move-and-settings-after-04-sync-1280-preview-result, -07-sync-1280-conflict-fold | 미리보기 결과가 화면 안으로 오고, 강의 수는 "n개 강의", 따로 고친 기록마다 어느 PC 설명이 남는지 표시 |
| 설정 (#61) | move-and-settings-before-02-settings-1280-top | move-and-settings-after-02-settings-1280-top | "Continue with ChatGPT" → "ChatGPT로 로그인", 연결을 번역·질문하기 답·확인 문제에 쓴다는 설명, 개발용 문장 삭제 |
| 오늘 (#62) | learning-copy-before-01-today-1280 | learning-copy-after-01-today-1280 | AI 없이 쓴 기록이 "제목 없는 내 설명" → 그 시각의 자막, 시각이 링크 |
| 대본 (#62) | learning-copy-before-03-transcript-1280, -04-fs-transcript-1536 | learning-copy-after-03/04 | 목록이 패널 높이를 채움, 한국어 진한 글씨, 전체화면 전환 뒤에도 지금 문장이 보임 |
| 컨트롤 보이기 (#62) | learning-copy-before-05-fs-handle-paused-1536 | learning-copy-after-05-fs-handle-paused-1536 | 멈춘 상태에서 띄운 컨트롤이 사라지지 않음 |
| 다시·반복 (#62) | learning-copy-before-06-fs-gear-1536, -07-toolbar-gear-1280 | learning-copy-after-06/07 | 다시 = 한 번 다시 듣기, 계속 반복은 ⚙ 「이 문장 반복」 |
| 개념 탭 숫자 (#62) | learning-copy-before-08-concepts-tab-1280 | learning-copy-after-08-concepts-tab-1280 | "질문 6" → "질문 n · 이 강의 a · 다른 강의 b" |
| 로드맵 (#62) | learning-copy-before-10-roadmap-1280 | learning-copy-after-10-roadmap-1280 | 시작 전 "MIT n강 시작하기", 본 뒤 "… 이어서 공부하기", 내부 이름을 쉬운 말로 |
| 확인 문제 결과 (#62) | learning-copy-before-13-quiz-result-1280 | learning-copy-after-13-quiz-result-1280 | 미검증 AI 답과 다르면 "✕ AI 제안 답과 다름 · 정답 미검증", 「내가 확인」을 언제 누르는지 안내 |
| 내 설명 편집기 (#62) | learning-copy-before-12-explain-editor-1280 | learning-copy-after-12-explain-editor-1280 | 도움 정도 미리 선택 규칙(검토 뒤 "미리 고르지 않고 저장할 때 고르게"로 바뀜, 최종 화면은 통합 확인에서 다시 찍음) |

## 통합 확인 (#61·#62 병합 뒤 main 1493fde, `integration-*`)

페르소나 QA가 찾은 문제를 합쳐진 앱에서 다시 걸어 봤습니다(10항목 중 8 PASS). PC 이름·기기 ID·로컬 경로가 보이는 8장은 넣지 않았습니다.

| 캡처 | 확인한 것 |
|---|---|
| integration-01-caption-1280-held-before-again, -after-again-2 | 결함 D3-1: 다시로 한 번 듣고 멈추면 자막이 다음 문장으로 넘어가 있고, 다시를 또 누르면 다음 문장이 재생됨(#63에서 고침, 자동 테스트로 확인) |
| integration-01-fs-1280-gear-loop | 전체화면 ⚙의 「이 문장 반복」 |
| integration-02-fs-1536-entered-from-scrolled-list | 대본 목록을 맨 위로 올려 둔 채 전체화면에 들어가도 지금 문장이 보임 |
| integration-03-fs-1536-paused-pinned-7s | 멈춘 동안 「컨트롤 보이기」로 띄운 컨트롤이 7초 넘게 유지 |
| integration-04-hub-1280-note-card, -04-lecture-1280-from-card-1-4123 | AI 없이 쓴 기록의 회상 카드가 그 시각 자막으로 보이고, 시각을 누르면 41:23에서 열림 |
| integration-05-roadmap-1280-fresh-start, -fresh-after-9s, -seed-started | 새 PC "MIT 1강 시작하기", 본 뒤 "이어서 공부하기" |
| integration-07-explain-1280-first-open, -refused-no-help, -saved | 첫 설명의 도움 정도가 비어 시작하고, 고르지 않으면 저장 안 됨 |
| integration-07-quiz-1280-generated, -different-from-ai | "✕ AI 제안 답과 다름 · 정답 미검증"과 「내가 확인」 안내 |
| integration-09-recall-1280-after-quiz-same-tab, -09-lecture-1536-first-viewport | 확인 문제를 푼 뒤 같은 탭에서 회상 저장이 됨(이전 라운드 D-3 수정 확인), 두 폭 첫 화면 스크롤 없음. 결함 D3-2: 저장 안내가 오류 색(#63에서 고침) |

## #63 브라우저 재확인 (main dd4cbaf, `recheck63-*`)

| 캡처 | 확인한 것 |
|---|---|
| recheck63-01-lecture-1280-again-held, -again-twice-held | 1강 20:58 문장(다음 문장이 정확히 끝에서 시작): 다시 → 한 번 재생 뒤 멈춰도 20:58이 그대로 보이고, 다시를 또 눌러도 같은 문장(D3-1 고침). 1536 앱 전체화면도 같음 |
| recheck63-01-lecture-1280-autopause-next | 자동 멈춤 뒤에도 끝난 문장이 보이고 다음은 21:14로 이동 |
| recheck63-03-editor-1280-opened, -save-refused | 자세히 편집기: 도움 정도가 비어 시작, 고르지 않고 저장하면 거부(안내가 창 아래로 조금 잘리던 것은 #64에서 고침) |
| recheck63-04-panel-1280-recall-saved, -05-fs-1280-recall-saved | 패널 저장 안내가 ✓ 본문색(일반), 흰색(앱 전체화면) |

## 확인하지 않은 것

진짜 브라우저 전체화면, 실제 ChatGPT 답, 실제 PC 두 대와 클라우드 전송, 100MB 넘는 백업의 메모리, 스크린 리더, 학습 효과.
