#!/usr/bin/env node
// vite build 뒤에 실행: 수집 데이터(public/data/status.json)로 정적 파일을 만든다.
// 수집 봇이 data 커밋을 올릴 때마다 Vercel 이 다시 빌드하므로 "수집 때마다" 새로 만들어진다.
//   dist/alerts-feed.json          빈자리 이메일 알림 피드(딸깍랭크 중앙 알림 서버가 주기적으로 읽음)
//   dist/forest/index.html         휴양림 전체 목록
//   dist/forest/<id>/index.html    휴양림별 빈자리 페이지(검색 유입용)
//   dist/vacancy/<지역>/[<시기>/]index.html  지역·시기 랜딩(이번 주말 경기 휴양림 빈자리 등)
//   dist/season/<시즌>/index.html  계절 큐레이션 랜딩(노출 구간 안일 때만, 이슈 #36)
//   dist/hub/<허브>/index.html     수도권·가족(4~6인) 숙소 비교·야영장 유형별 허브(이슈 #36)
//   dist/weekly/[<YYYY-Www>/]index.html  주간 리포트(data/weekly 스냅샷, 통계 페이지 설정이 켜져 있을 때, 이슈 #63)
//   dist/rank/[<주제>/[<지역>/]]index.html  상시 순위(최신 수집값, 같은 설정, 이슈 #64)
//   dist/stats/index.html          휴양림 전체 비교표(통계 페이지 설정이 켜져 있을 때, 이슈 #65)
//   dist/sitemap.xml               위 페이지 포함
//   dist/llms.txt                  AI 검색용 요약(무엇을·어디서·얼마나 자주, 주요 페이지, 지역별 빈자리 수)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { policyInfo } from '../src/lib/policy.mjs';
import { networkLinks } from '../src/lib/network.mjs';
import { buildLlmsTxt } from './llms.mjs';
import { buildWeekendJson } from './weekend.mjs';
import { CAMP_NOTE, noCampBooking } from '../src/lib/rooms.mjs';
import { loadHistory, trendSection } from './trend.mjs';
import { computeStats, historySeries, insightsBody } from './insights.mjs';
import { detailSection } from './forest-detail.mjs';
import { roomsSection, rulesSection } from './forest-rooms.mjs';
import { buildForestRank } from './forest-rank.mjs';
import { splitForests } from '../src/lib/forest-pages.mjs';
import { buildCuration } from './curation.mjs';
import { buildReservationGuide } from './reservation.mjs';
import { statsEnabled, ratingEnabled, readWeekly, REBUILD_LINE, statsMenu, STATS_CSS } from './stats-pages.mjs';
import { DASH_CSS } from './dash.mjs';
import { buildWeeklyPages } from './weekly-report.mjs';
import { buildRankPages, latestNaverAt } from './rank-pages.mjs';
import { buildStatsPage } from './stats-table.mjs';
import { buildWeekly } from '../../collector/weekly.mjs';
import { trimPast } from '../src/lib/past.mjs';
import { reserveUrl } from '../src/lib/reserve.mjs';
import { SHELL_CSS, FONT_LINKS, siteHeader, fillShell, tagLinks } from './site-shell.mjs';
import { homepageButton, favButton, FAV_NOTE, FAV_JS } from './forest-actions.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// SUPGAJA_* 는 테스트가 임시 폴더·설정으로 빌드할 때만 쓴다
const DIST = process.env.SUPGAJA_DIST || path.join(WEB, 'dist');
const SITE = 'https://supgaja.com';
const status = trimPast(JSON.parse(fs.readFileSync(path.join(WEB, 'public/data/status.json'), 'utf8')));
let changes = [];
try { changes = JSON.parse(fs.readFileSync(path.join(WEB, 'public/data/changes.json'), 'utf8')).items || []; } catch { /* 없으면 빈 목록 */ }
const HISTORY = loadHistory(path.join(WEB, '../data/history')); // 빈자리 추이(수집기가 하루 1파일씩 쌓음)
const HOLIDAYS = JSON.parse(fs.readFileSync(path.join(WEB, 'src/lib/holidays.json'), 'utf8'));

// ---- 날짜 ----
const isoOf = (ymd) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
const toUTC = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
const addDays = (iso, n) => new Date(toUTC(iso) + n * 864e5).toISOString().slice(0, 10);
const diff = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
const dow = (iso) => new Date(toUTC(iso)).getUTCDay();
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const isRest = (iso) => dow(iso) === 0 || dow(iso) === 6 || !!HOLIDAYS[iso];
const isWeekendStay = (iso) => isRest(addDays(iso, 1));
const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const mdw = (iso) => `${md(iso)}(${DOW[dow(iso)]})`;
const kindName = (k) => (k === '01' ? '숙소' : '야영장');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtWon = (n) => (n >= 10000 ? `${(n / 10000).toFixed(1).replace(/\.0$/, '')}만원` : `${n.toLocaleString()}원`);

const start = isoOf(status.start);
// 배포 뒤 자정이 지나면 정적 페이지에 어제 날짜가 남으므로, 날짜 줄(data-d)은 화면에서 한 번 더 숨긴다(이슈 #58)
const HIDE_PAST_JS = `<script>(function(){var t=new Date(Date.now()+9*3600e3).toISOString().slice(0,10);document.querySelectorAll('[data-d]').forEach(function(e){if(e.getAttribute('data-d')<t)e.hidden=true})})()</script>`;
const generatedAt = status.generatedAt;
// 빌드 환경의 ICU 에 따라 toLocaleString 결과가 달라지므로(예: 'PM') 직접 KST 로 만든다
const kstFmt = (iso) => { const k = new Date(Date.parse(iso) + 9 * 3600e3).toISOString(); return `${+k.slice(5, 7)}/${+k.slice(8, 10)} ${k.slice(11, 16)}`; };
const kstTime = kstFmt(generatedAt);
// 보는 시각(이슈 #87): 빌드할 때 한 번 계산해 두고, 휴양림 페이지는 열 때 다시 계산한다. SUPGAJA_NOW 는 시험용
const NOW = process.env.SUPGAJA_NOW || new Date().toISOString();
const POLICY_JS = `<script type="module">import{policyInfo}from'/policy.mjs';document.querySelectorAll('[data-policy]').forEach(function(e){var p=policyInfo(JSON.parse(e.dataset.policy),e.dataset.at,new Date().toISOString());if(p)e.innerHTML=p.html})</script>`;
fs.copyFileSync(path.join(WEB, 'src/lib/policy.mjs'), path.join(DIST, 'policy.mjs'));
const generatedKST = new Date(Date.parse(generatedAt) + 9 * 3600e3).toISOString().replace('Z', '+09:00').replace(/\.\d+/, '');

// 오늘처럼 모든 객실이 '정보 없음'인 앞쪽 날짜는 건너뛴다(웹 firstDataIdx 와 같은 규칙)
let first = 0;
outer: for (let i = 0; i < status.days; i++) for (const f of status.forests) for (const g of f.goods) if (g.s[i] && g.s[i] !== '.') { first = i; break outer; }
const firstISO = addDays(start, first);

// 지역 묶음(웹 SIDOS 와 같은 코드)
const REGIONS = [
  { code: '1', slug: 'gyeonggi', name: '경기·서울·인천', short: '경기' },
  { code: '2', slug: 'gangwon', name: '강원', short: '강원' },
  { code: '3', slug: 'chungbuk', name: '충북', short: '충북' },
  { code: '4', slug: 'chungnam', name: '충남·대전', short: '충남' },
  { code: '5', slug: 'jeonbuk', name: '전북', short: '전북' },
  { code: '6', slug: 'jeonnam', name: '전남·광주', short: '전남' },
  { code: '7', slug: 'gyeongbuk', name: '경북·대구', short: '경북' },
  { code: '8', slug: 'gyeongnam', name: '경남·부산', short: '경남' },
  { code: '9', slug: 'jeju', name: '제주', short: '제주' },
];
const regionOf = (f) => REGIONS.find((r) => r.code === f.sido);

