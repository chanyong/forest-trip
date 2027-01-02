# 숲가자(supgaja.com) 인수인계

최종 갱신: 2027-01-02
다음 Claude Code 세션은 이 파일을 먼저 읽고 사이트 관리를 이어 간다. 세부 기술 설명은 `README.md`에 있다.

---

## 1. 한눈에 보기

| 항목 | 값 |
|---|---|
| 서비스 | 숲가자: 전국 자연휴양림(숲나들e) 숙소·야영장 빈자리를 목록·지도·달력·월간 그리드로 보여 주는 비공식 참고용 정적 사이트 |
| 대표 주소 | https://supgaja.com (www.supgaja.com과 forest-trip-seven.vercel.app은 supgaja.com으로 301 영구 이동, `vercel.json` redirects) |
| 저장소 | github.com/chanyong/forest-trip (public), 브랜치 `main` |
| 로컬 폴더 | `~/Library/CloudStorage/Dropbox/20_Dev/forest-trip` (Dropbox로 Windows와 동기화, 읽기 전용으로 쓰기 권장). git 작업은 `~/dev/forest-trip` clone 에서 |
| 호스팅 | Vercel 팀 `chanyong2`, 프로젝트 `forest-trip` (prj_ZlE3qoEYbnhWzrmEg4rITede3IYn). `main`에 push하면 자동 배포 |
| 도메인 | supgaja.com. 2026-10-27 호스팅케이알(Megazone)에서 등록. 네임서버는 Vercel DNS(ns1/ns2.vercel-dns.com) |
| 수집 | GitHub Actions `crawl.yml`. 매시 7분에 깨어나 데이터가 150분 이상 묵었을 때만 수집하고, 결과 JSON을 커밋한다 |
| 분석 | GA4 계정 'Chanyong'(a63589372), 속성 「숲가자 (supgaja.com)」 561001282, 측정 ID G-7W5GR0VK33, 웹 스트림 16213862023 |
| 검색 | Google Search Console 도메인 속성 supgaja.com. DNS TXT로 인증했고 sitemap을 제출함 |
| 구글 계정 | cyjung@gmail.com (Aside 브라우저에 로그인돼 있음) |
| 이전 이름 | 숲빈자리. 2026-10-27에 숲가자로 변경. 숲자리는 supjari.com 캠핑장 서비스와 겹쳐 제외했다 |

## 2. 작업 원칙 (사용자 지시)

- 사용자와는 한국어로 대화한다.
- 수정하면 검증한 뒤 바로 커밋하고 push(=배포)한다. 사용자는 "수정한거 다 배포"를 기본으로 원한다.
- 외부 서비스 설정은 사용자 확인 후에만 만들거나 바꾼다. 해당하는 일: 도메인, DNS, Vercel 설정, GA, GSC, 결제.
- 비밀값은 출력하거나 커밋하지 않는다. `.env.local`에 Vercel OIDC 토큰이 있고 `.gitignore`로 제외돼 있다.
- 브라우저 작업(GA, GSC, 숲나들e 로그인 등)은 Aside(`aside exec "..."`)로 한다. `aside guide`로 사용법을 확인할 수 있다.
- 서버와 DB 없이 정적 JSON으로 운영하는 구조를 유지한다. 서버나 DB를 도입하려면 먼저 사용자에게 확인한다.
- 숲나들e 수집 부하는 보수적으로 유지한다(요청 간격 0.35초 이상, 동시 2건). 운영기관이 요청하면 즉시 중단한다.
- 커밋 메시지는 한국어로 쓰고, 끝에 `Co-Authored-By: Claude ... <noreply@anthropic.com>`를 붙인다.
- **배포할 때마다 이 handover.md를 같은 규칙대로 업데이트한다.** 사용자 지시 원문: "앞으로 배포할때마다 위 규칙 대로 handover.md 파일 업데이트 바람"
  - 상단 '최종 갱신' 날짜를 바꾼다.
  - '4. 지금까지 한 일'에 커밋과 내용을 추가한다.
  - '5. 앞으로 할 일'에서 끝난 항목은 지우고 새로 생긴 항목은 추가한다.
  - 구조, ID, 환경이 바뀌었으면 1·3·6장도 고친다.
  - handover.md 수정은 기능 변경과 같은 커밋에 넣거나 바로 뒤에 커밋한다.
  - 수집 봇의 `data:` 커밋은 대상이 아니다.

### Claude Code 권한 관련
- auto 모드 분류기가 `vercel domains add`, `vercel dns add`, `git checkout -- .`을 막은 적이 있다.
- 막히면 우회하지 말고, 사용자에게 `! <명령>`으로 직접 실행해 달라고 안내한다.

## 3. 구조

```
GitHub Actions (crawl.yml, 매시 확인 · 실제 하루 여러 번, 간격 4~8시간)
  └─ node collector/crawl.mjs ─ 숲나들e 비로그인 API ─▶ web/public/data/{status,changes,meta}.json 커밋 ─▶ Vercel 배포 (데이터만 바뀐 커밋은 web/scripts/vercel-ignore.mjs가 12시간 구간(KST 06·18시)당 첫 커밋만 빌드. 그 사이 새 자료는 앱이 /live/ 로 읽는다, #58)
Aside 브라우저 (월 1회, 수동, 숲나들e 로그인 필요)
  └─ collector/refresh-master.sh ─▶ data/master.json (휴양림 185곳 · 객실 7,464개, 좌표·주소)
로컬 (월 1회, 수동)
  ├─ node collector/naver-reviews.mjs ─▶ data/naver.json (네이버 방문자·블로그 리뷰, 별점) 179/185곳
  └─ node collector/prices.mjs        ─▶ data/prices.json (객실별 [비수기 평일, 비수기 주말, 성수기 평일, 성수기 주말]) 7,406/7,464실
```

