# 모아보드 배포 체크리스트 (수업 방식)

목표: 보드 링크를 받은 사람이 **자기 기기에서** 같은 보드를 보고 카드를 붙인다.

| 무엇을 | 어디에 |
|---|---|
| 코드 | **GitHub**: `wis-graph/moa-board-local` (이미 올라가 있음) |
| 사이트(HTML·CSS·JS) | **Cloudflare Workers**: `wrangler deploy`로 올린다 |
| 데이터(로그인·보드·카드·사진) | **Supabase** |
| 방문 분석 / 검색 등록 (선택) | **Microsoft Clarity** / **Google Search Console** |

표시 규칙
- `[x]` 끝난 일 · `[ ]` 남은 일
- **[사용자]**: 사용자님이 직접 해야 하는 일. 비밀번호, 로그인, 권한 허락처럼 Claude가 대신하면 안 되는 일이다. 할 일과 화면을 그때그때 열어 드린다.
- 따로 표시가 없는 일은 Claude가 한다.

> 왜 데이터 저장소가 따로 필요할까? 지금 모아보드는 모든 데이터를 **각자 브라우저(localStorage)** 에만 저장한다. 사이트만 올리면 링크는 열리지만, 다른 사람은 "보드를 찾을 수 없습니다"를 보게 된다. 그래서 Supabase에 데이터를 한곳으로 모은다.

---

## 0단계 · 준비물 확인

- [x] Git 설치·이름/이메일 설정 (2.53.0)
- [x] GitHub CLI(`gh`) 설치·`wis-graph` 로그인 (2.86.0)
- [x] Node.js·npm 설치 (Node 24.22.3)
- [x] Wrangler(Cloudflare 배포 도구) 설치·Cloudflare 계정 로그인 (4.80.0)
- [x] Wrangler 최신 버전으로 올리기 (4.80.0 → 4.176.0, 5단계에서 진행)
- [x] Aside에서 GitHub·Cloudflare·Supabase·Search Console 로그인 확인
- [ ] **[사용자]** Aside에서 Microsoft Clarity 로그인 (10단계에서 필요. 그 전까지만 하면 된다)

## 1단계 · Supabase 프로젝트 준비

- [x] 프로젝트 정하기: 새 `moa-board` 프로젝트를 만든다 (기존 `moa5`와 섞이지 않게. 무료 플랜은 활성 프로젝트 2개까지)
- [x] 만드는 방법 정하기: **Supabase 플러그인(연결 도구, MCP)** 으로 Claude가 만든다
- [x] **[사용자]** Supabase 연결 도구 로그인 허락
  1. Claude 채팅 입력창에 `/mcp`를 입력하고 보낸다.
  2. 목록에서 `supabase`(상태: 로그인 필요)를 골라 로그인(Authenticate)을 누른다.
  3. 브라우저에 Supabase 허락 화면이 뜨면 조직이 `wis-graph's Org`인지 확인하고 「Authorize」를 누른다.
  4. Claude에게 "허락했어"라고 말한다.
- [x] 서울(`ap-northeast-2`) 지역에 `moa-board` 프로젝트 만들기 (무료) → 프로젝트 ID `dktizaispukwxziuszwi`, 상태 정상(ACTIVE_HEALTHY)
  - DB 비밀번호는 Supabase가 만든다. 이 앱 코드에는 DB 비밀번호가 쓰이지 않는다.
- [x] 프로젝트 URL과 공개 키(publishable key) 확인 → `public/config.js`에 넣음
  - URL: `https://dktizaispukwxziuszwi.supabase.co`
  - 키: `sb_publishable_...` 형식의 새 공개 키를 쓴다 (예전 `anon` 키보다 권장됨)
  - 공개 키는 브라우저에 들어가도 되는 키다. **`service_role`(secret) 키는 절대 코드에 넣지 않는다.**

## 2단계 · 테이블과 접근 규칙(RLS) 만들기

정한 규칙은 이렇다.

- 보드는 로그인한 사람이 만든다.
- 링크를 가진 사람은 누구나 보드를 보고 카드를 붙인다. 이때 로그인은 필요 없다.
- 카드는 보드 주인만 지운다.