// 이번 주말·다음 주말(웹 FilterBar 와 같은 규칙: 토요일 체크인과 그 전날 금요일 체크인)
const sat0 = addDays(firstISO, (6 - dow(firstISO) + 7) % 7);
const clampISO = (d) => (d < firstISO ? firstISO : d > addDays(start, status.days - 1) ? addDays(start, status.days - 1) : d);
const PERIODS = [
  { slug: '', name: '', title: '', from: firstISO, to: addDays(start, status.days - 1), weekend: false },
  { slug: 'this-weekend', name: '이번 주말', from: clampISO(addDays(sat0, -1)), to: clampISO(sat0), weekend: true },
  { slug: 'next-weekend', name: '다음 주말', from: clampISO(addDays(sat0, 6)), to: clampISO(addDays(sat0, 7)), weekend: true },
];

// ---- 휴양림별 집계 ----
// avail[kind][i] = 그날 체크인 가능한 객실 목록
function availability(f) {
  const out = { '01': new Map(), '02': new Map() };
  for (const g of f.goods) {
    for (let i = first; i < g.s.length; i++) {
      if (g.s[i] !== 'A') continue;
      const m = out[g.kind] || (out[g.kind] = new Map());
      if (!m.has(i)) m.set(i, []);
      m.get(i).push(g);
    }
  }
  return out;
}
const weekendPrice = (f, kind) => {
  const xs = f.goods.filter((g) => g.kind === kind && g.pr?.[1]).map((g) => g.pr[1]);
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length / 100) * 100 : null;
};
const rateOf = (f, kind) => {
  const b = f.booking?.[kind];
  if (!b) return { we: null, wd: null };
  const pct = ([a, n]) => (n >= 10 ? Math.round((a / n) * 100) : null);
  return { we: pct(b.we), wd: pct(b.wd) };
};
const AV = new Map(status.forests.map((f) => [f.id, availability(f)]));
const goodsIndex = new Map();
for (const f of status.forests) for (const g of f.goods) goodsIndex.set(g.id, { f, g });

// ---- 1. 알림 피드 ----
// 항목 단위: 휴양림 × 체크인 날짜 × 시설 유형(숙소/야영장). 그날 1박 예약가능 객실이 1개 이상이면 담는다.
const feedItems = [];
for (const f of status.forests) {
  const av = AV.get(f.id);
  for (const kind of ['01', '02']) {
    for (const [i, list] of [...(av[kind] || new Map())].sort((a, b) => a[0] - b[0])) {
      const date = addDays(start, i);
      const type = kindName(kind);
      feedItems.push({
        id: `${f.id}:${date}:${type}`,
        title: `${f.name} ${type} ${mdw(date)}`,
        url: `${SITE}/?forest=${encodeURIComponent(f.id)}&from=${date}`,
        attrs: {
          forest: f.name.replace(/자연휴양림$/, '') || f.name, forestId: f.id, region: f.sidoName,
          date, type, weekday: DOW[dow(date)], weekend: isWeekendStay(date),
          people: Math.max(...list.map((g) => g.cap || 0)), rooms: list.length,
        },
      });
    }
  }
}
const feed = { site: 'supgaja.com', generatedAt: generatedKST, source: '숲나들e 월별 예약현황(1박 체크인 기준)', items: feedItems };
fs.writeFileSync(path.join(DIST, 'alerts-feed.json'), JSON.stringify(feed));

const STATS_FILE = process.env.SUPGAJA_STATS_FILE || undefined;
// ---- 2. 정적 페이지 공통 틀 ----
// 운영자의 다른 서비스(공통 데이터: src/lib/network.json, 웹과 같이 읽는다. 이슈 #2)
const NETWORK = JSON.parse(fs.readFileSync(path.join(WEB, 'src/lib/network.json'), 'utf8'));
const networkBand = `<div class="netwrap"><nav class="netband" aria-label="운영자의 다른 서비스"><div class="netband-in"><h2>운영자의 다른 서비스</h2><ul>${networkLinks(NETWORK)
  .map((s) => `<li><a href="${esc(s.href)}" target="_blank" rel="noopener"><span class="nb-i" aria-hidden="true">${s.icon}</span><span class="nb-t"><b>${esc(s.name)}</b><span>${esc(s.desc)}</span></span></a></li>`)
  .join('')}</ul></div></nav></div>`;
