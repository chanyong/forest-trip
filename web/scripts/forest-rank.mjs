// 휴양림 상세의 '순위 한 줄' (이슈 #51). 계산은 src/lib/rank.mjs, 링크는 실제로 만든 순위 페이지(paths)만 가리킨다.
import { rank, MIN_SAMPLE } from '../src/lib/rank.mjs';
import { tagLinks } from './site-shell.mjs';
import { MIN_CAMP } from './rank-pages.mjs';
import { esc, num } from './stats-pages.mjs';

const KIND_NAME = { '01': '숙소', '02': '야영장' };

/**
 * @param {{enabled:boolean, snapshot:object, regions:{code:string,slug:string,name:string}[], paths:string[]}} o
 *   snapshot 은 buildWeekly() 결과, paths 는 만든 /rank/ 페이지 주소
 * @returns {(id:string)=>string} 통계 페이지가 꺼져 있거나 값이 없으면 빈 문자열
 */
export function buildForestRank({ enabled, snapshot, regions, paths }) {
  if (!enabled) return () => '';
  const made = new Set(paths);
  const byId = new Map(snapshot.forests.map((f) => [f.id, f]));
  const cache = new Map();
  const ranked = (kind, sido) => {
    const key = `${kind}:${sido || ''}`;
    if (!cache.has(key)) cache.set(key, rank(snapshot, { metric: 'weekend', kind, sido }).items);
    return cache.get(key);
  };
  const link = (href, label) => `<a href="${href}">${esc(label)}</a>`;

  return (id) => {
    const f = byId.get(id);
    const kind = f && ['01', '02'].find((k) => f.kinds[k]);
    if (!kind) return '';
    const nation = ranked(kind);
    const mine = nation.find((r) => r.id === id);
    // 지역 순위는 숙소만 있고, 페이지를 만든 지역만 적는다
    const region = regions.find((g) => g.code === f.sido);
    const regionPath = region && `/rank/weekend/${region.slug}/`;
    const inRegion = kind === '01' && mine && made.has(regionPath) ? ranked(kind, f.sido) : null;
    const links = [];
    if (made.has('/rank/weekend/') && (kind === '01' || nation.length >= MIN_CAMP)) links.push(link('/rank/weekend/', '전국 주말 예약률 순위'));
    if (inRegion) links.push(link(regionPath, `${region.name} 순위`));
    const text = mine
      ? `${KIND_NAME[kind]} 주말 예약률 <b>${mine.value}%</b> — 전국 ${num(nation.length)}곳 중 ${mine.rank}위${inRegion ? `, ${esc(region.name)} ${num(inRegion.length)}곳 중 ${inRegion.find((r) => r.id === id).rank}위` : ''}`
      : `${KIND_NAME[kind]} 주말 예약률 순위: 표본 부족(받는 칸이 ${MIN_SAMPLE}개 미만이면 순위를 매기지 않습니다)`;
    return `<p class="note" data-sec="rank">${text}${links.length ? `<span class="tags block">${tagLinks(links)}</span>` : ''}</p>`;
  };
}