- [x] `boards`, `cards` 테이블 만들기 (글자 수·색 제한 포함)
- [x] RLS 정책 7개 만들기 (보드 4개, 카드 3개)
- [x] `cards`를 실시간(realtime) 대상에 넣기
- [x] SQL을 `supabase/migrations/20261219061448_create_boards_cards.sql`로 저장 (Supabase에 적용된 버전과 같은 번호)
- [x] Supabase 보안 점검(advisor): 경고 0건
  - 성능 점검의 "안 쓰인 인덱스" 2건은 아직 데이터가 없어서 뜨는 안내라 무시해도 된다.
- [x] 규칙 동작 테스트 9개 통과. 테스트는 끝에서 전부 되돌려 데이터가 남지 않음
  - 통과: 주인 보드 만들기 · 비로그인 보드 읽기 · 비로그인 카드 붙이기 · 주인 카드 지우기
  - 막힘 확인: 비로그인 보드 만들기 · 없는 보드에 카드 붙이기 · 비로그인 카드 지우기 · 남이 카드 지우기 · 남이 보드 고치기

> 처음 계획보다 단단하게 바꾼 점
> - 카드는 **실제로 있는 보드에만** 붙일 수 있다.
> - 주인 확인을 `(select auth.uid())`로 써서 카드가 많아져도 빠르게 동작한다 (Supabase 권장 방식).

## 3단계 · 사진 저장소 만들기

사진은 `card-images/<보드id>/<파일이름>.jpg`에 둔다.

- [x] Storage에 `card-images` 버킷 만들기: 공개(Public), 1MB 제한, `image/jpeg`만 허용
- [x] 올리기 규칙: 누구나, **실제로 있는 보드의 폴더에만** 올릴 수 있다
- [x] 지우기 규칙: 그 보드의 주인만 지운다 (카드를 지울 때 사진도 같이 지운다)
- [x] 목록 보기 규칙: 보드 주인만 자기 보드 폴더를 본다
  - 지우기에 필요하다. 다른 사람은 사진 주소로 사진만 볼 수 있고 파일 목록은 훑어볼 수 없다.
- [x] SQL을 `supabase/migrations/`에 저장
  - `20261219063134_create_card_images_bucket.sql`
  - `20261219063146_card_images_owner_select.sql`
- [x] 보안 점검(advisor): 경고 0건
- [x] 규칙 테스트 6개 통과, 테스트 데이터는 남지 않음
  - 통과: 비로그인 사람이 있는 보드에 올리기 · 주인 자기 보드 목록 보기
  - 막힘 확인: 없는 보드 폴더에 올리기 · 폴더 없이 올리기 · 비로그인 목록 보기 · 남이 목록 보기
- [x] 실제 사진 올리기·지우기와 1MB·JPEG 제한 확인 (5단계에서 앱으로 확인함)
  - 이 두 가지는 SQL로는 시험할 수 없다.

## 4단계 · 코드를 Supabase + Workers용으로 바꾸기

- [x] 웹 파일(`*.html`, `app.js`, `style.css`)을 `public/` 폴더로 옮기기
  - 문서(`README.md`, `DEPLOY.md`)와 `supabase/`가 웹에 공개되지 않는다.
- [x] `wrangler.jsonc` 만들기: Worker 이름 `moa-board`, 올릴 폴더 `./public`
- [x] `.gitignore` 만들기: `.wrangler/`, `node_modules/`, `.env*` 등을 올리지 않는다
- [x] `public/config.js`: Supabase URL과 공개 키 (1단계에서 만듦)
- [x] 모든 HTML에 supabase-js와 `config.js` 스크립트 넣기
- [x] `app.js` 저장 함수를 Supabase로 바꾸기. 함수 이름은 그대로 두고 모두 `async`로 바꿈
  - 계정: `signUp`(인증 메일이 필요하면 안내) · `signIn` · `signOut` · `currentUser`
  - 보드: `listMyBoards` · `createBoard` · `getBoard`
  - 카드: `listCards` · `addCard`(사진은 저장소에 올림) · `deleteCard`(사진도 같이 지움)
  - 직접 만든 비밀번호 해시와 localStorage 저장 코드를 지움