const CSS = `${SHELL_CSS}
main{max-width:var(--page-w);margin:0 auto;padding:20px var(--page-pad) 56px}
.crumb{font-size:.82rem;color:var(--ink-3);margin:0 0 8px}
.crumb a{display:inline-block;padding:3px 0;color:var(--ink-3);text-decoration-color:transparent}
.crumb a:hover,.crumb a:focus-visible{color:var(--brand);text-decoration-color:currentColor}
h1{margin:0;font-size:1.75rem;font-weight:800;letter-spacing:-.025em;line-height:1.3;text-wrap:balance}
h2{font-size:1.2rem;letter-spacing:-.015em;line-height:1.4;margin:40px 0 12px}
h3{font-size:1rem;margin:24px 0 8px}
h2 .fsub{display:inline-block;font-weight:400;letter-spacing:0}
.lead{margin:10px 0 0;color:var(--ink-2)}
.stamp{display:inline-block;margin:14px 0 0;font-size:.82rem;color:var(--ink-2);background:var(--surface-2);border-radius:8px;padding:5px 12px}
.stamp+.fsub{margin:6px 0 0}
.badge{display:inline-block;font-size:.75rem;font-weight:700;padding:1px 8px;border-radius:6px;background:var(--brand-soft);color:var(--brand);vertical-align:middle}
.cards{display:flex;flex-wrap:wrap;gap:1px;margin-top:20px;background:var(--line);border:1px solid var(--line);border-radius:12px;overflow:hidden}
.card{flex:1 1 150px;background:var(--surface);padding:14px 16px}
.cards:has(>:nth-child(6):last-child)>.card,.cards:has(>:nth-child(9):last-child)>.card{flex-basis:30%}
.cards:has(>:nth-child(7):last-child)>.card,.cards:has(>:nth-child(8):last-child)>.card{flex-basis:22%}
.card .k{font-size:.8rem;color:var(--ink-3);line-height:1.4}
.card .v{margin-top:4px;font-size:1.4rem;font-weight:800;letter-spacing:-.02em;line-height:1.3;font-variant-numeric:tabular-nums}
.card .v small{font-size:.82rem;font-weight:600;color:var(--ink-2);margin-left:2px;letter-spacing:0}
.trends{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(360px,100%),1fr));gap:12px}
.trend{margin:0;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.trend figcaption{font-size:.85rem;font-weight:700;margin-bottom:4px}
.trend svg{width:100%;max-width:400px;height:auto;display:block}
@media (min-width:600px){.trend svg text{font-size:12px}}
@media (max-width:359px){.trend svg text{font-size:15px}}
a[href^="tel:"]{white-space:nowrap}
.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:20px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;padding:0 16px;border-radius:10px;border:1px solid var(--line-strong);background:var(--surface);color:var(--ink);font-weight:700;font-size:.92rem;line-height:1.3;text-decoration:none;cursor:pointer;font-family:inherit}
.btn:hover{border-color:var(--brand);background:var(--brand-soft)}
.btn.primary{background:#1f5f3f;border-color:#1f5f3f;color:#fff}
.btn.primary:hover{background:#174a31}
.btn.alert{border-color:var(--new);color:var(--new)}
.btn.alert:hover{background:var(--new-soft)}
.note{background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:.9rem;color:var(--ink-2);margin-top:12px}
.note a{font-weight:600}
.note:has(+.note){margin-bottom:0;border-bottom:0;border-radius:10px 10px 0 0}
.note+.note{margin-top:0;border-radius:0 0 10px 10px}
.note+.note:has(+.note){border-radius:0}
table{width:100%;border-collapse:collapse;background:var(--surface);border:1px solid var(--line);border-radius:12px;overflow:hidden;font-size:.9rem;line-height:1.55;font-variant-numeric:tabular-nums}
th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{background:var(--surface-2);font-size:.8rem;color:var(--ink-2);vertical-align:bottom}
tbody th{vertical-align:top}
tbody tr:hover>*{background:color-mix(in srgb,var(--brand-soft) 45%,var(--surface))}
tr:last-child td{border-bottom:0}
.rank th,.rank td:first-child,.rank .val,.rank .reg,.rank b{white-space:nowrap}
th a,td a,.rcard li a,.top3 a,ul.flist a{color:var(--ink);font-weight:700;text-decoration-color:transparent}
th a:hover,td a:hover,.rcard li a:hover,.top3 a:hover,ul.flist a:hover,th a:focus-visible,td a:focus-visible,.rcard li a:focus-visible,.top3 a:focus-visible,ul.flist a:focus-visible{color:var(--brand);text-decoration-color:currentColor}
td p a{font-weight:600;color:var(--brand);text-decoration-color:color-mix(in srgb,currentColor 40%,transparent)}
.fsub>a:only-child[href^="/?forest="]{display:inline-flex;align-items:center;min-height:28px;margin-top:4px;padding:0 10px;border:1px solid var(--line-strong);border-radius:8px;background:var(--surface);color:var(--ink-2);font-size:.78rem;font-weight:600;white-space:nowrap;text-decoration:none}
.fsub>a:only-child[href^="/?forest="]:hover{border-color:var(--brand);background:var(--brand-soft);color:var(--brand)}
.tags{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px}
.note .tags{display:inline-flex;margin:0 0 0 4px;vertical-align:middle}
.note .tags.block{display:flex;margin:6px 0 0}
.tags .sep{font-size:0}
.tags a{display:inline-flex;align-items:center;min-height:32px;padding:0 12px;border:1px solid var(--line-strong);border-radius:999px;background:var(--surface);color:var(--ink);font-size:.82rem;font-weight:600;line-height:1.3;text-decoration:none}
.tags a:hover,.tags a:focus-visible{border-color:var(--brand);background:var(--brand-soft);color:var(--brand);text-decoration:none}
td>div[data-d],td>div[data-d]~div.fsub{display:inline-block;margin:0 6px 6px 0;padding:3px 10px;border:1px solid var(--line);border-radius:8px;white-space:nowrap}
td>div[data-d]~div.fsub{border-color:transparent}
.cal td:first-child{width:6.5em;white-space:nowrap}
table:has(td>div[data-d]) td+td{width:auto}
table:has(td>div[data-d]) td:first-child{width:12.5em}
details summary{cursor:pointer;min-height:32px}
.rest{color:var(--rest);font-weight:700}
.num{font-weight:800;color:var(--open)}
.new{display:inline-block;font-size:.75rem;font-weight:800;color:var(--new);background:var(--new-soft);border-radius:6px;padding:0 6px;margin-left:4px}
ul.flist{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr));gap:8px}
ul.flist li{position:relative;background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:10px 12px}
ul.flist a{display:inline-block;min-height:24px}
ul.flist li>a:only-of-type::after{content:"";position:absolute;inset:0;border-radius:inherit}
ul.flist li:has(>a):hover{border-color:var(--brand)}
.fsub{font-size:.8rem;color:var(--ink-3)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chips a{display:inline-flex;align-items:center;min-height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line-strong);background:var(--surface);color:var(--ink-2);font-size:.85rem;font-weight:600;text-decoration:none}
.chips a:hover{border-color:var(--brand);color:var(--brand)}
.chips a[aria-current]{background:#1f5f3f;border-color:#1f5f3f;color:#fff}
.netwrap{max-width:var(--page-w);margin:32px auto 24px;padding:0 var(--page-pad)}
.netband { margin: 0; padding: 24px 0; border: 1px solid var(--line); border-radius: 12px; background: var(--surface-2); font-size: 14px; word-break: keep-all; overflow-wrap: break-word; }
.netband-in { padding: 0 16px; }
.netband h2 { margin: 0 0 16px; font-size: 18px; font-weight: 700; line-height: 1.4; color: var(--ink); }
.netband ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.netband ul a { display: flex; height: 100%; box-sizing: border-box; align-items: flex-start; gap: 12px; padding: 12px; border: 1px solid var(--line); border-radius: 8px;
  background: var(--surface); color: var(--ink); text-decoration: none; transition: transform .15s, border-color .15s, box-shadow .15s; }
.netband ul a:hover { transform: translateY(-2px); border-color: var(--brand); box-shadow: 0 4px 10px rgba(0, 0, 0, .12); }
.netband ul a:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
.netband .nb-i { width: 32px; flex-shrink: 0; text-align: center; font-size: 24px; line-height: 1; }
.netband .nb-t { min-width: 0; }
.netband .nb-t b { margin: 0; display: block; font-size: 16px; font-weight: 700; line-height: 1.375; color: var(--ink); }
.netband .nb-t span { display: block; font-size: 14px; line-height: 1.5; color: var(--ink-2); }
@media (min-width: 640px) { .netband ul { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (min-width: 1024px) { .netband ul { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .netband ul a { transition: none; } .netband ul a:hover { transform: none; } }
@media (max-width:600px){h1{font-size:1.4rem}h2{margin-top:32px}th,td{padding:8px}.hide-sm{display:none}.rank{font-size:.82rem}.rank th,.rank td{padding:8px 5px}.card{flex-basis:45%}.cards>.card{flex-basis:45%!important}.chips a{min-height:40px}.tags{gap:4px}.tags a{min-height:34px;padding:0 9px;font-size:.78rem}table{font-size:.85rem}td>div[data-d],td>div[data-d]~div.fsub{display:block;margin:0;padding:1px 0;border:0}table:has(td>div[data-d]) td:first-child{width:7.6em}.cal th,.cal td{padding:8px 6px}.cal td:first-child{width:4.6em}.fsub>a:only-child[href^="/?forest="]{margin-top:2px;padding:0 8px}}
@media (pointer:coarse),(max-width:960px){.chips a,.tags a,.weeknav a,.fsub>a:only-child[href^="/?forest="]{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px}details>summary{min-height:44px;min-width:44px}summary.fsub{white-space:nowrap}ul.flist a{min-height:44px}ul.weeks li>a{display:inline-flex;align-items:center;min-height:44px}.crumb a{display:inline-flex;align-items:center;min-height:44px;min-width:24px;justify-content:center}}
/* 휴대폰: 요금표는 오른쪽이 잘리지 않게 정원 한 줄에 요금 두 줄(이슈 #103) */
@media (max-width:600px){.ptbl thead{display:none}.ptbl,.ptbl tbody{display:block}.ptbl tr{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--line)}.ptbl td{border:0;white-space:nowrap}.ptbl td[data-l]::before{content:attr(data-l);display:block;font-size:.72rem;color:var(--ink-3)}}
@media (pointer:coarse){h2 .fsub a{display:inline-flex;align-items:center;min-height:44px}}
.meta-line{margin:6px 0 0;font-size:.88rem;color:var(--ink-2)}
.basisbox{margin-top:40px;border-top:1px solid var(--line)}
.basisbox>summary{display:flex;align-items:center;min-height:48px;cursor:pointer;font-weight:700;color:var(--brand)}
.basisbox>summary::before{content:"▸";margin-right:8px}
.basisbox[open]>summary::before{content:"▾"}
.basisbox>p,.basisbox>ul,.basisbox>ol{max-width:90ch}
.cal-months{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(520px,100%),1fr));gap:16px;align-items:start}
.cal-months>div{min-width:0;overflow-x:auto}
.fgrid{display:grid;grid-template-columns:minmax(0,1fr);gap:0 32px;align-items:start}
.fgrid>*{min-width:0}
.fside>h2:first-child,.fmain>h2:first-child{margin-top:32px}
@media (min-width:1000px){.fgrid{grid-template-columns:minmax(0,1fr) minmax(0,400px)}.fmain{grid-column:1;grid-row:1}.fside{grid-column:2;grid-row:1}}
`;
const GA = `<script async src="https://www.googletagmanager.com/gtag/js?id=G-7W5GR0VK33"></script>
<script>if(location.hostname==='supgaja.com'){window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-7W5GR0VK33');}</script>
<script src="/track.js" defer></script>`; // GA4 전환 이벤트(예약·외부 링크 클릭, 알림 신청, 의견 버튼), 이슈 #11
// 알림 버튼: 중앙 alerts.js(딸깍랭크)가 아직 없거나 못 불러와도 안내만 띄운다
// 알림 모듈(alerts.js)은 버튼을 처음 누를 때 불러온다(src/lib/alerts.ts 와 같은 방식)
const ALERT_JS = `<script>
(function(){var soon='빈자리 이메일 알림은 곧 제공됩니다. 준비되면 이 버튼으로 바로 신청할 수 있어요.';
function ok(){return window.SiteAlerts&&typeof window.SiteAlerts.open==='function'}
function load(cb){if(ok())return cb(true);var s=document.createElement('script'),done=false;function fin(v){if(!done){done=true;cb(v)}}s.src='https://ddalkkakrank.kr/alerts.js';s.async=true;s.onload=function(){fin(ok())};s.onerror=function(){fin(false)};setTimeout(function(){fin(false)},8000);document.head.appendChild(s)}
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-alert]');if(!b)return;e.preventDefault();var o;try{o=JSON.parse(b.getAttribute('data-alert'))}catch(_){return}
load(function(v){if(v){try{window.SiteAlerts.open(o);return}catch(_){}}alert(soon)})});})();
try{var th=localStorage.getItem('theme');if(th)document.documentElement.dataset.theme=th}catch(_){}
</script>`;
const alertAttr = (o) => esc(JSON.stringify({ site: 'supgaja.com', ...o }));

