# 2026-12-22 후속 라운드 전·후 (#57~#60)

사용자가 2026-12-22에 개편 보고서의 추천을 받아들인 뒤("이거대로 다 하고", AGENTS.md 2026-12-22 단락) 고친 것들의 화면입니다.
레일 이름 돌아보기 → 오늘, 영상은 질문을 보낼 때 멈춤 유지, 기존 결함 수정, 그리고 사용자가 고른 학습 규칙 하나(미검증 AI 일치의
다음 복습 최대 3일).

## 어떻게 찍었나

- 격리 사본(저장소 `main`을 작업 폴더에 따로 꺼낸 것)과 별도 데이터. 학습 기록은 앱 API로 만든 예시이고 실제 학습자 기록은 쓰지 않았습니다.
- 답변과 확인 문제는 모의 공급자(`DUVI_CHAT_MOCK=1`)입니다.
- 사용자 Chrome의 BrowserSkill 에이전트 창, CSS 뷰포트 에뮬레이션 1280×800 / 1536×864. 전체화면은 앱 대체 모드이고 진짜 브라우저
  전체화면은 에이전트 창에서 거부되어 보지 못했습니다.
- 파일 이름은 `<트랙>-<before|after>-…`(r2-safety = #58, panel-keys = #59)와 `integration-…`(세 PR을 합친 main 3d1cfca의 통합 확인)입니다.
- WebP 품질 80. 로컬 경로·계정·개인 정보가 없는지 눈으로 확인했습니다.

## 짝

| 무엇 | before | after | 보이는 차이 |
|---|---|---|---|
| 폴더 삭제 (#58) | r2-safety-before-01-folder-1280-after-delete | r2-safety-after-01-folder-{1280,1536}-confirm, integration-04-folder-1280-confirm-real | before는 확인 없이 지워짐. after는 "‘MIT Python 기초’ 폴더를 삭제할까요? 강의 26개는 지워지지 않습니다. 다른 폴더에도 있는 16개는 그 폴더에 남고, 나머지 10개는 ‘미분류’로 이동합니다." |
| 기록 편집기 닫기 (#58) | r2-safety-before-02-editor-1280-after-close | r2-safety-after-02-editor-1280-confirm, -1536-fullscreen-fallback-confirm, -1280-reopen-draft | 저장 안 한 수정이 있으면 "저장하지 않고 닫을까요?", 다시 열면 초안 복원 |
| 내 강의 Escape (#58) | r2-safety-before-03-library-1280-escape-focus-outside | r2-safety-after-03-library-1280-after-escape-focus-on-toggle | 초점이 어디 있든 Esc로 닫히고 초점은 ☰ 내 강의 |
| 완료 안내 (#58) | r2-safety-before-04-complete-1280-after-moving-on | r2-safety-after-04-complete-1280-{saved,after-moving-on} | 다른 화면에 다녀오면 안내가 사라짐 |
| 대본 Tab (#59) | panel-keys-before-01-lecture-1280-transcript, -04-fullscreen-1536-transcript-tab | panel-keys-after-01/04, -03-fullscreen-1536-transcript-arrow, integration-02-fs-1536-transcript-tab-reveal | Tab 정지점 824개 → 1개, ↑↓로 이동, 전체화면에서 Tab으로 숨은 컨트롤 다시 보임 |
| 패널 다시 열기 (#59) | panel-keys-before-05-fullscreen-1536-panel-reopen | panel-keys-after-05-…, integration-03-fs-1536-reopen-quiz | 툴바 단추가 "대본" → "패널", 마지막에 쓴 탭(확인 문제)으로 열림 |
| 오늘 허브·같은 시각 (#59) | panel-keys-before-07/08-today-* | panel-keys-after-07/08-today-*, integration-01-hub-1536-today, -01-lecture-1536-write-from-hub | 레일 "돌아보기" → "오늘", 같은 질문이 패널·허브 모두 1강 36:00 |
| 복습 간격 (#57) | — | integration-08-quiz-1536-selfgraded-7d, -ai-match-3d | 내가 채점한 맞음(●) 7일, AI 답과 같기만 한 맞음(△) 3일 |
| 빈 구간 Tab (#60에서 고침) | integration-02-transcript-1536-gap-tab | — | 통합 확인에서 찾은 결함: 문장 사이 빈 구간에서 Tab 자리가 00:00으로 감. #60에서 바로 앞 문장으로 고침(자동 테스트로 확인) |

통합 확인에서 함께 찾은 "확인 문제를 푼 뒤 같은 탭의 다음 저장이 거부됨"(개편 전부터 있던 결함)과 Markdown 내보내기 시각 차이도 #60에서
고쳤습니다(자동 테스트로 확인, 화면 캡처 없음).

## 확인하지 않은 것

진짜 브라우저 전체화면, 실제 ChatGPT 답, 스크린 리더, 사용자 브라우저에서 전체화면 대본 다음 Tab의 도착지, 학습 효과.
