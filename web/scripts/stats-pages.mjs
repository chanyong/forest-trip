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

/** ISO 시각 → KST 의 { year, month, day, time:'HH:MM' } */
export function kst(iso) {
  const k = new Date(Date.parse(iso) + 9 * 3600e3).toISOString();
  return { year: +k.slice(0, 4), month: +k.slice(5, 7), day: +k.slice(8, 10), time: k.slice(11, 16) };
}

/** rank() 결과에서 top 위까지(동률 포함), 최대 max 줄. cut 은 같은 순위인데 줄 수 때문에 빠진 곳 수 */
export function topRows(items, { top = 10, max = 20 } = {}) {
  const within = items.filter((r) => r.rank <= top);
  return { rows: within.slice(0, max), cut: Math.max(0, within.length - max) };
}

/**
 * 순위 표(순위·휴양림·지역·값·집계한 칸 수). 동률은 rank() 가 준 같은 순위를 그대로 쓴다.
 * @param {object} o
 * @param {object[]} o.rows   topRows().rows
 * @param {number} [o.cut]
 * @param {string} o.valueHead
 * @param {(r:object)=>string} o.value  값 칸 HTML
 * @param {(f:object)=>string} o.name   휴양림 칸 HTML(forestCell)
 */
export function rankTable({ rows, cut = 0, valueHead, value, name, sampleHead = '집계한 칸 수' }) {
  if (!rows.length) return '<p class="note">해당하는 곳이 없습니다.</p>';
  return `<div style="overflow-x:auto;margin-top:8px"><table class="rank"><thead><tr><th>순위</th><th>휴양림</th><th>지역</th><th>${esc(valueHead)}</th><th>${esc(sampleHead)}</th></tr></thead><tbody>
${rows.map((r) => `<tr data-id="${esc(r.id)}"><td>${r.rank}</td><td>${name(r)}</td><td class="reg">${esc(r.sidoName)}<br>${esc(r.sigungu)}</td><td class="val">${value(r)}</td><td>${num(r.sample)}</td></tr>`).join('\n')}
</tbody></table></div>${cut ? `\n<p class="fsub">같은 순위 ${num(cut)}곳을 더 표에서 줄였습니다.</p>` : ''}`;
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
export function statsNotice({ asOf, leftOut }) {
  return `<section class="stats-notice">
<h2>읽기 전에: 산식과 한계</h2>
<ul>
<li><b>예약률 산식</b>: (대기 + 예약완료) ÷ (예약가능 + 대기 + 예약완료). 객실·야영 자리의 체크인 날짜 칸 기준이며 휴무·공사·추첨·아직 열리지 않은 칸은 뺍니다. 주말은 다음 날이 토·일·공휴일인 숙박입니다.</li>
<li><b>집계 기준</b>: 받는 칸이 ${MIN_SAMPLE}개 이상인 곳만 예약률 순위에 넣습니다. 숙소 주말 예약률에서 뺀 곳: 휴양림 ${num(leftOut.total)}곳(주말 받는 칸 ${MIN_SAMPLE}개 미만 ${num(leftOut.short)}곳, 숙소 예약 자료 없음 ${num(leftOut.noData)}곳).</li>
<li><b>시점</b>: ${esc(asOf)}에 조회되는 앞으로 날짜의 예약 현황이며 지난 기간의 실적이 아닙니다.</li>
<li><b>한계</b>: 객실이 적은 곳은 몇 칸에도 값이 크게 바뀌고, 객실이 적거나 예약이 일찍 열리는 곳은 높게 나옵니다. 값의 원인은 설명하지 않습니다.</li>
<li><b>출처</b>: 숲나들e 월별 예약현황을 숲가자가 집계했습니다. 숲가자는 비공식 참고용 서비스이며, 예약은 <a href="https://www.foresttrip.go.kr" target="_blank" rel="noopener">숲나들e</a>에서 합니다.</li>
</ul>
</section>`;
}