function page({ urlPath, title, description, body, jsonld = [], css = '' }) {
  const url = SITE + urlPath;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Organization', name: '숲가자', url: SITE + '/', logo: SITE + '/icon-512.png', legalName: '넥스트웨이브', taxID: '311-11-67514', founder: { '@type': 'Person', name: '홍지혜' }, email: 'supgaja@gmail.com' },
    ...jsonld,
  ];
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${url}" />
<link rel="icon" type="image/svg+xml" href="/favicon.svg" />
<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
<meta name="theme-color" content="#1f5f3f" />
${FONT_LINKS}
<meta property="og:type" content="website" />
<meta property="og:site_name" content="숲가자" />
<meta property="og:locale" content="ko_KR" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${SITE}/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${SITE}/og-image.png" />
${ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')}
${GA}
<style>${CSS}${css}</style>
${ALERT_JS}
</head>
<body${css ? ' class="wide"' : ''}>
${siteHeader({ current: urlPath, stats: statsEnabled(STATS_FILE) })}
<main>
${body}
</main>
${HIDE_PAST_JS}
${urlPath === '/network' ? '' : '<div class="fb-slot" aria-hidden="true"></div>'}
<footer>
  <p>숲가자는 숲나들e(foresttrip.go.kr)에 공개된 월별 예약현황을 하루 여러 번 모아 보여 주는 <b>비공식 참고용</b> 서비스입니다. 실제 예약 가능 여부는 수집 이후 바뀌었을 수 있으니 예약·결제는 <a href="https://www.foresttrip.go.kr" target="_blank" rel="noopener">숲나들e</a>에서 확인하세요.</p>
  <nav aria-label="사이트 링크"><a href="/">빈자리 찾기</a><a href="/forest/">휴양림 전체 목록</a><a href="/vacancy/all/this-weekend/">이번 주말 빈자리</a><a href="/reservation/">예약 오픈·추첨 일정</a><a href="/about">소개</a><a href="/faq.html">자주 묻는 질문</a><a href="/privacy">개인정보처리방침</a><a href="/terms">이용약관</a><a href="/network">운영자의 다른 서비스</a></nav>
  <p class="biz"><b>사업자 정보</b> · 대표: 홍지혜(넥스트웨이브) · 사업자등록번호: 311-11-67514</p>
</footer>
<script src="https://ddalkkakrank.kr/feedback.js" defer data-color="#0b6e4f"></script>
</body>
</html>
`;
}
const write = (rel, html) => {
  const file = path.join(DIST, rel, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
};
// ---- 2-1. /network: 운영자의 다른 서비스 목록 (이슈 #25, 광고 연결 페이지에서 띠를 빼고 여기로 분리) ----
{
  const html = page({
    urlPath: '/network',
    title: '운영자의 다른 서비스 · 숲가자',
    description: '숲가자를 운영하는 넥스트웨이브가 만든 다른 서비스 목록입니다.',
    body: `<h1>운영자의 다른 서비스</h1>
<p class="lead">숲가자는 넥스트웨이브가 운영합니다. 같은 운영자가 만든 다른 서비스입니다.</p>`,
  }).replace('</main>', '</main>\n' + networkBand.replace('<div class="netwrap">', '<div class="netwrap"><div class="fb-slot" aria-hidden="true"></div>')).replace('<meta name="viewport"', '<meta name="robots" content="noindex,follow" />\n<meta name="viewport"');
  write('network', html);
}
const stampLine = `<p class="stamp">마지막 갱신 ${esc(kstTime)} · 출처 숲나들e 월별 예약현황 · 1박 체크인 기준, 하루 여러 번 갱신</p>
${REBUILD_LINE}`;

// ---- 2-2. 시즌 랜딩·허브 (이슈 #36): 페이지 내용은 curation.mjs, 여기서는 틀(page)에 끼워 쓴다 ----
// 고유 데이터가 없는 휴양림은 정적 페이지를 만들지 않는다(이슈 #51). 링크는 앱 화면(/?forest=)으로 잇는다.
const { pages: pageForests, skipped: skippedForests } = splitForests(status.forests);
const HAS_PAGE = new Set(pageForests.map((f) => f.id));
const forestUrl = (f) => HAS_PAGE.has(f.id) ? `/forest/${encodeURIComponent(f.id)}` : `/?forest=${encodeURIComponent(f.id)}`;
const cur = buildCuration({
  status, start, first, SITE, esc, kstTime, alertAttr, forestUrl,
  todayISO: generatedKST.slice(0, 10), mdw, md, dateOf: (i) => addDays(start, i), isWeekendStay,
  regionName: (c) => REGIONS.find((r) => r.code === c)?.name,
});

// ---- 2-3. 예약 오픈·추첨 일정 허브 (이슈 #38) ----
const resv = buildReservationGuide({ status, esc, SITE, kstTime, forestUrl, todayISO: generatedKST.slice(0, 10), generatedAt });

// ---- 2-4. 주간 리포트 (이슈 #63): 통계 페이지 설정이 꺼졌거나 스냅샷이 없으면 페이지·링크가 모두 빈다 ----
const weekly = buildWeeklyPages({
  enabled: statsEnabled(STATS_FILE),
  snapshots: readWeekly(process.env.SUPGAJA_WEEKLY_DIR || path.join(WEB, '../data/weekly')),
  ctx: { site: SITE, regions: REGIONS, hasPage: (id) => HAS_PAGE.has(id), alertAttr, rating: ratingEnabled(STATS_FILE) },
});

// ---- 2-5. 상시 순위(이슈 #64)·통계 조회 화면(이슈 #65): 주간 스냅샷 파일이 아니라 지금 읽은 수집값으로 만든다. 설정이 꺼지면 페이지·링크가 모두 빈다 ----
const liveSnapshot = buildWeekly(status, changes, { naverAt: latestNaverAt(path.join(WEB, '../data/naver.json')) });
const ranks = buildRankPages({
  enabled: statsEnabled(STATS_FILE),
  rating: ratingEnabled(STATS_FILE),
  snapshot: liveSnapshot,
  ctx: { site: SITE, regions: REGIONS, hasPage: (id) => HAS_PAGE.has(id), alertAttr, statsPath: statsEnabled(STATS_FILE) ? '/stats/' : null },
  weeklyHtml: weekly.linkHtml,
});
const statsTable = buildStatsPage({
  enabled: statsEnabled(STATS_FILE),
  snapshot: liveSnapshot,
  weekly: readWeekly(process.env.SUPGAJA_WEEKLY_DIR || path.join(WEB, '../data/weekly')),
  ctx: { site: SITE, regions: REGIONS, hasPage: (id) => HAS_PAGE.has(id), alertAttr, rating: ratingEnabled(STATS_FILE) },
});

// 휴양림 페이지의 순위 한 줄(이슈 #51). 순위 페이지와 같은 스냅샷을 쓰고, 설정이 꺼지면 빈다
const forestRank = buildForestRank({ enabled: statsEnabled(STATS_FILE), snapshot: liveSnapshot, regions: REGIONS, paths: ranks.pages.map((p) => p.urlPath) });

// ---- 3. 휴양림별 페이지 ----
const recentByForest = new Map(); // 최근 72시간 안에 새로 열린(취소 등) 자리 중 지금도 비어 있는 것
for (const c of changes) {
  const x = goodsIndex.get(c.goods);
  if (!x) continue;
  const i = diff(start, isoOf(c.date));
  if (i < first || x.g.s[i] !== 'A') continue;
  if (!recentByForest.has(c.forest)) recentByForest.set(c.forest, []);
  recentByForest.get(c.forest).push({ ...c, g: x.g, iso: isoOf(c.date) });
}

// 시설 안내 구역(이슈 #22: AI 로 쓴 고유 문단·이용 팁)은 상위 30곳에만 붙인다(src/lib/top-forests.json). 표본 검수 통과 전 전체 공개 금지.
// 계산값 표인 '객실 구성·요금표'(forest-rooms.mjs)는 대표 결정(12-24, 이슈 #51)으로 휴양림 페이지 전부에 낸다. 조건: 구역 안에 출처·수집일·결제 금액 안내·수량 단서.
const TOP = new Set(JSON.parse(fs.readFileSync(path.join(WEB, 'src/lib/top-forests.json'), 'utf8')).forests.map((x) => x.id));
const urls = [];
for (const f of pageForests) {
  const reg = regionOf(f);
  const av = AV.get(f.id);
  const kinds = ['01', '02'].filter((k) => f.goods.some((g) => g.kind === k));
  const countOf = (k) => f.goods.filter((g) => g.kind === k).length;
  const dates = [...new Set(kinds.flatMap((k) => [...(av[k] || new Map()).keys()]))].sort((a, b) => a - b);
  const total = kinds.reduce((n, k) => n + [...(av[k] || new Map()).values()].reduce((m, l) => m + l.length, 0), 0);
  const nearest = dates.length ? addDays(start, dates[0]) : null;
  const weekendDates = dates.filter((i) => isWeekendStay(addDays(start, i)));
  const recent = (recentByForest.get(f.id) || []).sort((a, b) => b.at.localeCompare(a.at) || a.iso.localeCompare(b.iso));
  const newNow = new Set(recent.filter((c) => c.at === generatedAt).map((c) => `${c.g.kind}:${c.iso}`));
  const pol = policyInfo(f.policy, generatedAt, NOW);
  const prices = kinds.map((k) => [k, weekendPrice(f, k)]).filter(([, p]) => p != null);

  const rows = dates.slice(0, 60).map((i) => {
    const iso = addDays(start, i);
    const cells = kinds.map((k) => {
      const n = av[k]?.get(i)?.length || 0;
      return `<td>${n ? `<span class="num">${n}</span>${k === '01' ? '실' : '곳'}${newNow.has(`${k}:${iso}`) ? '<span class="new">NEW</span>' : ''}` : '<span class="fsub">-</span>'}</td>`;
    }).join('');
    return `<tr data-d="${iso}"><td><span class="${isWeekendStay(iso) ? 'rest' : ''}">${mdw(iso)}</span>${HOLIDAYS[iso] ? ` <span class="fsub">${esc(HOLIDAYS[iso])}</span>` : ''}</td>${cells}</tr>`;
  }).join('');

  const desc = `${f.name}(${f.sidoName} ${f.sigungu}) ${kinds.map(kindName).join('·')} 예약 빈자리와 취소표를 날짜별로 정리했습니다. ` +
    (nearest ? `가장 가까운 빈자리 ${mdw(nearest)}, 예약가능 ${total.toLocaleString()}건.` : '지금은 예약가능한 날짜가 없습니다.') + ' 하루 여러 번 갱신.';
  const nearby = status.forests.filter((x) => x.sido === f.sido && x.id !== f.id)
    .map((x) => ({ x, n: [...Object.values(AV.get(x.id))].reduce((m, mp) => m + mp.size, 0) }))
    .sort((a, b) => b.n - a.n).slice(0, 12);

  const body = `
<p class="crumb"><a href="/">홈</a> › <a href="/forest/">휴양림</a> › <a href="/vacancy/${reg?.slug}/">${esc(reg?.name || f.sidoName)}</a></p>
<h1>${esc(f.name)} 빈자리·예약 현황</h1>
<p class="lead"><span class="badge">${esc(f.type)}</span> ${esc(f.addr || `${f.sidoName} ${f.sigungu}`)}${f.tel ? ` · <a href="tel:${esc(f.tel)}">${esc(f.tel)}</a>` : ''}</p>
${stampLine}
<div class="cards">
  ${kinds.map((k) => `<div class="card"><div class="k">${kindName(k)}</div><div class="v">${countOf(k)}<small>${k === '01' ? '실' : '곳'}</small></div></div>`).join('')}
  <div class="card"><div class="k">예약가능 객실·날짜</div><div class="v">${total.toLocaleString()}<small>건</small></div></div>
  <div class="card"><div class="k">가장 가까운 빈자리</div><div class="v">${nearest ? mdw(nearest) : '없음'}</div></div>
  <div class="card"><div class="k">주말(금·토·연휴 전날) 빈자리</div><div class="v">${weekendDates.length}<small>일</small></div></div>
  ${prices.map(([k, p]) => `<div class="card"><div class="k">${kindName(k)} 주말 1박 평균</div><div class="v">${fmtWon(p)}</div></div>`).join('')}
  ${kinds.map((k) => { const r = rateOf(f, k); return r.we != null || r.wd != null ? `<div class="card"><div class="k">${kindName(k)} 예약률(주말/평일)</div><div class="v">${r.we ?? '-'}%<small>/ ${r.wd ?? '-'}%</small></div></div>` : ''; }).join('')}
</div>
${forestRank(f.id)}
${noCampBooking(f) ? `<p class="note">${CAMP_NOTE}</p>` : ''}
<div class="actions">
  <a class="btn primary" href="/?forest=${encodeURIComponent(f.id)}">객실별 날짜 자세히 보기</a>
  ${favButton(f.id, esc)}
  <button type="button" class="btn alert" data-alert="${alertAttr({ label: `${f.name} 빈자리`, filters: [{ key: 'forestId', op: 'eq', value: f.id }] })}">🔔 빈자리 알림 받기</button>
  <a class="btn" href="${esc(reserveUrl(f.url))}" target="_blank" rel="noopener" data-ga-item="${esc(f.name)}">숲나들e에서 예약 ↗</a>
  ${homepageButton(f.url, esc)}
</div>
${FAV_NOTE}
${FAV_JS}
<div class="fgrid">
<aside class="fside">
${trendSection(HISTORY, f.id, kinds, kindName)}
${rulesSection(f, pol, generatedAt)}${pol ? POLICY_JS : ''}
</aside>
<div class="fmain">
${recent.length ? `<h2>최근 새로 빈 자리 <span class="fsub">(최근 72시간 안에 예약완료·대기에서 예약가능으로 바뀐 자리, 지금도 비어 있음)</span></h2>
<ul class="flist">${recent.slice(0, 12).map((c) => `<li data-d="${c.iso}"><b>${mdw(c.iso)}</b> ${esc(c.g.cls)} ${esc(c.g.name)}${c.at === generatedAt ? '<span class="new">NEW</span>' : ''}<div class="fsub">${kstFmt(c.at)} 수집에서 확인</div></li>`).join('')}</ul>` : ''}
<h2>날짜별 빈자리 <span class="fsub">(체크인 날짜 기준 1박, 빨간 날짜는 주말·연휴 숙박)</span></h2>
${dates.length ? `<table><thead><tr><th>체크인</th>${kinds.map((k) => `<th>${kindName(k)} 예약가능</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
${dates.length > 60 ? `<p class="fsub">외 ${dates.length - 60}일 더 있음 — <a href="/?forest=${encodeURIComponent(f.id)}">전체 보기</a></p>` : ''}` : '<p class="note">지금은 숲나들e에 예약가능으로 표시된 날짜가 없습니다. 취소가 나오면 알림으로 받아 보세요.</p>'}
${roomsSection(f, generatedAt)}
${TOP.has(f.id) ? detailSection(f, generatedAt) : ''}
</div>
</div>
${nearby.length ? `<h2>${esc(reg?.name || f.sidoName)}의 다른 휴양림</h2><ul class="flist">${nearby.map(({ x, n }) => `<li><a href="${forestUrl(x)}">${esc(x.name)}</a><div class="fsub">${esc(x.sigungu)} · 빈자리 ${n}일</div></li>`).join('')}</ul>` : ''}
${cur.relatedHtml(f)}
`;
  const ld = [{
    '@context': 'https://schema.org', '@type': 'LodgingBusiness', name: f.name, url: f.url || SITE + forestUrl(f),
    ...(f.tel ? { telephone: f.tel } : {}),
    address: { '@type': 'PostalAddress', streetAddress: f.addr || undefined, addressRegion: f.sidoName, addressLocality: f.sigungu, addressCountry: 'KR' },
    ...(f.lat != null ? { geo: { '@type': 'GeoCoordinates', latitude: f.lat, longitude: f.lng } } : {}),
    ...(f.checkin ? { checkinTime: f.checkin } : {}), ...(f.checkout ? { checkoutTime: f.checkout } : {}),
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: '숲가자', item: SITE + '/' },
      { '@type': 'ListItem', position: 2, name: '휴양림', item: SITE + '/forest/' },
      { '@type': 'ListItem', position: 3, name: f.name, item: SITE + forestUrl(f) },
    ],
  }];
  write(`forest/${f.id}`, page({ urlPath: forestUrl(f), title: `${f.name} 빈자리·예약 현황 (${f.sidoName} ${f.sigungu}) · 숲가자`, description: desc, body, jsonld: ld }));
  urls.push({ loc: forestUrl(f), freq: 'daily', pri: '0.7' });
}

