# 개발과 검증

## 개발 환경

- Node.js 22.13 이상, npm
- Git 저장소 루트에서 명령 실행
- 로컬 데이터: `.wrangler/state` — Git에 포함하지 않으며 백업 전에는 서버 중지

```sh
npm ci
npm run build
```

## 이전 학습 DB 보존

현재 앱은 로그인과 학습 기록 저장을 사용하지 않으므로 D1 준비가 필요하지 않습니다. 기존 `.wrangler/state`, `db/`, `drizzle/`과 브라우저 저장 자료는 삭제하지 않습니다. 아래 명령은 이전 DB 구조의 참고용이며 현재 앱 실행을 위해 적용하지 않습니다.

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_spotty_nomad.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_demonic_captain_universe.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_exotic_doctor_spectrum.sql
```

이미 적용한 SQL을 반복 실행하거나 기존 DB를 지우지 않습니다. 이전 데이터는 현재 앱에서 읽거나 쓰지 않습니다.

`db/schema.ts`를 변경한 경우 `npm run db:generate`로 다음 마이그레이션을 생성하고 SQL을 검토합니다. 이미 공유한 마이그레이션은 이름이나 내용을 바꾸지 않습니다.

## 실행

```sh
npm run dev
```

기본 주소는 `http://127.0.0.1:5173`입니다. 실제 주소는 터미널의 Local 출력을 따릅니다. 로그인 없이 바로 사용하며 학습 진도·답안·코드는 자동 저장하지 않습니다. 과정 화면을 벗어나거나 새로고침하면 현재 작성 내용이 초기화됩니다.

```sh
npm run start
```

빌드 결과를 로컬 Wrangler에서 실행하는 명령입니다. 웹사이트를 게시하지 않습니다. 학습 기록용 인증·DB 설정은 필요하지 않습니다.

## Vercel용 빌드

로컬 개발은 기존 Vinext 도구를 사용하고, Vercel에서는 Next.js로 별도 빌드합니다. `npm run build`는 Vinext의 `dist/`를 만들기 때문에 Vercel의 Next.js 설정에서 기대하는 `.next/routes-manifest.json`이 생성되지 않습니다. `NEXT_NO_ROUTES_MANIFEST` 오류가 나면 출력 폴더만 바꾸지 말고 Vercel용 빌드 명령을 사용합니다.

```sh
npm run build:vercel
npm run start:vercel
```

`build:vercel`은 실습 ZIP을 갱신한 뒤 `next build --webpack`을 실행합니다. `start:vercel`은 생성된 Next.js 빌드를 `127.0.0.1`에서 실행하므로 로컬에서 확인할 수 있습니다. 두 명령 모두 웹사이트를 배포하지 않습니다.

저장소의 `vercel.json`은 프레임워크와 빌드 명령을 지정합니다. 기존 Vercel 프로젝트를 사용한다면 프로젝트 설정도 확인합니다.

| 설정             | 값                                          |
| ---------------- | ------------------------------------------- |
| Root Directory   | `.` — `package.json`이 있는 Git 저장소 루트 |
| Framework Preset | Next.js                                     |
| Build Command    | `npm run build:vercel`                      |
| Output Directory | Override 끄기 — Next.js 기본값 `.next` 사용 |

GitHub 저장소에는 로컬 `hack_p/web` 폴더의 내용이 루트로 올라가므로 Root Directory를 `web`으로 지정하지 않습니다. 변경 코드를 저장소에 반영한 뒤 재배포는 사용자가 Vercel에서 직접 진행합니다.

브라우저 실습과 채점 API는 Vercel용 빌드에 포함됩니다. 패키지 8~11단계의 실제 서버 자동 제어는 Vite 개발 서버에서만 동작하므로 배포 화면에서는 사용할 수 없습니다. 해당 실습은 ZIP을 내려받아 자신의 컴퓨터에서 직접 실행하거나, 로컬 코드핵을 `npm run dev`로 열어 진행합니다.

## 검증

```sh
npm run check
```

포맷, 타입, 단위 테스트와 프로덕션 빌드를 확인합니다. 단위 테스트는 다음을 검증합니다.

