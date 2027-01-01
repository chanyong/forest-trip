// 순위·주간 리포트의 대시보드 조각 (이슈 #96 PR 2). 값은 rank() 결과를 모아 보여 줄 뿐 계산 규칙·기준은 그대로다.
// 외부 라이브러리 없이 HTML/CSS 로 그린다. 그래프의 값은 모두 글자로도 적는다.
import { rank } from '../src/lib/rank.mjs';
import { esc, num, median } from './stats-pages.mjs';

const lodging = { kind: '01' };
const MIN_AREA = 5; // 지역 그래프에 넣는 최소 곳 수(순위의 지역 페이지 기준과 같다)
/** 이번 주말에 빈자리가 있는 휴양림 수(숙소·야영장, 칸 수 기준 없음). 첫 화면의 큰 숫자와 같은 뜻 */
export function seats(snapshot, sido) {
  const list = snapshot.forests.filter((f) => (!sido || f.sido === sido) && Object.keys(f.kinds).length);
  const count = (kinds) => list.filter((f) => kinds.some((k) => f.kinds[k]?.open[0] > 0)).length;
  return { n: count(['01', '02']), lodging: count(['01']), of: list.length };
}
const medianOf = (items) => (items.length ? median(items.map((r) => r.value)) : null);
export const pct = (v) => (v == null ? '–' : `${v}%`);

/** 숙소 기준 전국(sido 없음) 또는 한 지역의 요약. counted 는 주말 예약률 집계 기준을 채운 곳 수 */
export function summary(snapshot, sido) {
  const of = (metric, extra) => rank(snapshot, { metric, ...lodging, sido, ...extra }).items;
  const weekend = of('weekend');
  const values = weekend.map((r) => r.value);
  const open = snapshot.weekends.this.length ? of('open') : null;
  return {
    weekend,
    counted: weekend.length,
    we: medianOf(weekend),
    wd: medianOf(of('weekday')),
    full: values.filter((v) => v === 100).length,
    open,
    seat: open ? { n: open.length, of: weekend.length } : null,
    price: medianOf(of('price', { minSample: 1 })),
  };
}

const vh = (s) => `<span class="vh">${s}</span>`;

/**
 * 맨 위 요약 띠. lead 는 가장 큰 숫자 하나, split 은 그 아래 둘로 나눈 막대, items 는 옆의 작은 숫자들.
 * @param {{lead?:{label:string,value:string,sub?:string}, split?:{on:number,off:number,onLabel:string,offLabel:string}, items:{label:string,value:string,sub?:string,href?:string}[]}} o
 */
export function band({ lead, split, items }) {
  const total = split ? split.on + split.off : 0;
  const splitHtml = total
    ? `<span class="hsplit" aria-hidden="true"><i style="width:${(split.on / total) * 100}%"></i></span><span class="hsplitkey"><span>${split.onLabel} ${num(split.on)}곳</span><span>${split.offLabel} ${num(split.off)}곳</span></span>`
    : '';
  const leadHtml = lead ? `<div class="hlead"><span class="hk">${lead.label}</span><b class="hv">${lead.value}</b>${lead.sub ? `<span class="hs">${lead.sub}</span>` : ''}${splitHtml}</div>` : '';
  const item = (x) => {
    const inner = `<span class="hk">${x.label}</span><b class="hv">${x.value}</b>${x.sub ? `<span class="hs">${x.sub}</span>` : ''}`;
    return x.href ? `<a href="${x.href}">${inner}</a>` : `<div>${inner}</div>`;
  };
  return `<div class="hband${lead ? '' : ' flat'}">${leadHtml}<div class="hrest">${items.map(item).join('')}</div></div>`;
}

/**
 * 지역 비교: 표이면서 그래프(주말·평일 예약률 가운데 값을 한 눈금 0~100% 위의 두 점으로).
 * @param {{name:string,we:number,wd:number,counted:number,seat:{n:number,of:number}|null,price:number|null,href?:{we?:string,wd?:string,price?:string}}[]} rows
 */