- [x] 오류 메시지는 화면에 한국어로만, 영어 원문은 콘솔에만 남김 (`toKoreanAuthError`, `toKoreanDataError`)
- [x] `login.html` · `dashboard.html` · `board.html`에서 저장 함수를 부를 때 `await` 붙이기
- [x] `board.html`의 탭 동기화를 Supabase 실시간 구독으로 바꾸기
  - 보드 화면에 "실시간 연결됨 / 연결이 끊겼습니다" 표시를 추가했다.
- [x] "이 브라우저에만 저장됩니다" 안내와 README의 「알아 둘 한계」 고치기
- [x] 함께 고친 것
  - 카드 내용 입력칸을 1000자에서 500자로 줄였다. DB 제한과 맞춘 것이다.
  - 불러오는 동안 뼈대 화면을 보여 준다.
  - 불러오기에 실패하면 안내 문구를 띄운다.
- [x] 검사: 문법 검사 통과
- [x] 검사: 로컬 서버(`wrangler dev`)에서 모든 페이지가 열림
- [x] 검사: 콘솔 오류 없음
- [x] 검사: 없는 보드나 권한이 없는 동작은 RLS가 막고 한국어 메시지가 나옴
- [x] 검사: 실시간 연결 성공

> 알아 둘 점
> - Workers는 `board.html?id=...`을 `/board?id=...`처럼 `.html`을 뗀 주소로 바꿔 보여 준다. 정상 동작이다.
> - 카드 붙이는 사람 이름은 다음에 쓰기 편하도록 그 브라우저에만 기억한다. 데이터 저장이 아니라 입력 편의 기능이다.

## 5단계 · 내 컴퓨터에서 확인

- [x] Supabase 로그인 설정(URL Configuration)에 내 컴퓨터 주소 넣기 (8단계 일부를 앞당김)
  - Site URL: `http://localhost:8787`
  - Redirect URLs: `http://localhost:8787/**`
- [x] Wrangler 최신 버전으로 올리기 (4.80.0 → 4.176.0)
  - 옛 버전은 설정 파일의 날짜(2026-12-01)를 몰라서 실행되지 않았다.
- [x] `wrangler dev`로 로컬 실행 → `http://localhost:8787`
- [x] Aside에 가입 화면 열기
- [x] **[사용자]** 가입하고 메일 인증하기 (인증 완료 확인)
  1. Aside에 열린 「모아보드 · 회원가입」 화면에 **Supabase에 가입한 그 이메일**과 새 비밀번호(6자 이상)를 넣는다.
     - Supabase 무료 기본 메일은 조직 멤버 이메일로만 발송된다.
  2. 「가입하기」를 누른다. "가입 확인 메일을 보냈습니다"가 뜨면 성공이다.
  3. 메일함에서 Supabase 인증 메일(제목 예: "Confirm Your Signup")을 열고 링크를 누른다.
  4. 모아보드 대시보드가 뜨면 Claude에게 "가입했어"라고 말한다.
  - 비밀번호는 비밀번호 관리자에 저장해 둔다.
- [x] 보드 만들기 → 카드 붙이기(사진 포함)
  - 로그인 안 한 손님 창(Aside 별도 프로필)에서 글 카드와 사진 카드를 붙였다.
  - 사진은 1600×1200에서 800×600, 9KB로 줄어서 올라갔다.
- [x] 다른 창에서 같은 보드를 열어, 카드가 새로고침 없이 보이는지 확인
  - 주인 창과 손님 창 모두에서 확인했다.
- [x] 카드 지우기
  - 주인이 화면의 지우기 버튼으로 지웠다.
  - 손님 창에서도 새로고침 없이 사라졌다.
  - 사진 파일도 저장소에서 지워졌다.
  - 손님이 코드로 지우려 하면 "보드 주인만 지울 수 있습니다"로 막혔다.
- [x] 1MB·JPEG 제한 확인
  - 2MB 파일은 413, PNG는 415로 막혔다.
  - 앱에서도 "사진이 너무 큽니다" 안내가 나왔다.
  - 손님은 파일 목록을 0개만 본다.
