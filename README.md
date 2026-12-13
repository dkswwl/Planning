# 이겨내기 매니저 (프로토 0단계)

계획을 대신 짜 주는 앱이 아니라, 실제 행동을 보고 계획을 계속 고쳐 주는 AI 매니저.
"계획 → 실행 기록 → 매니저 피드백 → 계획 수정" 루프가 매일 돈다. 기획: [docs/PRD.md](docs/PRD.md)

내 Mac에서 돌리는 로컬 웹앱이다. 매니저는 Mac에 로그인된 Claude Code(`claude -p`)를 내 구독으로 부른다. API 키는 쓰지 않는다.

## Mac에서 처음 실행하기

필요한 것: Node.js 20.9 이상, 구독 계정으로 로그인된 Claude Code.

```bash
node -v
```

```bash
claude --version
```

`node`가 없으면 `brew install node`로 설치한다. `claude`가 없으면 Claude Code를 설치하고 한 번 실행해서 구독 계정으로 로그인한다.

API 키 환경변수가 없는지 확인한다(아무것도 안 나와야 한다). 있으면 `~/.zshrc`에서 지운다.

```bash
echo $ANTHROPIC_API_KEY
```

받아서 실행한다.

```bash
git clone https://github.com/dkswwl/Planning.git ~/Planning
```

```bash
cd ~/Planning && npm install
```

```bash
npm run app
```

브라우저에서 http://localhost:3000 을 연다. 터미널 창은 켜 둔다(닫으면 앱이 꺼진다).
다음 날부터는 `cd ~/Planning && npm start`만 하면 된다 (코드를 새로 받았을 때는 `git pull && npm install && npm run app`).

처음 열면 **설정 → 매니저 연결 확인**을 한 번 누른다. "연결됨"이 나오면 끝이다.
`claude 실행 파일을 찾지 못했습니다`가 나오면 `which claude`로 나온 경로를 프로젝트 폴더의 `.env.local` 파일에 `CLAUDE_BIN=/경로/claude`로 넣고 다시 실행한다.

## 맥북과 데스크톱 동기화 (iCloud Drive)

기록 파일을 iCloud Drive에 두고 두 Mac이 같은 파일을 쓴다. 각 컴퓨터에서 위의 설치를 마친 뒤 한 번씩 실행한다.
**지금 쓰고 있는 컴퓨터(기록이 있는 쪽)에서 먼저** 한다.

```bash
cd ~/Planning && git pull && npm install && npm run build
```

```bash
npm run sync
```

앱을 다시 켠다(`npm start`). 설정 화면의 "데이터 폴더"가 `.../com~apple~CloudDocs/Planning-data`로 나오면 된다.
두 번째 컴퓨터에서는 Finder → iCloud Drive → Planning-data 안에 `db.json`이 보인 뒤 같은 두 명령을 실행한다.

- 한쪽에서 바꾼 내용은 iCloud가 옮기는 대로(보통 수 초~1분) 다른 쪽 화면에 반영된다. 화면은 15초마다, 그리고 창을 다시 볼 때 새로 읽는다.
- **두 컴퓨터에서 동시에 입력하지 않는다.** 거의 같은 순간에 양쪽이 쓰면 iCloud가 `db 2.json` 같은 충돌 사본을 만들고, 화면 상단에 경고가 뜬다. 지금 화면이 맞으면 그 사본은 지운다.
- 09:00 초안은 먼저 연 컴퓨터가 한 번만 만든다. 다른 컴퓨터에는 "OO에서 초안 작성 중"으로 보인다.
- 날마다 처음 열 때 `Planning-data/backups/`에 백업이 쌓인다.

## 하루 사용법

- **09:00** 매니저가 어제 한 일과 진행 상황을 보고 "오늘 할 일" 초안을 만든다(앱이 열려 있거나, 09:00 이후 처음 열 때). 좌측 상단에서 읽고, 고칠 줄만 고쳐서 수용하면 세부 항목이 우측 섹션으로 옮겨진다.
- **하루 동안** 우측에 실제로 한 일을 체크하고, 계획에 없던 일은 "기타"에 적는다. 입력마다 상단에 한 줄 확인이 뜨고, 계획과 어긋나면(계획 밖 일, 마감 임박, 멈춘 항목) 5초 뒤 매니저가 짧게 제안한다. 제안은 승인해야 반영된다.
- 항목 옆 💬로 그 항목만 매니저와 짧게 대화한다. 대화로 바뀐 항목에는 "수정됨"이 붙고, 누르면 대화 기록이 보인다. 닫을 때 결정 요약 한 줄이 맥락 노트에 남는다.
- **22:00** 오늘 회고가 생긴다. 회고 화면의 마감 버튼으로 앞당길 수 있다. 못 끝낸 일은 다음 날로 자동 이월된다.

