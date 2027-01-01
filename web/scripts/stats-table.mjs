// 통계 조회 화면(/stats/) 본문 (이슈 #65). 빌드 때의 최신 수집값을 주간 스냅샷 꼴(collector/weekly.mjs 의 buildWeekly)로 받아
// 휴양림 전체를 한 표로 그린다. 정렬·거르기는 public/stats.js 가 tr 의 data-* 로 한다.
// ctx: { site, regions: [{code,slug,name}], hasPage(id), alertAttr(o), rating(별점·리뷰 수 열 켜짐) }
import { rank, MIN_SAMPLE, MIN_REVIEWS } from '../src/lib/rank.mjs';
import { esc, num, kst, forestCell, statsNotice, weekendLeftOut, hasRating, bar, REBUILD, NO_COMPARE, blockedCompare } from './stats-pages.mjs';
import { TYPES, DEFAULT_STATE, sortRows } from '../public/stats.js';

const DAY = 864e5;
const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const won = (n) => `${num(n)}원`;
const sub = (s) => `<span class="fsub">${s}</span>`;
const NO_INFO = '정보 없음';
const TYPE_SLUG = Object.fromEntries(Object.entries(TYPES).map(([slug, name]) => [name, slug]));

// 주말 예약률의 지난주 대비. 최신 주간 스냅샷과 바로 전주가 있을 때만(rank() 의 up/down). 없으면 null, 틀린 칸이 섞인 주라 견줄 수 없으면 { blocked: true }
function weeklyChange(weekly) {
  const [prev, latest] = weekly.slice(-2);
  if (!latest || Date.parse(latest.monday) - Date.parse(prev.monday) !== 7 * DAY) return null;
  if (blockedCompare(prev, latest)) return { blocked: true };
  const byKind = {};
  for (const kind of ['01', '02']) {
    const rates = (s) => new Map(rank(s, { metric: 'weekend', kind }).items.map((r) => [r.id, r.value]));
    const from = rates(prev), to = rates(latest);
    // up/down 에 없는데 두 주 값이 다 있으면 변화 없음
    const map = new Map([...to].filter(([id]) => from.has(id)).map(([id, v]) => [id, { value: 0, from: v, to: v }]));
    for (const metric of ['up', 'down']) for (const r of rank(latest, { metric, kind, prev }).items) map.set(r.id, r);
    byKind[kind] = map;
  }
  const latestKinds = new Map(latest.forests.map((f) => [f.id, f.kinds]));
  return { byKind, has: (id, kind) => !!latestKinds.get(id)?.[kind], monday: latest.monday };
}

