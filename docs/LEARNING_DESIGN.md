# Duvi 학습·탐구 설계와 구현 범위

수정일: 2026-11-16. 아래의 **구현됨**은 현재 작업 트리의 소스에 기능이 있다는 뜻이다.
자동 테스트 통과, 실제 브라우저 동작, 실제 AI 서비스 응답, 학습자의 이해는 별개의 증거다.
병렬 구현 중인 작업 트리이므로 통합 확인 항목을 완료 기능으로 간주하지 않는다.

## 소스에서 확인한 구현

| 범위 | 구현된 동작 | 소스와 한계 |
|---|---|---|
| 첫 진입·로드맵 | 학습 로드맵, MIT 1강 시작하기, 단계별 자료·활동 상태·첫 2주 실습 | `src/learning-ui.mjs`, `src/learning-map-view.mjs`, `src/learning-roadmap.mjs`. 직접 표시한 활동이며 숙달 판정 아님 |
| 강의 준비 | setup된 MIT 강의 확인, 단계별 순서 폴더, YouTube 메타데이터 재사용/추가 | `backend/learning-curriculum.mjs`, `scripts/prepare-learning.mjs`. 영상·자막 다운로드와 번역은 수행하지 않음 |
| 질문·설명·수정 | 원문 시점과 질문/설명, 선택 근거·가정·대안·예측·결과·생각 수정, 최초 설명·수정 이력·도움 정도 | `src/learning-editor.mjs`, `backend/learning.mjs`. 프런트엔드는 영어 자막이 있는 시점과 질문 또는 설명을 요구 |
| 출처 연결 | 강의 ID·초·원문/번역 스냅샷·cue 시작/끝·정렬 revision 저장, 현재 자막과 불일치하면 안내 | `src/learning-model.mjs`, `backend/learning-validation.mjs`. cue/text hash 기반 재연결은 아직 없음 |
| 복습 | 예정 기록 목록, 이전 답을 펼치기 전 회상 입력, 도움 정도·다음 복습일 저장 | `src/learning-records-view.mjs`, `backend/learning.mjs`. UI 간격은 1/3/7일, 독립 수행을 자동 평가하지 않음 |
| Markdown | 현재 기록 미리보기/다운로드, 최초 설명·수정/복습 이력, 연구 연결 작성용 빈 항목 | `src/learning-model.mjs`. 외부 문서 발행·Glorious 연결 자동 작성은 하지 않음 |
| 로컬 저장 | `backend/learning/state.json`, schema/revision 검증, 직렬화·atomic JSON 저장, 동시 수정 409 | `backend/learning.mjs`, `backend/learning-validation.mjs`. 브라우저 미저장 초안은 별도 localStorage |
| 백업·복원 | 학습·강의·폴더·번역 JSON, 충돌 미리보기와 유지/덮어쓰기, 복원 전 사본·실패 복구 | `backend/learning-backup*.mjs`, `src/learning-backup-ui.mjs`. 허용된 브라우저 위치/설정만 추가하며 미저장 초안·credential 제외 |
| 선택적 AI | 저장 후 문맥 미리보기, 원문 대조, 계정 모델 확인, 명시 요청으로 원문·학습 필드 전송, AI 제안 반환·도움 정도 저장 | `src/learning-editor.mjs`, `backend/learning-tutor.mjs`. 실제 계정 호출 성공과 브라우저 흐름은 별도 검증 필요 |

## 남은 구현과 통합 확인

- 튜터 화면 요청은 저장된 `recordId`, `mode`, 선택 `model`을 사용하도록 통합되었다.
  모드는 `hint/critique/explain`이다. 소스 계약 일치와 실제 계정 요청 성공은 다르므로
  저장→문맥 확인→명시 전송→응답·도움 정도 저장의 라이브 흐름은 별도 확인한다.
- 기록 편집기의 AI 도움은 응답 전문을 저장하지 않고 도움 정도만 남긴다. 질문 탭의 대화와 완료된 답
  (`aiAnswer`)은 강의별로 저장한다(2026-11-24 자동 기록 참고).
- 아래 목표의 별도 EvidenceCard/RivalHypothesis/DiscriminatingTest/ExperimentLink 객체,
  원문 hash와 자동 재연결, 구조화된 연구 연결·자동 발행은 미구현이다. 현재는 선택 텍스트 필드다.
- 실습 코드 실행·결과 자동 검산·새 문제 독립 수행 평가·숙달 자동 승격은 구현하지 않았다.
  외부 노트북은 사용자가 실행하고 결과와 한계를 기록한다.
- 실제 브라우저에서 첫 클릭→강의→저장/재로드→복습→백업/복원 흐름, 작은 화면/전체화면,
  재생·정렬 자막 유지와 실제 계정 AI 응답은 이 문서 작업에서 실행하지 않았다.
  아래 검증 시나리오는 확인해야 할 항목이며 성공 기록이 아니다.

## 목적

