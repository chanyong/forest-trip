// 통계 조회 화면(/stats/) 본문 (이슈 #65). 빌드 때의 최신 수집값을 주간 스냅샷 꼴(collector/weekly.mjs 의 buildWeekly)로 받아
// 휴양림 전체를 한 표로 그린다. 정렬·거르기는 public/stats.js 가 tr 의 data-* 로 한다.
// ctx: { site, regions: [{code,slug,name}], hasPage(id), alertAttr(o), rating(별점·리뷰 수 열 켜짐) }
import { rank, MIN_SAMPLE, MIN_REVIEWS } from '../src/lib/rank.mjs';
import { esc, num, kst, forestCell, statsNotice, weekendLeftOut, hasRating, REBUILD, NO_COMPARE, blockedCompare, UNOFFICIAL } from './stats-pages.mjs';
import { TYPES, DEFAULT_STATE, sortRows } from '../public/stats.js';

const DAY = 864e5;
const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const won = (n) => `${num(n)}원`;
const sub = (s) => `<span class="fsub">${s}</span>`;
const NO_INFO = '정보 없음';
// 값이 없는 칸: 눈에는 옅은 '–' 하나, 까닭은 본문(화면 읽기·검색)과 말풍선에 남긴다(이슈 #96)
const na = (why) => `<span class="na" title="${why}"><span aria-hidden="true">–</span><span class="vh">${why}</span></span>`;
// 예약률 막대는 한 계열(초록)의 옅음 → 짙음. 색 단계는 STYLE 의 .r1~.r5
export const rateStep = (v) => (v >= 100 ? 5 : v >= 80 ? 4 : v >= 60 ? 3 : v >= 40 ? 2 : 1);
const rateBar = (label, v) => `<span class="rate" title="${label} ${v}%"><span class="bar r${rateStep(v)}" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></span><span class="pc">${v}%</span></span>`;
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

