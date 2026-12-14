# 이겨내기 매니저: 작업 안내

@AGENTS.md

새 대화에서 이 저장소를 이어서 작업할 때 먼저 읽는다. 기획은 [docs/PRD.md](docs/PRD.md), 설치·사용법은 [README.md](README.md).

## 사용자와 소통

- 사용자는 기획자이고 개발 경험이 많지 않다. 한국어로, 용어는 풀어서 설명한다.
- 터미널 명령은 한 번에 하나씩, 각각 따로 복사할 수 있게 코드 블록으로 준다.
- 화면 흐름 변경은 Figma/FigJam 링크로 받을 수 있다. 받으면 지금 구현과 다른 점을 먼저 정리해 확인받고 고친다.

## 작업 방식 (코드의 기준은 GitHub `main`)

- 사용자는 Mac 두 대(맥북, 회사 Mac mini)에서 각각 `~/Planning`에 저장소를 받아 `npm start`로 앱을 돌린다.
- 코드를 고치면 확인한 뒤 커밋해서 `main`에 푸시한다. 그다음 사용자에게 각 Mac에서 아래 명령을 실행하라고 안내한다(앱이 켜져 있으면 먼저 `Ctrl + C`).
  `cd ~/Planning && git pull && npm install && npm run build && npm start`
- 기록(`db.json`)은 코드와 별개로 iCloud Drive의 `Planning-data` 폴더에 있다(각 Mac의 `.env.local`에 `DATA_DIR`). 저장소가 공개이므로 기록, `data/`, `.env*`는 절대 커밋하지 않는다.

## 구조

- Next.js 16 + TypeScript + Tailwind. 이 Next 버전은 예전과 다르다(AGENTS.md 참고). 문서는 `node_modules/next/dist/docs/`에 있다.
- 서버 로직: `src/lib/`
  - `types.ts`: 데이터 구조(엔티티)
  - `seed.ts`: PRD 초기 데이터
  - `db.ts`: JSON 파일 저장, 다른 컴퓨터가 바꾼 파일 다시 읽기, iCloud 안전장치
  - `rules.ts`: AI 없이 처리하는 규칙(하루 시작 처리, 이월, 자동 완료, 한 줄 확인, 제안 반영)
  - `actions.ts`: 사용자가 직접 하는 조작
  - `manager/`: Claude 호출(`claude.ts`), 맥락 구성(`context.ts`), 프롬프트(`prompts.ts`), 매니저 작업과 연습용 답(`tasks.ts`)
- 화면: `src/components/` (오늘, 매니저 채팅, 로드맵, 회고, 설정, 항목 팝업 대화)
- API: `src/app/api/{state,action,manager,export}`

## 정해진 것 (PRD와 함께 지킬 것)

- 매니저는 사용자 Mac의 Claude Code를 `claude -p`로 부른다. 구독 로그인만 쓰고, 자식 프로세스에 `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN`을 넘기지 않는다.
- 매니저가 쓰는 것은 모두 Proposal(제안)로 저장되고, 사용자가 승인해야 반영된다. 한 줄 확인은 규칙으로 처리한다(AI 호출 없음).
- 자동 완료: 우측 세부 항목이 모두 끝나면 좌측 항목이 자동 완료된다. 큰 항목이 하루치 체크만으로 끝나 버리는 문제 때문에 "아직 안 끝남" 버튼을 두었고, 누르면 그 항목은 직접 체크할 때까지 열려 있다.
- 09:00 초안과 22:00 회고는 앱이 켜져 있거나 그 시각 이후 처음 열 때 만들어진다. 생성 중 표시를 파일에 남겨 두 Mac이 중복 생성하지 않는다.
- 초기 항목 중 NAMI 4·5·6장과 통합본의 기한(12/29)은 마일스톤 날짜로 추정한 값이다. BOTAE의 시간 배분 분류는 미정이라 "기타"로 두었다.

## 확인 방법

- `npx tsc --noEmit -p .`, `npx eslint src`, `npx next build`
- 연습용 매니저와 시각 고정: `MANAGER_MOCK=1 APP_NOW=2026-12-14T09:01:00 DATA_DIR=/tmp/test-data npm run dev` (클라우드 환경에서는 사용자 구독으로 실제 매니저를 부를 수 없으므로 이걸로 흐름을 확인한다)

## 남은 일

- 사용자가 생각한 "오늘 할 일" 초안 방식이 지금 구현과 다르다. Figma로 플로우를 받아 반영할 예정이다.
- 일주일 사용 후 매니저 호출 횟수(설정 화면)를 보고 호출 빈도를 정한다.
- 제안해 둔 것: Mac 로그인 때 앱 자동 실행(터미널 없이 쓰기).
