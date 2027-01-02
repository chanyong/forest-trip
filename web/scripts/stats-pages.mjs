// 통계 페이지(/weekly/ · /rank/ · /stats/) 공용: 켜기·끄기, 주간 스냅샷 읽기, 순위 표, 공통 안내문 (이슈 #61, #63)
// 순위 계산은 src/lib/rank.mjs 가 하고 여기서는 그리기만 한다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rank, MIN_SAMPLE } from '../src/lib/rank.mjs';

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CONFIG = path.join(WEB, 'src/lib/stats-pages.json');
const config = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** 통계 페이지 전체 스위치. false 면 페이지, sitemap·llms.txt 줄, 내부 링크를 모두 만들지 않는다 */
export const statsEnabled = (file = CONFIG) => config(file).enabled === true;

/** 네이버 별점 순위·열만 끄는 스위치(이용 조건 미확인, 이슈 #61). 통계 페이지가 꺼져 있으면 함께 false */
export const ratingEnabled = (file = CONFIG) => statsEnabled(file) && config(file).naverRating === true;

/** 별점을 담은 스냅샷인지(옛 파일에는 naver·naverAt 이 없다) */
export const hasRating = (snapshot) => !!snapshot.naverAt && snapshot.forests.some((f) => f.naver);

/** data/weekly 의 스냅샷을 오래된 주부터. 폴더가 없으면 빈 배열, 깨진 파일은 건너뛴다(빌드는 계속) */
export function readWeekly(dir) {
  let names;
  try { names = fs.readdirSync(dir); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  return names.filter((n) => /^\d{4}-W\d{2}\.json$/.test(n)).sort().flatMap((n) => {
    try { return [JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'))]; }
    catch (e) { console.warn(`주간 스냅샷 ${n} 읽기 실패: ${e.message}`); return []; }
  });
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const num = (n) => Number(n).toLocaleString('en-US');

// 수집값 정적 페이지는 수집마다가 아니라 12시간 구간당 한 번 다시 만든다(#46, #61 결정 6)
export const REBUILD = '이 페이지는 하루 두 번 다시 만듭니다. 지금 빈자리는 <a href="/">빈자리 찾기</a>에서 확인하세요.';
export const REBUILD_LINE = `<p class="fsub">${REBUILD}</p>`;

// 추첨·아직 열리지 않은 칸이 '완료'로 섞여 들어간 주간 스냅샷(이슈 #86). collector/recount.mjs 가 만든다
const MISCOUNTED = JSON.parse(fs.readFileSync(path.join(WEB, 'src/lib/miscounted-weeks.json'), 'utf8'));

/** 그 스냅샷에 틀린 칸이 섞였으면 { week, notOpen, lottery }, 아니면 null */
export function miscounted(snapshot) {
  const m = MISCOUNTED[snapshot?.week];
  return m && m.at === snapshot.generatedAt ? { week: snapshot.week, ...m } : null;
}

/** 틀린 칸이 섞인 주를 쓰는 화면의 안내 한 줄. weeks: [[화면에 쓸 이름, 스냅샷]]. 해당이 없으면 빈 문자열 */
export function miscountNote(weeks) {
  const parts = weeks.flatMap(([label, s]) => {
    const m = miscounted(s);
    if (!m) return [];
    const counts = [m.notOpen && `아직 열리지 않은 칸 ${num(m.notOpen)}건`, m.lottery && `추첨 칸 ${num(m.lottery)}건`].filter(Boolean);
    return [`${label}(${counts.join(', ')})`];
  });
  if (!parts.length) return '';
  return `<details class="note miscount"><summary><b>예약률이 실제보다 높게 나온 자료입니다.</b></summary>${parts.join(', ')}이 '완료'로 섞여 계산됐습니다.</details>`;
}

export const NO_COMPARE = '지난주 자료가 정확하지 않아 비교하지 않습니다';
/** 두 주 가운데 하나라도 틀린 칸이 섞였으면 전주 대비를 내지 않는다(틀린 값과 견주면 한꺼번에 내려간 것처럼 보인다) */
export const blockedCompare = (prev, snap) => !!(miscounted(prev) || miscounted(snap));

/** ISO 시각 → KST 의 { year, month, day, time:'HH:MM' } */
export function kst(iso) {
  const k = new Date(Date.parse(iso) + 9 * 3600e3).toISOString();
  return { year: +k.slice(0, 4), month: +k.slice(5, 7), day: +k.slice(8, 10), time: k.slice(11, 16) };
}

/** 숫자 곁에 붙이는 짧은 기준 시각(이슈 #103): '1/1 19:04 기준' */
export function stampOf(snapshot) {
  const t = kst(snapshot.generatedAt);
  return `${t.month}/${t.day} ${t.time} 기준`;
}

/** rank() 결과에서 top 위까지(동률 포함), 최대 max 줄. cut 은 같은 순위인데 줄 수 때문에 빠진 곳 수 */
export function topRows(items, { top = 10, max = 20 } = {}) {
  const within = items.filter((r) => r.rank <= top);
  return { rows: within.slice(0, max), cut: Math.max(0, within.length - max) };
}

export function median(values) {
  const xs = [...values].sort((a, b) => a - b);
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : Math.round(((xs[mid - 1] + xs[mid]) / 2) * 10) / 10;
}

/** 비율 막대. 숫자 옆에 두는 그림이라 글자가 없고 화면 읽기에서 뺀다. percent 는 0~100 */
export const bar = (percent, tone = '') => `<span class="bar${tone ? ` ${tone}` : ''}" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, percent))}%"></i></span>`;

/** 세 통계 화면을 오가는 메뉴. links: [{path,label}], current: 지금 주소 */
export function statsMenu(links, current) {
  if (!links.length) return '';
  return `<nav class="stabs" aria-label="통계 화면">${links.map((l) => `<a href="${l.path}"${current.startsWith(l.path) ? ' aria-current="page"' : ''}>${esc(l.label)}</a>`).join('')}</nav>\n`;
}

/**
 * 순위 표(순위·휴양림·지역·값·객실·날짜 수). 동률은 rank() 가 준 같은 순위를 그대로 쓴다.
 * @param {object} o
 * @param {object[]} o.rows   topRows().rows
 * @param {number} [o.cut]
 * @param {string} o.valueHead
 * @param {(r:object)=>string} o.value  값 칸 HTML
 * @param {(f:object)=>string} o.name   휴양림 칸 HTML(forestCell)
 * @param {number} [o.fold]   처음에 보여 주는 줄 수. 나머지는 '더 보기' 안에 둔다(HTML 에는 모두 있다)
 */
export function rankTable({ rows, cut = 0, valueHead, value, name, sampleHead = '객실·날짜 수', fold = 5 }) {
  if (!rows.length) return '<p class="note">해당하는 곳이 없습니다.</p>';
  const head = `<thead><tr><th class="c-rank">순위</th><th class="c-name">휴양림</th><th class="c-reg">지역</th><th class="c-val">${esc(valueHead)}</th><th class="c-n">${esc(sampleHead)}</th></tr></thead>`;
  const tr = (r) => `<tr data-id="${esc(r.id)}"><td>${r.rank}</td><td class="nm" data-rg="${esc(r.sidoName)} ${esc(r.sigungu)}">${name(r)}</td><td class="reg">${esc(r.sidoName)}<br>${esc(r.sigungu)}</td><td class="val">${value(r)}</td><td class="smp">${num(r.sample)}</td></tr>`;
  const table = (list) => `<table class="rank stbl">${head}<tbody>\n${list.map(tr).join('\n')}\n</tbody></table>`;
  const rest = rows.slice(fold);
  const more = rest.length ? `\n<details class="more"><summary>나머지 ${num(rest.length)}곳 펼치기</summary>\n${table(rest)}\n</details>` : '';
  return `${table(rows.slice(0, fold))}${more}${cut ? `\n<p class="fsub">같은 순위 ${num(cut)}곳을 더 표에서 줄였습니다.</p>` : ''}`;
}

/** 휴양림 칸: 이름(휴양림 페이지가 있는 곳만 링크)과 '빈자리 보기' */
export function forestCell(f, hasPage) {
  const id = encodeURIComponent(f.id);
  const label = `<b>${esc(f.name)}</b>`;
  return `${hasPage(f.id) ? `<a href="/forest/${id}">${label}</a>` : label}<div class="fsub"><a href="/?forest=${id}">빈자리 보기</a></div>`;
}

/**
 * 숙소 주말 예약률 집계에서 뺀 곳의 내역. 전체 − 집계 = short + noData
 * short: 받는 칸이 기준 미만(0칸 포함), noData: 숙소 예약 자료가 없는 곳(야영장만 있거나 객실 자료 없음)
 */
export function weekendLeftOut(snapshot, sido) {
  const total = snapshot.forests.filter((f) => !sido || f.sido === sido).length;
  const { items, excluded } = rank(snapshot, { metric: 'weekend', kind: '01', sido });
  return { total: total - items.length, short: excluded, noData: total - items.length - excluded };
}

/**
 * 통계 페이지 공통 안내문. 숫자를 뺀 문장은 페이지마다 같다.
 * @param {object} o
 * @param {string} o.asOf       기준 시각(화면에 쓸 글)
 * @param {{total:number,short:number,noData:number}} o.leftOut  weekendLeftOut() 결과
 */
export function statsNotice({ asOf, leftOut, extra = '' }) {
  return `<details class="basisbox" id="how"><summary>자료 기준</summary>
${extra}
<section class="stats-notice">
<h2>산식과 한계</h2>
<ul><li><b>예약률 산식</b>: (대기 + 예약완료) ÷ (예약가능 + 대기 + 예약완료). 객실·야영 자리의 체크인 날짜 칸 기준이며 휴무·공사·추첨·아직 열리지 않은 칸은 뺍니다. 주말은 다음 날이 토·일·공휴일인 숙박입니다.</li>
<li><b>집계 기준</b>: 받는 칸이 ${MIN_SAMPLE}개 이상인 곳만 예약률 순위에 넣습니다. 숙소 주말 예약률에서 뺀 곳: 휴양림 ${num(leftOut.total)}곳(주말 받는 칸 ${MIN_SAMPLE}개 미만 ${num(leftOut.short)}곳, 숙소 예약 자료 없음 ${num(leftOut.noData)}곳).</li>
<li><b>시점</b>: ${esc(asOf)}에 조회되는 앞으로 날짜의 예약 현황이며 지난 기간의 실적이 아닙니다.</li>
<li><b>한계</b>: 객실이 적은 곳은 몇 칸에도 값이 크게 바뀌고, 객실이 적거나 예약이 일찍 열리는 곳은 높게 나옵니다. 값의 원인은 설명하지 않습니다.</li>
<li><b>출처</b>: 숲나들e 월별 예약현황을 숲가자가 집계했습니다. 숲가자는 비공식 참고용 서비스이며, 예약은 <a href="https://www.foresttrip.go.kr" target="_blank" rel="noopener">숲나들e</a>에서 합니다.</li>
</ul>
<details class="words"><summary>쉬운 말 풀이</summary>
<dl>
<dt>칸(객실·날짜 수)</dt><dd>객실(야영장은 자리) 하나의 하룻밤을 한 칸으로 셉니다. 객실 10개를 30일 동안 받으면 300칸입니다.</dd>
<dt>가운데 값</dt><dd>휴양림을 값이 낮은 곳부터 늘어놓았을 때 한가운데에 있는 값입니다.</dd>
<dt>%p</dt><dd>두 비율의 차이입니다. 50%가 55%가 되면 +5%p 입니다.</dd>
</dl>
</details>
</section>
</details>`;
}

/** 제목 아래 한 줄: 기준 시각과 짧은 고지(이슈 #96). 나머지 설명은 맨 아래 '자료 기준' 안에 둔다 */
export const UNOFFICIAL = '비공식 안내, 예약은 숲나들e에서';

/** 통계 화면에만 더하는 모양. 색은 기존 변수만 쓴다 */
export const STATS_CSS = `
.stabs{display:flex;gap:4px;margin:0 0 16px;border-bottom:1px solid var(--line)}
.stabs a{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 22px;margin-bottom:-1px;border-bottom:3px solid transparent;color:var(--ink-2);font-weight:700;text-decoration:none}
.stabs a:hover{color:var(--brand)}
.stabs a[aria-current]{color:var(--brand);border-bottom-color:var(--brand)}
.weeknav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0}
.points{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:12px;margin:16px 0 4px}
.point{display:block;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px;color:var(--ink);text-decoration:none}
.point>span{display:block}
.point .k{font-size:.85rem;font-weight:700;color:var(--ink-2)}
.point .v{font-size:1.75rem;font-weight:800;letter-spacing:-.02em;line-height:1.3;color:var(--brand);font-variant-numeric:tabular-nums}
.point.up .v{color:var(--new)}
.point .s{font-size:.9rem;color:var(--ink-2)}
a.point:hover,a.point:focus-visible{border-color:var(--brand)}
.sgrid{display:grid;grid-template-columns:minmax(0,1fr);gap:0 24px;align-items:start}
.sgrid>*{min-width:0}
@media (min-width:1000px){
.sgrid.n2,.sgrid.n3,.sgrid.n4{grid-template-columns:repeat(2,minmax(0,1fr))}
.sgrid.n3>:last-child{grid-column:1/-1}
}
@media (min-width:1300px){
.sgrid.n3{grid-template-columns:repeat(3,minmax(0,1fr))}
.sgrid.n3>:last-child{grid-column:auto}
}
@media (min-width:1800px){.sgrid.n4{grid-template-columns:repeat(4,minmax(0,1fr))}}
.stbl{table-layout:fixed;font-variant-numeric:tabular-nums}
.stbl th{background:var(--surface-2)}
.stbl th,.stbl td{padding-left:8px;padding-right:8px}
.rank.stbl .smp,.rank.stbl td:first-child,.rank.stbl .c-rank{white-space:nowrap}
.rank.stbl th,.rank.stbl td,.rank.stbl b,.rank.stbl .reg,.rank.stbl .val{white-space:normal}
.stbl .c-rank{width:10%}
.stbl .c-reg{width:21%}
.stbl .c-val{width:25%}
.stbl .c-n{width:15%}
.stbl .smp{color:var(--ink-3)}
.stbl .val{font-weight:700}
.stbl .val .fsub{font-weight:400}
.bar{display:block;height:8px;margin:3px 0 0;border-radius:4px;background:var(--brand-soft);overflow:hidden}
.bar i{display:block;height:100%;background:var(--brand);border-radius:4px}
.bar.up i{background:var(--new)}
.bar.down i{background:var(--open)}
.delta-up{color:var(--new)}
.delta-down{color:var(--open)}
.delta-up::before{content:"▲ "}
.delta-down::before{content:"▼ "}
.more summary,.words summary{display:flex;align-items:center;min-height:44px;cursor:pointer;font-weight:700;font-size:.9rem;color:var(--brand)}
.more summary::before,.words summary::before{content:"▸";margin-right:8px}
.more[open] summary::before,.words[open] summary::before{content:"▾"}
.words{margin-top:24px}
.words dl{margin:0;font-size:.92rem}
.words dt{font-weight:700;margin-top:8px}
.words dd{margin:0;color:var(--ink-2)}
.top3{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:6px 16px}
.top3 li{min-width:0}
.regions th[scope="row"]{width:9em;background:var(--surface);font-size:.9rem;color:var(--ink)}
.top3 li>div{display:inline;margin:0 6px}
.rgrid{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(330px,100%),1fr));gap:12px}
.rgrid li{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:10px 14px}
.rgrid b{display:block;margin-bottom:8px}
.points:has(>:nth-child(4):last-child),.rcards:has(>:nth-child(4):last-child){grid-template-columns:repeat(auto-fit,minmax(min(520px,100%),1fr))}
@media (min-width:1300px){.points:has(>:nth-child(4):last-child),.rcards:has(>:nth-child(4):last-child){grid-template-columns:repeat(4,minmax(0,1fr))}}
.rcards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:12px;margin-top:16px}
.rcard{display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:4px 16px 16px}
.rcard h2{margin:14px 0 6px}
.rcard .btn{margin-top:auto}
.rcard ol{list-style:none;margin:0 0 8px;padding:0}
.rcard li{display:grid;grid-template-columns:1.6em 1fr auto;gap:4px 8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);font-variant-numeric:tabular-nums}
.rcard li>span:first-child{color:var(--ink-3);font-size:.85rem;font-weight:700}
.rcard li:last-child{border-bottom:0}
.rcard li .bar{grid-column:2/4;margin:0}
.weeks{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(360px,100%),1fr));gap:12px}
.weeks li{position:relative;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px}
.weeks li:hover{border-color:var(--brand)}
.weeks li>a{display:block;margin-bottom:4px;font-size:1.02rem;font-weight:700;color:var(--ink);text-decoration-color:transparent}
.weeks li>a::after{content:"";position:absolute;inset:0;border-radius:inherit}
.weeks li>a:focus-visible{color:var(--brand);text-decoration-color:currentColor}
.weeks .v{display:block;font-size:1.5rem;font-weight:800;color:var(--brand)}
.points.big{gap:0;border-radius:16px;overflow:hidden;background:var(--brand);padding:8px}
.points.big .point{background:var(--brand);color:var(--surface);border:0;border-radius:10px}
.points.big .point .k,.points.big .point .s,.points.big .point .v{color:var(--surface)}
.points.big .point .v{font-size:3rem;letter-spacing:-.03em;line-height:1.15}
.points.big a.point:hover .k,.points.big a.point:focus-visible .k{text-decoration:underline}
.points.big a.point:focus-visible{outline:2px solid var(--surface);outline-offset:-4px}
@media (max-width:600px){.points.big .point .v{font-size:2.4rem}}
.stats-notice{margin-top:12px;padding:4px 20px 12px;background:var(--surface-2);border-radius:12px;font-size:.9rem;color:var(--ink-2)}
.stats-notice h2{font-size:1.05rem;margin:16px 0 8px;color:var(--ink)}
.stats-notice ul{padding-left:20px;margin:0}
.stats-notice li+li{margin-top:6px}
.stats-notice .words{margin-top:8px}
@media (max-width:600px){
.stabs a{flex:1;padding:0 6px}
.point{padding:10px 14px}
.point .v{font-size:1.6rem}
.rank.stbl th,.rank.stbl td{padding:7px 4px}
.stbl .c-reg,.stbl .reg{display:none}
.rank.stbl .nm>a~.fsub{display:none}
.stbl .c-rank{width:12%}
.stbl .c-val{width:29%}
.stbl .c-n{width:19%}
.stbl .nm::after{content:attr(data-rg);display:block;font-size:.75rem;color:var(--ink-3)}
.regions th[scope="row"],.regions td{display:block;width:auto}
.top3{gap:8px}
.top3 .bar{display:none}
.top3 .val{margin-right:6px;font-weight:700}
}
@media (pointer:coarse),(max-width:960px){.more summary,.words summary{min-height:44px}.rank.stbl .nm>a,.top3 a,.rcard li a,.regions a{display:inline-flex;align-items:center;min-height:44px;min-width:44px}}
`;
