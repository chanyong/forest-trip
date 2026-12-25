// 주간 리포트(/weekly/) 본문 (이슈 #63). 순수 함수: 주간 스냅샷(collector/weekly.mjs)만 입력이고 문장은 틀에 값을 넣어 만든다.
// ctx: { site, regions: [{code,name}], hasPage(id), alertAttr(o), rating(별점 구역 켜짐) }
import { rank, MIN_REVIEWS } from '../src/lib/rank.mjs';
import { esc, num, kst, topRows, rankTable, forestCell, statsNotice, weekendLeftOut, hasRating } from './stats-pages.mjs';

const DAY = 864e5;
const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
const md = (iso) => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
const pct = (r) => `${r.value}%`;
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
export function buildWeeklyReport(snap, prev, ctx) {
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
  const fullHtml = grouped
    ? `<h3>예약률 100%: ${num(full.length)}곳</h3>
<ul class="flist">${full.map((r) => `<li>${forestCell(r, ctx.hasPage)}<div class="fsub">${esc(r.sidoName)} ${esc(r.sigungu)} · 집계한 칸 ${num(r.sample)}개</div></li>`).join('')}</ul>\n`
    : '';
  const weekendHtml = fullHtml + (grouped && !listed.rows.length ? '' : rankTable({ ...listed, valueHead: '주말 예약률', value: pct, name }));

  const sections = [section('weekend', '주말 예약률이 높은 숙소', weekendHtml)];
  sections.push(section('weekday', '평일 예약률이 높은 숙소', table(rank(snap, { metric: 'weekday', ...lodging }).items, '평일 예약률', pct)));

  sections.push(section('region', '지역별 주말 예약률 상위 3', ctx.regions
    .map((g) => `<h3>${esc(g.name)}</h3>\n${table(rank(snap, { metric: 'weekend', ...lodging, sido: g.code }).items, '주말 예약률', pct, { top: 3, max: 10 })}`)
    .join('\n')));

  const weekendDates = snap.weekends.this.map(md).join('·');
  if (weekendDates) {
    sections.push(section('open', `${weekendDates} 주말에 아직 자리가 있는 곳의 주말 예약률`,
      `<p>기준 시각에 이 주말 객실이 남아 있던 곳입니다. 남은 자리는 객실 × 체크인 날짜 수입니다.</p>
${table(rank(snap, { metric: 'open', ...lodging }).items, '주말 예약률', (r) => `${r.value}%<div class="fsub">남은 자리 ${num(r.open)}건</div>`)}`));
  }

  sections.push(section('price', '주말 1박 요금이 낮은 숙소',
    `<p>비수기 주말 1박 요금표 기준으로, 휴양림의 객실 요금 평균이 낮은 순서입니다.</p>
${table(rank(snap, { metric: 'price', ...lodging, minSample: 1 }).items, '비수기 주말 1박', (r) => `평균 ${won(r.value)}<div class="fsub">최저 ${won(r.min)}</div>`)}`));

  // 새로 빈 자리. changes.json 이 2,000건에서 잘리므로 담긴 시작 시각을 적는다
  if (snap.changes.since) {
    const t = kst(snap.changes.since);
    const since = `${t.month}/${t.day} ${t.time}`;
    sections.push(section('fresh', `새로 빈 자리가 많은 곳 (${since} 이후)`,
      `<p>${since} 이후 예약완료·대기에서 예약가능으로 바뀐 숙소·야영장 자리를 셌습니다. 변경 기록은 최근 2,000건까지만 남아 그보다 앞의 것은 빠집니다.</p>
${table(rank(snap, { metric: 'fresh' }).items, '새로 빈 자리', (r) => `${num(r.value)}건`)}`));
  }

  // 전주 대비. 바로 한 주 전 스냅샷이 있을 때만
  if (prev && Date.parse(snap.monday) - Date.parse(prev.monday) === 7 * DAY) {
    const change = (metric) => table(rank(snap, { metric, ...lodging, prev }).items, '전주 대비', (r) => `${r.value > 0 ? '+' : ''}${r.value}%p<div class="fsub">${r.from}% → ${r.to}%</div>`, { top: 5, max: 10 });
    sections.push(section('change', '전주 대비 주말 예약률 변화', `<h3>오른 곳</h3>\n${change('up')}\n<h3>내린 곳</h3>\n${change('down')}`));
  }

  const camp = rank(snap, { metric: 'weekend', kind: '02' }).items;
  if (camp.length >= 10) sections.push(section('camp', '주말 예약률이 높은 야영장', table(camp, '주말 예약률', pct)));

  // 네이버 별점. 설정이 꺼졌거나 별점이 없는 옛 스냅샷이면 구역째 빠진다(이용 조건 미확인)
  if (ctx.rating && hasRating(snap)) {
    const rated = rank(snap, { metric: 'rating' }).items;
    sections.push(section('rating', '네이버 별점 상위 10',
      `<p>네이버 지도 방문자 리뷰 기준 · ${esc(snap.naverAt)} 기준 · 방문자 리뷰 ${MIN_REVIEWS}건 이상인 ${num(rated.length)}곳 안에서 별점이 높은 순서입니다. 숙소·야영장을 나누지 않은 휴양림 전체의 값입니다.</p>
${table(rated, '별점', (r) => r.value.toFixed(2), undefined, '방문자 리뷰 수')}`));
  }

  const h1 = h1Of(snap);
  const asOf = asOfOf(snap);
  const range = `${snap.start} ~ ${addDays(snap.start, snap.days - 1)}`;
  const top = weekend.items[0];
  const summary = !top ? '이번에는 집계 기준을 채운 숙소가 없습니다.'
    : `주말 예약률을 계산한 숙소는 ${num(weekend.items.length)}곳이고, ${grouped ? `예약률이 100%인 곳은 ${num(full.length)}곳입니다.` : `가장 높은 값은 ${esc(top.name)}의 ${top.value}%입니다.`}`;

  const body = `<p class="crumb"><a href="/">홈</a> › <a href="/weekly/">주간 리포트</a> › ${weekName(snap.monday)}</p>
<h1>${h1}</h1>
<p class="lead">기준 시각 ${asOf} · 조회 기간 ${range} 체크인(1박)</p>
<p>${summary} 아래 값은 기준 시각의 것으로 고정돼 있습니다. 지금 빈자리는 <a href="/">빈자리 찾기</a>에서 확인하세요.</p>
${sections.join('\n')}
${statsNotice({ asOf, leftOut: weekendLeftOut(snap) })}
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
  const reports = snapshots.map((s, i) => ({ ...buildWeeklyReport(s, snapshots[i - 1], ctx), asOf: asOfOf(s), freq: 'yearly', pri: '0.4' })).reverse();
  const [latest] = reports;
  Object.assign(latest, { freq: 'weekly', pri: '0.6' });
  const list = {
    urlPath: '/weekly/',
    title: '자연휴양림 주간 예약률 리포트 · 숲가자',
    description: '자연휴양림 주말·평일 예약률과 요금, 새로 빈 자리를 주마다 정리한 리포트 목록입니다.',
    freq: 'weekly',
    pri: '0.6',
    body: `<p class="crumb"><a href="/">홈</a> › 주간 리포트</p>
<h1>자연휴양림 주간 예약률 리포트</h1>
<p class="lead">그 주에 처음 수집한 예약 현황으로 만듭니다. 최신 주가 위에 있습니다.</p>
<ul>
${reports.map((r) => `<li><a href="${r.urlPath}">${r.h1}</a> <span class="fsub">${r.asOf}</span></li>`).join('\n')}
</ul>`,
    jsonld: [breadcrumb(ctx, [])],
  };
  return {
    pages: [list, ...reports],
    linkHtml: `<p class="note">최신 주간 리포트: <a href="${latest.urlPath}">${esc(latest.h1)}</a></p>`,
    guides: [{ name: '주간 리포트', path: '/weekly/', desc: '주마다 정리한 휴양림 주말·평일 예약률 순위(산식·기준 시각 표기)' }],
  };
}