## 화면

| 화면 | 내용 |
| --- | --- |
| 오늘 | 상단 매니저 한 줄·마일스톤 D-7/D-3 경고·제안함, 좌측 매니저 제안(오늘 할 일 초안, 반복형, 결과물 단위 항목), 우측 내 실제 행동(항목별 섹션, 기타) |
| 매니저 채팅 | 로드맵·프로젝트 등록, 상세 질문, 자유 대화, 맥락 노트 |
| 로드맵 | 12월~3월 타임라인, 기간 블록, 마일스톤 진행률·D-day, 시간 배분 목표, 리스크 |
| 회고 | 일별 로그(체크 결과 자동 + 한 줄 메모), 오늘 회고, 초안 무수정 수용률 |
| 설정 | 하루 시작·마감 시각, 매니저 연결 확인·모델·연습 모드, 오늘 호출 횟수, JSON 내보내기·가져오기 |

휴대폰 폭에서는 한 열로 접힌다.

## 데이터

- 전부 `db.json` 한 파일에 저장된다. 기본 위치는 프로젝트 안 `data/`이고, `npm run sync` 후에는 iCloud Drive의 `Planning-data/`다(`.env.local`의 `DATA_DIR`). 날마다 처음 열 때 `backups/`에 백업된다. 기록은 git에 올라가지 않는다(저장소가 공개이므로).
- 모든 변경은 이벤트(언제, 무엇이, 누가: 나/매니저/시스템)로 `events`에 남는다.
- 매니저가 쓰는 것은 모두 `proposals`(제안)에만 저장되고, 승인해야 실제 항목이 바뀐다.

| 엔티티 | 설명 |
| --- | --- |
| Project | 프로젝트 태그. `category`(논문, 이력서·포트폴리오·지원, AX, ETRI, 기타)로 시간 배분을 묶는다 |
| Milestone / PeriodBlock / Risk | 로드맵: 마일스톤, 기간 블록(시간 배분 목표 포함), 리스크 |
| PlanItem | 좌측 항목. `kind`: 확정형 fixed, 답변형 answer, 반복형 recurring, 오늘 할 일 today. `parentId`로 답변형 아래 하위 일정 |
| ActionItem | 우측 할 일. `planItemId`(없으면 기타)로 좌측 항목에 연결. 못 끝내면 다음 날로 이월(`carried`) |
| Proposal | 매니저 제안(추가·변경·삭제·연결·마일스톤·프로젝트·오늘 할 일 초안). 승인/수정 후 승인/거절 |
| Thread / ContextNote | 매니저 채팅과 항목별 대화, 대화마다 남는 결정 요약 |
| DailyLog | 날짜별 메모, 초안·회고 상태 |
| AppEvent | 모든 변경 기록 |

## 비용 안전장치

- 매니저 호출 때 `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`을 자식 프로세스에 넘기지 않는다. 앱 서버에 이 변수가 있으면 화면 상단에 빨간 경고가 뜬다.
- claude.ai 계정의 추가 사용량 결제는 꺼 둔다. 한도에 닿으면 매니저 호출이 실패할 뿐 과금되지 않는다.
- 설정 화면에서 오늘 호출 횟수를 작업별로 볼 수 있다. 다음 주에 이걸 보고 빈도를 정한다.
- 설정에서 모델을 `sonnet`이나 `haiku`로 정하면 한도 소모를 줄일 수 있다(비우면 Claude Code 기본값).

## 개발 메모

- Next.js 16 + TypeScript + Tailwind. 서버 코드는 `src/lib`, 화면은 `src/components`.
- 매니저 프롬프트: `src/lib/manager/prompts.ts`, 맥락 구성: `src/lib/manager/context.ts`.
- 연습용 매니저: 설정에서 켜거나 `MANAGER_MOCK=1 npm run dev`. AI 호출 없이 정해진 답으로 화면 흐름을 확인한다.
- 시각 고정 테스트: `APP_NOW=2026-12-14T09:00:00 DATA_DIR=/tmp/test-data npm run dev`.
