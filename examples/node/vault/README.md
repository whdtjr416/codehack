# 코드핵 · 실제 로컬 서버 실습

Node.js 22.13 이상이 필요합니다. HTTP 서버와 SQLite 파일 DB를 내 컴퓨터에서 실행합니다. npm 의존성 설치는 필요하지 않습니다. 공개 배포 기능은 포함하지 않습니다.

```sh
cd vault-local
node --version
npm start
```

http://127.0.0.1:4318 을 열고 alice / alice-pass 또는 bob / bob-pass로 로그인합니다. 종료는 Ctrl+C입니다. 포트가 사용 중이면 `PORT=4319 npm start`로 실행하고 검사 명령에도 같은 PORT를 지정합니다. 서버는 127.0.0.1로만 바인딩하며 Host·Origin을 검사합니다.

## 코드핵 안에서 사용하기

코드핵을 npm run dev로 실행하면 패키지 8~11단계에서 **실습 서버 시작**을 누를 수 있습니다. 실제 사이트·서버 코드·검사 결과를 한 화면에서 사용하며 별도 탭은 필요하지 않습니다. 파일 편집은 app/handler.mjs에 반영하고 이전 파일을 백업합니다. 독립 ZIP에서 실행할 때는 아래 절차를 따릅니다.

## 1. 서버와 DB 확인

- `server.mjs`: 실제 HTTP 요청·응답, 쿠키와 정적 파일 제공
- `database.mjs`: node:sqlite DB 연결, 초기 데이터, 비밀번호 해시·세션 도우미
- `app/handler.mjs`: 직접 작성·수정하는 API 코드
- `app/schema.sql`: 처음 DB를 만들 때 적용할 테이블
- `public/`: HTML·CSS와 fetch로 API를 호출하는 폼 연결 코드
- `.data/vault.sqlite`: 실제 DB 파일. 서버 재시작 후에도 문서 유지

로그인해 새 문서를 작성한 다음 서버를 껐다 켜고 다시 로그인합니다. 작성한 문서가 남는지 확인합니다. 세션은 메모리에 보관하므로 재시작하면 다시 로그인해야 합니다. 개발자 도구 Network에서 요청과 응답, HttpOnly·SameSite=Strict 쿠키를 확인합니다.

```sh
curl -i http://127.0.0.1:4318/health
```

## 2. 직접 요청하고 진단하기

시작 코드의 접근 제어와 검색 SQL에는 의도적인 학습 과제가 있습니다. 다음 명령은 이 로컬 실습의 두 가상 계정과 문서만 사용합니다. 첫 번째 터미널에서 서버를 실행한 상태로 두 번째 터미널에서 진행합니다.

```sh
# 로그인 쿠키를 로컬 파일에 저장
curl -i -c .data/alice.cookies -H 'Content-Type: application/json' \
  -d '{"username":"alice","password":"alice-pass"}' \
  http://127.0.0.1:4318/api/login

# alice의 문서와 bob의 문서 응답 비교
curl -i -b .data/alice.cookies http://127.0.0.1:4318/api/documents/1
curl -i -b .data/alice.cookies http://127.0.0.1:4318/api/documents/2

# 검색 입력에 따라 반환된 owner_id가 어떻게 달라지는지 확인
curl -i -b .data/alice.cookies --get --data-urlencode "search=' OR 1=1 --" \
  http://127.0.0.1:4318/api/documents

npm run test:audit
```

`reports/audit.json`을 코드핵 패키지 10단계에서 가져옵니다. audit의 통과는 취약 동작 재현을 뜻합니다. 이미 보완한 코드에서는 재현 항목이 미통과일 수 있습니다. 검사 대상은 127.0.0.1의 코드핵 실습 서버로 제한합니다.

## 3. 코드 수정과 재검증

`app/handler.mjs`에서 상세 조회에 문서 소유자 조건을 추가하고, 검색 문자열 결합을 매개변수 바인딩으로 바꿉니다. 사용자 ID는 입력값 대신 세션에서 얻습니다. 정상 기능을 모두 거부해서는 검사에 통과할 수 없습니다. `solutions/handler.mjs`에는 참고 풀이가 있습니다.

브라우저 패키지에서 작성한 네 파일을 이어 쓰려면 **내 코드 내보내기**로 받은 JSON을 사용합니다.

```sh
npm run import -- /절대경로/codehack-vault-package.json
```

기존 네 파일은 `.backups/`에 보관하며 DB는 삭제하지 않습니다. JSON을 가져올 때 코드를 실행하지 않지만, 이후 `npm start`는 가져온 서버 코드를 내 컴퓨터에서 실행합니다. 자신이 작성한 소스를 사용하세요. 원래 시작 코드에서 진단을 먼저 하고 보완한 코드를 가져오면 전후 결과를 비교할 수 있습니다.

서버를 Ctrl+C로 종료한 뒤 `npm start`로 다시 실행하고, 다른 터미널에서 검사합니다.

```sh
npm run test:verify
```

`reports/verify.json`을 코드핵 11단계에 가져옵니다. 로그인·로그아웃, 소유자 조회·검색, DB 저장·재조회, 비로그인·타인 접근·입력 검사를 확인합니다. verify는 검증용 문서 1개를 DB에 남깁니다. 이 문서는 다시 실행해도 남습니다. 코드 변경 후에는 서버를 재시작하고 결과 파일을 새로 만드세요.

## DB와 학습 기록 보관

`schema.sql`은 최초 생성 때만 적용합니다. 기존 DB에 스키마를 변경하려면 SQL 마이그레이션을 작성합니다. 처음부터 다시 해보고 싶으면 서버를 종료하고 `.data` 폴더를 다른 이름으로 옮겨 보관한 뒤 실행하세요. 앱에 DB를 자동 삭제하는 기능은 없습니다.

브라우저 학습 진도와 로컬 DB는 서로 별개입니다. 보고서·DB·쿠키·백업은 Git에 포함하지 않습니다. 이 프로젝트는 제공된 HTTP·DB·인증 도우미를 읽고 API를 수정하는 로컬 실습이며 운영용 인증·배포 구성은 포함하지 않습니다.

참고: [Node.js HTTP](https://nodejs.org/docs/latest-v22.x/api/http.html), [Node.js SQLite](https://nodejs.org/docs/latest-v22.x/api/sqlite.html).