- [x] Console 에러 확인: 보드(주인·손님), 대시보드 모두 0건
- [x] 테스트 보드 「테스트 보드 (Claude)」 삭제 (사용자님이 만든 `lhljb` 보드는 그대로 둠)

## 6단계 · GitHub에 올리기

- [x] 바뀐 파일을 커밋하기: 비밀 키 검사 결과 공개 키(`sb_publishable_`)만 있음 → 커밋 `b3c24b7`
- [x] `main` 브랜치에 push
- [x] GitHub 저장소 페이지에서 새 파일 구조(`public/`, `supabase/migrations/`, `wrangler.jsonc` 등)와 새 README가 보이는지 확인
- [x] 저장소 정리 방향 정하기: **지금 그대로 둔다.** 이 저장소를 완성본으로 쓴다
  - 이미 포크해 간 19개는 예전 출발점 그대로 남는다.
- [x] GitHub 소개 문구 바꾸기: "모아보드: 링크로 함께 쓰는 카드 보드 (HTML·CSS·JS + Supabase, Cloudflare Workers 배포)"

## 7단계 · Cloudflare Workers에 배포

- [x] Wrangler 최신 버전으로 올리기 (5단계에서 함)
- [x] 주소 정하기: **`moaboard.wisgraph.com`**
  - wisgraph.com에 이미 `moa5`가 있어서, 헷갈리지 않게 이름 전체를 쓴다.
  - 후보 `moa`, `board`, `moaboard`, `moa-board`, `cards`, `together`는 모두 비어 있었다.
- [x] `wrangler.jsonc`에 `routes`(custom_domain) 추가
- [x] `wrangler deploy`로 배포 → 버전 `8ece1768`, 파일 7개
  - Cloudflare가 `moaboard.wisgraph.com`의 DNS 기록과 HTTPS 인증서를 자동으로 만들었다.
  - 내 도메인을 쓰면 `workers.dev` 주소는 만들어지지 않는다.
- [x] 서버 쪽 확인: 첫 화면·로그인·대시보드·보드·`app.js`·`config.js` 모두 응답함
  - 문서(`README.md`, `DEPLOY.md`), `wrangler.jsonc`, `supabase/`는 404로, 공개되지 않는다.
- [x] Aside로 `https://moaboard.wisgraph.com`을 열어 확인
  - 첫 화면이 뜬다.
  - 로그인·가입 탭이 보인다.
  - 로그인하지 않으면 대시보드에서 로그인으로 보낸다.
  - 보드 화면에서 카드가 보이고 "실시간 연결됨"이 표시된다. 손님에게는 지우기 버튼이 없다.
  - 없는 보드는 안내 문구가 나온다.
  - 콘솔 에러는 0건이다.
  - 이 맥은 Tailscale DNS를 쓰는데, 배포 전에 조회한 "IPv4 없음" 답이 약 40분 남아 있어서 그동안 열리지 않았다.
  - 급할 때는 `sudo dscacheutil -flushcache; sudo killall -HUP mDNSResponder`로 DNS 기억을 지운다.
- [x] 내 컴퓨터 서버(`wrangler dev`) 끄기
- [ ] (선택) **[사용자]** GitHub push 때마다 자동 배포 연결: Cloudflare의 Worker → Settings → Builds → Connect에서 GitHub 앱 설치를 허락한다

## 8단계 · Supabase 로그인 설정

- [x] Authentication → URL Configuration에서 Site URL을 `https://moaboard.wisgraph.com`으로 바꾸기
  - 안 바꾸면 인증 메일 링크가 내 컴퓨터 주소로 간다.
- [x] Redirect URLs에 `https://moaboard.wisgraph.com/**` 추가
  - 로컬 개발용 `http://localhost:8787/**`도 남겨 둔다 (5단계에서 넣음).
- [x] 이메일 인증 방식: **켜 둔다** (Confirm email: 켜짐 확인)
  - 보드 주인만 가입하고, 카드 붙이는 사람은 가입하지 않는다. 그래서 기본 메일로도 충분하다.
  - 기본 메일은 Supabase 조직 멤버 이메일로만 발송된다. 다른 사람도 보드를 만들게 하려면 Custom SMTP를 연결해야 한다 (12단계 참고).