/** @returns {{urlPath:string,title:string,description:string,body:string,jsonld:object[]}} */
export function buildStatsTable(snap, weekly, ctx) {
  const rating = !!ctx.rating && hasRating(snap);
  const compared = weeklyChange(weekly);
  const change = compared?.blocked ? null : compared;
  const rates = {};
  for (const kind of ['01', '02']) {
    for (const metric of ['weekend', 'weekday']) rates[metric + kind] = new Map(rank(snap, { metric, kind }).items.map((r) => [r.id, r.value]));
  }
  const rate = (metric, cell) => (f, k) => {
    const v = rates[metric + k].get(f.id);
    return v != null ? [v, `${v}%${bar(v)}`] : [null, `표본 부족${sub(`받는 칸 ${num(f.kinds[k][cell][1])}개`)}`];
  };

  // byKind 열의 get(f, k) 은 시설이 있을 때만 부른다. 반환은 [정렬값, 칸 HTML]
  const columns = [
    { key: 'weekday', head: '평일 예약률', get: rate('weekday', 'wd') },
    { key: 'weekend', head: '주말 예약률', get: rate('weekend', 'we') },
    change && {
      key: 'change', head: `지난주 대비${sub('주말 예약률, 주간 리포트 기준')}`,
      has: change.has,
      get: (f, k) => {
        const c = change.byKind[k].get(f.id);
        return c ? [c.value, `<span class="${c.value > 0 ? 'delta-up' : c.value < 0 ? 'delta-down' : 'delta-same'}">${c.value > 0 ? '+' : ''}${c.value}%p</span>${sub(`${c.from}% → ${c.to}%`)}`] : [null, '표본 부족'];
      },
    },
    {
      key: 'price', head: `주말 1박 요금${sub('비수기, 객실 평균')}`,
      get: (f, k) => { const p = f.kinds[k].price; return p ? [p[0], `평균 ${won(p[0])}${sub(`최저 ${won(p[1])}`)}`] : [null, NO_INFO]; },
    },
    {
      key: 'open', head: `이번 주말 예약가능${snap.weekends.this.length ? sub(`${snap.weekends.this.map(md).join('·')} 체크인`) : ''}`,
      get: (f, k) => (snap.weekends.this.length ? [f.kinds[k].open[0], `${num(f.kinds[k].open[0])}건`] : [null, '-']),
    },
  ].filter(Boolean);
  const whole = !rating ? [] : [ // 휴양림 전체의 값(숙소·야영장 구분 없음)
    {
      key: 'rating', head: '네이버 별점',
      get: (f) => {
        const [star, reviews] = f.naver ?? [];
        if (reviews != null && reviews < MIN_REVIEWS) return [null, `리뷰 ${MIN_REVIEWS}건 미만`];
        return star != null ? [star, star.toFixed(2)] : [null, NO_INFO];
      },
    },
    { key: 'reviews', head: '방문자 리뷰 수', get: (f) => (f.naver?.[1] != null ? [f.naver[1], num(f.naver[1])] : [null, NO_INFO]) },
  ];

  const regionOf = new Map(ctx.regions.map((g) => [g.code, g]));
  const rows = snap.forests.map((f) => {
    const data = { id: f.id, name: f.name, region: regionOf.get(f.sido)?.slug, type: TYPE_SLUG[f.type], area: `${f.sido} ${f.sigungu}` };
    const cells = columns.map((col) => {
      const parts = ['01', '02'].map((k) => {
        const [v, html] = (col.has ? col.has(f.id, k) && f.kinds[k] : f.kinds[k]) ? col.get(f, k) : [null, '-'];
        if (v != null) data[`${col.key}-${k}`] = String(v);
        return `<div data-k="${k}">${html}</div>`;
      });
      return `<td class="n" data-col="${col.key}">${parts.join('')}</td>`;
    }).concat(whole.map((col) => {
      const [v, html] = col.get(f);
      if (v != null) data[col.key] = String(v);
      return `<td class="n" data-col="${col.key}">${html}</td>`;
    }));
    return { data, f, cells };
  });
  const byId = new Map(rows.map((r) => [r.data.id, r]));
  const sorted = sortRows(rows.map((r) => r.data), DEFAULT_STATE).map((d) => byId.get(d.id));

  const tr = ({ data, f, cells }) => `<tr ${Object.entries(data).filter(([, v]) => v != null).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}><th scope="row" data-col="name">${forestCell(f, ctx.hasPage)}</th><td data-col="region">${esc(f.sidoName)}<br>${esc(f.sigungu)}</td><td data-col="type">${esc(f.type)}</td>${cells.join('')}</tr>`;
  const th = (key, head, cls = '') => `<th scope="col" data-col="${key}"${cls}${key === DEFAULT_STATE.sort ? ' aria-sort="descending"' : ''}>${head}</th>`;
  const options = (list) => `<option value="">전체</option>${list.map(([v, label]) => `<option value="${v}">${esc(label)}</option>`).join('')}`;

  // 자주 쓰는 고르기 단추. 그 열이 있을 때만 만든다(정렬·거르기 내용은 public/stats.js 의 PRESETS)
  const presets = [
    snap.weekends.this.length && ['open', '이번 주말 자리 있음'],
    ['cheap', '주말 요금 낮은 순'],
    change && ['down', '예약률이 내린 곳'],
    rating && ['star', '별점 높은 순'],
  ].filter(Boolean);

  const t = kst(snap.generatedAt);
  const asOf = `${t.year}년 ${t.month}월 ${t.day}일 ${t.time}(KST)`;
  const range = `${snap.start} ~ ${new Date(Date.parse(snap.start) + (snap.days - 1) * DAY).toISOString().slice(0, 10)}`;
  const n = num(snap.forests.length);
  const h1 = `전국 자연휴양림 ${n}곳 비교표`;
  // '이번 주말 예약가능' 열의 산식과 기준 시점(이슈 #79). 값은 collector/weekly.mjs 의 open[0]
  const openNote = snap.weekends.this.length
    ? `\n<p class="note stats-open-note"><b>이번 주말 예약가능</b>은 비율이 아니라 건수입니다. ${snap.weekends.this.map(md).join('·')} 체크인 1박이 '예약가능'인 객실(야영장은 자리)을 날짜마다 1건으로 더합니다(나누는 값 없음, 대기는 세지 않음). 기준 시점은 ${asOf}에 수집한 자료입니다. 주간 리포트는 그 주에 한 번 남긴 수집 자료를 써서 이 표와 값이 다를 수 있습니다.</p>`
    : '';

  const body = `<p class="crumb"><a href="/">홈</a> › 휴양림 비교표</p>
<h1>${h1}</h1>
<p class="lead">기준 시각 ${asOf} · 조회 기간 ${range} 체크인(1박)</p>
<p>빈자리 찾기는 날짜 조건으로 찾는 화면이고, 이 표는 조건 없이 전체를 비교합니다. ${REBUILD} <a href="#how">산식·한계와 말 풀이</a></p>
<p class="note">예약률은 받는 칸이 ${MIN_SAMPLE}개 이상일 때만 숫자로 적습니다.${change ? ` 지난주 대비는 주간 리포트 기준(${md(change.monday)} 주와 그 전주)입니다.` : ''}${rating ? ` 네이버 별점·방문자 리뷰 수는 네이버 지도 방문자 리뷰 기준, ${esc(snap.naverAt)} 기준이며 별점은 방문자 리뷰 ${MIN_REVIEWS}건 이상인 곳만 적습니다.` : ''}</p>${compared?.blocked ? `\n<p class="note">${NO_COMPARE}.</p>` : ''}
<style>${STYLE}</style>
<div class="stats" data-kind="lodging">
<div class="stats-ctl" hidden>
<div class="presets" role="group" aria-label="자주 쓰는 고르기">${presets.map(([key, label]) => `<button type="button" class="btn" data-preset="${key}" aria-pressed="false">${label}</button>`).join('')}</div>
<label>지역<select name="region">${options(ctx.regions.map((g) => [g.slug, g.name]))}</select></label>
<label>운영<select name="type">${options(Object.entries(TYPES))}</select></label>
<label>시설<select name="kind"><option value="lodging">숙소</option><option value="camp">야영장</option></select></label>
<label>휴양림 이름<input type="search" name="q" autocomplete="off"></label>
</div>
<p class="stats-count fsub" aria-live="polite">${n}곳</p>
<div class="stats-empty note" hidden>조건에 맞는 휴양림이 없습니다. 조건을 지워 보세요. <button type="button" class="btn">조건 지우기</button></div>
<div class="stats-wrap" tabindex="0" role="region" aria-label="휴양림 비교표"><table>
<thead><tr>${th('name', '휴양림')}${th('region', '지역')}${th('type', '운영')}${[...columns, ...whole].map((c) => th(c.key, c.head, ' class="n"')).join('')}</tr></thead>
<tbody>
${sorted.map(tr).join('\n')}
</tbody></table></div>
</div>${openNote}
<div class="actions">
  <button type="button" class="btn alert" data-alert="${ctx.alertAttr({ label: '전국 휴양림 주말 빈자리', filters: [{ key: 'weekend', op: 'eq', value: true }] })}">🔔 빈자리 알림 받기</button>
  <a class="btn" href="/forest/">휴양림 전체 목록</a>
</div>
${statsNotice({ asOf, leftOut: weekendLeftOut(snap) })}
<script type="module" src="/stats.js"></script>`;

  return {
    urlPath: '/stats/',
    title: '자연휴양림 예약률·요금 비교표 · 숲가자',
    description: `${asOf} 기준 전국 자연휴양림 ${n}곳의 평일·주말 예약률, 주말 1박 요금, 이번 주말 예약가능 건수를 한 표로 비교합니다.`,
    body,
    jsonld: [
      {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: [{ name: '숲가자', path: '/' }, { name: '휴양림 비교표', path: '/stats/' }]
          .map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: ctx.site + x.path })),
      },
      {
        '@context': 'https://schema.org', '@type': 'ItemList', name: '숙소 주말 예약률 높은 순 휴양림',
        itemListElement: sorted.slice(0, 10).map(({ f }, i) => ({ '@type': 'ListItem', position: i + 1, name: f.name, ...(ctx.hasPage(f.id) ? { url: `${ctx.site}/forest/${encodeURIComponent(f.id)}` } : {}) })),
      },
    ],
  };
}