// ---- 4. 휴양림 전체 목록 ----
{
  const body = `
<p class="crumb"><a href="/">홈</a> › 휴양림</p>
<h1>전국 자연휴양림 ${status.forests.length}곳 빈자리 현황</h1>
<p class="lead">숲나들e에서 예약을 받는 국립·공립·사립 자연휴양림을 지역별로 모았습니다. 휴양림을 누르면 날짜별 빈자리와 예약 오픈 일정을 볼 수 있습니다.</p>
${stampLine}
${statsTable.linkHtml}
${cur.chipNav('')}
${REGIONS.map((r) => {
    const fs_ = status.forests.filter((f) => f.sido === r.code).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (!fs_.length) return '';
    return `<h2 id="${r.slug}">${esc(r.name)} <span class="fsub">${fs_.length}곳 · <a href="/vacancy/${r.slug}/this-weekend/">이번 주말 빈자리</a></span></h2>
<ul class="flist">${fs_.map((f) => { const n = Object.values(AV.get(f.id)).reduce((m, mp) => m + mp.size, 0); return `<li><a href="${forestUrl(f)}">${esc(f.name)}</a><div class="fsub">${esc(f.type)} · ${esc(f.sigungu)} · 빈자리 ${n ? `${n}일` : '없음'}</div></li>`; }).join('')}</ul>`;
  }).join('\n')}`;
  write('forest', page({ urlPath: '/forest/', title: `전국 자연휴양림 ${status.forests.length}곳 빈자리 현황 · 숲가자`, description: `전국 국립·공립·사립 자연휴양림 ${status.forests.length}곳을 지역별로 모아 휴양림마다 숙소·야영장 예약 빈자리와 예약 오픈 일정을 정리했습니다. 하루 여러 번 갱신.`, body }));
  urls.push({ loc: '/forest/', freq: 'daily', pri: '0.8' });
}