## 9단계 · 배포된 사이트 테스트

- [ ] 첫 화면 → 가입 → (인증 메일) → 대시보드까지 간다
- [ ] 보드를 만들고 「링크 복사」를 누르면 배포 주소로 복사된다
- [ ] **[사용자]** 휴대폰으로 보드 링크를 열고 카드(사진 포함)를 붙여 본다 → PC 화면에 새로고침 없이 나타나는지 함께 본다
- [ ] 보드 주인만 카드를 지울 수 있다
- [ ] 시크릿 창에서도 보드가 보인다

## 10단계 · 방문 분석 붙이기 (Microsoft Clarity, 선택)

- [ ] **[사용자]** Clarity 로그인 (0단계에서 못 했다면)
- [ ] Clarity에 새 프로젝트 `moa-board` 만들고 배포 주소 등록
- [ ] Clarity 추적 코드를 모든 HTML `<head>`에 넣기 → 커밋 → 다시 배포
- [ ] Clarity 대시보드에 방문 기록이 잡히는지 확인 (최대 2시간 걸림)

## 11단계 · 검색 등록 (Google Search Console, 선택)

- [ ] Search Console에 「URL 접두어」 속성으로 배포 주소 추가
- [ ] 소유권 확인용 HTML 태그를 `index.html`에 넣기 → 다시 배포 → 「확인」 누르기
- [ ] 첫 화면 URL 색인 요청

## 12단계 · 운영하며 챙길 것

- [ ] Supabase 무료 플랜은 1주일 동안 접속이 없으면 일시정지된다. 수업 직전에 한 번 열어 두기
- [ ] 무료 플랜은 백업 복원이 없다. 중요한 보드는 Table Editor에서 CSV로 내보내기
- [ ] 카드는 로그인 없이 붙일 수 있어서 링크가 퍼지면 스팸이 붙을 수 있다. 필요하면 "카드 받기 닫기" 기능 추가
- [ ] 레포에 공개 키만 있고 `service_role` 키·DB 비밀번호가 없는지 확인
- [ ] (필요할 때) 다른 사람도 가입해서 보드를 만들게 하려면 Supabase에 Custom SMTP(Resend 등) 연결

---

## 진행 기록

| 날짜 | 단계 | 한 일 |
|---|---|---|
| 2026-12-19 | 0 | 준비물 확인, 체크리스트를 수업 방식으로 다시 씀 |
| 2026-12-19 | 1 | Supabase 플러그인으로 `moa-board` 프로젝트 생성(서울), URL·공개 키를 `public/config.js`에 저장 |
| 2026-12-19 | 2 | 테이블·RLS·실시간 적용, 보안 점검 0건, 규칙 테스트 9/9 통과, 마이그레이션 파일 저장 |
| 2026-12-19 | 3 | `card-images` 공개 버킷(1MB·JPEG) + 올리기·지우기·목록 규칙, 보안 점검 0건, 규칙 테스트 6/6 통과 |
| 2026-12-19 | 4 | 웹 파일 `public/`로 이동, `wrangler.jsonc`·`.gitignore` 추가, 저장 코드 Supabase로 전환, 실시간 구독, README 갱신 |
| 2026-12-19 | 5 | 로그인 URL 설정, Wrangler 4.176.0, 가입·보드·카드·사진·실시간·지우기·용량 제한 모두 로컬에서 확인, 테스트 보드 삭제 |
| 2026-12-19 | 6 | 비밀 키 검사, 커밋 `b3c24b7`, `main`에 push, GitHub에서 확인 |
| 2026-12-19 | 7 | `moaboard.wisgraph.com`으로 Workers 배포, 서버 응답 확인(문서는 비공개 404). 이 맥은 DNS 캐시 때문에 브라우저 확인 대기 |
| 2026-12-19 | 8 | Supabase Site URL·Redirect URL을 `moaboard.wisgraph.com`으로, 이메일 인증 켜짐 확인 |
| 2026-12-19 | 7 | 이 맥 DNS 풀린 뒤 Aside로 배포 사이트 확인 완료(콘솔 에러 0), 로컬 서버 종료 |