- `crawl.mjs`는 `master`, `naver`, `prices` 파일을 읽어 `status.json`에 합친다. 합치는 값은 forest.naver, forest.booking(예약률), goods.pr(요금), forest.policy(예약 오픈 정책, 2026-10-30 추가)다.
- **빌드 때 정적 생성**(`web/scripts/build-static.mjs`, `npm run build` 마지막 단계): 수집 봇의 data 커밋마다 Vercel 이 다시 빌드하므로 "수집 때마다" 새로 만들어진다. 저장소에는 커밋하지 않는다(dist 에만 생성).
  - `/alerts-feed.json` 빈자리 이메일 알림 피드(아래 '빈자리 이메일 알림' 장)
  - `/forest/` 전체 목록, `/forest/<insttId>` 휴양림별 페이지(고유 데이터가 있는 곳만: 객실·사이트와 수집된 날짜 상태가 있는 휴양림. 판단은 `web/src/lib/forest-pages.mjs`(앱 화면의 "휴양림 페이지" 버튼도 같은 판단). 객실 데이터가 없는 곳은 페이지·sitemap 없이 링크가 앱 화면 `/?forest=<id>`로 간다. 2026-12-21 기준 184곳, 용봉산 1곳 제외. 빌드 로그에 건너뜀 수와 이름이 찍힌다, 이슈 #51)(날짜별 빈자리, 최근 새로 빈 자리, 예약 규칙(입·퇴실, 최대 숙박, 예약 오픈 안내), 객실 구성·정원별 요금표(`web/scripts/forest-rooms.mjs`, 모든 휴양림 페이지), 주말 예약률 순위 한 줄(`web/scripts/forest-rank.mjs`, `rank()` 재사용, 통계 페이지를 끄면 빠짐), 같은 지역 휴양림 링크, LodgingBusiness·BreadcrumbList JSON-LD)
  - `/vacancy/<지역>/`, `/vacancy/<지역>/this-weekend/`, `/vacancy/<지역>/next-weekend/` 지역·시기 랜딩 29개(지역 slug: all, gyeonggi, gangwon, chungbuk, chungnam, jeonbuk, jeonnam, gyeongbuk, gyeongnam, jeju). 소제목, 이동 경로(`BreadcrumbList`), 나열한 휴양림의 `ItemList` JSON-LD 포함(#51)
  - 수집값 정적 페이지(휴양림·목록·지역·시즌·허브·예약 일정·인사이트·순위·비교표)에는 '하루 두 번 다시 만듭니다' 한 줄이 한 번씩 들어간다. 문구는 `web/scripts/stats-pages.mjs` 의 `REBUILD` 한 곳(#61 결정 6)
  - `/season/<시즌>/`(가을·겨울·연말연시·봄·여름 큐레이션 랜딩, 이슈 #36)와 `/hub/capital/`·`/hub/kids/`·`/hub/camping/`(수도권 근교 비교·가족(4~6인) 숙소 비교(주소는 /hub/kids/ 유지)·야영장 유형별 허브). 코드는 `web/scripts/curation.mjs`, 시즌 틀은 그 안의 `SEASONS` 배열(체크인 범위 from~to, 노출 구간 show, 시설 kinds, 한계 문구 limit). 노출 구간 밖이거나 수집 범위에 체크인 날짜가 없으면 페이지·sitemap·내부 링크가 모두 빠진다(수집 시각 기준이라 빌드 때마다 자동). 새 시즌은 `SEASONS`에 한 줄 추가. 반려견 허브는 공식 확인 출처가 없어 만들지 않았다
  - `/sitemap.xml`(위 페이지 포함 약 220개 URL, `public/sitemap.xml`은 대체용), `faq.html` 의 FAQPage JSON-LD(질문·답 원문에서 생성)
  - `/llms.txt` AI 검색용 요약(무엇을·어디서·얼마나 자주 모으는지, 주요 페이지·데이터 JSON 링크, 상태 코드, 지역별 빈자리 휴양림 수). 본문은 `web/scripts/llms.mjs`, 검사는 `scripts/llms.test.mjs`
- 예약 오픈 안내(`web/src/lib/policy.mjs`, 웹·정적 생성 공용): 숲나들e 예약정책 값(WEEK=매주 rsrvtBgDt 요일(1=일), MON=매월 rsrvtBgDt 일, rsrvtBgnTm 시각, dytmCycleEstbsVal 주)으로 계산한 마지막 날이 숲나들e 가 알려 준 현재 마지막 예약일과 **맞을 때만** 규칙·다음 오픈을 보여 준다(10-29 전수 확인 185곳 중 184곳 일치, 청평(사립)만 불일치 → 마지막 날만 표시).
- `collector/stats.mjs`는 예약률 계산을 맡는다. 예약된 날은 대기·F, 예약 받는 날은 A+대기+F로 센다. 주말은 체크인 다음 날이 토·일·공휴일인 숙박이고, 표본이 10 미만이면 표시하지 않는다.
- 주간 스냅샷(`collector/weekly.mjs`, 이슈 #62): 수집이 끝났을 때 이번 주(KST 월요일 시작 ISO 주) 파일 `data/weekly/YYYY-Www.json` 이 없으면 한 번 만들고, 덮거나 지우지 않는다(`LIMIT_FORESTS` 시험 실행은 건너뜀). 꼴은 모듈 주석. 순위 계산은 `web/src/lib/rank.mjs`(순수 함수, 정적 생성·수집기 공용, 예약률 표본 기준 100칸). `changes.json` 이 2,000건에서 잘려 '새로 빈 자리'는 72시간보다 짧을 수 있다(`changes.since`).
- 통계 페이지(이슈 #61, 빌드 때 정적 생성): 주간 리포트 `/weekly/`(목록)·`/weekly/<YYYY-Www>/`(스냅샷 파일마다, 지난 주도 계속 생성). 본문은 `web/scripts/weekly-report.mjs`(순수 함수), `/rank/`·`/stats/` 와 같이 쓰는 켜기·끄기·스냅샷 읽기·순위 표·안내문은 `web/scripts/stats-pages.mjs`. `data/weekly` 가 비어 있으면 페이지·sitemap·llms 줄·내부 링크(`/insights/`, `/vacancy/all/this-weekend/`)를 만들지 않는다.
  - 조회 화면 `/stats/`(#65): 휴양림 전체 한 표. 스냅샷 파일이 아니라 **빌드 때의 최신 수집값**(`buildWeekly(status, changes)`, `naverAt` 은 `data/naver.json` 의 가장 늦은 `at`)으로 만들고, '지난주 대비' 열만 `data/weekly` 의 연속한 두 주가 있을 때 생긴다. 본문 `web/scripts/stats-table.mjs`, 정렬·거르기 `web/public/stats.js`(순수 함수를 export 해 빌드·테스트가 같은 코드를 쓴다, 상태는 주소 쿼리 sort·dir·region·type·kind·q). 내부 링크는 `/insights/`·`/forest/`. `enabled: false` 면 함께 빠지고 `naverRating: false` 면 별점·리뷰 수 열이 빠진다. 검사 `scripts/stats-table.test.mjs`.
  - 켜기·끄기: `web/src/lib/stats-pages.json`. `enabled: false` 면 통계 페이지 전체(페이지·sitemap·llms.txt·내부 링크)가 빠지고, `naverRating: false` 면 네이버 별점 구역·열만 빠진다(이용 조건 미확인, #61 대표 결정 D-20261224-26). 별점이 없는 옛 스냅샷은 별점 구역이 자동으로 빠진다. 검사 `scripts/weekly-report.test.mjs`(임시 폴더 빌드는 `SUPGAJA_DIST`·`SUPGAJA_WEEKLY_DIR`·`SUPGAJA_STATS_FILE` 환경변수 사용).
  - 상시 순위 `/rank/`(이슈 #64, `web/scripts/rank-pages.mjs`): 목록·전국(주말·평일 예약률, 주말 1박 요금)·지역별·네이버 별점(전국만). 주간 스냅샷 파일이 아니라 빌드 때 읽은 수집값을 `buildWeekly` 에 넣어 `rank()` 로 계산한다(별점 기준일은 `data/naver.json` 의 가장 늦은 날짜). 지역 페이지는 기준을 채운 숙소가 주제별 5곳 이상일 때만(2026-12-24 자료는 제주 4곳이라 없음, 모두 29쪽. 제주에 1곳이 늘면 32쪽이 된다). 내부 링크는 `/vacancy/<지역>/`·`/insights/`. 위 켜기·끄기를 그대로 따른다. 검사 `scripts/rank-pages.test.mjs`.
  - 화면 구성(#83): 세 화면은 같은 메뉴(`statsMenu`)와 넓은 틀(`STATS_CSS`, `body.wide`, 최대 1760px)을 쓰고 `build-static.mjs` 의 `statsHtml` 에서 붙인다. 주간 리포트 순서는 요점 → 갈 수 있는 곳 → 오른 곳·내린 곳 → 순위. 표는 앞 5곳(순위 화면은 10곳)만 펼치고 나머지는 `<details>`(HTML 에는 모두 있음). 비율 막대는 `bar()`, 요점의 가운데 값·전주 대비는 `weekly-report.mjs` 의 `medianChange`. 비교표 고르기 단추는 `public/stats.js` 의 `PRESETS`(주소 `only=open,down`: 거르기 둘은 함께, 순서 단추 요금·별점은 하나만).
- `collector/backfill-stats.mjs`는 집계 방식이나 요금을 바꿨을 때 기존 status.json을 다시 계산하는 1회용 스크립트다.
- `web/src/lib/holidays.json`은 공휴일 목록이다. 웹과 수집기가 같이 쓰며 연 1회 갱신한다.
- 상태 코드(날짜당 1글자): `A` 가능 · `1~9` 대기 · `F` 완료 · `C` 휴무 · `R` 공사 · `P` 추첨/우선예약 · `.` 정보 없음
  - 상태값 해석은 `collector/encode.mjs`(#86). `WEEKEND_DRLTS`=P, `NOTOPEN`=`.`, 모르는 값=`.`(`meta.json` 의 `unknownCodes` 에 남으니 확인해 규칙을 더한다). '새로 열린 자리'는 P·`.` 에서 열린 것을 세지 않는다.
  - 2026-10-28~12-30 저장분은 그 칸들이 F 로 남아 있다. `node collector/recount.mjs` 가 국립 추첨 칸만 `data/recount/history.json` 에 다시 계산하고(원본은 안 고침), 틀린 칸이 섞인 주(`web/src/lib/miscounted-weeks.json`)는 주간 리포트·비교표에 안내를 붙인다.

### 웹 (`web/`, Vite + React + TS)

| 파일 | 내용 |
|---|---|
| `App.tsx` | 첫 화면 배치(이슈 #90): 내 휴양림·설치 안내 → 이번 주말 한 줄 → 찾는 칸 → 빠른 조건 → 새로 열린 자리 → 탭 줄(곳 수·정렬(목록만)·빈자리 알림) → 목록 → 출처·기준 한 줄. 머리글 메뉴(`SiteMenu`: 예약 일정·순위·비교표·도움말, 960px 이하는 '메뉴' 하나, Esc·바깥 누르기·초점 이탈로 닫힘), 탭(목록/지도/달력/월간 그리드, 방향키 이동), 상세 팝업(history.pushState로 뒤로가기 지원), 빈 결과 화면, 개인정보 안내 하단 문구 |
| `lib/data.ts` | 필터(URL 쿼리와 동기화), 검색·정렬(date/count/review/popular/price/name/dist), 예약률, 요금(`weekendPriceOf`, `pricesOf`, `byPrice`), 결과가 적을 때의 대안 계산(`alternatives`, `NEIGHBOR_SIDOS`), 객실 조건이 있을 때의 요금(`matchedPrices`). 테스트 `scripts/alternatives.test.mjs` |
| `components/FilterBar.tsx`, `Dropdown.tsx` | 찾는 칸. 지역·체크인·인원·검색만 펼치고 나머지는 '조건 더보기' 안(640px 이하는 인원·검색도 '인원·시설·검색 더보기' 안). 접힌 조건이 켜져 있으면 단추에 수(`hiddenOnCount`), '초기화'는 조건이 켜졌을 때만(`anyConditionOn`). 펼친 상태는 1023px 이하에서 위에 고정하지 않는다. 다중 선택 드롭다운과 기본 select 사용 |
| `components/TableView.tsx` | 목록. 열은 휴양림·가장 가까운 날짜·가능 건수·주말 요금·예약률·체크인 날짜. 30곳씩 '더 보기' |
| `components/MapView.tsx` | MapLibre(OpenFreeMap). 마커, 지도 영역 안 목록(빈자리/리뷰/요금 순 정렬), 팝업 |
| `components/CalendarView.tsx`, `GridView.tsx` | 달력 히트맵과 날짜별 카드. 월간 그리드(가상 스크롤, CSV 내보내기) |
| `components/ForestDrawer.tsx` | 휴양림 상세 팝업. 리뷰, 시설별 예약률·요금, 객실별 날짜 그리드, 숲나들e 예약 링크. 예약 버튼 주소는 `lib/reserve.mjs`(휴양림 `url` 이 foresttrip.go.kr 일 때만 https 로, 아니면 공통 주소, 정적 휴양림 페이지와 공용) |
| `components/RoomGrid.tsx`, `lib/cell.mjs`, `lib/feedback.ts` | 객실 × 날짜 표(칸은 버튼, 표마다 Tab 정지점 1개, 방향키 이동, Enter/Space 열기, Esc 닫기)와 칸 안내 패널(예: 요금·복사·예약 / 완·대: 빈자리 알림 / 그 밖: 설명), 범례, '이 정보가 실제와 다른가요?'(팝업을 닫고 공통 의견 블록을 엶) |
| `components/Summary.tsx` | `WeekendHead`('이번 주말 N곳에 빈자리가 있어요'와 비공식 안내)와 `Summary`('최근 새로 열린 자리' 카드) |
| `lib/quick.mjs` | 첫 화면 빠른 조건 칩(이번 주말·다음 주말·수도권·4인 이상)과 '이번 주말' 날짜 범위(필터 '기간'과 같은 함수), 접힌 조건 수, 통계 페이지 링크(`stats-pages.json` 이 꺼지면 빈 목록). 칩은 필터 값을 그대로 읽고 쓴다. 칩·대안 칩은 방문 기록을 남기고 결과 위치로 스크롤(`App.tsx` `applyQuick`·`showResults`), 필터 막대 조작 중에는 움직이지 않는다 |
| `components/Price.tsx`, `Rate.tsx`, `Reviews.tsx` | 요금 표시(숙소 6.9만 · 야영 3만), 예약률 막대, 네이버 리뷰 배지 |
| `index.html` | 메타·OG·JSON-LD, status.json 조기 요청(`window.__statusReq`), 글꼴 비동기 로드, GA4(supgaja.com 호스트에서만 동작) |
| `public/track.js`, `lib/track.mjs` | GA4 전환 이벤트(이슈 #11). track.js는 GA를 쓰는 모든 페이지(index·faq·privacy·terms·정적 생성 페이지)에서 불러와 `affiliate_click`(`data-ga-item`을 단 숲나들e 링크만. partner=foresttrip, item=`data-ga-item` 값: 상세 팝업·정적 휴양림 페이지의 예약 버튼은 휴양림 이름, 앱 안내문·바닥글의 숲나들e 링크는 `site`, 빈 값도 `site`), `outbound_click`(그 밖 외부 링크. 휴양림 홈페이지도 여기. link_url은 쿼리 없이), `feedback_open`(공통 의견 버튼), `alert_signup`(alerts.js가 보내는 `alert_subscribe`를 받아 method=email·site와 함께 보냄)을 보낸다. 링크 이벤트는 가운데 버튼으로 새 탭에 연 경우(`auxclick`)도 센다. 검색 `search`(search_term은 이메일·전화번호를 지우고 40자까지, results)는 앱이 입력이 1.5초 멈춘 뒤 보낸다. 주소(`?q=`)로 들어온 처음 검색어는 사용자가 바꾸기 전까지 보내지 않고(`searchStep`), 같은 검색어를 연달아 보내지 않는다(`trackSearch`). 주소의 검색어 `q`는 GA로 보내지 않는다: `index.html`이 GA config 앞에서 q 뺀 page_location을 `gtag('set')`하고(config 매개변수로 넣으면 이후 hit에 첫 주소가 고정되므로 쓰지 않음), referrer meta(`strict-origin`)로 사이트 안 이동 때 다음 페이지 page_referrer에 q가 넘어가지 않게 하고, track.js가 불러올 때와 `pushState`·`replaceState`·`popstate` 때마다 q 뺀 주소로 `gtag('set', {page_location})`, 래퍼가 event에 page_location이 없고 주소에 q가 있으면 q 뺀 주소를 넣는다(다른 매개변수·해시는 글자 그대로). 검사 `scripts/track.test.mjs` |
| `public/` | 404.html, og-image.png(1200×630, 숲가자 supgaja.com), 아이콘, manifest, robots.txt, sitemap.xml |
| `vercel.json` | 보안 헤더, 캐시, www·vercel.app → supgaja.com 301, `/faq`→`/faq.html` 301, `/privacy`·`/terms`·`/forest/:id`·`/vacancy/...` rewrites |
| `public/privacy.html`, `terms.html` | 개인정보처리방침(GA4·빈자리 알림 이메일·의견함·브라우저 저장)·이용약관. 주소는 `/privacy`, `/terms` |
| `lib/alerts.ts`, `lib/favs.ts` | 알림 버튼(조건 → filters 변환, alerts.js 지연 로드), 내 휴양림(localStorage `favForests`) |

### QC (`qa/`)
- `cd qa && npm run qc`로 배포 사이트를 점검한다. 3개 엔진 × 14개 화면 크기에서 접근성(axe), 터치 영역, 키보드, 뒤로가기, SEO, 링크를 본다.
- 링크 검사는 숲나들e 로 요청을 보내지 않는다(형식만 확인). 페이지가 스스로 보내는 숲나들e 요청은 막고 끝에 건수를 출력한다(#75). 판정 코드 `qa/links.mjs`, 검사 `web/scripts/qc-links.test.mjs`.
- 결과와 캡처는 `qa/out/`에 저장된다. 대상 URL은 `qa/package.json`에 있고, 지금은 https://supgaja.com 이다.
- 2026-10-27 기준 결과
  - QC: 문제 0건
  - Lighthouse 데스크톱: 성능 99, CLS 0.001
  - Lighthouse 모바일: 성능 83, 접근성·권장사항·SEO 100

## 4. 지금까지 한 일 (시간순)

| 날짜 | 커밋 | 내용 |
|---|---|---|
| 10-26 | 3d1960b | 최초 구축: 수집기, 4개 보기, 필터 |
| 10-26 | 460d414 | maplibre-gl 6.16 업데이트(XSS 취약점) |
| 10-27 | 5f65805 | 추첨·우선예약(P) 상태 분리 |
| 10-27 | 2f00d41 | 필터 드롭다운화, 네이버 리뷰 수, 달력 목록 정리, 모바일 접근성 |
| 10-27 | ae7f3d7 | 주말·평일 예약률 집계, 필터, 정렬 |
| 10-27 | 18dc5e1 · 49e67ee · 6e0d2cf · 53b769b · d6826c9 | 오픈 전 QC(접근성, 모바일, SEO, 보안 헤더, 성능/CLS)와 QC 스크립트 |
| 10-27 | ac38e97 | 예약 실행 누락에 대비한 매시간 확인 + 신선도 가드 |
| 10-27 | 6b6fa3d | 공휴일 보강(노동절·제헌절, 2027 대체공휴일) |
| 10-27 | b9cd3b4 | 보기 탭 아이콘·색 |
| 10-27 | be236b4 | 객실 요금 수집, 주말 평균 요금(그리드·상세) |
| 10-27 | 1905842 · c235edf | 숲가자로 이름 변경, supgaja.com 연결, 301 리디렉션 |
| 10-27 | 5782631 | GA4 태그, 개인정보 안내에 방문 통계 고지 |
| 10-27 | (외부 작업) | GA4 속성 생성, GSC 도메인 인증, sitemap 제출, 홈 색인 요청(Aside로 진행) |
| 10-28 | ba98264 | 목록·지도에 주말 평균 요금, '주말 요금 낮은 순' 정렬 |
| 10-28 | a4738fc | '최근 새로 열린 자리' 카드의 카드별 확인 시각 줄 삭제 |
| 10-28 | e11ded3 | handover.md 작성 |
| 10-28 | (이번 커밋) | 배포할 때마다 handover.md를 갱신하는 규칙 추가 |
| 10-28 | (이번 커밋) | 자주 묻는 질문 `web/public/faq.html`(정적, 6개 분류 24문항, 문의는 GitHub Issues), 머리글 `?` 아이콘(`.faq-link`)·바닥글 링크·sitemap 추가 |
| 10-28 | (이번 커밋) | FAQ 버튼을 초록 '자주 묻는 질문' 글자 버튼으로(모바일 'FAQ'), FAQ 목록 테두리·그림자·펼친 질문 강조 |

| 10-30 | 7dbdeea | 빈자리 이메일 알림 피드 `/alerts-feed.json`·알림 버튼(공통 모듈 계약 v1), 새로 빈 자리 NEW 표시·'최근 24시간 새로 빈 순' 정렬, 내 휴양림(즐겨찾기), 휴양림별·지역/시기 정적 SEO 페이지와 sitemap, 예약 오픈 안내(수집기에 policy 추가), www 301·/faq 연결, 개인정보처리방침·이용약관, 갱신·출처 배지, 운영자의 다른 서비스 링크, Organization·FAQPage JSON-LD |
| 10-30 | (배포 확인) | 운영 확인: `/alerts-feed.json` 200(6,362건), `/forest/0101`·`/vacancy/...`·`/privacy`·`/terms` 200, www·vercel.app → 301, `/faq` → `/faq.html` 301, sitemap 222개 URL. QC quick 신규 문제 없음(다크 모드 탭 color-contrast 8건은 기존부터 있던 것). 예약 오픈 안내는 다음 수집(policy 포함) 뒤부터 보인다 |
| 10-30 | (이번 커밋) | 네이버 서치어드바이저 등록: `web/index.html` head 에 `naver-site-verification` 메타 태그(지우면 소유 확인 풀림), 소유 확인 후 sitemap 제출 |
| 10-31 | 95eb95a · (이번 커밋) | 하단 '운영자의 다른 서비스'를 11개 사이트 공통 카드 띠(.netband, 2/3/5열)로 교체(이슈 #2, 공통 사양 ddalkkak-rank#12). 데이터는 `web/src/lib/network.json` 한 곳, 링크는 `network.mjs`의 `networkLinks()`(현재 사이트 제외, URL API로 utm 두 개 부착)를 웹·정적 생성이 같이 쓴다. `public/faq·privacy·terms.html`은 손으로 맞추고 `cd web && npm test`가 일치를 검사한다. 브랜치 `design/network-footer`, 배포 전 |
| 11-03 | PR #7 | 문의 이메일을 `1bangkr`(당시 주소; 11-10 supgaja 전용 주소로 재교체)로 통일(이슈 #6, 대표 결정 2026-11-02): 처리방침·약관 mailto, JSON-LD email(`index.html`, `build-static.mjs`). `scripts/contact-email.test.mjs`가 화면에 나가는 파일의 이메일이 이 주소뿐인지 검사한다. 1장 '구글 계정'(cyjung@gmail.com)은 로그인 계정이라 그대로 |
| 11-10 | (이번 PR) | 문의 이메일을 숲가자 전용 `supgaja@gmail.com`으로 교체(이슈 #20, 대표 입력 11-10): 처리방침·약관 mailto, JSON-LD email, 관련 테스트. 옛 주소 0건을 `contact-email.test.mjs`가 검사. 사업자 정보는 그대로 |
| 11-03 | (이번 PR) | `/llms.txt` 추가(이슈 #1, SITE_RULES 1-7): 빌드 마지막 단계(`build-static.mjs` 8절)가 수집 데이터로 매번 새로 만든다. 마지막 갱신 시각·수집 범위·예약가능 건수·지역별 이번/다음 주말 빈자리 휴양림 수를 담는다 |
| 11-03 | (이번 PR) | 하단 '운영자의 다른 서비스' 순서를 SITE_RULES 1-4 표준으로(이슈 #9, ops-hq#3, 기준표 ddalkkak-rank#12 11-03 댓글): 딸깍랭크 · 에어모아 · 내여행 찾아줌 · 이때다 · (숲가자) · ETFX · 카드매치 · 내 압구정 · 입시on · 자동차보험 환급 비교 · FPL Live. `network.json`과 `public/faq·privacy·terms.html` 순서만 바꿈(주소·설명·UTM 그대로) |
| 11-03 | (이번 PR) | GA4 전환 이벤트(이슈 #11, 수익화 보고서 v2): `affiliate_click`·`alert_signup`·`search`·`outbound_click`·`feedback_open`. 기존 gtag만 쓰고 새 추적 도구는 없음. 처리방침 방문 통계 항목에 이용 기록 추가, 시행일 2026-11-03. affiliate_click 은 `data-ga-item` 을 단 예약 링크만(휴양림 홈페이지는 모두 foresttrip.go.kr 이지만 outbound_click). faq.html GA 에도 supgaja.com 호스트 조건을 넣음. 관제 창 몫(GA4 관리 화면): 핵심 이벤트는 `alert_signup` 만 지정하고 alerts.js 가 함께 보내는 `alert_subscribe` 는 지정하지 않는다(두 배로 셈), 맞춤 측정기준 partner·item·method·site 와 맞춤 측정항목 results 등록(소급 안 됨), 향상된 측정의 '사이트 내 검색'(q 매개변수)·'이탈 클릭'이 이 이벤트와 겹치거나 정리 안 된 검색어를 보내는지 확인 |
| 11-03 | (이번 PR) | GA로 보내는 page_location에서 주소의 검색어 `q`만 뺌(이슈 #11 대표 결정 A, 처리방침 '검색어는 이메일·전화번호를 지우고 보냄'과 맞춤). 주소창의 `?q=`(공유 링크)는 그대로. index.html의 config 앞 set·referrer meta(strict-origin) + track.js set·history 감싸기·event 래퍼. GA가 스스로 보내는 기록 기반 page_view·사이트 내 검색은 코드로 막을 수 없어 관제 창이 GA4 '데이터 수정(Redact data)'에 쿼리 매개변수 q를 넣고 사이트 내 검색에서 q를 뺀다. 정적 페이지(faq·privacy·terms·build-static)는 q를 쓰지 않아 track.js의 set만으로 둠. 향상된 측정의 기록 기반 page_view가 set 값을 따르는지는 배포 뒤 GA4 DebugView로 확인 |

| 11-06 | (이번 PR) | 휴양림 빈자리 추이(이슈 #15): 수집 회차마다 `collector/history.mjs`가 휴양림별 [숙소 가능 건수, 야영장 가능 건수, 숙소 예약률%, 야영장 예약률%]를 `data/history/YYYYMMDD.json`(KST 하루 1파일, 같은 날은 마지막 회차가 덮어씀, 90일 보관)에 쌓고, `crawl.yml`이 이 폴더를 함께 커밋한다. 상세 페이지(`/forest/<id>`)는 `web/scripts/trend.mjs`가 최근 4주 선 그래프(SVG)를 그린다(수집 이틀 미만이면 '쌓는 중' 안내). 수집 주기·대상은 그대로. 추이 기록이 실패해도 수집은 계속한다 |
| 11-10 | (이번 PR) | 휴양림 상세 '시설 안내' 구역(이슈 #22): `web/scripts/forest-detail.mjs`가 수집 데이터(객실 구성·인원·면적·요금 범위·최대 연박·편의 표시)로 고유 문단·유형 표·이용 확인 사항을 만들고, 상위 30곳(`web/src/lib/top-forests.json`, 네이버 리뷰 건수순 선정, 표본 20곳 표시)에만 붙인다. 문단 유사도 점검 `web/scripts/similarity.mjs`(기준 0.5, 표본 최대 0.31). 표본 사실 검수·대표 검수 전 나머지 휴양림 공개 금지 |
| 11-10 | (이번 PR) | 소개 페이지 `/about`(public/about.html), 홈 초기 HTML에 서비스 설명·지역별 휴양림 링크·사업자 푸터(build-static가 dist/index.html의 HOME_STATIC 자리에 채움), JSON-LD Organization을 푸터 사업자 정보와 통일(이슈 #20) |
| 11-15 | (이번 PR) | 계절 큐레이션 랜딩 + 지역·테마 허브(이슈 #36, 네이버 광고 재심사 대비 자체 콘텐츠 2차): `/season/{autumn,winter,year-end}/`(봄·여름 틀은 시기 전 자동 노출), `/hub/capital/`(경기·서울·인천 25곳 비교표)·`/hub/kids/`(정원 4~6인 숙소 객실 기준 30곳)·`/hub/camping/`(야영장 유형 7묶음). 모든 문장·표는 수집 데이터로 계산(요금 4값은 객실 중 최저), 출처·확인일 표기, '공식' 표현·광고·네이버 별점·이미지 없음. 휴양림 상세·목록·지역 랜딩·홈에서 내부 링크, sitemap·llms.txt·CollectionPage JSON-LD 반영, FAQ 2문항 추가(상한 30→32). 테스트 `scripts/curation.test.mjs` |
| 11-15 | (이번 PR) | 재검토 반영(이슈 #40, 대표 결정 11-15): 사이트 공통 '약 3시간마다 갱신' 문구를 '하루 여러 번 갱신'으로 정정(홈·about·FAQ·약관·meta·llms.txt·시즌/허브·README, 수집 주기는 그대로, 실제 간격 3.9~8.4시간). 아이 허브를 '가족(4~6인) 숙소 비교'로 개명(주소 /hub/kids/ 유지, 편의 열·온수 문장 삭제). 겨울 랜딩의 시설 안내 문장 삭제(상위 30곳만 있음), 야영장 허브 묶음 정리(캐라반·카라반 구분, 바비큐장·오두막 별도, 0건 guard), JSON-LD numberOfItems 일치, 가을 랜딩은 노출 종료(11-20) 뒤 60일간 종료 안내 페이지(noindex)를 남겨 404 방지(`curation.mjs`의 `expired`, `recentlyEnded`). about 알림 섹션의 '하루' 금지 테스트는 알림 섹션 안으로 한정 |
| 11-16 | (이번 PR) | 예약 오픈·추첨 일정 허브 `/reservation/`(이슈 #38, 관제 창 사실 검수 A안): 이번 달·다음 달 달력(국립 주말추첨 4일 신청 시작·9일 마감·10일 발표·15일 선착순, 공립·사립 월별 오픈일), 국립·공립·사립 구분표, 공립·사립 규칙별 묶음(`policy.mjs` 계산 재사용, 맞지 않는 곳은 확인 필요), 성수기 추첨 경쟁률 기록 2024~2026(경쟁률만 비교, 2024·2025 산림청 보도자료 기준, 2026 언론 보도 기준). 국립 평일 선착순은 11-16 대표 결정으로 수집 데이터 기준 단정 표기(`weekdayRule()`이 `policy.mjs` 계산값에서 문구 생성, 갈리면 최다 규칙+예외 수, 계산 불가면 확인 필요). 코드 `web/scripts/reservation.mjs`(경쟁률 기록·12월분 공지 사례는 그 안의 상수, 사례는 `validThrough` 뒤 자동으로 빠짐), 테스트 `reservation.test.mjs`. 푸터·sitemap·llms.txt·vercel rewrite 연결 |
| 11-26 | (이번 PR) | Build CPU 절감(이슈 #46): vercel.json `ignoreCommand`로 `web/scripts/vercel-ignore.mjs`를 돌려, 바뀐 파일이 전부 `web/public/data/`·`data/history/`이고 마지막 성공 배포(`VERCEL_GIT_PREVIOUS_SHA`)와 같은 12시간 구간(KST 06·18시 경계)이면 건너뜀. 코드가 섞이거나 main이 아니거나 git 확인 실패면 항상 빌드. 11/3~11/25 실측 커밋 시각 시뮬레이션: 데이터 배포 3.4→2.05회/일, 평균 데이터 나이 3.9→6.6시간, 최대 15.7→18.9시간. 수집 지연 경고 `STALE_MIN` 360→840분(경고 시간 비중 21%→5%). 수집 cron·문구는 그대로. 배포 로그의 `[ignore]` 줄로 동작 확인 |
| 12-22 | (이번 PR) | 이슈 #54: `curation.test.mjs` 날짜 의존 실패 수정(수집 데이터의 시작일만 기준일로 옮겨 검사, 경계일 18개 + 수집일 실제 데이터). 12월 하순에 겨울·연말연시 안내 문단 유사도가 0.51(기준 0.5)이던 제품 문제는 연말연시 문단 틀을 따로 두고 12/24·12/31 밤 자리 수를 더해 해소. 보기 탭 색 전환은 hover 때만(다크 전환 순간 대비 1.9 → qc Major 0), 터치 기기 `.faq-link` 44px |
| 12-22 | (이번 PR) | 이슈 #58 ㉠ 수집·새 자료: 첫 연결이 시간 초과·5xx 면 15·60·180초 뒤 다시 시도(최대 4번, `collector/session.mjs`, 403·429·구조 변경은 바로 실패). 앱은 배포 데이터를 먼저 보여 준 뒤 `/live/{meta,status,changes}.json`(vercel.json rewrite → 저장소 main 의 최신 파일)이 더 새 것이면 바꿔 끼운다(`web/src/lib/live.mjs`). 배포 횟수(#46)와 수집 주기는 그대로. 정적 페이지와 알림 피드는 여전히 배포 시각 기준 |
| 12-22 | (이번 PR) | 이슈 #58 ㉡ 화면: 오늘(KST)보다 앞선 날짜를 앱·정적 생성에서 뺌(`web/src/lib/past.mjs`, 정적 페이지는 `data-d` 줄을 화면에서도 숨김), 목록의 휴양림 이름 → `/forest/<id>`(팝업은 '빠른 보기' 버튼), 사이트맵에서 `?view=` 3개 제외, 머리글(640px 이하는 '마지막 갱신' 아래)·바닥글에 '예약 달력'(/reservation/). qc.mjs 의 팝업 열기 대상을 `.ftable .preview` 로 변경 |
| 12-24 | (#62) | 주간 스냅샷 `data/weekly` 와 순위 계산 모듈 `rank.mjs`. 화면 변화 없음, 첫 파일은 병합 뒤 첫 수집 때 생긴다 |
| 12-24 | #63 | 주간 리포트 `/weekly/` 추가(주말·평일 예약률, 지역별, 요금, 새로 빈 자리, 전주 대비, 야영장, 네이버 별점). 통계 페이지 공용 모듈과 켜기·끄기 |
| 12-24 | #70 | 이슈 #69(컨설팅 4·5·7 일부): 결과가 3곳 미만이면 표 위(빈 화면은 안내 상자 안)에 조건 하나를 바꿨을 때의 휴양림 수 칩(시설·다음 주말·이웃 지역·대기 포함·인원, 늘지 않으면 숨김)과 '이 조건 알림 받기'. 칩은 방문 기록을 남겨 뒤로 가기로 되돌아감. 객실 조건(시설·인원·편의)이 있으면 요금은 조건·날짜에 맞는 객실의 주말 최저가와 정원('45만원부터(10인실)', 정원이 요청의 2배 이상이면 '큰 객실'). 인원 범위(2~3·4~6·7인 이상, 주소 `pmax` 추가, 옛 `people=N` 호환). 알림 조건은 그대로라 범위의 상한은 알림에 반영하지 않는다 |
| 12-24 | #64 | 상시 순위 `/rank/` 추가(전국·지역별 주말·평일 예약률과 주말 요금, 네이버 별점). `/vacancy/<지역>/`·`/insights/` 에 순위 링크 |
| 12-24 | #72 | 이슈 #67 빠른 보기: 예약 버튼을 휴양림별 숲나들e 주소로(정적 휴양림 페이지도), 객실 날짜 칸 누르기·안내 패널·복사·범례·키보드 조작, 모바일에서 객실 표를 지도보다 위·누르는 영역 40px 이상·버튼 44px. 알림 종류·추적 이벤트·수집은 그대로. 숲나들e 로그인 화면은 확인하지 못해 메뉴 이름·누를 순서는 안내에 쓰지 않음 |
| 12-24 | #65 | 통계 조회 화면 `/stats/`(휴양림 전체 비교표: 정렬·지역/운영/이름 거르기·숙소/야영장, 주소에 상태 저장) |
| 12-24 | #76 | 이슈 #68 첫 화면: '이번 주말' 칸 누르기, 빠른 조건 칩, 조건 변경 뒤 결과로 이동(뒤로 가기로 복귀), 홈(앱·정적 본문)의 `/rank/`·`/stats/` 링크, 마지막 갱신 줄 강조와 좁은 화면 머리글 수집 시각 알약 잘림 수정 |
| 12-24 | #78 | 이슈 #75: QC 링크 검사가 숲나들e(foresttrip.go.kr 과 하위 도메인)로 요청을 보내지 않고 주소 형식만 확인(`qa/links.mjs`, 다른 링크의 리다이렉트가 숲나들e 로 가도 거기서 멈춤). 빠른 보기의 '휴양림 홈페이지' 버튼은 예약 버튼과 같은 곳이면 숨김(`homepageUrl()`, 현재 자료 185곳 모두 해당). QC 의 상세 팝업 단계가 실패해도 끝까지 실행 |
| 12-24 | #77 | 이슈 #51(컨설팅 9번): 휴양림 페이지에 객실 구성·정원별 요금표·예약 규칙·순위 한 줄, 지역 빈자리 페이지에 소제목·이동 경로·목록 구조 정보, 수집값 페이지에 '하루 두 번' 안내, `/rank/` 전국 쪽과 `/stats/` 상호 링크. 새 주소 없음. 유형 표는 '시설 안내'(상위 30곳)에서 모든 휴양림의 '객실 구성·요금표'로 옮김 |
| 12-25 | (#79 PR) | 화면 정리: 목록 표는 감싼 영역(`.ftable-wrap`) 안에서만 가로로 넘김(폰 가로·태블릿), 높이 500px 이하에서는 검색 조건 고정 해제, `qa/qc.mjs` 가로 넘침 판정을 `clientWidth` 기준으로(`qa/overflow.mjs`), 달력 진하기 상한 32%→28%와 '곳' 글자색으로 대비 4.5:1 이상(`lib/heat.mjs`), 정적 휴양림 페이지의 '휴양림 홈페이지'는 예약 버튼과 같은 곳이면 생략. 통계 문구: '뺀 곳'은 전체 − 집계(받는 칸 100개 미만 + 숙소 예약 자료 없음), `/stats/` '이번 주말 예약가능' 산식(건수, 나눗셈 없음)과 기준 시각 표기 |
| 12-30 | (#86·#87) | 추첨·미오픈 칸을 '완료'로 세던 것 수정, 다시 계산 스크립트와 틀린 주 안내. 지난 오픈 시각은 다음 회차로 계산(`policyInfo(p, 자료시각, 보는시각)`, 휴양림 페이지는 `/policy.mjs` 를 열 때 불러 다시 계산), 첫 화면에 비공식 안내 한 줄 |
| 01-01 | (#90) | 첫 화면 위쪽 정리(R-20270101-47·48): 요약 카드 4개·마지막 갱신 줄·링크 줄·긴 알림 설명을 빼고 이번 주말 한 줄과 '조건 더보기'로, 머리글 메뉴에 순위·비교표를 옮김('예약 달력'은 머리글에서 '예약 일정'). '최근 새로 열린 자리' 카드는 유지(가로 막대만 가늘게). 알림 창에 보장 안내가 없어 알림 단추 곁에 한 줄을 둠. 로컬 측정 첫 휴양림 이름 위치 1440px 755→479, 375px 1181→672 |

### 가격순 정렬 규칙 (사용자와 합의)
- 숙소와 야영장 요금을 섞어 비교하지 않는다.
- 숙소가 있는 휴양림을 숙소 요금 순으로 먼저 놓고, 야영장만 있는 곳은 그다음, 요금 정보가 없는 곳은 맨 뒤에 둔다.
- 시설 필터를 고르면 그 시설 요금만으로 정렬한다.
- 요금은 비수기 주말 1박 요금이다. 객실 조건(시설·인원·편의)이 없으면 휴양림의 평균, 있으면 조건·날짜에 맞는 객실의 최저가(화면에 보이는 값과 같은 값)로 보여 주고 정렬한다(이슈 #69).
| 01-02 | (#103) | '객실별'을 휴양림 줄 아래 전체 폭에 객실 5개·날짜 6개만 먼저 보이기(`lib/rooms.mjs`, 나머지는 빠른 보기). 빈자리 모음·순위·주간 리포트의 곳 수 곁에 기준 시각(`stampOf`). 객실을 못 모은 곳·없는 휴양림 주소 안내, 주간 리포트·인사이트의 만드는 쪽 메모 정리 |
| 01-02 | (#103) | 둘째 PR. 조건을 걸면 첫 화면 제목·휴대폰 '곳 보기' 단추가 결과를 따르고, 목록은 빈 객실 수를 앞세움. 바닥글 메뉴 통일, 머리글 '순위·통계'·'휴양림 목록'. 그리드 머리에 지금 휴양림 이름, 야영장 '더 보기'는 야영장 표로. 별점은 리뷰 100개 이상만. '빈 객실' 수·정렬은 `rooms.mjs` 의 `nearestRooms`·`byRooms`(가장 가까운 날, 같으면 합계)를 목록·정렬·지도·빠른 보기가 같이 쓴다(빠른 보기는 `forestResult`). 야영장 안내는 받는 칸 10개 이상일 때만(`rooms.mjs` `campNote`). 대체 글꼴 `Pretendard Fallback`(Windows)·의견 칸 자리 `.fb-slot`(feedback.js 높이가 바뀌면 같이 고칠 것) |

## 5. 앞으로 할 일

### 우선
1. **수집 주기 안정화**
   - GitHub의 예약 실행(schedule)이 자주 빠진다. 예: 10-27 19:23Z 실행 후 23:39Z까지 실행이 없었다. 매시간 cron을 걸어 두었는데도 몇 시간씩 건너뛴다.
   - 대안: 외부 크론(cron-job.org 등)이나 Vercel Cron에서 GitHub `workflow_dispatch` API를 호출한다. GitHub 토큰이 필요하므로 사용자에게 확인하고 진행한다.
   - 확인 명령: `gh run list --workflow crawl.yml -L 10`
2. **지도 탭 문제 확인 대기**
   - 사용자가 "'지도' 탭 누르면 올…"까지만 적어 무슨 현상인지 모른다.
   - 헤드리스 Chrome/WebKit의 모바일·데스크톱 화면에서는 오류도, 화면 튐도 없었다. 다만 확인한 것은 페이지 맨 위에서 누른 경우뿐이다.
   - 사용자에게 기기·브라우저와 현상(화면이 위로 올라감인지, 오류인지)을 받아서 재현한다.
3. **GSC 색인 확인**
   - 10-27에 홈 색인을 요청했다. 며칠 뒤 색인됐는지 보고, 안 됐으면 URL 검사로 다시 요청한다.
   - 확인할 곳: 페이지 색인 보고서, sitemap 상태(발견된 페이지 4개)
4. **GA4 수집 확인**
   - 실시간 보고서에 방문자가 잡히는 것은 확인했다.
   - 며칠 뒤 보고서에서 페이지뷰를 확인하고, 탭 전환(URL 쿼리 변경)이 페이지뷰로 잡히는지 본다. 향상된 측정의 '브라우저 기록 기반 페이지 변경'에 해당한다.

### 정기 작업
- **월 1회: 객실 마스터 갱신**
  - Aside에서 숲나들e에 로그인하고 월별현황조회 페이지를 연 뒤 `./collector/refresh-master.sh`를 실행한다.
  - 새 객실이 생겼으면 `node collector/prices.mjs`로 요금도 받는다. 기존 값은 건너뛴다.
  - 그다음 커밋한다. data/*.json은 저장소에 포함된다.
- **월 1회: 네이버 리뷰 갱신**
  - `node collector/naver-reviews.mjs --force`를 실행한다.
  - 매칭되지 않는 곳: 수락산동막골, 피노키오, 좌구산휴양랜드, 영양에코둥지, 학가산우래, 광치
- **연 1회: 공휴일 갱신**
  - `web/src/lib/holidays.json`에 다음 해 공휴일과 대체공휴일을 넣는다.
- **QC 에 남은 문제 2건(#75 에서 원인 확인, 미수정)**
  - 폰 가로(852x393) 상세 팝업 클릭 시간 초과: 목록 표(`.ftable`, 최소 1058px)가 812px 칸을 넘어 페이지 전체가 가로로 넘친다(휴대폰 에뮬레이션에서 화면이 1079px 로 늘고 '빠른 보기'가 x=939). 고정 검색 조건 영역 높이는 227px/393px. 표를 감싸는 칸에 `overflow-x: auto` 를 넣은 시험에서는 눌렸다. 가로 스크롤로 둘지 카드 배치를 넓힐지 정해 고친다. QC 의 가로 스크롤 검사는 innerWidth 도 같이 늘어 이 넘침을 못 잡는다.
  - 달력 다크 대비: 빈자리가 가장 많은 날(배경 진하기 32%)이 일요일·공휴일이면 날짜 글자 `#ff9e9e` / 배경 `#29523c` = 4.49:1 (기준 4.5:1). 색 또는 진하기 상한을 정해 고친다.
- **수시: QC**
  - 기능을 바꾼 뒤 `cd qa && npm run qc`를 실행한다.

5. **빈자리 이메일 알림 중앙 모듈 연결 확인**
   - 딸깍랭크(ai-ranking 저장소)에 `alerts.js`·`/api/alerts/subscribe`·피드 읽는 cron 이 생기면, 숲가자 알림 버튼을 눌러 모달이 뜨는지, 피드 조건이 맞는지 확인한다. 지금은 alerts.js 가 404라 버튼이 '곧 제공' 안내만 띄운다.
   - 중앙 SITES 에 `supgaja.com` 이 등록돼야 접수된다.
   - 피드가 약 2.0MB(gzip 약 140KB). 휴양림이 늘어 2MB 를 크게 넘으면 기간을 줄이거나 필드를 더 줄인다.
   - 같은 자리(id)가 찼다가 다시 비면 중앙이 재알림할지는 중앙 정책에 달려 있다(취소표 알림이 핵심이라 재알림이 바람직).
6. **GSC 새 페이지 색인**: sitemap 에 휴양림·지역 페이지 약 215개가 늘었다. GSC 에서 sitemap 다시 제출(사용자 몫).

### 아이디어 (사용자가 원하면)
- 가격 필터(예: 1박 ○만 원 이하)
- 요금 자동 갱신: prices.mjs를 Actions에 월 1회로 추가
- 지도 마커를 요금으로 표시
- supgaja.kr 추가 등록과 리디렉션. 등록 여부는 사용자가 결정한다
- 상표: 키프리스에서 '숲가자' 검색은 아직 안 함

## 6. 알아 둘 환경 문제

- **Dropbox 줄바꿈(CRLF)**
  - Windows와 동기화되면서 내용은 같고 줄바꿈만 다른 수정 표시(M)가 생긴다.
  - `git diff --ignore-cr-at-eol --stat`이 비어 있으면 줄바꿈 차이뿐이다.
  - 지난번 것은 `git stash`(이름 "crlf-only (dropbox)")에 보관해 두었다. 필요 없으면 사용자 확인 후 `git stash drop`.
- **Mac의 `web/node_modules`가 깨져 있음**
  - Dropbox 동기화로 실행 권한과 Mac용 rolldown 바이너리가 없어서 `npm run build`가 실패한다.
  - 지금까지는 스크래치 폴더에 `rsync -a --exclude node_modules --exclude dist web/ <tmp>/` 한 뒤 `npm ci && npm run build`로 검증했다.
  - 근본 해결은 `cd web && npm ci`인데, Windows 쪽 영향을 고려해 사용자에게 확인하고 진행한다.
- **Playwright**
  - `qa/`는 playwright-core 1.64.1을 쓰고 브라우저 캐시는 chromium-1248, webkit-2370, firefox-1555다.
  - 다른 버전으로 `playwright install`을 하면 기존 브라우저 캐시가 지워질 수 있다. 실제로 1.57에서 그런 일이 있었다.
- **Vercel CLI**
  - `vercel`이 설치돼 있고 계정은 chanyong-5535, 팀은 chanyong2다.
  - 배포 상태: `vercel ls forest-trip`
  - 도메인 상태: `vercel domains inspect supgaja.com`
- **DNS**
  - supgaja.com의 TXT 레코드 `google-site-verification=9m_qc...`는 GSC 인증용이니 지우지 않는다.

## 7. 빠른 점검 명령

```bash
cd ~/Library/CloudStorage/Dropbox/20_Dev/forest-trip
git pull --rebase                                   # 수집 봇이 data 커밋을 계속 올리므로 작업 전 필수
gh run list --workflow crawl.yml -L 5               # 수집 실행 상태
curl -s https://supgaja.com/data/meta.json | head -c 400   # 마지막 수집 시각, 성공/실패 건수
gh workflow run crawl.yml                           # 수동 수집 (약 30분)
cd qa && npm run qc                                 # 배포 사이트 QC
```

## 의견·질문 버튼 (2026-10-28)
- 모든 공개 페이지 오른쪽(또는 왼쪽) 아래에 운영자 사이트 공통 '의견·질문' 버튼이 있다. `<script src="https://ddalkkakrank.kr/feedback.js" defer ...>` 한 줄(`web/index.html`, `web/public/faq.html`·`404.html`).
- 방문자가 보낸 유형·내용·선택 연락처·페이지 주소는 딸깍랭크(ai-ranking 저장소) 서버의 의견함 `site_feedback` 에 모이고, 관리자 화면 `https://ddalkkakrank.kr/admin/feedback` 에서 본다. 허용 출처는 ai-ranking `src/lib/feedback.ts` 의 `SITES` — **도메인을 바꾸면 거기에도 추가**해야 접수된다.
- 언어는 `<html lang>` 을 따라 한국어/영어 자동. 버튼 위치·숨김 옵션(`data-side`, `data-avoid`, `data-hide`)은 feedback.js 맨 위 주석 참고.

## 빈자리 이메일 알림 (2026-10-30)
- 운영자 사이트 공통 알림 모듈 계약 v1(중앙: 딸깍랭크 https://ddalkkakrank.kr). 숲가자에는 서버·DB 가 없고, **공개 피드만 제공**하고 구독·발송은 중앙이 한다.
- **피드 URL: https://supgaja.com/alerts-feed.json** (빌드 때 생성, 캐시 s-maxage 300초)
  - 항목 단위: 휴양림 × 체크인 날짜 × 시설 유형. 그날 1박 '예약가능(A)' 객실이 1개 이상인 것만 담는다(대기는 제외).
  - `id`: `<insttId>:<YYYY-MM-DD>:<숙소|야영장>` (수집마다 같음)
  - `attrs`: `forest`(이름에서 '자연휴양림' 뺀 것, 예 "유명산"), `forestId`(insttId), `region`(sidoName: 서울/인천/경기, 강원, 충북, 대전/충남, 전북, 전남/광주, 대구/경북, 부산/경남, 제주), `date`(YYYY-MM-DD), `type`(숙소|야영장), `weekday`(일~토), `weekend`(true=체크인 다음 날이 토·일·공휴일), `people`(그날 빈 객실 중 최대 정원), `rooms`(빈 객실 수)
  - `price` 는 넣지 않았다(성수기·주말 구분이 불확실).
- **버튼**: 목록 위 '🔔 빈자리 알림 받기', 결과 없음 화면, 휴양림 상세, 정적 페이지(휴양림별·랜딩). 누르면 `https://ddalkkakrank.kr/alerts.js` 를 그때 불러와 `SiteAlerts.open({site:"supgaja.com", label, filters})` 를 부른다. 못 불러오면 '곧 제공' 안내(웹은 토스트, 정적 페이지는 alert).
  - 조건 변환(`web/src/lib/alerts.ts`): 열린 휴양림 → `forestId eq`, 검색어·내 휴양림·운영 구분 → `forestId in`(40곳 이하일 때), 지역 → `region eq/in`, 기간 → `date between`, 주말만 → `weekend eq true`, 시설 1개 → `type eq`, 인원 → `people gte`. 전국 + 2주 넘는 기간은 너무 넓어 막는다. 숙박 일수(2박 이상)·대기·편의시설 조건은 알림에 반영하지 않는다. 인원 범위의 상한(`pmax`)은 알림에 없다(하한만 `people gte`).
- 처리방침 `/privacy` 에 알림 이메일 항목을 적었다(보관: 해지 시 삭제, 확인 안 한 신청은 기한 후 삭제 — 중앙 구현과 다르면 맞춰 고칠 것).

### 2026-10-30 디자인 점검 반영 (`03dc4e7`)
- 상단 요약 지표 4칸(클릭 대상 아님)을 납작하게(padding 8px·값 20px) 해 검색·필터가 위로. 전체 점검 리포트: `~/.gstack/projects/gstack-github/designs/design-audit-20261030/design-audit-11-sites.md`

## 첫 화면 조건 줄 (2027-01-01, 이슈 #92)
- 1440px 이상: 빠른 조건이 찾는 칸과 같은 줄(위에 붙는 막대 안), 본문 폭 1360px(1800px 이상은 1520px 그대로). 1439px 이하는 전처럼 아래 줄. 기준 폭은 `App.tsx` 의 `WIDE` 와 `index.css` 의 1440px 를 같이 고친다.
- 1440px 이상은 첫 줄이 줄을 바꾸지 않는다. 글꼴이 넓거나(웹 글꼴이 늦을 때 맑은 고딕) 값이 길면 지역 값(…)과 검색 칸이 줄어든다. 이 줄에 칸을 더하면 두 글꼴 모두에서 넘침을 확인한다.
- '초기화'는 641px 이상에서 결과 수 줄(`.tabtools`), 640px 이하는 찾는 칸 줄. 줄에 나타나면 빠른 조건이 밀리기 때문.
- 알림 안내 글이 탭 줄 높이를 늘리지 않게 그 줄의 정렬 칸을 34px 로 낮췄다(첫 휴양림 위치 유지).
- '주말예약률'은 PC 기본 줄, 휴대폰(640px 이하)은 더보기 안. `hiddenOnCount` 는 휴대폰에서만 센다.
- 지도 목록 정렬 '주말 예약률 높은 순': `quick.mjs` 의 `byWeekendRate`(예약률 없는 곳 맨 아래, 같으면 빈자리 많은 순). 빈자리 0곳도 예약률이 높으면 위에 온다.