// ---- 5. 지역·시기 랜딩 ----
const ALL = { code: '', slug: 'all', name: '전국', short: '전국' };
const landingLists = new Map(); // `${지역 slug}:${시기 slug}` → 빈자리 있는 휴양림 목록(weekend.json 에 씀)
const landingCount = new Map(); // `${지역 slug}:${시기 slug}` → 빈자리 있는 휴양림 수(llms.txt 요약에 씀)
for (const r of [ALL, ...REGIONS]) {
  for (const p of PERIODS) {
    if (r === ALL && !p.slug) continue; // 전국 전체 기간은 홈과 같다
    const lo = diff(start, p.from), hi = diff(start, p.to);
    const list = [];
    for (const f of status.forests) {
      if (r.code && f.sido !== r.code) continue;
      const av = AV.get(f.id);
      const byDate = [];
      for (let i = Math.max(lo, first); i <= hi; i++) {
        const iso = addDays(start, i);
        if (p.weekend && !isWeekendStay(iso)) continue;
        const a = av['01']?.get(i)?.length || 0, b = av['02']?.get(i)?.length || 0;
        if (a || b) byDate.push({ iso, a, b });
      }
      if (byDate.length) list.push({ f, byDate, n: byDate.reduce((m, d) => m + d.a + d.b, 0) });
    }
    list.sort((x, y) => y.n - x.n);
    landingCount.set(`${r.slug}:${p.slug}`, list.length);
    landingLists.set(`${r.slug}:${p.slug}`, list);
    const when = p.slug ? `${p.name}(${mdw(p.from)}${p.to !== p.from ? `~${mdw(p.to)}` : ''} 체크인)` : '';
    const title = p.slug ? `${p.name} ${r.name} 자연휴양림 빈자리` : `${r.name} 자연휴양림 빈자리·취소표`;
    const urlPath = `/vacancy/${r.slug}/${p.slug ? p.slug + '/' : ''}`;
    const appQs = new URLSearchParams({ ...(r.code ? { sidos: r.code } : {}), from: p.from, to: p.to, ...(p.weekend ? { weekend: '1' } : {}) }).toString();
    const alertFilters = [
      ...(r.code ? [{ key: 'region', op: 'eq', value: status.forests.find((f) => f.sido === r.code)?.sidoName }] : []),
      { key: 'date', op: 'between', value: [p.from, p.to] },
      ...(p.weekend ? [{ key: 'weekend', op: 'eq', value: true }] : []),
    ];
    // 이동 경로. 마지막 칸이 이 페이지이고, /vacancy/all/ 페이지는 없어 전국은 시기와 한 칸으로 적는다
    const trail = [
      { name: '홈', path: '/' },
      { name: '휴양림', path: '/forest/' },
      ...(r === ALL ? [{ name: `${r.name} ${p.name}`, path: urlPath }] : [{ name: r.name, path: `/vacancy/${r.slug}/` }, ...(p.slug ? [{ name: p.name, path: urlPath }] : [])]),
    ];
    const listed = list.slice(0, 80);
    const jsonld = [{
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: trail.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: i ? x.name : '숲가자', item: SITE + x.path })),
    }, ...(listed.length ? [{
      '@context': 'https://schema.org', '@type': 'ItemList', name: title,
      itemListElement: listed.map(({ f }, i) => ({ '@type': 'ListItem', position: i + 1, name: f.name, ...(HAS_PAGE.has(f.id) ? { url: SITE + forestUrl(f) } : {}) })),
    }] : [])];
    const body = `
<p class="crumb">${[...trail.slice(0, -1).map((x) => `<a href="${x.path}">${esc(x.name)}</a>`), esc(trail.at(-1).name)].join(' › ')}</p>
<h1>${esc(title)}</h1>
<p class="lead">${p.slug ? `${when} ` : ''}${esc(r.name)} 자연휴양림 숙소·야영장 중 숲나들e에 예약가능으로 나온 곳 <b>${list.length}곳</b>(${kstTime} 기준)입니다. 빈자리가 많은 순으로 정리했습니다.</p>
${stampLine}
<h2>다른 시기·지역 보기</h2>
<nav class="chips" aria-label="시기">${PERIODS.filter((q) => r !== ALL || q.slug).map((q) => `<a href="/vacancy/${r.slug}/${q.slug ? q.slug + '/' : ''}"${q === p ? ' aria-current="page"' : ''}>${q.slug ? q.name : '전체 기간'}</a>`).join('')}</nav>
<nav class="chips" aria-label="지역" style="margin-top:8px">${[ALL, ...REGIONS].filter((x) => x !== ALL || p.slug).map((x) => `<a href="/vacancy/${x.slug}/${p.slug ? p.slug + '/' : ''}"${x === r ? ' aria-current="page"' : ''}>${esc(x.name)}</a>`).join('')}</nav>
${cur.chipNav('')}
<div class="actions">
  <a class="btn primary" href="/?${esc(appQs)}">조건 그대로 숲가자에서 보기</a>
  <button type="button" class="btn alert" data-alert="${alertAttr({ label: `${r.name} 휴양림${p.slug ? ` · ${md(p.from)}~${md(p.to)} 주말` : ''} 빈자리`, filters: alertFilters })}">🔔 빈자리 알림 받기</button>
</div>
${r === ALL && p.slug === 'this-weekend' ? weekly.linkHtml : ''}
${p.slug ? '' : ranks.vacancyHtml(r.slug)}
<h2>빈자리가 있는 휴양림</h2>
${list.length ? `<table><thead><tr><th>휴양림</th><th>빈자리(체크인 날짜 · 숙소/야영장)</th></tr></thead><tbody>
${listed.map(({ f, byDate }) => `<tr><td><a href="${forestUrl(f)}"><b>${esc(f.name)}</b></a><div class="fsub">${esc(f.type)} · ${esc(f.sigungu)}</div></td><td>${byDate.slice(0, 8).map((d) => `<div data-d="${d.iso}"><span class="${isWeekendStay(d.iso) ? 'rest' : ''}">${mdw(d.iso)}</span> ${d.a ? `숙소 <span class="num">${d.a}</span>` : ''}${d.a && d.b ? ' · ' : ''}${d.b ? `야영 <span class="num">${d.b}</span>` : ''}</div>`).join('')}${byDate.length > 8 ? `<div class="fsub">외 ${byDate.length - 8}일</div>` : ''}</td></tr>`).join('\n')}
</tbody></table>${list.length > 80 ? `<p class="fsub">외 ${list.length - 80}곳은 <a href="/?${esc(appQs)}">숲가자에서 보기</a></p>` : ''}` : '<p class="note">지금은 이 조건에 예약가능한 자리가 없습니다. 취소표가 나오면 알림으로 받아 보세요.</p>'}
`;
    const desc = `${p.slug ? when + ' ' : ''}${r.name} 자연휴양림 숙소·야영장 예약 빈자리 ${list.length}곳을 빈자리 많은 순으로 정리했습니다. 숲나들e 예약현황을 하루 여러 번 모아 갱신합니다.`;
    write(urlPath.slice(1, -1), page({ urlPath, title: `${title} · 숲가자`, description: desc, body, jsonld }));
    urls.push({ loc: urlPath, freq: 'hourly', pri: p.slug ? '0.7' : '0.6' });
  }
}

