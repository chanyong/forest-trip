// 휴양림 상세의 '객실 구성·요금표'와 '예약 규칙' (이슈 #51). 수집한 객실 목록·요금표·예약정책에 있는 값만 쓴다.
// 휴양림 페이지 전부에 낸다(대표 결정 12-24). 조건: 표 위에 출처·수집일·'실제 결제 금액은 숲나들e에서 확인'·수량 단서를 둔다.
// 숲나들e 화면과 대조한 것은 상위 30곳 중 표본 20곳뿐이다(#22). 끄는 스위치는 없고 되돌림은 PR revert.
import { forestFacts, range, won, areaNum, allPrices, esc, kstDate } from './forest-detail.mjs';

const KIND_NAME = { '01': '숙소', '02': '야영장' };
const UNIT = { '01': '실', '02': '곳' };
const BUCKETS = [
  ['3인 이하', (c) => c >= 1 && c <= 3],
  ['4~6인', (c) => c >= 4 && c <= 6],
  ['7~9인', (c) => c >= 7 && c <= 9],
  ['10인 이상', (c) => c >= 10],
  ['정원 정보 없음', (c) => !(c > 0)],
];
const num = (n) => n.toLocaleString('en-US');
const PRICE_HEADS = ['비수기 평일', '비수기 주말', '성수기 평일', '성수기 주말'];
const wrap = (html) => `<div style="overflow-x:auto;margin-top:8px">${html}</div>`;
const h3 = (t) => `<h3 style="font-size:1rem;margin:20px 0 6px">${t}</h3>`;

/**
 * 정원 묶음별 1박 요금의 [최저, 최고]. prices 순서는 goods[].pr 과 같다:
 * [비수기 평일, 비수기 주말, 성수기 평일, 성수기 주말]. 0·없음은 빼고, 값이 하나도 없으면 null.
 * @returns {{label:string,n:number,prices:([number,number]|null)[]}[]}
 */
export function capacityPrices(goods) {
  return BUCKETS.flatMap(([label, fits]) => {
    const gs = goods.filter((g) => fits(g.cap));
    if (!gs.length) return [];
    const prices = [0, 1, 2, 3].map((i) => {
      const xs = gs.map((g) => g.pr?.[i]).filter((p) => p > 0);
      return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
    });
    return [{ label, n: gs.length, prices }];
  });
}

function typeTable(k, classes) {
  const rows = [...classes].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ko')).map(([cls, gs]) => {
    const caps = gs.map((g) => g.cap).filter((n) => n > 0);
    const areas = gs.map((g) => areaNum(g.area)).filter((n) => n);
    const ps = allPrices(gs);
    return `<tr><td>${esc(cls)}</td><td>${gs.length}${UNIT[k]}</td><td>${caps.length ? range(caps, (n) => n, '인') : '-'}</td><td class="hide-sm">${areas.length ? range(areas, (n) => n, '㎡') : '-'}</td><td>${ps.length ? esc(range(ps, won)) : '-'}</td></tr>`;
  });
  return wrap(`<table><thead><tr><th>유형</th><th>수량</th><th>정원</th><th class="hide-sm">면적</th><th>1박 요금 범위</th></tr></thead><tbody>${rows.join('')}</tbody></table>`);
}

function priceTable(k, gs) {
  const cell = (p) => (p ? (p[0] === p[1] ? num(p[0]) : `${num(p[0])}~${num(p[1])}`) : '-');
  const rows = capacityPrices(gs).map((b) => `<tr><td>${b.label}</td><td class="val">${b.n}${UNIT[k]}</td>${b.prices.map((p, i) => `<td class="val" data-l="${PRICE_HEADS[i]}">${cell(p)}</td>`).join('')}</tr>`);
  return wrap(`<table class="rank ptbl"><thead><tr><th>정원</th><th>수량</th>${PRICE_HEADS.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`);
}

/** 객실 구성과 정원별 요금표. 숙소와 야영장을 나눈다. 객실 목록이 없으면 빈 문자열 */
export function roomsSection(f, generatedAt) {
  const { kinds, byKind } = forestFacts(f);
  if (!kinds.length) return '';
  return `<h2>객실 구성·요금표</h2>
<p class="fsub">출처: 숲나들e에 공개된 객실 목록·요금표. 수집일 ${kstDate(generatedAt)}. 요금표 기준 1박 요금(원)이며 실제 결제 금액은 숲나들e에서 확인하세요. 숲나들e와 무관한 비공식 안내입니다. 성수기 기간은 수집 자료에 없어 숲나들e에서 확인하세요. 수량은 숲가자가 수집한 객실·사이트 기준이라 수련장·강의실 등 일부 시설이 빠졌을 수 있습니다.</p>
${kinds.map((k) => `<h3>${KIND_NAME[k]}</h3>\n${typeTable(k, byKind[k].classes)}\n${priceTable(k, byKind[k].gs)}`).join('\n')}`;
}

/** 입·퇴실 시각, 최대 숙박, 예약 오픈 안내(policyInfo 결과). 모두 없으면 빈 문자열 */
export function rulesSection(f, policy, at = '') {
  const { kinds, byKind } = forestFacts(f);
  const lines = [];
  const times = [f.checkin && `입실 ${esc(f.checkin)}`, f.checkout && `퇴실 ${esc(f.checkout)}`].filter(Boolean);
  if (times.length) lines.push(times.join(' · '));
  const stay = kinds.flatMap((k) => {
    const nights = byKind[k].gs.map((g) => g.maxNights).filter((n) => n > 0);
    if (!nights.length) return [];
    return [`${KIND_NAME[k]} ${range(nights, (n) => n, '박')}${Math.min(...nights) === Math.max(...nights) ? '' : '(객실에 따라 다름)'}`];
  });
  if (stay.length) lines.push(`최대 숙박: ${stay.join(', ')}`);
  if (!lines.length && !policy) return '';
  return `<h2>예약 규칙</h2>${lines.length ? `\n<ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul>` : ''}${policy ? `\n${h3('예약은 언제 열리나요?')}<div class="note" data-policy="${esc(JSON.stringify(f.policy))}" data-at="${esc(at)}">${policy.html}</div>` : ''}`;
}