// 휴대폰에서 줄을 펼쳤을 때 값 앞에 붙는 이름
const LABELS = { weekday: '평일 예약률', weekend: '주말 예약률', change: '지난주 대비', price: '주말 1박 요금(비수기)', open: '이번 주말 예약가능', rating: '네이버 별점', reviews: '방문자 리뷰 수' };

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
    return v != null ? [v, rateBar(metric === 'weekend' ? '주말 예약률' : '평일 예약률', v)] : [null, na(`표본 부족 받는 칸 ${num(f.kinds[k][cell][1])}개`)];
  };

  // byKind 열의 get(f, k) 은 시설이 있을 때만 부른다. 반환은 [정렬값, 칸 HTML]
  const columns = [
    { key: 'weekday', head: '평일 예약률', get: rate('weekday', 'wd') },
    { key: 'weekend', head: `주말 예약률${sub(`–: 칸 ${MIN_SAMPLE}개 미만`)}`, get: rate('weekend', 'we') },
    change && {
      key: 'change', head: `지난주 대비${sub('주말 예약률, 주간 리포트 기준')}`,
      has: change.has,
      get: (f, k) => {
        const c = change.byKind[k].get(f.id);
        return c ? [c.value, `<span class="${c.value > 0 ? 'delta-up' : c.value < 0 ? 'delta-down' : 'delta-same'}" title="${c.from}% → ${c.to}%">${c.value > 0 ? '+' : ''}${c.value}%p</span> ${sub(`${c.from}% → ${c.to}%`)}`] : [null, na('표본 부족')];
      },
    },
    {
      key: 'price', head: `주말 1박 요금${sub('비수기, 객실 평균')}`,
      get: (f, k) => { const p = f.kinds[k].price; return p ? [p[0], `<span class="avg">평균 </span>${won(p[0])} ${sub(`최저 ${won(p[1])}`)}`] : [null, na(NO_INFO)]; },
    },
    {
      key: 'open', head: `이번 주말 예약가능${snap.weekends.this.length ? sub(`${snap.weekends.this.map(md).join('·')} 체크인`) : ''}`,
      get: (f, k) => {
        if (!snap.weekends.this.length) return [null, na('자료 없음')];
        const n = f.kinds[k].open[0];
        return [n, `<span class="${n > 0 ? 'open-yes' : 'open-no'}">${num(n)}건</span>`]; // 자리 있는 곳만 강조
      },
    },
  ].filter(Boolean);
  const whole = !rating ? [] : [ // 휴양림 전체의 값(숙소·야영장 구분 없음)
    {
      key: 'rating', head: `네이버 별점${sub(`–: 리뷰 ${MIN_REVIEWS}건 미만`)}`,
      get: (f) => {
        const [star, reviews] = f.naver ?? [];
        if (reviews != null && reviews < MIN_REVIEWS) return [null, na(`리뷰 ${MIN_REVIEWS}건 미만`)];
        return star != null ? [star, star.toFixed(2)] : [null, na(NO_INFO)];
      },
    },
    { key: 'reviews', head: '방문자 리뷰 수', get: (f) => (f.naver?.[1] != null ? [f.naver[1], num(f.naver[1])] : [null, na(NO_INFO)]) },
  ];

  const regionOf = new Map(ctx.regions.map((g) => [g.code, g]));
  const rows = snap.forests.map((f) => {
    const data = { id: f.id, name: f.name, region: regionOf.get(f.sido)?.slug, type: TYPE_SLUG[f.type], area: `${f.sido} ${f.sigungu}` };
    const cells = columns.map((col) => {
      const parts = ['01', '02'].map((k) => {
        const [v, html] = (col.has ? col.has(f.id, k) && f.kinds[k] : f.kinds[k]) ? col.get(f, k) : [null, na('시설 없음')];
        if (v != null) data[`${col.key}-${k}`] = String(v);
        return `<div data-k="${k}">${html}</div>`;
      });
      return `<td class="n" data-col="${col.key}" data-label="${LABELS[col.key]}">${parts.join('')}</td>`;
    }).concat(whole.map((col) => {
      const [v, html] = col.get(f);
      if (v != null) data[col.key] = String(v);
      return `<td class="n" data-col="${col.key}" data-label="${LABELS[col.key]}">${html}</td>`;
    }));
    return { data, f, cells };
  });
  const byId = new Map(rows.map((r) => [r.data.id, r]));
  const sorted = sortRows(rows.map((r) => r.data), DEFAULT_STATE).map((d) => byId.get(d.id));

  const nameLink = (f) => `<a class="nm" href="${ctx.hasPage(f.id) ? `/forest/${encodeURIComponent(f.id)}` : `/?forest=${encodeURIComponent(f.id)}`}"><b>${esc(f.name)}</b></a>`;
  const acts = (f) => `<td class="act"><button type="button" class="stats-more" aria-expanded="false" aria-label="${esc(f.name)} 나머지 값 펼치기"><span aria-hidden="true">▾</span></button><a class="go" href="/?forest=${encodeURIComponent(f.id)}" aria-label="${esc(f.name)} 빈자리 보기"><span>빈자리 보기</span></a></td>`;
  const tr = ({ data, f, cells }) => `<tr ${Object.entries(data).filter(([, v]) => v != null).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}><th scope="row" data-col="name">${nameLink(f)}</th><td data-col="region" data-label="지역">${esc(f.sidoName)} ${esc(f.sigungu)}</td><td data-col="type" data-label="운영">${esc(f.type)}</td>${cells.join('')}${acts(f)}</tr>`;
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

  const basis = `<p>빈자리 찾기는 날짜 조건으로 찾는 화면이고, 이 표는 조건 없이 전체를 비교합니다. ${REBUILD}</p>
<p>예약률은 받는 칸이 ${MIN_SAMPLE}개 이상일 때만 숫자로 적습니다.${change ? ` 지난주 대비는 주간 리포트 기준(${md(change.monday)} 주와 그 전주)입니다.` : ''}${rating ? ` 네이버 별점·방문자 리뷰 수는 네이버 지도 방문자 리뷰 기준, ${esc(snap.naverAt)} 기준이며 별점은 방문자 리뷰 ${MIN_REVIEWS}건 이상인 곳만 적습니다.` : ''}</p>${compared?.blocked ? `\n<p>${NO_COMPARE}.</p>` : ''}
<p>표의 <b>–</b>는 값이 없다는 뜻입니다(예약률: 받는 칸 ${MIN_SAMPLE}개 미만${rating ? `, 별점: 방문자 리뷰 ${MIN_REVIEWS}건 미만` : ''}, 그 밖: 시설이나 자료 없음). 예약률 막대는 40%, 60%, 80%, 100%를 경계로 옅은 색에서 짙은 색이 됩니다.</p>${openNote}`;

  const body = `<p class="crumb"><a href="/">홈</a> › 휴양림 비교표</p>
<h1>${h1}</h1>
<p class="meta-line">기준 시각 ${asOf} · 조회 기간 ${range} 체크인(1박) · ${UNOFFICIAL}</p>
<style>${STYLE}</style>
<noscript><style>${NOSCRIPT_STYLE}</style></noscript>
<div class="stats" data-kind="lodging">
<div class="stats-ctl" hidden>
<label>지역<select name="region">${options(ctx.regions.map((g) => [g.slug, g.name]))}</select></label>
<label>운영<select name="type">${options(Object.entries(TYPES))}</select></label>
<label>시설<select name="kind"><option value="lodging">숙소</option><option value="camp">야영장</option></select></label>
<label class="q">이름<input type="search" name="q" autocomplete="off" placeholder="휴양림 이름"></label>
<div class="presets" role="group" aria-label="자주 쓰는 고르기">${presets.map(([key, label]) => `<button type="button" class="btn" data-preset="${key}" aria-pressed="false">${label}</button>`).join('')}</div>
</div>
<p class="stats-count fsub" aria-live="polite">${n}곳</p>
<div class="stats-empty note" hidden>조건에 맞는 휴양림이 없습니다. 조건을 지워 보세요. <button type="button" class="btn">조건 지우기</button></div>
<div class="stats-wrap" tabindex="0" role="region" aria-label="휴양림 비교표"><table>
<thead><tr>${th('name', '휴양림')}${th('region', '지역')}${th('type', '운영')}${[...columns, ...whole].map((c) => th(c.key, c.head, ' class="n"')).join('')}<th scope="col" class="act"><span class="vh">빈자리 보기</span></th></tr></thead>
<tbody>
${sorted.map(tr).join('\n')}
</tbody></table></div>
</div>
<div class="actions">
  <button type="button" class="btn alert" data-alert="${ctx.alertAttr({ label: '전국 휴양림 주말 빈자리', filters: [{ key: 'weekend', op: 'eq', value: true }] })}">🔔 빈자리 알림 받기</button>
  <a class="btn" href="/forest/">휴양림 전체 목록</a>
</div>
${statsNotice({ asOf, leftOut: weekendLeftOut(snap), extra: basis })}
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

// 기존 색 변수만 쓴다(막대 5단계만 더함). 1240px 이상은 쪽 전체를 굴리며 표 머리가 따라오고,
// 641~1239px 은 표 상자 안에서 굴리며(머리·첫 칸 고정), 640px 이하는 한 휴양림이 짧은 두 줄이다(이슈 #96)
const RAMP_LIGHT = '--r1:#6fb48d;--r2:#4f9a72;--r3:#367f59;--r4:#226343;--r5:#10472d';
const RAMP_DARK = '--r1:#3f7a59;--r2:#54956f;--r3:#6db088;--r4:#8ccca4;--r5:#b4e6c6';
const STYLE = `
.stats{${RAMP_LIGHT}}
@media (prefers-color-scheme:dark){:root:not([data-theme='light']) .stats{${RAMP_DARK}}}
:root[data-theme='dark'] .stats{${RAMP_DARK}}
.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.stats-ctl{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:14px}
.stats-ctl[hidden]{display:none}
.stats-ctl label{display:flex;align-items:center;gap:6px;min-height:44px;padding:0 4px 0 12px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);font-size:.78rem;color:var(--ink-3);white-space:nowrap}
.stats-ctl label:focus-within{border-color:var(--brand)}
.stats-ctl select,.stats-ctl input{min-width:0;height:42px;border:0;border-radius:8px;background:var(--surface);color:var(--ink);font:inherit;font-size:.92rem}
.stats-ctl .q input{width:9em}
.stats-ctl .presets{display:flex;flex-wrap:wrap;gap:6px;margin-left:auto}
.presets .btn{border-color:var(--line-strong);color:var(--brand);border-radius:999px;padding:0 14px;font-size:.85rem}
.presets .btn[aria-pressed="true"]{background:#1f5f3f;border-color:#1f5f3f;color:#fff}
.stats-count{margin:8px 0 6px}
.stats-wrap{position:relative}
.stats-empty{margin:0 0 10px}
.stats table{overflow:visible;font-variant-numeric:tabular-nums;border-collapse:separate;border-spacing:0;font-size:.85rem;line-height:1.3;overflow-wrap:normal;border-radius:12px}
.stats th,.stats td{padding:1px 8px;height:48px;vertical-align:middle;white-space:nowrap}
.stats thead th{position:sticky;top:0;z-index:2;height:52px;padding-top:4px;padding-bottom:4px;background:var(--surface-2);vertical-align:bottom;line-height:1.35}
.stats thead th:first-child{border-radius:12px 0 0 0}
.stats thead th:last-child{border-radius:0 12px 0 0}
.stats thead .fsub{display:block;color:var(--ink-2);font-weight:400;font-size:.72rem}
.stats thead button{display:block;width:100%;min-width:32px;min-height:44px;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:inherit;cursor:pointer}
.stats th[aria-sort] button{color:var(--brand)}
/* 화살표는 열 이름 줄에 붙인다(설명 줄이 있으면 그 줄 끝) */
.stats th[aria-sort="ascending"] button:not(:has(.fsub))::after,.stats th[aria-sort="ascending"] .fsub::after{content:" ▲" / ""}
.stats th[aria-sort="descending"] button:not(:has(.fsub))::after,.stats th[aria-sort="descending"] .fsub::after{content:" ▼" / ""}
.stats tbody th{background:var(--surface);font-size:inherit;color:inherit;font-weight:400;border-bottom:1px solid var(--line);white-space:normal;overflow-wrap:anywhere}
.stats tbody th .nm{display:inline-flex;align-items:center;min-height:44px}
.stats tbody tr:last-child>*{border-bottom:0}
.stats tbody tr:hover>*{background:color-mix(in srgb,var(--brand-soft) 45%,var(--surface))}
.stats .n{text-align:right}
.stats td[data-col="region"],.stats td[data-col="type"]{color:var(--ink-2)}
.stats td .fsub{font-size:.74rem}
.rate{display:inline-flex;align-items:center;justify-content:flex-end;gap:8px}
.rate .bar{width:48px;margin:0;background:var(--line)}
.rate .pc{min-width:3.4em}
.stats .bar.r1 i{background:var(--r1)}.stats .bar.r2 i{background:var(--r2)}.stats .bar.r3 i{background:var(--r3)}.stats .bar.r4 i{background:var(--r4)}.stats .bar.r5 i{background:var(--r5)}
.na{color:var(--ink-3)}
.open-no{color:var(--ink-3)}
.open-yes{display:inline-block;padding:2px 10px;border-radius:999px;background:var(--brand-soft);color:var(--brand);font-weight:800}
.stats td.act{padding-left:4px;text-align:right}
.stats-more{display:none}
.go{display:inline-flex;align-items:center;justify-content:center;min-height:44px;min-width:44px;text-decoration:none}
.go span{padding:4px 10px;border:1px solid var(--line-strong);border-radius:8px;font-size:.76rem;font-weight:600;color:var(--ink-2)}
.go:hover span{border-color:var(--brand);background:var(--brand-soft);color:var(--brand)}
.stats[data-kind="lodging"] [data-k="02"],.stats[data-kind="camp"] [data-k="01"]{display:none}
.avg{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
@media (min-width:641px) and (max-width:1239px){
.stats-wrap{overflow:auto;max-height:max(420px,85vh);border:1px solid var(--line);border-radius:12px;scroll-padding-top:56px;scroll-padding-left:12em}
.stats table{border:0}
.stats tr>:first-child{position:sticky;left:0;z-index:1;min-width:11em;border-right:1px solid var(--line)}
.stats thead tr>:first-child{z-index:3}
}
@media (max-width:640px){
.stats-ctl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.stats-ctl select,.stats-ctl input,.stats-ctl .q input{flex:1;width:100%;font-size:1rem}
.stats-ctl .presets{grid-column:1/-1;flex-wrap:nowrap;overflow-x:auto;margin:0;padding:3px;scrollbar-width:none}
.presets .btn{flex:none}
.stats table,.stats tbody{display:block}
.stats thead{display:block;position:sticky;top:0;z-index:3}
.stats thead tr{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;background:var(--surface-2);border-bottom:1px solid var(--line);border-radius:12px 12px 0 0}
.stats thead tr::before{content:"정렬" / "";font-size:.75rem;color:var(--ink-3)}
.stats thead th{position:static;display:none;height:auto;padding:0;flex:none;text-align:center;border:0;background:none}
.stats thead th button{width:auto;padding:0 10px;border:1px solid var(--line-strong);border-radius:999px;background:var(--surface)}
.stats thead th[aria-sort] button{border-color:var(--brand);color:var(--brand);font-weight:700}
.stats thead th[data-col="name"],.stats thead th[data-col="weekend"],.stats thead th[data-col="price"],.stats thead th[data-col="open"]{display:block}
.stats thead .fsub{display:none}
.stats thead th[aria-sort] button:has(.fsub)::after{content:" ▼" / ""}
.stats thead th[aria-sort="ascending"] button:has(.fsub)::after{content:" ▲" / ""}
.stats thead button{white-space:normal;font-size:.76rem}
.stats tbody tr{display:flex;flex-wrap:wrap;align-items:center;column-gap:10px;padding:2px 10px 5px;background:var(--surface);border-bottom:1px solid var(--line)}
.stats tbody tr[hidden]{display:none}
.stats tbody th,.stats tbody td{height:auto;padding:0;border:0;background:none!important}
.stats tbody th{order:1;flex:1 1 calc(100% - 170px);min-width:0}
.stats tbody td[data-col="open"]{order:2;margin-left:auto}
.stats tbody td.act{order:3}
.stats tbody td{display:none;order:6}
.stats tbody td[data-col="open"],.stats tbody td.act{display:block}
.stats tbody td[data-col="weekend"],.stats tbody td[data-col="price"]{display:block;order:4;margin-top:-10px}
.stats tr.open td[data-col="weekend"],.stats tr.open td[data-col="price"]{margin-top:0}
.stats tbody td[data-col="weekend"]::before{content:"주말 " / "주말 예약률 ";color:var(--ink-3)}
.stats tbody td[data-col="price"]::before{content:"1박 " / "";color:var(--ink-3)}
.stats tbody td[data-col="open"]::before{content:"이번 주말 " / "";font-size:.72rem;color:var(--ink-3)}
.stats td[data-col="price"] .fsub{display:none}
.stats td div{display:inline}
.stats[data-kind="lodging"] td [data-k="02"],.stats[data-kind="camp"] td [data-k="01"]{display:none}
.rate{gap:6px}
.rate .bar{width:36px}
.stats-more{display:inline-grid;place-items:center;width:44px;height:44px;border:0;background:none;color:var(--ink-2);font:inherit;font-size:1.1rem;cursor:pointer}
.stats .go{display:none}
.stats tr.open .stats-more{transform:rotate(180deg)}
.stats tr.open td{display:flex;justify-content:space-between;gap:12px;flex:1 0 100%;padding:3px 0;white-space:normal;text-align:right}
.stats tr.open td[data-label]::before{content:attr(data-label);font-size:.8rem;color:var(--ink-3)}
.stats tr.open td[data-col="open"],.stats tr.open td.act{display:block;flex:none;padding:0}
.stats tr.open td[data-col="open"]{margin-left:auto}
.stats tr.open td[data-col="price"] .fsub{display:inline}
.stats tbody tr.open td[data-col="open"]::before{content:"이번 주말 " / "";font-size:.72rem}
.stats tbody tr.open td.act{display:contents}
.stats tr.open .stats-more{order:3}
.stats tr.open .go{display:inline-flex;order:10;margin-left:auto}
}
`;
// 스크립트가 없으면 펼치기 단추를 쓸 수 없으므로 휴대폰에서도 모든 값을 보인다
const NOSCRIPT_STYLE = `@media (max-width:640px){.stats tbody td{display:block!important}.stats tbody td::before{margin-right:6px}.stats .stats-more{display:none}.stats .go{display:inline-flex}}`;

/** 만들 페이지, 다른 페이지에 넣을 링크 한 줄, llms.txt 줄. 꺼져 있으면 모두 비어 있다 */
export function buildStatsPage({ enabled, snapshot, weekly, ctx }) {
  if (!enabled) return { pages: [], linkHtml: '', guides: [] };
  return {
    pages: [{ ...buildStatsTable(snapshot, weekly, ctx), freq: 'daily', pri: '0.6' }],
    linkHtml: '<p class="note">휴양림 전체를 한 표로 견주기: <a href="/stats/">휴양림 예약률·요금 비교표</a></p>',
    guides: [{ name: '휴양림 비교표', path: '/stats/', desc: '휴양림 전체의 평일·주말 예약률, 주말 요금, 이번 주말 예약가능 건수를 한 표로 비교(정렬·거르기, 산식·기준 시각 표기)' }],
  };
}