// ---- 6. FAQ 페이지 FAQPage 구조화 데이터(질문·답 원문에서 생성) ----
{
  const file = path.join(DIST, 'faq.html');
  const html = fs.readFileSync(file, 'utf8');
  const strip = (x) => x.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const qa = [...html.matchAll(/<details class="item"><summary>([\s\S]*?)<\/summary><div class="a">([\s\S]*?)<\/div><\/details>/g)]
    .map(([, q, a]) => ({ '@type': 'Question', name: strip(q), acceptedAnswer: { '@type': 'Answer', text: strip(a.replace(/<p class="src">[\s\S]*?<\/p>/g, '')) } }));
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa };
  fs.writeFileSync(file, html.replace('<!--FAQ_JSONLD-->', `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`));
  console.log(`FAQPage 질문 ${qa.length}개`);
}

// ---- 6-0. public 의 손으로 쓴 페이지에 공통 글꼴·머리글을 끼운다 ----
for (const [file, current] of [['about.html', '/about'], ['faq.html', '/faq.html'], ['privacy.html', '/privacy'], ['terms.html', '/terms'], ['404.html', '/404']]) {
  const target = path.join(DIST, file);
  if (fs.existsSync(target)) fs.writeFileSync(target, fillShell(fs.readFileSync(target, 'utf8'), { current, stats: statsEnabled(STATS_FILE) }));
}

// ---- 6-1. 소개 페이지와 홈 초기 HTML (이슈 #20) ----
// about.html 은 휴양림 수를 빌드 때 채운다. 홈(index.html)은 JS 없이도 서비스 설명·지역별 휴양림 링크·사업자 푸터가 보이게 한다.
{
  const n = String(status.forests.length);
  const aboutFile = path.join(DIST, 'about.html');
  fs.writeFileSync(aboutFile, fs.readFileSync(aboutFile, 'utf8').replaceAll('{{FOREST_COUNT}}', n));
  const regionLists = REGIONS.map((r) => {
    const fs_ = status.forests.filter((f) => f.sido === r.code).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (!fs_.length) return '';
    return `<h3 style="font-size:15px;margin:16px 0 4px;color:#1d2420"><a href="/vacancy/${r.slug}/" style="color:inherit">${esc(r.name)}</a> (${fs_.length}곳)</h3><p style="margin:0;font-size:14px">${fs_.map((f) => `<a href="${forestUrl(f)}">${esc(f.name)}</a>`).join(' · ')}</p>`;
  }).join('');
  const home = `<section style="max-width:760px;margin:0 auto;padding:0 16px 32px;color:#4b5650;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;line-height:1.7;font-size:15px">
<h2 style="font-size:18px;color:#1d2420">숲가자는 이런 서비스입니다</h2>
<p>숲가자는 전국 자연휴양림 ${n}곳의 숙소·야영장 예약 빈자리를 한곳에 모아 보여 주는 <b>비공식 참고용</b> 서비스입니다. 숲나들e(foresttrip.go.kr)에 공개된 월별 예약현황을 하루 여러 번 모으며, 마지막 갱신 ${esc(kstTime)} 기준입니다. 이 사이트는 예약 대행이 아니며 결제도 없습니다. 예약은 숲나들e에서 직접 하세요. <a href="/about">서비스 소개</a> · <a href="/faq.html">자주 묻는 질문</a></p>
<h2 style="font-size:18px;color:#1d2420">이용 방법</h2>
<ol style="padding-left:20px"><li>지역과 기간(예: 이번 주말)을 고릅니다.</li><li>숙소와 야영장 중 원하는 것과 인원을 정합니다.</li><li>목록·지도·달력·월간 그리드로 빈자리를 확인하고, 예약은 숲나들e에서 합니다.</li></ol>
<p>바로 가기: <a href="/vacancy/all/this-weekend/">이번 주말 빈자리</a> · <a href="/vacancy/all/next-weekend/">다음 주말 빈자리</a> · <a href="/forest/">휴양림 전체 목록</a></p>
${statsEnabled(STATS_FILE) ? '<p>지금 예약률이 높은 곳이 궁금하면: <a href="/rank/">휴양림 순위</a> · <a href="/stats/">전체 비교표</a></p>' : ''}
${cur.pages.length ? `<p>시즌·테마 모음: ${cur.pages.map((p) => `<a href="${p.urlPath}">${esc(p.name)}</a>`).join(' · ')}</p>` : ''}
<h2 style="font-size:18px;color:#1d2420">지역별 휴양림</h2>
${regionLists}
<p style="margin-top:28px;padding-top:12px;border-top:1px solid #e2e0d6;font-size:13px;color:#646e68"><a href="/about">소개</a> · <a href="/privacy">개인정보처리방침</a> · <a href="/terms">이용약관</a> · <a href="/network">운영자의 다른 서비스</a></p>
<p style="font-size:13px;color:#646e68"><b>사업자 정보</b> · 대표: 홍지혜(넥스트웨이브) · 사업자등록번호: 311-11-67514</p>
</section>`;
  const idx = path.join(DIST, 'index.html');
  const html = fs.readFileSync(idx, 'utf8');
  if (!html.includes('<!--HOME_STATIC-->')) throw new Error('index.html 에 HOME_STATIC 자리가 없음');
  fs.writeFileSync(idx, html.replace('<!--HOME_STATIC-->', home));
}