- 각 실습 분야 100개, 모의고사 5과목 × 20문항과 ID·자료·해설 연결
- 200개 리눅스·SQL 예시 답안의 실제 실행·채점
- 파일 권한·경로·원본 보존·오류 복구·루프 제한
- SQL의 동등한 조회, 변경 범위·바인딩·결과 제한·커밋
- 모의고사 미응답·과락·합격 기준과 입력 검증
- 코딩 30과제의 연결, Command·Ctrl + Enter 단축키, 메모리 초안·이어쓰기와 구문 강조
- 패키지 학습의 실제 SQLite·로그인·문서 API, 취약·수정 코드 비교, 정상 기능 유지, 환경 격리와 가져올 자료 형식 검증
- 모의해킹 터미널 8개 전체 풀이, 설정 적용 전후 상태, 차단·정상 기능 재검증, 외부 대상 거부와 환경 격리

포맷을 적용하려면 `npm run format`을 실행합니다. 외부 UI 원본과 생성된 파일은 대상에서 제외합니다.

로컬 dev 서버가 실행 중일 때:

```sh
npm run test:integration
```

`tests/integration/`은 로그인 없는 채점, 출처·입력 검증, CTF·필기·모의고사 정답과 해설, 저장 기능 비활성화와 요청별 재채점을 확인합니다. 기존 DB를 읽거나 수정하지 않습니다. `tests/helpers/`는 서버 전용 데이터 파일을 실행하지 않고 리터럴 정답 자료를 읽습니다.

독립 Python 실습:

```sh
python3 examples/python/encoding/challenge.py
python3 -m unittest discover -s examples/python/access-control -p 'test_*.py' -v
```

## 화면과 README

`docs/images/`에는 실제 로컬 앱에서 촬영한 화면만 저장합니다. 이미지와 소개는 같은 기능 상태를 보여줘야 합니다. 문항 수·난이도·학습 흐름이 바뀌면 README 표, 화면 캡처와 관련 안내를 함께 갱신합니다.

임시 화면 검증 자료는 무시되는 `outputs/`를 사용합니다. 사용자 학습 기록, 환경 파일, 인증 정보, 빌드·패키지 캐시는 커밋하지 않습니다.

코드 짜기 화면을 변경한 경우 HTML·CSS 예시 실행, 정답·오답, 반응형 960px/390px 검사, Command·Ctrl + Enter 실행과 브라우저 새로고침, 현재 화면의 단계 이어쓰기·초기화·HTML 다운로드와 새로고침 후 초안 초기화를 브라우저에서 확인합니다. 미리보기 안에 초점이 있어도 Command·Ctrl + Enter 실행이 동작해야 합니다.

패키지 화면을 변경한 경우 빈 시작 코드의 검사 실패, 참고 코드의 7단계 완료, 폼 로그인·문서 저장, API 요청·증거 수집, 종합 검사와 보고서를 확인합니다. 메뉴 이탈·새로고침 후 초기화, JSON 내보내기·가져오기, Markdown 다운로드, 실행 제한과 모바일 화면도 확인합니다. 실행·채점용 SQLite는 브라우저 메모리에만 존재하며 학습 기록용 D1은 사용하지 않습니다.

## 실제 로컬 서버 패키지

```sh
npm run lab:start   # 127.0.0.1:4318, SQLite 파일 유지
npm run lab:audit   # 다른 터미널에서 재현 검사
npm run lab:verify  # 코드 수정·서버 재시작 후 재검증
npm run lab:package # 다운로드 ZIP 재생성
```

`predev`·`prebuild`에서 ZIP을 갱신한다. 로컬 서버 코드는 앱 빌드와 분리된 Node.js 프로젝트다. `local-vault.test.mjs`는 임시 폴더·임의 loopback 포트에서 실제 HTTP 진단·수정, SQLite 재시작 보존, 소스 가져오기·백업, 잘못된 출처·입력 거부를 검증한다. 기존 사용자 DB는 건드리지 않는다. 브라우저에서는 8~11단계, ZIP 다운로드, 검사 파일 가져오기, 수동 소스 가져오기와 새로고침 후 진도 초기화를 확인한다. 실제 서버 코드·SQLite 파일 DB·reports 폴더의 실습 결과는 그대로 유지한다.

실제 서버를 코드핵 안에서 쓰려면 npm run dev 한 번으로 충분합니다. 패키지 8~11단계의 **실습 서버 시작**을 사용합니다. 독립 실습 lab:start와 별도 브라우저 탭은 선택 사항입니다. 통합 제어는 로컬 dev 전용이며 npm run start나 배포 빌드에는 활성화하지 않습니다.

local-vault-workspace.test.mjs는 제어 API로 서버 시작·수정·진단·재검증·재시작과 DB 보존을 확인합니다. 다른 출처·토큰 없는 요청·정의되지 않은 작업, 문법 오류와 외부 편집 충돌도 검사합니다. 종료 시 소유한 자식 프로세스를 정리합니다.