export function regionChart(rows, { price = false } = {}) {
  const list = rows.filter((r) => r.we != null && r.counted >= MIN_AREA).sort((a, b) => b.we - a.we || a.name.localeCompare(b.name, 'ko'));
  if (!list.length) return '';
  const hasOpen = list.some((r) => r.seat);
  const link = (href, html) => (href ? `<a href="${href}">${html}</a>` : `<span>${html}</span>`);
  const track = (r) => {
    const [lo, hi] = [Math.min(r.we, r.wd ?? r.we), Math.max(r.we, r.wd ?? r.we)];
    return `<span class="track" aria-hidden="true" title="${esc(r.name)} 주말 ${pct(r.we)} · 평일 ${pct(r.wd)}"><i class="gap" style="left:${lo}%;width:${hi - lo}%"></i>${r.wd == null ? '' : `<i class="wd" style="left:${r.wd}%"></i>`}<i class="we" style="left:${r.we}%"></i></span>`;
  };
  const head = `<thead><tr><th scope="col">지역</th><th scope="col" class="c-track">${vh('그래프')}<span class="axis" aria-hidden="true"><span>0</span><span>50</span><span>100%</span></span></th><th scope="col">주말</th><th scope="col">평일</th>${hasOpen ? '<th scope="col">이번 주말 자리</th>' : ''}${price ? '<th scope="col">주말 1박</th>' : ''}</tr></thead>`;
  const tr = (r) => `<tr><th scope="row">${link(r.href?.we, esc(r.name))}</th><td class="c-track">${track(r)}</td><td class="c-we">${link(r.href?.we, `<b>${pct(r.we)}</b>`)}</td><td class="c-wd">${link(r.href?.wd, pct(r.wd))}</td>${hasOpen ? `<td class="c-open">${r.seat ? `<b>${num(r.seat.n)}</b>/${num(r.seat.of)}곳` : '–'}</td>` : ''}${price ? `<td class="c-price">${r.price == null ? '–' : link(r.href?.price, `${num(r.price)}원`)}</td>` : ''}</tr>`;
  return `<p class="legend" aria-hidden="true"><span class="k-we">주말</span><span class="k-wd">평일</span><span>지역 안 휴양림의 가운데 값(${MIN_AREA}곳 이상인 지역)</span></p>
<table class="rchart">${head}<tbody>
${list.map(tr).join('\n')}
</tbody></table>`;
}

/** 예약률 분포: 10%p 칸 10개와 100% 따로. 막대 위에 곳 수를 적는다 */
export function histogram(values, what = '주말 예약률') {
  if (!values.length) return '';
  const bins = Array.from({ length: 11 }, () => 0);
  for (const v of values) bins[v === 100 ? 10 : Math.min(9, Math.floor(v / 10))] += 1;
  const max = Math.max(...bins);
  const name = (i) => (i === 10 ? '100%' : `${i * 10}% 이상 ${i * 10 + 10}% 미만`);
  return `<ol class="hist" aria-label="${what}별 휴양림 수">${bins.map((n, i) => `<li${i === 10 ? ' class="full"' : ''} tabindex="0" title="${what} ${name(i)}: ${num(n)}곳">${vh(`${name(i)}: ${num(n)}곳`)}<span class="col" aria-hidden="true"><b>${num(n)}</b><i style="height:${max ? (n / max) * 100 : 0}%"></i></span><span class="x" aria-hidden="true">${i * 10}</span></li>`).join('')}</ol>`;
}

