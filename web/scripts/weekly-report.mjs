// 주간 리포트(/weekly/) 본문 (이슈 #63). 순수 함수: 주간 스냅샷(collector/weekly.mjs)만 입력이고 문장은 틀에 값을 넣어 만든다.
// ctx: { site, regions: [{code,name}], hasPage(id), alertAttr(o), rating(별점 구역 켜짐) }
import { rank, MIN_SAMPLE, MIN_REVIEWS } from '../src/lib/rank.mjs';
import { esc, num, kst, topRows, rankTable, forestCell, statsNotice, weekendLeftOut, hasRating, median, bar, stampOf, miscounted, miscountNote, NO_COMPARE, blockedCompare, UNOFFICIAL } from './stats-pages.mjs';
import { band, regionChart, histogram, summary as sumOf } from './dash.mjs';

const DAY = 864e5;
const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const pct = (r) => `${r.value}%${bar(r.value)}`;
const signed = (v) => `${v > 0 ? '+' : ''}${v}%p`;
const isPrevWeek = (snap, prev) => !!prev && Date.parse(snap.monday) - Date.parse(prev.monday) === 7 * DAY;

/** 그 주 숙소 주말 예약률의 전국 가운데 값(기준을 채운 곳). 없으면 null */
export function weekMedian(snap) {
  const values = rank(snap, { metric: 'weekend', kind: '01' }).items.map((r) => r.value);
  return values.length ? median(values) : null;
}

/** 이번 주 가운데 값과 바로 전주 대비(%p). 전주 스냅샷이 없거나 틀린 칸이 섞여 견줄 수 없으면(blocked) before·diff 는 null */
export function medianChange(snap, prev) {
  const now = weekMedian(snap);
  const blocked = isPrevWeek(snap, prev) && blockedCompare(prev, snap);
  const before = isPrevWeek(snap, prev) && !blocked ? weekMedian(prev) : null;
  return { now, before, ...(blocked ? { blocked } : {}), diff: now == null || before == null ? null : Math.round((now - before) * 10) / 10 };
}
const won = (n) => `${num(n)}원`;

/** 그 주 목요일이 속한 달의 몇 번째 목요일인지. monday 는 'YYYY-MM-DD' */
export function weekName(monday) {
  const thu = addDays(monday, 3);
  return `${+thu.slice(5, 7)}월 ${Math.ceil(+thu.slice(8, 10) / 7)}주차`;
}

const h1Of = (s) => { const t = kst(s.generatedAt); return `${weekName(s.monday)} 자연휴양림 주말 예약률 순위 (${t.month}/${t.day} 기준)`; };
const asOfOf = (s) => { const t = kst(s.generatedAt); return `${t.year}년 ${t.month}월 ${t.day}일 ${t.time}(KST)`; };
const urlOf = (s) => `/weekly/${s.week}/`;
const breadcrumb = (ctx, tail) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: [{ name: '숲가자', path: '/' }, { name: '주간 리포트', path: '/weekly/' }, ...tail]
    .map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: ctx.site + x.path })),
});