사용자가 강의를 이해하고, 그 설명의 관측·선택·변수·가정을 확인한 뒤,
대안과 판별 실험을 제안하고 자신의 생각을 수정하는 능력을 키운다.
[Glorious 북극성](https://github.com/hyperdrivebeep/glorious-purpose/blob/a42be23ebd99a511e8ddcfd6baac5c592cbe0aa4/PROJECT_WIKI/00_DIRECTION/NORTH_STAR.md)을 지원한다.

폴더/재생목록/문장별 반복/영한 정렬 자막/집중 보기를 바탕으로 학습 기능을 확장한다.
완강이나 AI의 긍정 판정을 과학적 이해와 동일하게 취급하지 않는다.

## 첫 학습 경로와 정본

첫 클릭은 **학습 로드맵 → MIT 1강 시작하기**.
첫 본강의는 Duvi “MIT Python 기초”의 Lecture 1. 그다음 Lecture 2, 3 순서.
Stanford CS229 LLM 영상은 도입8분만 개관용으로 먼저 볼 수 있다.
세부 강의 순서·첫2주·53주 편성·연장/통과 기준은
[강의별 로드맵](https://github.com/hyperdrivebeep/glorious-purpose/blob/a42be23ebd99a511e8ddcfd6baac5c592cbe0aa4/PROJECT_WIKI/10_RESEARCH/DISCOVERY_LEARNING_ROADMAP.md)에 둔다.
앱의 `src/learning-roadmap.mjs`는 해당 정본의 URL/commit/확인일을 명시한 스냅샷이다.
독립적인 새 일정을 만들지 않으며 정본 변경 시 출처 버전과 내용을 함께 갱신한다.
확인 방식의 한계도 표시한다. 링크/제목 확인은 전체 영상 시청·자막 대조를 의미하지 않는다.

`npm run setup` 이후 `npm run prepare:learning`을 실행하거나 화면의
**순서대로 강의 폴더 준비**를 사용한다. CLI의 `--root <backend-directory>`는
이미 MIT 데이터가 있는 별도 backend 경로를 지정한다. 기존 자료와 이름을 재사용하고,
커리큘럼 순서를 맞춘 뒤 사용자 추가 강의를 보존한다. 학습 완료 상태는 만들지 않는다.

## 사용자 흐름

강의 보기 → 막힌 시점 저장 → 내 설명 → 근거/가정 구분 → 대안·판별 질문 → 작은 실습 → 생각 수정 → 지연 복습.

처음에는 질문 한 줄만 저장할 수 있다. 다음 칸을 전부 채워야 저장되는 폼을 만들지 않는다.
학습자는 내용 이해 후 선택적으로 “이 설명을 시험하기”를 열어 관측/가정/대안을 추가한다.
초보자에게 모든 강의를 반박하거나 새로운 이론을 발명하도록 요구하지 않는다.

예: Python 조건문을 배운 뒤 교육용 모의 측정값 [1..10]에서 5 이상만 남기면 평균이 5.5에서 7.5로 달라진다.
측정값의 오류 없이 선택 규칙만으로 결론이 달라짐을 이해한다. 다음에는 원시 목록을 주지 않고
“선택된 값만으로 원래 평균을 확정할 수 있는가?”를 묻는다. 정답을 모를 때의 보류도 학습한다.

## 화면

2026-11-24부터 앱 틀 A: 왼쪽 이동 레일, 가운데 강의, 오른쪽 패널(질문/개념/확인 문제/대본 탭)이다(아래 절 참고).
동시에 여러 패널을 쌓지 않는다.
영상과 영한 자막의 공간·간격을 지키고 전체화면/레이아웃 전환 시 media iframe을 재생성하지 않는다.
“근거·가정 보기”는 펼침 기능으로 두며 기본 시청 화면에 연구 항목을 늘어놓지 않는다.
매 문장 자동 일시정지/질문 팝업 대신 사용자가 고른 체크포인트만 제공한다.

## 목표 기능과 완료 조건

다음 표는 목표 수준이며, 현재 구현 여부는 위 구현/남은 항목 표를 따른다.

| 순서 | 기능 | 실제 완료 조건 |
|---|---|---|
| 1 | 목표·선수 지식·강의 구간 지도 | 첫 강의와 왜 듣는지가 보임. 원문 URL/확인일/버전을 기록. 설명란 목차는 미검증/자막대조를 구분 |
| 2 | 시점 질문·내 설명 | 영상 ID/시간/원문 cue/번역 revision 연결, 최초 답과 AI 도움 이력 보존 |
| 3 | 근거·가정 카드 | 측정/선택/표현/해석을 구분. source claim, 내 추론, AI 제안 라벨. 출처 없으면 미확인 |
| 4 | 대안·판별 실험 | 기존 이론/새 가설/측정 오류를 비교하고 각 예측·구별 조건·필요한 측정/비용을 적음 |
| 5 | 실습/생각 수정 기록 | 실행 전 예측과 결과, 원본·선택 규칙·seed·코드/도움·해석·한계를 보존. 결과와 안 맞은 이전 설명도 유지 |
| 6 | 회상·전이 복습 | 새 데이터/다른 조건에서 도움 없이 적용. 시청/시도/설명/검증/지연 적용 상태를 구분 |
| 7 | Glorious 연결/내보내기 | 어떤 연구 실패와 연결되는지, 변경할 부품·가중치·새 관측·비교군·실패조건을 Markdown 미리보기로 출력 |
| 8 | 백업/복원 | 학습·강의·번역·재생 위치/설정을 버전 있게 내보내고 충돌 미리보기 후 복원. credential 제외 |

## 현재 데이터 계약과 확장 목표

현재 저장 형식은 `schemaVersion: 1`, 전역 `revision`, `records`, `progress`, 빈 `settings`다.
기록은 stable ID, 자체 revision, 생성/수정 시각, 최초 설명, 수정/복습 이력과 선택 텍스트 필드를 갖는다.
현재 anchor는 `lectureId/seconds/sourceText/translation/cueStart/cueEnd/alignmentRevision`이다.
UI는 원문·cue 범위·정렬 revision 일치를 확인하고 불일치 시 다른 문장으로 조용히 이동하지 않는다.

아래 별도 객체와 hash 기반 anchor는 확장 목표다. 현재 텍스트 필드가 이를 모두 구현한 것은 아니다.

기존 계획의 Goal/Competency/ResourceSegment/Question/Attempt/Review/ExperimentLink/SourceSnapshot을 유지한다.
큰 전역 지식 그래프나 별도 플랫폼을 먼저 만들지 않는다. 카드별 선택 필드로 시작한다.

- EvidenceCard: 관측값/단위/범위/측정 방식, 원자료 출처, 선택·결측·전처리, 변수·대리 지표, 해석과 가정.
- RivalHypothesis: 기존 설명/대안/측정오류 종류, 예상 결과, 가정, 현재 자료로 구별 가능 여부.
- DiscriminatingTest: 조건/행동, 각 후보의 예측, 필요한 추가 정보, 도구·비용, 사전 성공/실패 기준.
- Revision: 이전 생각/새 생각, 바꾼 증거, 보류 이유. 기존 관측의 재해석과 새로운 측정의 획득을 구분.
- LearningChange: context/posterior/candidates/weights/cross-task-memory 중 무엇이 변했는지.
- SourceSnapshot: 원문 URL/시간/문서 SHA/확인 방식/상태. AI 작성 설명과 저자의 주장을 분리.
- 공통: stable ID, schemaVersion, revision, createdAt/updatedAt. 사용자가 쓰지 않은 칸은 빈 값/미확인.

원시 자막은 보존한다. anchor는 lectureId+시간+cue/text hash+alignmentRevision을 사용하고,
재정렬/삭제 후 연결을 복원할 수 없으면 미연결 표시를 한다. 다른 문장에 조용히 연결하지 않는다.

## 튜터와 평가

AI는 “다른 설명을 생각해 볼까?”뿐 아니라 “기존 설명을 유지해야 하는 증거는?”도 묻는다.
반대 의견이나 참신함 자체에 점수를 주지 않는다. 원문 근거·반례·계산·독립 확인으로 평가한다.
모르는 관측값이나 실험 결과를 생성해서 사실처럼 채우지 않는다.
채점은 source-grounded/계산 확인/자기 평가/AI 제안/사람 검토를 구분한다.
AI 점수만으로 숙달을 승격하지 않는다. 사용자가 요청할 때만 필요한 문맥을 기존 인증 경로로 전송한다.
현재 서버는 저장된 기록의 텍스트 필드·도움 정도·일치한 원문 구간을 보낸다.
화면의 전송 미리보기는 이 실제 payload 범위와 일치해야 하며, 질문·설명만 보낸다고 축소 안내하지 않는다.
API가 없어도 기록·복습·내보내기는 가능해야 한다.

복습 1/3/7일은 조정 가능한 초기 기본값이며 보편적 최적 간격이라는 연구 결론이 아니다.
교육용 실습/탐색 기록과 확증 연구의 사전 계약을 구분한다. 모든 메모에 실험 사전등록을 강요하지 않는다.

## 구현 순서와 경계

- 먼저 저장 계약/backup schema와 source anchor를 확정한 뒤 질문·설명·근거 카드.
- 그다음 대안/판별/실습·복습, 이후 Glorious 내보내기와 AI 도움.
- UI 통합 및 백업 roundtrip 검증으로 마무리. 기능별 구현과 직접 테스트를 같은 작업 단위로 묶는다.
- backend의 atomic JSON·직렬화 저장 패턴 활용. 같은 revision 동시 수정은 충돌 응답으로 처리.
- import는 버전/타입/크기/중복 ID/경로를 검증하고 미리보기·백업 뒤 반영.
- 기존 같은 출처/CSRF/본문 제한을 유지. JSON/Markdown/강의 문장을 실행 명령으로 취급하지 않는다.
- 실습은 로컬 notebook/파일 링크와 결과 첨부로 연결. 웹 페이지에서 임의 셸 실행 기능을 추가하지 않는다.
- 학습 기록과 토큰/쿠키는 Git에 올리지 않는다. 외부 문서 발행·GitHub push는 자동 학습 동작이 아니다.

## 검증 시나리오

`npm test`는 Vite/Sites 사전 빌드 후 기존 테스트와
`backend/tests/learning*.test.mjs`, `tests/learning-ui*.test.mjs`를 함께 실행한다.
두 glob은 따옴표로 감싸 Node.js 24에서 확장하므로 셸의 glob 동작에 의존하지 않는다.
실행 결과는 실행 시점의 공유 작업 트리에 대한 결과로 보고한다.
이 문서에는 실행하지 않은 라이브 테스트나 브라우저 성공 기록을 추가하지 않는다.

2026-11-16 문서/통합 작업에서 Windows, Node.js v24.13.0으로 `npm test` 실행:
사전 Vite/Sites 빌드 성공, **79개 통과 / 실패 0 / 건너뜀 0**.
처음 70개 실행 뒤 병렬 작업자가 추가한 학습 UI 테스트 9개를 포함해 재실행한 결과다.
UI 테스트는 모델/요청 계약/초안 보존 등을 검사하며 실제 브라우저 조작 테스트는 아니다.
`npm run prepare:learning -- --help`도 종료 코드 0을 확인했다.
실제 계정 AI 요청이나 개인 라이브러리 준비 명령은 이 작업에서 실행하지 않았다.

1. 질문만 입력해 저장/재로드할 수 있고, 추가 가정 칸을 생략해도 손실 없음.
2. 번역 재정렬 후 원문 anchor 유지 또는 미연결 표시; 잘못된 문장으로 이동하지 않음.
3. AI 오류/오프라인에도 최초 설명·실습 결과 보존.
4. 두 후보가 같은 관측을 설명하는 예제에서 AI가 하나를 참으로 확정하지 않음.
5. 기존 법칙이 맞는 대조군에서 불필요한 새 법칙 제안에 성공 표시하지 않음.
6. 선택 편향 예제에서 전체/선택 평균과 선택 규칙을 구분하고, 없는 원값을 생성하지 않음.
7. 100% 배율/작은 화면/전체화면에서 영상·자막·패널 비겹침, 재생과 문장 반복 유지.
8. 새 임시 저장소로 export/import roundtrip, 동시 수정 충돌, 중간 실패 원본 보존, credential 미포함.
9. 사용자의 새 문제 독립 수행은 실제 학습 증거로 확인. 자동 UI 테스트만으로 사람의 이해를 인증하지 않음.

코드 구현 작업과 명령/증거/의존 관계는 로컬 .omo/plans/glorious-duvi-learning.md에서 추적한다.
이 문서는 공개 설계와 소스 확인 범위를 기록한다. 개인 학습 기록은 공개 문서에 넣지 않는다.
`backend/learning/`과 내려받은 백업/Markdown은 Git 배포와 별도로 보관한다.
백업 UI는 허용된 브라우저 재생 위치/자막 설정도 담지만 미저장 초안과 모든 설정을 복제하지는 않는다.

## 완료 표시와 다음 학습 (2026-11-17)

강의를 마쳤으면 목록의 원형 버튼 또는 재생 제어의 **강의 완료**를 누른다.
목록에 체크와 완료 문구가 나타나고, 단계별 완료 수·진행률 및 다음 학습 안내가
함께 갱신된다. 다시 누르면 취소된다. 같은 강의를 여러 폴더에 넣어도 완료는 공유한다.

단계 진행률은 로드맵에 등록된 영상·읽기·실습 자료 중 완료 표시한 자료의 비율이다.
3·5D·8단계처럼 영상이 없는 단계는 과제 수와 **읽기·실습 보기**를 표시한다.
자료는 원래 사이트에서 공부하고 로드맵에서 완료를 표시한다. Duvi에 문서를 임베드하거나
실습 코드를 실행하지 않는다. 로드맵 밖에 직접 추가한 강의의 완료도 저장하지만,
그 강의를 정규 로드맵 진행률의 분모에 자동으로 넣지는 않는다.

**학습 중 / 직접 실습 중 / 내 말로 설명함 / 시간을 두고 적용함**은 완료와 별개다.
기존 활동 기록을 자동으로 완료로 바꾸지 않는다. 다음 학습은 미완료 자료 중
학습·실습 중인 자료를 우선하고, 없으면 로드맵 순서를 따른다. 모두 완료하면 복습을 안내한다.
시청 시간, 자막 이동, AI 응답은 완료나 숙달을 자동으로 판정하지 않는다.

완료 상태는 이 PC의 학습 저장소와 학습 백업에 포함된다. 다른 PC에서는 최신 코드를
받은 뒤 **학습 로드맵 → 백업·복원**으로 학습 백업을 옮긴다. GitHub push는 개인 학습
진행률을 동기화하지 않는다.

## 앱 틀 A와 질문 자동 기록 (2026-11-24)

사용자 결정: 재설계 시안 A(이동 레일 + 강의 + 옆 패널)를 앱의 틀로 쓰고, 시안 C의 개념 지도와 진척 표를
개념 지도 화면으로 쓴다. 질문은 보내는 순간 기록된다.

- 화면: 모든 화면 왼쪽에 같은 이동 레일(강의, 개념 지도, 확인 문제, 오늘, 설정)이 있다. 내 강의 목록은
  강의 머리줄의 **☰ 내 강의**로 여는 패널이다. 강의 화면의 오른쪽 패널(372px, 전체화면 380px)에는
  질문 / 개념 / 확인 문제 / 대본 탭이 있다. 기록 탭과 학습 탭은 없앴고, 학습 탭에 있던 다음 할 일·
  로드맵·내 기록·복습·백업·현재 시점 기록 남기기는 돌아보기 화면(아래 "확인 문제와 돌아보기 근거")으로 옮겼다.
  2026-12-20부터 돌아보기는 오늘 허브(시안 C)이고(2026-12-22부터 레일 이름도 오늘), 이것들은 로드맵 열의 다음 할 일과 "다른 곳" 링크에 있다.
- 자동 기록: 질문을 보내면 서버가 그 질문과 학습 기록을 한 번에 저장한다. 기록의 시각은 입력을 시작한 때의
  재생 시각이고, AI 답은 완료되었을 때만 `aiAnswer`로 붙는다(멈춤·끊김·실패면 비어 있다). 같은 질문 ID로
  다시 보내면(다시 묻기, 응답을 못 받은 재전송) 질문과 기록을 새로 만들지 않는다.
- 복습(사용자 확인, 2026-11-24): 자동으로 기록된 질문은 학습자가 내 설명을 쓰기 전까지 복습 날짜가 없다.
  첫 내 설명을 저장하면 다음 날 복습이 잡힌다. 그래서 질문만 한 것은 "열린 질문"으로 남고 복습 목록을
  늘리지 않는다.
- 상세 편집: 근거·가정·대안·예측·결과·생각 수정, 최초 설명·수정 이력, Markdown, AI 도움은 질문 아래
  **자세히**로 여는 대화상자에 그대로 있다.
- 튜터에 보내는 "이 강의 내 노트"에는 채팅에서 자동 기록된 질문 중 내 설명이 있는 것만 들어간다. 질문 자체는
  이미 대화로 전달되기 때문이다.
- 데이터: 학습 상태 스키마는 바꾸지 않았다(v2는 이미 모든 메시지의 `recordId`를 허용). 백업·복원과 폴더
  동기화는 그대로다.
- 개념 지도(통합 2026-11-24): 레일 **개념 지도**가 `#view-map`에 개념 지도(그래프, 표 전환)를, 강의 패널 **개념** 탭이
  그 강의의 개념을 보여 준다. 질문은 개념에 연결된 강의의 기록, 확인 문제는 문제에 적힌 개념(없으면 그 강의의 개념),
  커밋·테스트는 커밋 제목이나 테스트 이름에 개념 ID나 이름이 그대로 들어 있을 때만 센다. 근거가 없으면 "아직 증거 없음".
  확인 문제와 돌아보기는 아래 절의 화면이 앱에 붙어 있다. 개념 지도 자체는 DESIGN.md 15절.

## 확인 문제와 돌아보기 근거 (2026-11-24)

구현 범위는 백엔드와 화면 모듈이다(`backend/learning-quiz.mjs`, `backend/python-runner*.mjs`,
`backend/learning-sources.mjs`, `backend/learning-evidence.mjs`, `src/quiz-view.mjs`, `src/review-view.mjs`).
2026-11-24 통합에서 앱 셸에 붙였다(아래 "화면 모듈 연결"). 실제 ChatGPT 계정으로 만든 문제의 품질은 확인하지 않았다.

- **만들기**: 학습자가 10분 구간을 고르고 **보낼 자료 확인**을 눌러 실제로 보낼 내용(영어·한국어 정렬 대본,
  선택한 저장소·위키 발췌의 경로와 줄 범위, 개념 이름)을 본 뒤 **보내고 만들기**를 눌러야만 내 ChatGPT 연결로
  보낸다. 미리보기 토큰은 10분 유효하고 실패하면 같은 입력으로 다시 시도할 수 있다. 결과는 번역처럼 생성 자산
  `backend/quizzes/<강의>.json`(Git 제외)에 구간별 대본 hash·정렬 revision과 함께 저장하고, 자막이 바뀌면
  "예전 대본 기준"으로 표시한다. `DUVI_CHAT_MOCK=1`의 모의 문제는 QA 전용이다.
- **출제 규칙(2026-12-22 사용자 결정 "다 대안대로", 지시문 `duvi-quiz-v2`)**: 원리는 대본에서 인용하되 문제의 숫자·상황은
  강의와 다르게 한다. 한 구간에 원문 회상(recall)은 최대 2개, 나머지는 새 상황에 적용(apply)·틀린 곳 찾기(find_error)·구별 실험
  (discriminate)·결론 판단(warrant)이고 서술형은 2개 이상이다. 결론 판단의 보기는 늘 "내려도 된다 / 내리면 안 된다 / 더 알아야
  한다"이고 정답이 문제마다 달라진다(변형은 원래 문제와 다른 답이어야 한다). 늘 "판단 보류"가 정답이던 withhold와
  predict는 더 만들지 않지만 저장된 문제·풀이는 그대로 읽히고 채점·동기화·복원된다. 오답 보기는 그럴듯한 착각으로 만들고
  보기마다 한 줄 이유(`reasons`)를 저장해 답한 뒤 "AI 제안"으로 보여 준다(코드 실행이 AI와 다른 보기를 정답으로 바꾸면
  이유는 버린다). 답하기 전에는 짧은 생각 질문(`think`, 선택)을 보여 준다. 문제는 예측·채우기에서 설명·설계 순으로 놓고
  AI 난이도는 저장하지 않으며, 코드·계산·실험을 가르치지 않는 구간은 문제를 더 적게 만든다. 문제 모양(코드·계산·모델과
  학습·결과와 실험)은 연습 연구에서 골랐지만 그 근거는 대부분 약하거나 전문가 의견이어서, 이 모양이 실력을 올린다고
  말하지 않는다.
- **만든 뒤 검사(두 번째 모델 호출 없음)**: 요청 한 번의 결과에서 다음 문제를 빼고 이유별로 센다(`checks`). 고쳐서 검증된
  것으로 바꾸지 않는다. 형식이 맞지 않음(새 유형이 아님, 보기별 이유 빠짐, 결론 판단의 보기가 다름 포함) · 같은 보기 · 정답이
  혼자 가장 긴 보기(다음으로 긴 보기의 1.25배 이상이고 5글자 이상 긴) · 문제나 생각 질문에 정답이 그대로 들어 있거나 문제의
  낱말이 정답 보기에만 나옴 · 문제 문장이 대본 한 문장(또는 이웃한 두 문장, 영어·한국어)과 글자 쌍 겹침 0.8 이상 · 원문 회상
  3개째부터. 화면은 "자동 검사로 문제 n개를 뺐습니다"와 이유별 수를 적는다. 이 검사가 실제 문제 품질을 얼마나
  올리는지는 아직 실제 ChatGPT로 비교하지 않았다.
- **복습 변형**: 같은 요청에서 문제마다 숫자나 상황을 바꾼 변형(`variant`) 하나를 받는다. 변형은 자기 답·근거·실행
  기록을 갖고 같은 검사와 근거 표시를 따른다. 검사에 걸린 변형만 빠지고 문제는 남는다. 복습이 돌아온 문제는 마지막으로 푼 것이
  원래 문제면 변형을, 변형이면 원래 문제를 보여 준다(번갈아). 풀이는 `variant: true`와 변형 스냅샷을 저장하고, 원래
  문제와 같은 연속 정답 수를 쓴다. 변형의 AI 제안 답도 "내가 확인"할 수 있다. 자동으로 보내거나 만드는 것은 없다.
- **정답 근거**: `executed`(정답: 실제 실행 결과) · `source_quoted`(원문 인용 확인) · `learner_confirmed`(내가 확인)
  · `ai_unverified`(AI 제안 · 정답 미검증) · `retired`(신고해 뺌). 인용은 대본 구간이나 인용한 파일 줄에
  글자 그대로(공백 차이만 허용) 있어야 통과한다. AI만 정한 답은 검증으로 바꾸지 않는다.
- **실행 경계**: 실행하는 것은 생성된 문제에 들어 있는 고정 Python 코드(`code`)뿐이고, 세트를 만들 때 한 번만
  Pyodide(WebAssembly)로 실행한다. **학습자가 쓴 답·설명은 어떤 경우에도 실행하지 않는다**(실행되는 입력 칸이 없다).
  문제 코드는 AI가 만들고, 그 AI 입력에는 제3자 자막과 저장소 발췌가 들어가므로 신뢰하지 않는 코드로 다룬다.
  재현한 위험(Windows, Node 24.19):
  - 1a0d7e7: `os.system`이 호스트 파일을 만들었고, Python 소켓이 127.0.0.1에 연결됐다.
  - cd326e8: gc에 남은 `_pyodide_core` → `create_proxy(...).constructor.constructor('return globalThis')`로 JavaScript에 닿았고,
    `new dgram.Socket` UDP 패킷과 `dns.Resolver` 질의가 나갔다.
  - 2422180: JavaScript를 쥐었다고 가정하면 `node:sqlite`의 `DatabaseSync`가 fs 쓰기 권한 없이 호스트에 DB 파일을 만들었고
    (같은 상태에서 `fs.writeFileSync`는 `ERR_ACCESS_DENIED`), `process._kill(pid, 0)`이 성공했다. **이 Node 버전의 권한 모델은
    `node:sqlite`의 파일 쓰기를 막지 않는다.**
  - df874f9: JavaScript를 쥐었다고 가정하면 `process.stderr._handle.constructor`(Node 내부 `Pipe` 클래스)로 부모 쪽 named
    pipe(`\\.\pipe\…`와 UNC `\\127.0.0.1\pipe\…`)에 연결했고(연결 2건), 새 파이프를 bind+listen할 수 있었다(rc 0, 0).
    UNC 형태는 SMB를 거쳐 다른 호스트로 나갈 수 있다(원격 호스트로는 시험하지 않았다).

  **기본값은 실행하지 않음이다.** 독립 리뷰가 고칠 때마다 새 탈출 경로를 찾았다(셸, JavaScript 브리지, sqlite, 내부 핸들).
  그래서 아래 격리는 여러 겹의 방어이지 보장이 아니다. 문제 코드 실행은 서버를 `DUVI_QUIZ_CODE_EXECUTION=1`로 시작했을
  때만 켜진다. 꺼져 있으면 아무 프로세스도 띄우지 않고, 코드가 있는 문제는 AI 답을 그대로 둔 채 `ai_unverified`와
  이유 "코드 실행 꺼짐"으로 남는다. 확인 문제 화면은 실행이 꺼져 있다는 것과 켜는 방법을 보여 준다.
  기록된 결정(2026-11-25): 실행을 기본으로 켜거나 화면 스위치를 두려면 먼저 OS 수준 격리(별도 사용자나 컨테이너, 네트워크 없음)와
  새 독립 리뷰가 필요하다. 실행이 켜져 있을 때 `executed`로 저장된 문제는 실행을 끈 뒤에도 `executed`로 남는다(스위치는 생성 때만 쓰인다).

  지금의 겹과 그 성격은 다음과 같다. 생성된 코드가 이 프로세스의 JavaScript에 닿을 수 있다고 전제한다.
  1. **Node 프로세스 플래그**: 문제마다 새 Node 프로세스(`backend/python-runner-worker.mjs`)를 `--permission
     --allow-fs-read=<pyodide 패키지 폴더> --disallow-code-generation-from-strings --no-experimental-sqlite --no-addons`와
     old-space 256MB로 띄운다. 쓰기·자식 프로세스·worker·addon·WASI·inspector 권한은 주지 않는다(Pyodide에 필요한 권한은
     이 읽기 하나였다). 환경 변수는 물려주지 않고 결과는 IPC로 받는다. 불러온 뒤 3초가 지나거나 취소하면 프로세스를
     죽이고, 끝난 뒤에야 결과를 돌려준다. 출력은 4,000자에서 자른다.
     - 권한 모델이 막는 것을 측정한 범위: `fs` 쓰기(동기·스트림·promises), 바깥 읽기, `child_process`, worker, inspector,
       WASI, `v8.writeHeapSnapshot`, `process.report.writeReport`, `trace_events`, `process.chdir`.
     - `--no-experimental-sqlite`를 켜면 `node:sqlite`가 아예 없다(`getBuiltinModule`이 `undefined`). 이 상태에서도 Pyodide는
       불러와지고 실행된다.
     - `--disallow-code-generation-from-strings`도 Pyodide를 깨지 않는다. 이 플래그로 `Function('return globalThis')`는 `EvalError`가 된다.
  2. **Pyodide를 불러온 뒤의 잠금(lockdown, 허용 목록)**: 네트워크와 프로세스 신호는 OS가 아니라 이 잠금이 막는다.
     Node 24에는 네트워크 권한이 없기 때문이다.
     - Node가 아는 내장 모듈(`builtinModules`, 그리고 `node:sea`·`node:test` 같은 `node:` 전용 모듈)을 모두 불러온다.
       stdio·IPC 응답·타이머·오류 처리에 필요한 허용 목록(`buffer`, `events`, `stream`, `timers`, `util`, `path`, `url`,
       `crypto`, `zlib` 등. 어느 것도 스스로 파일·소켓·프로세스를 열지 않는다)만 남긴다. 나머지는 모든 함수가 예외를
       던지게 바꾸고 얼린다. 막는 모듈에는 `fs`, `module`, `net`, `dgram`, `dns`, `http(s)`, `http2`, `tls`, `child_process`,
       `cluster`, `worker_threads`, `inspector`, `os`, `v8`, `vm`, `wasi`, `repl`, `readline`, `tty`, `trace_events`, `sea`,
       `test`가 들어간다.
     - 이미 인스턴스가 있을 수 있는 클래스는 prototype에서 막는다: `net.Socket.connect`, `net.Server.listen`, dgram·dns
       Resolver, `Agent.createConnection`, `vm.Script`.
     - 이 시점 뒤로는 `import()`·`require`·`createRequire`·`process.getBuiltinModule`로 어떤 모듈도 더 불러올 수 없다
       (`module.registerHooks`의 resolve/load가 예외를 던진다).
     - `process`도 허용 목록이다. exit와 IPC 응답, 스케줄링, 시계, 오류·경고 처리에 필요한 함수만 남긴다. `_kill`, `kill`,
       `_debugProcess`, `execve`, `dlopen`, `binding`, `_linkedBinding`, `loadEnvFile`, `chdir`, `umask`, `abort`,
       `_rawDebug`, `getBuiltinModule` 등은 모두 예외를 던지고 다시 쓸 수 없다. `process.report`도 얼린다.
     - 전역 `fetch`·`WebSocket`·`EventSource`·`localStorage`·`navigator`도 막는다.
     - stdio 핸들: runner는 stdin·stdout·stderr를 모두 `ignore`로 띄우고 IPC 채널만 파이프로 둔다. 측정하면 이 상태의 자식에는
       활성 핸들이 없고, `process.channel`(`Control`)은 파이프를 비공개 필드에 둔다. 잠금은 그래도 남아 있는 활성 핸들의
       내부 클래스 메서드(connect·bind·listen·open 등)를 모두 예외로 바꾸고 얼린다. 그 뒤 `process.stdin/stdout/stderr`는
       쓰기를 버리는 메모리 스트림으로 바뀐다. 그래서 `_handle`로 닿는 내부 클래스가 없다.
     - 잠금이 하나라도 적용되지 않으면 문제 코드를 실행하지 않는다.
  3. **Python 층(우회할 수 있는 한 겹)**: JavaScript 연결 모듈과 `subprocess`·`ctypes`·`socket`·`ssl`·`multiprocessing`
     import를 막고, `os`·`posix`의 프로세스 함수를 지우고, 실행 전에 gc에서 보이는 Pyodide 모듈 객체를 모두 비운다
     (그 뒤 Pyodide의 `runPython`이 동작하지 않아 문제 코드는 미리 받아 둔 작은 `exec` 함수로 돌린다). 그러나 우회된다.
     `_builtin_from_name('_pyodide_core')`로 모듈을 다시 만들면 JavaScript 객체에 닿는다(이때 `Function(string)`은
     `EvalError`). `_builtin_from_name('posix')`나 `sys.meta_path`에서 차단기를 빼는 우회도 된다.
  4. **실행 전 정적 거부(근거 품질 장치, 보안 경계 아님)**: 문제 코드에 `gc`, `importlib`, `_builtin_from_name`,
     `meta_path`, `sys.modules`, `__subclasses__`, `_pyodide…`, `pyodide…`, `js`, `ctypes`가 단어로 들어 있으면 실행하지 않는다.
     그 문제는 이유와 함께 `ai_unverified`로 남고, 인용이 맞더라도 검증으로 바꾸지 않는다. 이 단어를 출력만 하는 평범한
     코드도 거부된다.

  `backend/tests/learning-quiz.test.mjs`가 보장하는 것은 이것뿐이다.
  - 권한 플래그만으로 파일 쓰기·바깥 읽기·자식 프로세스·worker가 `ERR_ACCESS_DENIED`다.
  - 재리뷰의 탈출 경로는 gc로 가면 `StopIteration`, 모듈을 다시 만들어 가면 `EvalError`로 끝난다. 로컬 UDP 서버가 받는
    패킷(DNS 질의 포함)과 TCP 연결은 0이다.
  - Python 층을 끄고 `import js`로 globalThis를 쥔 상태에서, 모듈별 파일 쓰기 API 41가지가 모두 예외다(`fs`,
    `fs/promises`, `createRequire`, `node:sqlite`, `v8` 힙 스냅샷, `process.report`, `trace_events`, compile cache, repl 기록,
    inspector, WASI preopen, worker, `child_process`, `cluster`, `node:test`, `process.loadEnvFile`·`chdir`·`execve`·`dlopen`·`binding`).
    다른 pid로 보내는 신호(`_kill`, `kill`, `_debugProcess`, `os.setPriority`)와 UDP·DNS·TCP·TLS·HTTP·HTTP2·fetch·WebSocket도
    예외다. 실행 뒤 임시 폴더와 Pyodide 폴더의 파일 목록은 그대로이고, 신호를 받을 뻔한 프로세스는 살아 있으며, 패킷과
    연결은 0이다. `builtinModules`의 어떤 모듈도 더 불러올 수 없다.
  - 내부 접근 코드는 실행되지 않고 `ai_unverified`가 된다.
  - Python 층 우회로도 프로세스나 호스트 파일이 생기지 않는다. Python `open()`은 메모리 안 파일 시스템에만 쓴다.
  - JavaScript를 쥔 상태에서 stdio와 활성 핸들에서 닿는 모든 핸들 클래스로 부모 쪽 named pipe(로컬, UNC 127.0.0.1)에 연결하거나
    새 파이프를 bind+listen하는 시도가 성공하지 않고, 부모 파이프 서버의 연결 수가 0이다(df874f9에서는 2건이라 실패한다).
  - 실행 스위치가 꺼져 있으면(기본값) runner가 불리지 않고 코드 문제가 "코드 실행 꺼짐"으로 `ai_unverified`가 된다. 켜면
    실행된다.

  보장하지 않는 것:
  - Node·V8·WebAssembly·Pyodide 자체의 취약점.
  - 허용 목록에 남긴 모듈(`crypto`, `zlib`, `stream`, `perf_hooks`, `async_hooks` 등)과 Node 내부를 거쳐 열리는 경로.
    파일·소켓을 직접 여는 함수는 찾지 못했지만 증명하지는 않았다.
  - Node를 올렸을 때 새로 생기는 내장 모듈이나 권한 모델 밖 기능. 잠금은 실행 시점의 `builtinModules`를 따르지만,
    측정은 Node 24.19에서만 했다.
  - 생성된 코드가 IPC로 거짓 실행 결과를 보내는 것(결과는 "실행됨" 근거로 저장된다).
  - CPU 사용(시간과 old-space만 제한).
  - `process.channel` 등 Node 내부 객체가 비공개 필드나 심볼로 가진 핸들. JavaScript에서 닿는 경로를 찾지 못했지만
    전수 조사는 아니다.
  - 정적 거부와 Python 층은 우회된다(문자열 연결, `getattr`, 유니코드 정규화로 정적 거부를 넘는 것이 재리뷰에서 측정됐다).
  - Windows 밖의 동작(모든 측정은 Windows, Node 24.19).

  실제 출력이 AI 예상 답과 다르면 실제 출력을 정답으로 쓰고 불일치를 기록한다. 시간 초과, 취소, 정적 거부, 격리된
  프로세스를 띄우지 못했거나 Pyodide를 불러오지 못한 경우는 실행 결과 없이 `ai_unverified`와 이유로 남는다. 격리 없이
  실행하는 대체 경로는 없다. 생성 중 취소하면 실행 중인 프로세스를 죽이고 남은 문제는 실행하지 않으며 아무것도
  저장하지 않는다.
- **푼 기록**: 학습 상태 schema 3의 `attempts`. 문제 스냅샷, 예측, 확신(낮음/보통/높음), 결과, 채점 방식(보기 자동
  /내가 채점), 내 설명, 근거 상태 스냅샷, 다음 복습. 다음 복습(2026-12-22 사용자 결정, `reviewPlan` 한 곳): 같은 문제를
  연속으로 맞히면 간격이 늘어난다. 확신 낮음·보통은 3, 7, 14, 21일, 확신 높음은 7, 14, 21일이고 21일에서 멈춘다. 틀리면
  (확실했는데 틀림 포함) 1일로 돌아간다. 정답이 확인되지 않은 AI 제안 답과 같을 뿐인 맞음(근거 `ai_unverified`)과 내가 채점한
  맞음은 최대 3일이다. 저장 응답의 `review`(일수·연속 횟수·이유)로 결과 화면이 "다음 복습: 날짜 · 이유"를 쉽게 적는다.
  이미 저장된 풀이의 다음 복습일은 바꾸지 않는다. 21일은 사실 기억 연구에서 가져온 값이고 코드·손계산에서는 확인되지
  않았다. 백업·동기화는 기록처럼 ID 단위로 합치고 설명은 나중에 고친 쪽을 쓴다. schema 2 이하 파일은
  빈 `attempts`로 올라가며, schema 2만 아는 PC는 새 파일을 읽지 못하므로 두 PC 모두 새 버전이 필요하다. 변형 풀이(`variant`)나
  보기별 이유·생각 질문이 든 풀이도 같다. 그 전 버전은 모르는 필드로 보고 그 동기화 파일·백업을 거부한다(schema 번호는 3 그대로).
- **읽기 전용 저장소**: 학습자 저장소(예: glorious-purpose 로컬 클론)는 이 PC의 `backend/learning/sources.json`
  (Git 제외, 백업 제외) 또는 환경 변수 `DUVI_EVIDENCE_REPOS`(경로를 `;`로 구분, 예
  `DUVI_EVIDENCE_REPOS=C:\Users\<사용자>\glorious-purpose`)로 정한다. 코드에 기본 경로는 없다. Duvi는 파일을
  읽고 `git log`(고정 인자, 셸 없음, 5초 제한)와 JUnit XML 테스트 결과 파일을 읽기만 하며, 그 저장소에서
  코드를 실행하거나 쓰거나 push하지 않는다. 저장소 밖으로 나가는 경로·심볼릭 링크와 `.git` 안은 읽지 않는다.
- **오늘(허브, 2026-12-20; 레일 이름은 2026-12-22까지 돌아보기)**: 왼쪽 열은 오늘 할 수 있는 것(5분 복습 회상 · 15분 열린 질문에 내 설명 · 45분
  이어 보기), 가운데 열은 완료로 표시한 강의가 다룬 개념(자기 표시)과 근거, 오른쪽 열은 로드맵 단계별 핵심 n/m과
  자기 완료 표시(이해나 숙달이 아님)다. 기록이 보여 주는 근거 수(질문 기록 열린 질문/내 설명, 확인 문제 근거 상태별,
  커밋·테스트, 복습)는 가운데 열에 있다. 근거가 없으면 0 대신 "아직 증거 없음", 저장소가 없으면 "설정된 저장소
  없음"이라고 쓴다. 복습 수는 종류를 붙인다("복습 2 · 확인 문제 복습 1"): 기록 복습은 허브에서 회상하고, 확인 문제
  복습은 기존 확인 문제 화면에서 푼다(둘을 한 목록으로 합치지 않는다). 회상 전에는 이전 설명을 보여 주지 않는다.
  숫자는 변화 기록이지 점수가 아니다.
- **화면 모듈 연결**: `createLearningViewApi(request,{open,lectureName,subscribe,review,resume})`로 api를 만들고
  `renderQuizScreen(root,api,{lectureId,segmentId})`, `renderLectureQuizTab(root,api,{lectureId})`,
  `renderReviewScreen(root,api,{data})`(data: 개념 지도 데이터)를 부른다. 스타일은 `src/quiz-view.css`, `src/review-view.css`.
  `node scripts/preview-views.mjs <폴더>`는 예시 데이터로 두 화면을 1536·1280 폭에서 찍는다.
  앱에서는(통합, 2026-11-24) 레일 **확인 문제**가 지금 강의와 재생 시각이 든 10분 구간으로 `#view-quiz`를 열고
  (위의 강의 선택으로 다른 강의, 강의가 없으면 선택만 보임), 레일 **오늘**(2026-12-22 전 이름 돌아보기)이 `#view-review`를, 강의 패널의
  **확인 문제** 탭이 `#lectureQuiz`를 그린다. 화면은 한 번 만들고 다시 보일 때 새로 불러온다. `open(target)`은
  `src/app-routes.mjs`가 나눈다: 강의(불러오고 그 시각으로), 확인 문제(그 구간), 학습 로드맵·내 기록·복습·백업
  (기존 학습 로드맵 대화상자의 그 탭), 설정, 저장소·저장소 파일(설정의 "읽기 전용 저장소": 목록, 전체 경로로
  추가, 빼기, 파일 링크는 위치와 복사 — Duvi는 저장소 파일을 열지 않는다), 로드맵 자료, 현재 시점 기록 남기기.
  모르는 종류는 아무것도 하지 않는다. 화면을 바꿔도 강의 영상 요소·재생 시각·질문 초안은 그대로다.