// ---- 6-2. 데이터 인사이트 (이슈 #23) ----
{
  const stats = computeStats(status, { first, dow, dateOf: (i) => addDays(start, i), regionName: (c) => REGIONS.find((r) => r.code === c)?.name });
  const body = insightsBody({
    esc, DOW, forestUrl, kstTime, stats, series: historySeries(HISTORY), forestCount: status.forests.length,
    rangeText: stats.firstISO ? `${md(stats.firstISO)} ~ ${md(stats.lastISO)}` : '',
  }).replace('<h2>수집 이력</h2>', (h) => `${ranks.insightsHtml}\n${h}`) + weekly.linkHtml + statsTable.linkHtml; // 순위 링크는 '휴양림 10곳' 목록 바로 아래
  write('insights', page({
    urlPath: '/insights/',
    title: '자연휴양림 빈자리 데이터 인사이트 · 숲가자',
    description: '전국 자연휴양림 예약 현황을 체크인 요일·월·지역별로 집계한 마감률. 집계 기간·산식·표본 수와 한계를 함께 적었습니다.',
    body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: '자연휴양림 빈자리 데이터 인사이트', dateModified: generatedKST, inLanguage: 'ko', publisher: { '@type': 'Organization', name: '숲가자', url: SITE + '/' }, mainEntityOfPage: SITE + '/insights/' }],
  }));
}

// ---- 6-3. 시즌 랜딩·허브 쓰기 (이슈 #36) ----
const curUrls = [];
for (const p of cur.pages) {
  write(p.urlPath.slice(1, -1), page({ urlPath: p.urlPath, title: p.title, description: p.description, body: p.body, jsonld: p.jsonld }));
  curUrls.push({ loc: p.urlPath, freq: p.freq, pri: p.pri });
}
// 노출이 막 끝난 시즌은 404 대신 종료 안내(noindex, sitemap·llms 제외)
for (const p of cur.expired) {
  write(p.urlPath.slice(1, -1), page({ urlPath: p.urlPath, title: p.title, description: p.description, body: p.body, jsonld: p.jsonld })
    .replace('<meta name="viewport"', '<meta name="robots" content="noindex,follow" />\n<meta name="viewport"'));
}

// ---- 6-4. 예약 오픈·추첨 일정 쓰기 (이슈 #38) ----
write('reservation', page({ urlPath: resv.urlPath, title: resv.title, description: resv.description, body: resv.body, jsonld: resv.jsonld }));

// ---- 6-5. 주간 리포트 쓰기 (이슈 #63) ----
// 세 통계 화면은 넓은 틀과 같은 메뉴를 쓴다(이슈 #83). 메뉴는 만든 화면만 가리킨다
const statsLinks3 = [[weekly, '/weekly/', '주간 리포트'], [ranks, '/rank/', '순위'], [statsTable, '/stats/', '비교표']]
  .filter(([x]) => x.pages.length).map(([, p, label]) => ({ path: p, label }));
const statsHtml = (p) => page({ ...p, css: STATS_CSS + DASH_CSS, body: statsMenu(statsLinks3, p.urlPath) + p.body });
for (const p of weekly.pages) write(p.urlPath.slice(1, -1), statsHtml(p));
for (const p of ranks.pages) write(p.urlPath.slice(1, -1), statsHtml(p)); // 상시 순위(이슈 #64)

// ---- 6-6. 통계 조회 화면 쓰기 (이슈 #65) ----
for (const p of statsTable.pages) write(p.urlPath.slice(1, -1), statsHtml(p));

// ---- 7. sitemap ----
const today = generatedKST.slice(0, 10);
const statsUrls = weekly.pages.map((p) => ({ loc: p.urlPath, freq: p.freq, pri: p.pri })); // 통계 페이지(꺼져 있으면 빈 배열)
statsUrls.push(...ranks.pages.map((p) => ({ loc: p.urlPath, freq: p.freq, pri: p.pri })));
statsUrls.push(...statsTable.pages.map((p) => ({ loc: p.urlPath, freq: p.freq, pri: p.pri })));
const fixed = [
  { loc: '/', freq: 'hourly', pri: '1.0' },
  { loc: '/about', freq: 'monthly', pri: '0.6' },
  { loc: '/insights/', freq: 'daily', pri: '0.5' },
  { loc: resv.urlPath, freq: resv.freq, pri: resv.pri },
  { loc: '/faq.html', freq: 'monthly', pri: '0.5' },
  { loc: '/privacy', freq: 'yearly', pri: '0.2' },
  { loc: '/terms', freq: 'yearly', pri: '0.2' },
];
const sm = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...fixed, ...urls, ...curUrls].concat(statsUrls).map((u) => `  <url><loc>${esc(SITE + u.loc)}</loc>${u.freq === 'yearly' || u.freq === 'monthly' ? '' : `<lastmod>${today}</lastmod>`}<changefreq>${u.freq}</changefreq><priority>${u.pri}</priority></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sm);

// ---- 7-2. 이번 주말 빈자리 JSON (이슈 #44) ----
{
  const weekends = {};
  for (const [key, slug] of [['this', 'this-weekend'], ['next', 'next-weekend']]) {
    const p = PERIODS.find((x) => x.slug === slug);
    weekends[key] = {
      name: p.name, from: p.from, to: p.to,
      regions: [ALL, ...REGIONS].map((r) => ({ slug: r.slug, name: r.name, forests: landingCount.get(`${r.slug}:${p.slug}`) ?? 0 })),
      list: (landingLists.get(`all:${p.slug}`) || []).map(({ f, n, byDate }) => ({ f, n, byDate: byDate.map((d) => ({ ...d, wd: DOW[dow(d.iso)] })) })),
    };
  }
  fs.mkdirSync(path.join(DIST, 'data/ai'), { recursive: true });
  fs.writeFileSync(path.join(DIST, 'data/ai/weekend.json'), JSON.stringify(buildWeekendJson({ site: SITE, generatedAt: generatedKST, weekends }), null, 1));
}

// ---- 8. llms.txt (이슈 #1) ----
{
  const openDays = (f) => Object.values(AV.get(f.id)).reduce((m, mp) => m + mp.size, 0);
  const llms = buildLlmsTxt({
    site: SITE,
    updatedKST: `${generatedKST.slice(0, 10)} ${generatedKST.slice(11, 16)} KST`,
    range: { from: firstISO, to: addDays(start, status.days - 1), days: status.days - first },
    forests: status.forests.length,
    goods: status.forests.reduce((n, f) => n + f.goods.length, 0),
    available: [...AV.values()].reduce((n, av) => n + Object.values(av).reduce((m, mp) => m + [...mp.values()].reduce((k, l) => k + l.length, 0), 0), 0),
    weekends: { this: { from: PERIODS[1].from, to: PERIODS[1].to }, next: { from: PERIODS[2].from, to: PERIODS[2].to } },
    regions: REGIONS.map((r) => {
      const fs_ = status.forests.filter((f) => f.sido === r.code);
      return { name: r.name, code: r.code, slug: r.slug, forests: fs_.length, open: fs_.filter((f) => openDays(f) > 0).length,
        thisWeekend: landingCount.get(`${r.slug}:this-weekend`) ?? 0, nextWeekend: landingCount.get(`${r.slug}:next-weekend`) ?? 0 };
    }),
    guides: cur.pages.map((p) => ({ name: p.name, path: p.urlPath, desc: p.description })).concat({ name: resv.name, path: resv.urlPath, desc: resv.description }, weekly.guides, ranks.guides, statsTable.guides),
    nation: { thisWeekend: landingCount.get('all:this-weekend') ?? 0, nextWeekend: landingCount.get('all:next-weekend') ?? 0 },
  });
  fs.writeFileSync(path.join(DIST, 'llms.txt'), llms);
}

console.log(`상시 순위 ${ranks.pages.length}쪽: ${ranks.pages.map((p) => p.urlPath).join(' ')}`);
const kb = (f) => (fs.statSync(path.join(DIST, f)).size / 1024).toFixed(0) + 'KB';
console.log(`정적 생성: 알림 피드 ${feedItems.length}건(${kb('alerts-feed.json')}) · 휴양림 페이지 ${pageForests.length} · 건너뜀 ${skippedForests.length}${skippedForests.length ? `(${skippedForests.map((f) => f.name).join(', ')}: 객실·예약 데이터 없음)` : ''} · 랜딩 ${urls.length - pageForests.length - 1} · 시즌·허브 ${curUrls.length} · 주간 리포트 ${weekly.pages.length} · sitemap ${fixed.length + urls.length + curUrls.length + statsUrls.length}개 URL · llms.txt ${kb('llms.txt')}`);