/** @returns {{urlPath:string,h1:string,title:string,description:string,body:string,jsonld:object[]}} */
export function buildWeeklyReport(snap, prev, ctx, next) {
  const name = (r) => forestCell(r, ctx.hasPage);
  const table = (ranked, valueHead, value, opts, sampleHead) => rankTable({ ...topRows(ranked, opts), valueHead, value, name, sampleHead });
  const section = (key, heading, html) => `<section data-sec="${key}">\n<h2>${heading}</h2>\n${html}\n</section>`;
  const lodging = { kind: '01' };

  // 주말 예약률. 100% 가 여럿이면 곳 수로 묶어 먼저 보여 주고 표에서는 뺀다
  const weekend = rank(snap, { metric: 'weekend', ...lodging });
  const full = weekend.items.filter((r) => r.value === 100);
  const grouped = full.length >= 2;
  // 묶었으면 그다음 10곳까지 싣는다(순위는 묶은 곳 다음부터 이어진다)
  const listed = grouped ? topRows(weekend.items.filter((r) => r.value < 100), { top: full.length + 10 }) : topRows(weekend.items);
  const fullList = (list) => `<ul class="flist">${list.map((r) => `<li>${forestCell(r, ctx.hasPage)}<div class="fsub">${esc(r.sidoName)} ${esc(r.sigungu)} · 객실·날짜 ${num(r.sample)}칸</div></li>`).join('')}</ul>`;
  const fullHtml = grouped
    ? `<h3>예약률 100%: ${num(full.length)}곳</h3>
${fullList(full.slice(0, 5))}${full.length > 5 ? `\n<details class="more"><summary>나머지 ${num(full.length - 5)}곳 펼치기</summary>\n${fullList(full.slice(5))}\n</details>` : ''}\n`
    : '';
  const weekendHtml = fullHtml + (grouped && !listed.rows.length ? '' : rankTable({ ...listed, valueHead: '주말 예약률', value: pct, name }));

  const sections = {};
  const add = (key, heading, html) => { sections[key] = section(key, heading, html).replace('<h2>', `<h2 id="sec-${key}">`); };
  add('weekend', '주말 예약률이 높은 숙소', weekendHtml);
  add('weekday', '평일 예약률이 높은 숙소', table(rank(snap, { metric: 'weekday', ...lodging }).items, '평일 예약률', pct));

  // 지역별 상위 3은 한 표. 동률은 rank() 가 준 같은 순위를 그대로 적는다
  const regionRows = ctx.regions.map((g) => {
    const { rows, cut } = topRows(rank(snap, { metric: 'weekend', ...lodging, sido: g.code }).items, { top: 3, max: 10 });
    const list = rows.length
      ? `<ol class="top3">${rows.map((r) => `<li data-id="${esc(r.id)}" data-rank="${r.rank}">${r.rank}위 ${forestCell(r, ctx.hasPage)}<span class="val">${pct(r)}</span><span class="fsub">객실·날짜 ${num(r.sample)}칸</span></li>`).join('')}</ol>`
      : '해당하는 곳이 없습니다.';
    return `<tr><th scope="row">${esc(g.name)}</th><td>${list}${cut ? `<p class="fsub">같은 순위 ${num(cut)}곳을 더 표에서 줄였습니다.</p>` : ''}</td></tr>`;
  });
  add('region', '지역별 주말 예약률 상위 3', `<table class="regions"><tbody>\n${regionRows.join('\n')}\n</tbody></table>`);

  const weekendDates = snap.weekends.this.map(md).join('·');
  const open = weekendDates ? rank(snap, { metric: 'open', ...lodging }).items : [];
  if (weekendDates) {
    add('open', `${weekendDates} 주말에 아직 자리가 있는 곳의 주말 예약률`,
      `<p>기준 시각에 이 주말 객실이 남아 있던 곳입니다. 남은 자리는 객실 × 체크인 날짜 수입니다.</p>
${table(open, '주말 예약률', (r) => `${pct(r)}<div class="fsub">남은 자리 ${num(r.open)}건</div>`)}`);
  }

  add('price', '주말 1박 요금이 낮은 숙소',
    `<p>비수기 주말 1박 요금표 기준으로, 휴양림의 객실 요금 평균이 낮은 순서입니다.</p>
${table(rank(snap, { metric: 'price', ...lodging, minSample: 1 }).items, '비수기 주말 1박', (r) => `평균 ${won(r.value)}<div class="fsub">최저 ${won(r.min)}</div>`)}`);

  // 새로 빈 자리. changes.json 이 2,000건에서 잘리므로 담긴 시작 시각을 적는다
  if (snap.changes.since) {
    const t = kst(snap.changes.since);
    const since = `${t.month}/${t.day} ${t.time}`;
    add('fresh', `새로 빈 자리가 많은 곳 (${since} 이후)`,
      `<p>${since} 이후 예약완료·대기에서 예약가능으로 바뀐 숙소·야영장 자리를 셌습니다. 변경 기록은 최근 2,000건까지만 남아 그보다 앞의 것은 빠집니다.</p>
${table(rank(snap, { metric: 'fresh' }).items, '새로 빈 자리', (r) => `${num(r.value)}건`)}`);
  }

  // 전주 대비. 바로 한 주 전 스냅샷이 있을 때만
  const moved = { up: [], down: [] };
  const blockedWeek = isPrevWeek(snap, prev) && blockedCompare(prev, snap);
  if (isPrevWeek(snap, prev) && !blockedWeek) {
    for (const metric of ['up', 'down']) moved[metric] = rank(snap, { metric, ...lodging, prev }).items;
    const max = Math.max(1, ...[...moved.up, ...moved.down].map((r) => Math.abs(r.value)));
    const change = (metric) => table(moved[metric], '전주 대비', (r) => `<span class="delta-${metric}">${signed(r.value)}</span>${bar((Math.abs(r.value) / max) * 100, metric)}<div class="fsub">${r.from}% → ${r.to}%</div>`, { top: 5, max: 10 });
    add('change', '전주 대비 주말 예약률 변화', `<div class="sgrid n2">\n<div><h3>오른 곳</h3>\n${change('up')}</div>\n<div><h3>내린 곳</h3>\n${change('down')}</div>\n</div>`);
  }

  const camp = rank(snap, { metric: 'weekend', kind: '02' }).items;
  if (camp.length >= 10) add('camp', '주말 예약률이 높은 야영장', table(camp, '주말 예약률', pct));

  // 네이버 별점. 설정이 꺼졌거나 별점이 없는 옛 스냅샷이면 구역째 빠진다(이용 조건 미확인)
  if (ctx.rating && hasRating(snap)) {
    const rated = rank(snap, { metric: 'rating' }).items;
    add('rating', '네이버 별점 상위 10',
      `<p>네이버 지도 방문자 리뷰 기준 · ${esc(snap.naverAt)} 기준 · 방문자 리뷰 ${MIN_REVIEWS}건 이상인 ${num(rated.length)}곳 안에서 별점이 높은 순서입니다. 숙소·야영장을 나누지 않은 휴양림 전체의 값입니다.</p>
${table(rated, '별점', (r) => r.value.toFixed(2), undefined, '방문자 리뷰 수')}`);
  }

  // 이번 주 요점
  const mc = medianChange(snap, prev);
  const card = (href, cls, k, v, s) => `<a class="point${cls}" href="${href}"><span class="k">${k}</span><span class="v">${v}</span><span class="s">${s}</span></a>`;
  const points = [
    weekendDates && card('#sec-open', '', `${weekendDates} 주말에 자리가 남은 숙소`, `${num(open.length)}곳`, `객실이 적은 곳 제외 · ${stampOf(snap)} · 목록 보기`),
    mc.now != null && card('#sec-weekend', '', '전국 주말 예약률 가운데 값', `${mc.now}%`,
      mc.diff == null ? (mc.blocked ? NO_COMPARE : '지난주 자료가 없어 견주지 않습니다') : `지난주 ${mc.before}%에서 ${mc.diff ? signed(mc.diff) : '변화 없음'}`),
    moved.up[0] && card('#sec-change', ' up', '예약률이 가장 많이 오른 곳', signed(moved.up[0].value), `${esc(moved.up[0].name)} · ${moved.up[0].from}% → ${moved.up[0].to}%`),
    moved.down[0] && card('#sec-change', ' down', '예약률이 가장 많이 내린 곳', signed(moved.down[0].value), `${esc(moved.down[0].name)} · ${moved.down[0].from}% → ${moved.down[0].to}%`),
  ].filter(Boolean);
  const pointsHtml = points.length ? `<section data-sec="points">\n<div class="points big">${points.join('')}</div>\n</section>` : '';

  // 요약 → 지역 비교 → 이번 주말 자리 있는 곳(→ 전주 대비) → 접어 둔 상세 표
  const areas = ctx.regions.map((g) => ({ name: g.name, ...sumOf(snap, g.code) }));
  const chart = regionChart(areas);
  const dist = histogram(weekend.items.map((r) => r.value));
  const compare = chart ? `<section data-sec="compare">
<div class="dcols wide-left">
<div>
<h2>지역별 주말·평일 예약률</h2>
${chart}
</div>
<div>
<h2>주말 예약률 분포</h2>
${dist}
<p class="histnote">가로는 주말 예약률(%), 세로는 휴양림 수입니다. 주황은 100%인 곳입니다.</p>
</div>
</div>
</section>` : '';
  const folded = (key) => {
    if (!sections[key]) return '';
    const title = sections[key].match(/<h2 id="[^"]*">([\s\S]*?)<\/h2>/)[1];
    return `<details class="dsec"><summary>${title}</summary>\n${sections[key].replace(/<h2 id="([^"]*)">/, '<h2 class="vh" id="$1">')}\n</details>`;
  };
  const detail = ['weekend', 'weekday', 'region', 'fresh', 'price', 'camp', 'rating'];
  // 'region'(지역별 상위 3)은 상세 표의 마지막에 둔다
  const order = [...detail.filter((k) => k !== 'region'), 'region'];
  const folds = order.map(folded).filter(Boolean).join('\n');
  const body_ = [compare, sections.open, sections.change, folds && `<h2>상세 표</h2>\n${folds}`].filter(Boolean).join('\n');

  const weekLink = (s, label) => `<a class="btn" href="${urlOf(s)}">${label}</a>`;
  const weekNav = [prev && weekLink(prev, `← ${weekName(prev.monday)}`), next && weekLink(next, `${weekName(next.monday)} →`)].filter(Boolean);

  const h1 = h1Of(snap);
  const asOf = asOfOf(snap);
  const range = `${snap.start} ~ ${addDays(snap.start, snap.days - 1)}`;
  const top = weekend.items[0];
  const summary = !top ? '이번에는 집계 기준을 채운 숙소가 없습니다.'
    : `주말 예약률을 계산한 숙소는 ${num(weekend.items.length)}곳이고, ${grouped ? `예약률이 100%인 곳은 ${num(full.length)}곳입니다.` : `가장 높은 값은 ${esc(top.name)}의 ${top.value}%입니다.`}`;

  const body = `<p class="crumb"><a href="/">홈</a> › <a href="/weekly/">주간 리포트</a> › ${weekName(snap.monday)}</p>
<h1>${h1}</h1>
<p class="meta-line">기준 시각 ${asOf} · 조회 기간 ${range} 체크인(1박) · ${UNOFFICIAL}</p>${miscountNote([['이 주 자료', snap]])}${weekNav.length ? `\n<p class="weeknav">${weekNav.join('')}</p>` : ''}
${pointsHtml}
${body_}
${statsNotice({ asOf, leftOut: weekendLeftOut(snap), extra: `${blockedWeek ? `<p>전주 대비: ${NO_COMPARE}.</p>\n` : ''}<p>${summary} 아래 값은 기준 시각의 것으로 고정돼 있습니다. 지금 빈자리는 <a href="/">빈자리 찾기</a>에서 확인하세요.</p>` })}
<div class="actions">
  <button type="button" class="btn alert" data-alert="${ctx.alertAttr({ label: '전국 휴양림 주말 빈자리', filters: [{ key: 'weekend', op: 'eq', value: true }] })}">🔔 빈자리 알림 받기</button>
  <a class="btn" href="/weekly/">지난 리포트</a>
</div>`;

  const firstRows = [...(grouped ? full : []), ...listed.rows];
  return {
    urlPath: urlOf(snap),
    h1,
    title: `${h1} · 숲가자`,
    description: `${asOf} 기준 전국 자연휴양림 숙소의 주말·평일 예약률, 지역별 순위, 주말 요금과 새로 빈 자리를 정리했습니다. 조회 기간 ${range}.`,
    body,
    jsonld: [
      breadcrumb(ctx, [{ name: weekName(snap.monday), path: urlOf(snap) }]),
      {
        '@context': 'https://schema.org', '@type': 'ItemList', name: '주말 예약률이 높은 숙소',
        itemListElement: firstRows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r.name, ...(ctx.hasPage(r.id) ? { url: `${ctx.site}/forest/${encodeURIComponent(r.id)}` } : {}) })),
      },
    ],
  };
}