export const DASH_CSS = `
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.hband{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:24px;margin:16px 0 0;padding:24px 28px;border-radius:16px;background:var(--band);color:var(--on-band);font-variant-numeric:tabular-nums}
.hband.flat{grid-template-columns:minmax(0,1fr);padding:16px 24px}
.hband span,.hband b{display:block}
.hband .hk{font-size:.86rem;font-weight:700}
.hband .hs{font-size:.82rem}
.hband .hlead .hv{font-size:4.5rem;font-weight:800;line-height:1.05;letter-spacing:-.04em;margin:2px 0}
.hband .hsplit{height:12px;margin-top:14px;border-radius:6px;overflow:hidden;background:color-mix(in srgb,var(--on-band) 28%,transparent)}
.hband .hsplit i{display:block;height:100%;background:var(--band-mark);border-radius:6px 0 0 6px;box-shadow:2px 0 0 var(--band)}
.hband .hsplitkey{display:flex;justify-content:space-between;gap:12px;margin-top:6px;font-size:.82rem;font-weight:700}
.hband .hrest{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;align-content:stretch;background:color-mix(in srgb,var(--on-band) 28%,transparent)}
.hband.flat .hrest{grid-template-columns:repeat(4,minmax(0,1fr))}
.hband .hrest>*{display:flex;flex-direction:column;justify-content:center;gap:2px;padding:10px 16px;background:var(--band);color:inherit;text-decoration:none}
.hband .hrest>a:hover .hk,.hband .hrest>a:focus-visible .hk{text-decoration:underline}
.hband a:focus-visible{outline:2px solid var(--on-band);outline-offset:-4px}
.hband .hrest .hv{font-size:1.9rem;font-weight:800;line-height:1.2;letter-spacing:-.02em}
.dcols{display:grid;grid-template-columns:minmax(0,1fr);gap:0 32px;align-items:start}
.dcols>*{min-width:0}
@media (min-width:900px){.dcols{grid-template-columns:repeat(2,minmax(0,1fr))}.dcols.wide-left{grid-template-columns:minmax(0,7fr) minmax(0,5fr)}}
.legend{display:flex;flex-wrap:wrap;gap:4px 16px;margin:0 0 8px;font-size:.82rem;color:var(--ink-2)}
.legend .k-we::before,.legend .k-wd::before{content:"";display:inline-block;width:10px;height:10px;margin-right:6px;border-radius:50%}
.legend .k-we::before{background:var(--s-we)}
.legend .k-wd::before{border:3px solid var(--s-wd);width:4px;height:4px}
:root{--s-we:#0f7550;--s-wd:#d9791a;--band:#1f5f3f;--on-band:#fff;--band-mark:#fff}
@media (prefers-color-scheme:dark){:root:not([data-theme='light']){--s-we:#2f9a6e;--s-wd:#c9781a;--band:#1f3328;--on-band:#e7ece8;--band-mark:#7cc79c}}
:root[data-theme='dark']{--s-we:#2f9a6e;--s-wd:#c9781a;--band:#1f3328;--on-band:#e7ece8;--band-mark:#7cc79c}
.rchart{width:100%;font-variant-numeric:tabular-nums}
.rchart th,.rchart td{padding:2px 10px;text-align:right;white-space:nowrap;vertical-align:middle}
.rchart thead th{padding-top:10px;padding-bottom:10px}
.rchart th:first-child{text-align:left}
.rchart .c-track{width:100%;padding-left:16px;padding-right:16px}
.rchart td a,.rchart tbody th a,.rchart td>span,.rchart tbody th>span{display:inline-flex;align-items:center;justify-content:flex-end;min-height:44px;min-width:44px}
.rchart tbody th a,.rchart tbody th>span{justify-content:flex-start}
.rchart tbody th{background:none}
.rchart td a{color:var(--ink)}
.rchart .c-we b{font-size:1.15rem}
.rchart .c-wd{color:var(--ink-2)}
.rchart .c-open b{font-size:1.15rem;color:var(--brand)}
.rchart .track{display:block;position:relative;width:100%;min-width:120px;height:16px;background:linear-gradient(90deg,var(--line-strong) 1px,transparent 1px) 0 0/25% 100% repeat-x;border-right:1px solid var(--line-strong)}
.rchart .track i{position:absolute;top:50%;display:block}
.rchart .track .gap{height:4px;margin-top:-2px;background:var(--line-strong)}
.rchart .track .we,.rchart .track .wd{width:12px;height:12px;margin:-6px 0 0 -6px;border-radius:50%}
.rchart .track .we{background:var(--s-we);box-shadow:0 0 0 2px var(--surface)}
.rchart .track .wd{box-sizing:border-box;border:3px solid var(--s-wd);background:var(--surface)}
.rchart .axis{display:flex;justify-content:space-between;font-weight:400}
.hist{list-style:none;display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:2px;margin:0;padding:0;font-variant-numeric:tabular-nums}
.hist li{position:relative;display:flex;flex-direction:column;text-align:center;border-radius:4px}
.hist li:hover,.hist li:focus-visible{background:var(--brand-soft)}
.hist li:focus-visible{outline:2px solid var(--brand)}
.hist .col{display:flex;flex-direction:column;justify-content:flex-end;height:190px;border-bottom:1px solid var(--line-strong)}
.hist .col b{font-size:.8rem;color:var(--ink-2)}
.hist .col i{display:block;width:100%;max-width:24px;margin:2px auto 0;background:var(--brand);border-radius:4px 4px 0 0;max-height:calc(100% - 22px)}
.hist .full .col i{background:var(--s-wd)}
.hist .full .col b{color:var(--ink)}
.hist .x{font-size:.75rem;color:var(--ink-3);padding-top:4px}
.histnote{font-size:.8rem;color:var(--ink-3);margin:4px 0 0}
.ranks{list-style:none;margin:0;padding:0;font-variant-numeric:tabular-nums}
.ranks li{display:grid;grid-template-columns:1.8em minmax(0,1fr) minmax(40px,9em) 6.5em;gap:10px;align-items:center;border-bottom:1px solid var(--line)}
.ranks li>span:first-child{font-size:.82rem;font-weight:700;color:var(--ink-3)}
.ranks a{display:inline-flex;align-items:center;min-height:44px;color:var(--ink);font-weight:600;text-decoration-color:transparent}
.ranks a:hover,.ranks a:focus-visible{color:var(--brand);text-decoration-color:currentColor}
.ranks b{text-align:right}
.ranks .bar{margin:0}
.dot{display:block;position:relative;height:2px;background:var(--line)}
.dot i{position:absolute;top:-4px;width:10px;height:10px;margin-left:-5px;border-radius:50%;background:var(--brand)}
.fullset{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:6px}
.fullset a{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);color:var(--ink);font-size:.9rem;text-decoration:none}
.fullset a:hover,.fullset a:focus-visible{border-color:var(--brand);color:var(--brand)}
.dmore{display:inline-flex;align-items:center;min-height:44px;font-weight:700}
.points.big,.points.big .point{background:var(--band)}
.points.big .point,.points.big .point .k,.points.big .point .s,.points.big .point .v{color:var(--on-band)}
.points.big a.point:focus-visible{outline-color:var(--on-band)}
.stbl .fsub>a:only-child[href^="/?forest="]{border:0;background:none;padding:0;color:var(--brand);font-weight:400;text-decoration:underline}
.ranks.prices li{grid-template-columns:1.8em minmax(0,1fr) auto 8em}
.ranks.prices li>span:last-child{font-size:.85rem;color:var(--ink-2);text-align:right}
@media (max-width:760px){.ranks.prices li{grid-template-columns:1.6em minmax(0,1fr) auto}.ranks.prices li>span:last-child{grid-column:2/-1;text-align:right;padding-bottom:6px;margin-top:-12px}}
.dsec{border-bottom:1px solid var(--line)}
.dsec>summary{display:flex;align-items:center;gap:8px;min-height:52px;cursor:pointer;font-size:1.02rem;font-weight:700;list-style:none}
.dsec>summary::-webkit-details-marker{display:none}
.dsec>summary::before{content:"▸" / "";color:var(--brand)}
.dsec[open]>summary::before{content:"▾" / ""}
.dsec>section{padding-bottom:16px}
@media (pointer:coarse),(max-width:960px){.note>a{display:inline-flex;align-items:center;min-height:44px}}
.wgrid{display:grid;grid-template-columns:minmax(0,1fr);gap:0 32px;align-items:start}
.wgrid>*{min-width:0}
@media (min-width:1000px){.wgrid{grid-template-columns:minmax(0,1fr) 320px}}
.wgrid .weeks{grid-template-columns:minmax(0,1fr)}
@media (max-width:760px){
.hband,.hband.flat{grid-template-columns:minmax(0,1fr);gap:14px;padding:16px}
.hband .hlead .hv{font-size:3.5rem}
.hband.flat .hrest{grid-template-columns:repeat(2,minmax(0,1fr))}
.hband .hrest>*{padding:8px 10px}
.hband .hrest .hv{font-size:1.4rem}
.rchart,.rchart tbody{display:block}
.rchart thead{display:none}
.rchart tr{display:grid;grid-template-columns:minmax(0,1fr) auto auto;column-gap:12px;align-items:center;padding:4px 12px 8px;border-bottom:1px solid var(--line)}
.rchart th,.rchart td{display:block;padding:0;border:0;width:auto}
.rchart .c-track{grid-row:2;grid-column:1/-1;padding:4px 6px}
.rchart .c-we::before{content:"주말 " / "";font-size:.75rem;color:var(--ink-3)}
.rchart .c-wd::before{content:"평일 " / "";font-size:.75rem;color:var(--ink-3)}
.rchart .c-open{grid-row:3;grid-column:1/3;text-align:left}
.rchart .c-open::before{content:"이번 주말 자리 " / "";font-size:.75rem;color:var(--ink-3)}
.rchart .c-price{grid-row:3;grid-column:3}
.ranks li{grid-template-columns:1.6em minmax(0,1fr) 56px 5.8em;gap:8px}
.hist .col{height:140px}
.hist .col i{max-width:18px}
}
`;