// 기존 색 변수만 쓴다. 좁은 화면에서는 표 영역만 가로로 넘기고 첫 열(휴양림)은 고정한다
const STYLE = `
.stats-ctl{display:flex;flex-wrap:wrap;gap:10px;margin-top:16px}
.stats-ctl[hidden]{display:none}
.stats-ctl .presets{display:flex;flex-wrap:wrap;gap:8px;flex:1 0 100%}
.presets .btn{border-color:var(--line-strong);color:var(--brand);border-radius:999px}
.presets .btn[aria-pressed="true"]{background:#1f5f3f;border-color:#1f5f3f;color:#fff}
.stats-ctl label{display:flex;flex-direction:column;gap:2px;font-size:.8rem;color:var(--ink-2);flex:1 1 140px}
.stats-ctl select,.stats-ctl input{width:100%;min-height:44px;padding:0 10px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);color:var(--ink);font:inherit;font-size:1rem}
.stats-count{margin:12px 0 6px}
.stats-empty{margin:0 0 10px}
.stats-wrap{overflow-x:auto;scroll-padding-left:10em}
.stats table{overflow:visible;font-variant-numeric:tabular-nums;border-collapse:separate;border-spacing:0;font-size:.82rem;overflow-wrap:normal}
.stats th,.stats td{padding:7px 5px}
.stats thead th{background:var(--surface-2)}
.stats td .bar{min-width:56px}
@media (min-width:1200px){.stats table{font-size:.92rem}.stats th,.stats td{padding:8px 10px}}
.stats td[data-col="region"],.stats td[data-col="type"]{white-space:nowrap}
.stats thead th{vertical-align:bottom}
.stats thead .fsub{display:block;color:var(--ink-2);font-weight:400;font-size:.76rem}
.stats tr>:first-child{position:sticky;left:0;z-index:1;min-width:9.5em;border-right:1px solid var(--line);overflow-wrap:anywhere}
.stats tbody th{background:var(--surface);font-size:inherit;color:inherit;font-weight:400;border-bottom:1px solid var(--line)}
.stats tbody tr:last-child>*{border-bottom:0}
.stats .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
.stats thead th.n{white-space:normal}
.stats td .fsub{display:block;font-size:.76rem}
.stats tbody th .fsub>a:only-child{display:inline-flex;font-size:.76rem}
.stats tbody tr:hover>*{background:color-mix(in srgb,var(--brand-soft) 45%,var(--surface))}
.stats th[aria-sort] button{color:var(--brand)}
.stats[data-kind="lodging"] [data-k="02"],.stats[data-kind="camp"] [data-k="01"]{display:none}
.stats thead button{display:block;width:100%;min-height:44px;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:inherit;cursor:pointer}
.stats thead button:focus-visible,.stats-wrap:focus-visible{outline:2px solid var(--brand);outline-offset:1px}
.stats th[aria-sort="ascending"] button::after{content:"▲"}
.stats th[aria-sort="descending"] button::after{content:"▼"}
@media (max-width:900px){
.stats thead th.n,.stats thead .fsub{white-space:nowrap}
.stats-count::after{content:" · 표를 옆으로 밀면 더 보입니다 →"}
.stats-wrap{animation:stats-edge linear;animation-timeline:scroll(self inline)}
}
@keyframes stats-edge{0%,96%{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 36px),transparent);mask-image:linear-gradient(90deg,#000 calc(100% - 36px),transparent)}100%{-webkit-mask-image:none;mask-image:none}}
`;

/** 만들 페이지, 다른 페이지에 넣을 링크 한 줄, llms.txt 줄. 꺼져 있으면 모두 비어 있다 */
export function buildStatsPage({ enabled, snapshot, weekly, ctx }) {
  if (!enabled) return { pages: [], linkHtml: '', guides: [] };
  return {
    pages: [{ ...buildStatsTable(snapshot, weekly, ctx), freq: 'daily', pri: '0.6' }],
    linkHtml: '<p class="note">휴양림 전체를 한 표로 견주기: <a href="/stats/">휴양림 예약률·요금 비교표</a></p>',
    guides: [{ name: '휴양림 비교표', path: '/stats/', desc: '휴양림 전체의 평일·주말 예약률, 주말 요금, 이번 주말 예약가능 건수를 한 표로 비교(정렬·거르기, 산식·기준 시각 표기)' }],
  };
}