/**
 * 만들 페이지(목록 + 주마다 하나), 다른 페이지에 넣을 링크 한 줄, llms.txt 줄.
 * 꺼져 있거나 스냅샷이 없으면 모두 비어 있다.
 * @param {{enabled:boolean, snapshots:object[], ctx:object}} o  snapshots 는 오래된 주부터(readWeekly)
 */
export function buildWeeklyPages({ enabled, snapshots, ctx }) {
  if (!enabled || !snapshots.length) return { pages: [], linkHtml: '', guides: [] };
  const reports = snapshots.map((s, i) => ({ ...buildWeeklyReport(s, snapshots[i - 1], ctx, snapshots[i + 1]), mc: medianChange(s, snapshots[i - 1]), asOf: asOfOf(s), bad: !!miscounted(s), freq: 'yearly', pri: '0.4' })).reverse();
  const [latest] = reports;
  Object.assign(latest, { freq: 'weekly', pri: '0.6' });
  const snap = snapshots.at(-1);
  const all = sumOf(snap);
  const dates = snap.weekends.this.map(md).join('·');
  const areas = ctx.regions.map((g) => ({ name: g.name, ...sumOf(snap, g.code) }));
  const chart = regionChart(areas);
  const head = all.counted ? band({
    lead: all.open ? { label: `${dates} 주말에 자리가 남은 숙소`, value: `${num(all.open.length)}곳`, sub: `객실이 적은 곳을 뺀 ${num(all.counted)}곳 가운데 · ${stampOf(snap)}` } : null,
    split: all.open ? { on: all.open.length, off: all.counted - all.open.length, onLabel: '자리 있음', offLabel: '남은 자리 없음' } : null,
    items: [
      { label: '전국 주말 예약률', value: `${all.we}%`, sub: '휴양림 가운데 값' },
      { label: '전국 평일 예약률', value: all.wd == null ? '–' : `${all.wd}%`, sub: '휴양림 가운데 값' },
    ],
  }) : '';
  const list = {
    urlPath: '/weekly/',
    title: '자연휴양림 주간 예약률 리포트 · 숲가자',
    description: '자연휴양림 주말·평일 예약률과 요금, 새로 빈 자리를 주마다 정리한 리포트 목록입니다.',
    freq: 'weekly',
    pri: '0.6',
    body: `<p class="crumb"><a href="/">홈</a> › 주간 리포트</p>
<h1>자연휴양림 주간 예약률 리포트</h1>
<p class="meta-line">최신 자료 기준 ${latest.asOf} · ${UNOFFICIAL}</p>
<div class="wgrid">
<div>
<h2>${weekName(snap.monday)} 요약</h2>${miscountNote([['이 주 자료', snap]])}
${head}
${chart ? `<h3>지역별 주말·평일 예약률</h3>\n${chart}` : ''}
<p><a class="btn" href="${latest.urlPath}">${weekName(snap.monday)} 전체 보기</a></p>
</div>
<aside>
<h2>회차 목록</h2>
<ul class="weeks">
${reports.map((r) => `<li><a href="${r.urlPath}">${r.h1}</a> <span class="fsub">${r.asOf}${r.bad ? ' · 예약률이 높게 나온 자료' : ''}</span>${r.mc.now == null ? '' : `<span class="v">${r.mc.now}%</span><span class="fsub">주말 예약률 가운데 값${r.mc.diff == null ? (r.mc.blocked ? ` · ${NO_COMPARE}` : '') : ` · 지난주 대비 ${signed(r.mc.diff)}`}</span>${bar(r.mc.now)}`}</li>`).join('\n')}
</ul>
</aside>
</div>
<details class="basisbox"><summary>자료 기준</summary>
<p>그 주에 처음 수집한 예약 현황으로 만듭니다. 최신 주가 위에 있습니다.</p>
</details>`,
    jsonld: [breadcrumb(ctx, [])],
  };
  return {
    pages: [list, ...reports],
    linkHtml: `<p class="note">최신 주간 리포트: <a href="${latest.urlPath}">${esc(latest.h1)}</a></p>`,
    guides: [{ name: '주간 리포트', path: '/weekly/', desc: '주마다 정리한 휴양림 주말·평일 예약률 순위(산식·기준 시각 표기)' }],
  };
}
