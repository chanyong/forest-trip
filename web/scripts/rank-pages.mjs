// 상시 순위 페이지(/rank/) (이슈 #64). 빌드 때의 최신 수집값(collector/weekly.mjs 의 스냅샷 꼴)만 입력이고 문장은 틀에 값을 넣어 만든다.
// ctx: { site, regions: [{code,slug,name}], hasPage(id), alertAttr(o) }
import fs from 'node:fs';
import { tagLinks } from './site-shell.mjs';
import { rank, MIN_REVIEWS, MIN_SAMPLE } from '../src/lib/rank.mjs';
import { esc, num, kst, topRows, rankTable, forestCell, statsNotice, weekendLeftOut, hasRating, median, bar, REBUILD, UNOFFICIAL, stampOf } from './stats-pages.mjs';
import { band, regionChart, histogram, summary as sumOf, seats } from './dash.mjs';

const MIN_REGION = 5; // 지역 페이지를 만드는 최소 곳 수
export const MIN_CAMP = 10; // 야영장 표를 덧붙이는 최소 곳 수
const NATION_TOP = 30;

const won = (n) => `${num(n)}원`;
const pct = (v) => `${v}%`;
const RATE = { unit: pct, counted: '집계 기준을 채운', valueOf: (r) => `${pct(r.value)}${bar(r.value)}` };

const TOPICS = [
  { slug: 'weekend', name: '주말 예약률', heading: '주말 예약률 순위', campHeading: '주말 예약률이 높은 야영장', opts: { metric: 'weekend' }, ...RATE },
  { slug: 'weekday', name: '평일 예약률', heading: '평일 예약률 순위', campHeading: '평일 예약률이 높은 야영장', opts: { metric: 'weekday' }, ...RATE },
  {
    slug: 'price', name: '주말 1박 요금', heading: '주말 1박 요금 낮은 순', campHeading: '비수기 주말 1박 요금이 낮은 야영장',
    opts: { metric: 'price', minSample: 1 }, head: '비수기 주말 1박', unit: won, counted: '요금표가 있는',
    valueOf: (r) => `평균 ${won(r.value)}<div class="fsub">최저 ${won(r.min)}</div>`,
    note: '비수기 주말 1박 요금표 기준으로, 휴양림의 객실 요금 평균이 낮은 순서입니다.',
  },
];

/** data/naver.json 의 가장 늦은 수집 날짜. 파일이 없거나 날짜가 없으면 null */
export function latestNaverAt(file) {
  let naver;
  try { naver = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  return Object.values(naver).reduce((m, n) => (n?.at > m ? n.at : m), '') || null;
}

const pathOf = (topic, region) => `/rank/${topic}/${region ? `${region.slug}/` : ''}`;

// '이름(값)', 같은 값이 여럿이면 '이름 등 k곳(값)'
function edge(items, value, unit) {
  const same = items.filter((r) => r.value === value);
  return `${esc(same[0].name)}${same.length > 1 ? ` 등 ${num(same.length)}곳` : ''}(${unit(value)})`;
}

// 요약 문장 두 개. 값은 모두 순위 결과에서 계산한다
function summaryOf(topic, place, items) {
  const values = items.map((r) => r.value);
  const [lo, hi] = [Math.min(...values), Math.max(...values)];
  if (topic.slug === 'price') {
    return `${place}에서 객실 요금표가 있는 숙소 ${num(items.length)}곳의 평균 요금 가운데 값은 ${won(median(values))}입니다. 가장 낮은 곳은 ${edge(items, lo, won)}, 가장 높은 곳은 ${edge(items, hi, won)}입니다.`;
  }
  const full = values.filter((v) => v === 100).length;
  return `${place}에서 집계 기준을 채운 숙소 ${num(items.length)}곳의 ${topic.name} 가운데 값은 ${median(values)}%입니다. ${full ? `100%인 곳은 ${num(full)}곳이고` : `가장 높은 곳은 ${edge(items, hi, pct)}이고`}, 가장 낮은 곳은 ${edge(items, lo, pct)}입니다.`;
}

/**
 * 만들 페이지, 다른 페이지에 넣을 링크, llms.txt 줄. 꺼져 있으면 모두 비어 있다.
 * @param {{enabled:boolean, rating:boolean, snapshot:object, ctx:object, weeklyHtml?:string}} o
 *   snapshot 은 buildWeekly() 결과(naverAt 이 없으면 별점 페이지를 만들지 않는다). weeklyHtml 은 최신 주간 리포트 링크 한 줄
 */
export function buildRankPages({ enabled, rating, snapshot, ctx, weeklyHtml = '' }) {
  const none = { pages: [], vacancyHtml: () => '', insightsHtml: '', guides: [] };
  if (!enabled) return none;

  const t = kst(snapshot.generatedAt);
  const asOf = `${t.year}년 ${t.month}월 ${t.day}일 ${t.time}(KST)`;
  const end = new Date(Date.parse(snapshot.start) + (snapshot.days - 1) * 864e5).toISOString().slice(0, 10);
  const lead = `기준 시각 ${asOf} · 조회 기간 ${snapshot.start} ~ ${end} 체크인(1박)`;
  const name = (r) => forestCell(r, ctx.hasPage);
  const fullSet = (list) => `<ul class="fullset">${list.map((r) => `<li><a href="${ctx.hasPage(r.id) ? '/forest/' : '/?forest='}${encodeURIComponent(r.id)}">${esc(r.name)}</a></li>`).join('')}</ul>`;
  // 비교표(/stats/)로 가는 링크는 전국 쪽에만
  const statsLink = ctx.statsPath ? `<p class="note"><a href="${ctx.statsPath}">전체 비교표 보기</a></p>` : '';

  // 만들 수 있는 페이지를 먼저 정한다. 링크는 여기 있는 것만 가리킨다
  const nations = []; // { topic, items }
  const regions = []; // { topic, region, items }
  for (const topic of TOPICS) {
    const items = rank(snapshot, { ...topic.opts, kind: '01' }).items;
    if (!items.length) continue;
    nations.push({ topic, items });
    for (const region of ctx.regions) {
      const list = rank(snapshot, { ...topic.opts, kind: '01', sido: region.code }).items;
      if (list.length >= MIN_REGION) regions.push({ topic, region, items: list });
    }
  }
  const rated = rating && hasRating(snapshot) ? rank(snapshot, { metric: 'rating' }).items : [];
  const nationLinks = [
    ...nations.map(({ topic }) => ({ path: pathOf(topic.slug), label: topic.name })),
    ...(rated.length ? [{ path: pathOf('rating'), label: '네이버 별점' }] : []),
  ];
  if (!nationLinks.length) return none;

  const chips = (label, links, current) => `<nav class="chips" aria-label="${label}" style="margin-top:8px">${links
    .map((l) => `<a href="${l.path}"${l.path === current ? ' aria-current="page"' : ''}>${esc(l.label)}</a>`).join('')}</nav>`;
  const regionLinks = (topic) => [
    { path: pathOf(topic.slug), label: '전국' },
    ...regions.filter((x) => x.topic === topic).map((x) => ({ path: pathOf(topic.slug, x.region), label: x.region.name })),
  ];
  const topicLinks = (region) => (region
    ? regions.filter((x) => x.region === region).map((x) => ({ path: pathOf(x.topic.slug, region), label: x.topic.name }))
    : nationLinks);

  const crumbs = (trail) => ({
    html: `<p class="crumb">${[{ name: '홈', path: '/' }, ...trail.slice(0, -1)].map((x) => `<a href="${x.path}">${esc(x.name)}</a>`).join(' › ')} › ${esc(trail.at(-1).name)}</p>`,
    jsonld: {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [{ name: '숲가자', path: '/' }, ...trail].map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: ctx.site + x.path })),
    },
  });

  const table = (items, { head, value, sampleHead }, nationwide) => {
    const shown = nationwide ? topRows(items, { top: NATION_TOP, max: NATION_TOP + 20 }) : { rows: items, cut: 0 };
    const note = shown.rows.length < items.length ? `<p class="fsub">${num(items.length)}곳 가운데 ${NATION_TOP}위까지 보여 줍니다.</p>\n` : '';
    return { rows: shown.rows, html: note + rankTable({ ...shown, valueHead: head, value, name, sampleHead, fold: 10 }) };
  };

  // 순위 페이지 하나(전국·지역·별점 공통)
  const rankPage = ({ urlPath, trail, heading, place, region, summary, note, items, columns, camp, topicNav, areaNav, tiles, dist = null, subject = '숙소' }) => {
    const h1 = `${place} 자연휴양림 ${heading}`;
    const main = table(items, columns, !region);
    // 비율 순위에서 100%가 여럿이면 곳 이름만 묶어 먼저 보여 준다. 표는 접어 두고 그다음 순위부터 펼친다
    const full = dist ? main.rows.filter((r) => r.value === 100) : [];
    let mainHtml = main.html;
    if (full.length >= 2) {
      const tableOf = (rows, fold) => rankTable({ rows, valueHead: columns.head, value: columns.value, name, fold });
      const note_ = main.rows.length < items.length ? `<p class="fsub">${num(items.length)}곳 가운데 ${NATION_TOP}위까지 보여 줍니다.</p>\n` : '';
      const rest = main.rows.slice(full.length);
      mainHtml = `${note_}<h3>${dist.name.replace(' 예약률', '')} 예약이 모두 찬 곳 ${num(full.length)}곳</h3>
${fullSet(full.slice(0, 12))}
<details class="more"><summary>100% ${num(full.length)}곳 표로 보기</summary>
${tableOf(full, full.length)}
</details>${rest.length ? `\n<h3>그다음 순위</h3>\n${tableOf(rest, 10)}` : ''}`;
    }
    const crumb = crumbs(trail);
    const vacancy = region ? `/vacancy/${region.slug}/` : '/vacancy/all/this-weekend/';
    const sido = region && snapshot.forests.find((f) => f.sido === region.code)?.sidoName;
    const filters = [
      ...(sido ? [{ key: 'region', op: 'eq', value: sido }] : []),
      { key: 'weekend', op: 'eq', value: true }, // 알림은 이미 쓰는 조건(지역·주말)만 보낸다
    ];
    const label = `${place} 휴양림 주말 빈자리`;
    return {
      urlPath,
      title: `${h1} · 숲가자`,
      description: `${summary.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"')} ${asOf} 기준.`,
      freq: 'daily',
      pri: '0.6',
      body: `${crumb.html}
<h1>${esc(h1)}</h1>
<p class="meta-line">${lead} · ${UNOFFICIAL}</p>
${chips('주제', topicNav, urlPath)}
${areaNav.length > 1 ? chips('지역', areaNav, urlPath) : ''}
${band({ items: tiles })}${dist ? `\n<h2>${esc(place)} ${dist.name} 분포</h2>\n${histogram(dist.values, dist.name)}\n<p class="histnote">가로는 ${dist.name}(%), 세로는 휴양림 수입니다. 주황은 100%인 곳입니다.</p>` : ''}
<div class="sgrid${camp ? ' n2' : ''}">
<section data-sec="lodging">
<h2>${esc(place)} ${subject}</h2>
${mainHtml}
</section>
${camp ? `<section data-sec="camp">\n<h2>${esc(camp.heading)}</h2>\n${table(camp.items, columns, true).html}\n</section>\n` : ''}</div>
<p class="note"><a href="${vacancy}">${region ? esc(region.name) : '이번 주말 전국'} 휴양림 빈자리 보기</a></p>
${region ? '' : statsLink}
${weeklyHtml}
${statsNotice({ asOf, leftOut: weekendLeftOut(snapshot, region?.code), extra: `<section data-sec="summary">
<p>${summary}</p>${note ? `\n<p>${note}</p>` : ''}
<p>${REBUILD}</p>
</section>` })}
<div class="actions">
  <button type="button" class="btn alert" data-alert="${ctx.alertAttr({ label, filters })}">🔔 빈자리 알림 받기</button>
</div>`,
      jsonld: [crumb.jsonld, {
        '@context': 'https://schema.org', '@type': 'ItemList', name: h1,
        itemListElement: main.rows.slice(0, 10).map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: r.name, ...(ctx.hasPage(r.id) ? { url: `${ctx.site}/forest/${encodeURIComponent(r.id)}` } : {}) })),
      }],
    };
  };

  const root = { name: '순위', path: '/rank/' };
  // 맨 위 숫자 칸. 값은 순위 결과에서 센 것
  const tilesOf = (items, show) => {
    const values = items.map((r) => r.value);
    return [
      { label: '순위에 든 곳', value: `${num(items.length)}곳` },
      { label: '가운데 값', value: show(median(values)) },
      { label: '가장 높은 값', value: show(Math.max(...values)) },
      { label: '가장 낮은 값', value: show(Math.min(...values)) },
    ];
  };
  const topicPage = ({ topic, region, items }) => {
    const place = region ? region.name : '전국';
    const trail = [root, { name: topic.name, path: pathOf(topic.slug) }, ...(region ? [{ name: region.name, path: pathOf(topic.slug, region) }] : [])];
    const camps = region ? [] : rank(snapshot, { ...topic.opts, kind: '02' }).items;
    return rankPage({
      urlPath: pathOf(topic.slug, region), trail, heading: topic.heading, place, region, items,
      summary: summaryOf(topic, place, items), note: topic.note,
      columns: { head: topic.head || topic.name, value: topic.valueOf },
      tiles: tilesOf(items, topic.unit),
      dist: topic.slug === 'price' ? null : { name: topic.name, values: items.map((r) => r.value) },
      camp: camps.length >= MIN_CAMP ? { heading: topic.campHeading, items: camps } : null,
      topicNav: topicLinks(region), areaNav: regionLinks(topic),
    });
  };

  const pages = [...nations, ...regions].map(topicPage);

  if (rated.length) {
    const stars = rated.map((r) => r.value);
    const two = (v) => v.toFixed(2);
    pages.push(rankPage({
      urlPath: pathOf('rating'), trail: [root, { name: '네이버 별점', path: pathOf('rating') }],
      heading: '네이버 별점 순위', place: '전국', items: rated, subject: '휴양림',
      summary: `방문자 리뷰 ${MIN_REVIEWS}건 이상인 ${num(rated.length)}곳의 별점 가운데 값은 ${two(median(stars))}입니다. 가장 높은 곳은 ${edge(rated, Math.max(...stars), two)}이고, 가장 낮은 곳은 ${edge(rated, Math.min(...stars), two)}입니다.`,
      note: `네이버 지도 방문자 리뷰 기준 · ${esc(snapshot.naverAt)} 기준 · 방문자 리뷰 ${MIN_REVIEWS}건 이상인 ${num(rated.length)}곳 안에서 별점이 높은 순서입니다. 숙소·야영장을 나누지 않은 휴양림 전체의 값입니다.`,
      columns: { head: '별점', value: (r) => two(r.value), sampleHead: '방문자 리뷰 수' },
      topicNav: nationLinks, areaNav: [], tiles: tilesOf(rated, two),
    }));
  }

  // 목록 화면: 이번 주말 요약 → 지역 비교 → 남은 자리·분포 → 예약이 모두 찬 곳 → 요금·별점
  const all = sumOf(snapshot);
  const openRows = all.open ? [...all.open].sort((a, b) => b.open - a.open || a.name.localeCompare(b.name, 'ko')) : [];
  const weekendDates = snapshot.weekends.this.map((d) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`).join('·');
  const areas = ctx.regions.filter((g) => regions.some((x) => x.region === g)).map((g) => {
    const href = Object.fromEntries(regions.filter((x) => x.region === g).map((x) => [{ weekend: 'we', weekday: 'wd', price: 'price' }[x.topic.slug], pathOf(x.topic.slug, g)]));
    const sum = sumOf(snapshot, g.code);
    return { name: g.name, ...sum, seat: sum.seat && seats(snapshot, g.code), href };
  });
  const busiest = areas.filter((a) => a.we != null).sort((a, b) => b.we - a.we)[0];
  const has = (slug) => nations.some((x) => x.topic.slug === slug);
  const itemsOf = (slug) => nations.find((x) => x.topic.slug === slug)?.items || [];
  const forestLink = (r) => (ctx.hasPage(r.id) ? `<a href="/forest/${encodeURIComponent(r.id)}">${esc(r.name)}</a>` : `<a href="/?forest=${encodeURIComponent(r.id)}">${esc(r.name)}</a>`);
  const ranks = (rows, graph, show) => `<ol class="ranks">${rows.map((r) => `<li><span>${r.rank}</span>${forestLink(r)}${graph(r)}<b>${show(r)}</b></li>`).join('')}</ol>`;
  const allLink = (slug, label) => (has(slug) || slug === 'rating' ? `<a class="dmore" href="${pathOf(slug)}">${label}</a>` : '');
  const fullBlock = (slug, label) => {
    const items = itemsOf(slug);
    if (!items.length) return '';
    const full = items.filter((r) => r.value === 100);
    const next = (full.length >= 2 ? items.filter((r) => r.value < 100) : items).slice(0, 5);
    const first = full.length >= 2
      ? `<h2>${label} 예약이 모두 찬 곳 ${num(full.length)}곳</h2>\n${fullSet(full.slice(0, 8))}${full.length > 8 ? `\n<details class="more"><summary>나머지 ${num(full.length - 8)}곳 펼치기</summary>\n${fullSet(full.slice(8))}\n</details>` : ''}\n<h3>그다음 높은 곳</h3>`
      : `<h2>${label} 예약률이 높은 곳</h2>`;
    return `<section>\n${first}\n${ranks(next, (r) => bar(r.value), (r) => pct(r.value))}\n${allLink(slug, `${label} 예약률 전국 순위 전체 보기`)}\n</section>`;
  };
  const maxOpen = openRows[0]?.open || 1;
  const openHtml = openRows.length ? `<section>
<h2>이번 주말 객실이 많이 남은 곳</h2>
<p class="histnote">숙소만, 받는 칸 ${MIN_SAMPLE}개 이상인 곳입니다.</p>
${ranks(openRows.slice(0, 8).map((r, i) => ({ ...r, rank: i + 1 })), (r) => bar((r.open / maxOpen) * 100), (r) => `${num(r.open)}건`)}
<a class="dmore" href="/vacancy/all/this-weekend/">이번 주말 전국 빈자리 보기</a>
</section>` : '';
  const distHtml = all.counted ? `<section>
<h2>주말 예약률 분포</h2>
${histogram(all.weekend.map((r) => r.value))}
<p class="histnote">가로는 주말 예약률(%), 세로는 휴양림 수입니다. 주황은 100%인 곳입니다.</p>
</section>` : '';
  const priceRows = itemsOf('price').slice(0, 5);
  const priceHtml = priceRows.length ? `<section>
<h2>주말 1박 요금 낮은 순</h2>
<ol class="ranks prices">${priceRows.map((r) => `<li><span>${r.rank}</span>${forestLink(r)}<b>평균 ${won(r.value)}</b><span>최저 ${won(r.min)}</span></li>`).join('')}</ol>
${allLink('price', '요금 전국 순위 전체 보기')}
</section>` : '';
  const ratedHtml = rated.length ? `<section>
<h2>네이버 별점 순위</h2>
${ranks(rated.slice(0, 5), (r) => `<span class="dot" aria-hidden="true" title="4.0~5.0 눈금"><i style="left:${Math.max(0, Math.min(100, (r.value - 4) * 100))}%"></i></span>`, (r) => r.value.toFixed(2))}
<p class="histnote">점의 눈금은 4.0~5.0입니다.</p>
${allLink('rating', '별점 전국 순위 전체 보기')}
</section>` : '';
  const seat = all.open ? seats(snapshot) : null;
  const head = all.counted ? band({
    lead: seat ? { label: `이번 주말(${weekendDates}) 빈자리가 있는 휴양림`, value: `${num(seat.n)}곳`, sub: `숙소만 ${num(seat.lodging)}곳, 야영장까지 ${num(seat.n)}곳 · ${stampOf(snapshot)}` } : null,
    split: seat ? { on: seat.n, off: seat.of - seat.n, onLabel: '자리 있음', offLabel: '남은 자리 없음' } : null,
    items: [
      { label: '전국 주말 예약률', value: pct(all.we), sub: '숙소, 휴양림 가운데 값', href: has('weekend') ? pathOf('weekend') : null },
      { label: '전국 평일 예약률', value: pct(all.wd), sub: '숙소, 휴양림 가운데 값', href: has('weekday') ? pathOf('weekday') : null },
      { label: '주말 예약이 모두 찬 곳', value: `${num(all.full)}곳`, sub: '숙소 예약률 100%' },
      ...(busiest ? [{ label: '주말 예약률이 가장 높은 지역', value: esc(busiest.name), sub: `가운데 값 ${pct(busiest.we)}`, href: busiest.href.we }] : []),
    ],
  }) : '';

  const indexCrumb = crumbs([root]);
  pages.unshift({
    urlPath: '/rank/',
    title: '자연휴양림 순위: 예약률·주말 요금 · 숲가자',
    description: `전국과 지역별 자연휴양림의 주말·평일 예약률, 주말 1박 요금 순위입니다. ${asOf} 기준.`,
    freq: 'daily',
    pri: '0.6',
    body: `${indexCrumb.html}
<h1>자연휴양림 순위</h1>
<p class="meta-line">${lead} · ${UNOFFICIAL}</p>
${head}
${areas.length ? `<h2>지역별 주말·평일 예약률</h2>\n${regionChart(areas, { price: true })}` : ''}
<div class="dcols">
${openHtml}
${distHtml}
</div>
<div class="dcols">
${fullBlock('weekend', '주말')}
${fullBlock('weekday', '평일')}
</div>
<div class="dcols">
${priceHtml}
${ratedHtml}
</div>
${statsLink}
${weeklyHtml}
<details class="basisbox"><summary>자료 기준</summary>
<p>숲나들e 예약현황을 숲가자가 집계한 값입니다. ${REBUILD} 지역은 기준을 채운 휴양림이 ${MIN_REGION}곳 이상인 곳만 따로 보여 줍니다.</p>
<p>맨 위와 지역 표의 '이번 주말 자리'는 첫 화면과 같이 숙소·야영장에 예약가능 칸이 하나라도 있는 휴양림 수입니다(칸 수 기준 없음). 비교표의 '이번 주말 자리 있음'은 고른 시설(처음은 숙소)만 셉니다.
예약률 숫자는 받는 칸이 ${MIN_SAMPLE}개 이상인 숙소만 셉니다. 지역 값은 그 지역 휴양림 값의 가운데 값이고, 지역 요금은 객실 평균 요금의 가운데 값입니다.</p>${rated.length ? `\n<p>네이버 별점은 네이버 지도 방문자 리뷰 기준(${esc(snapshot.naverAt)}), 방문자 리뷰 ${MIN_REVIEWS}건 이상인 곳만입니다.</p>` : ''}
</details>`,
    jsonld: [indexCrumb.jsonld],
  });

  const hasWeekend = nations.some((x) => x.topic.slug === 'weekend');
  return {
    pages,
    vacancyHtml: (slug) => {
      const mine = regions.filter((x) => x.region.slug === slug);
      if (!mine.length) return '';
      return `<p class="note">${esc(mine[0].region.name)} 휴양림 순위: <span class="tags">${tagLinks(mine.map((x) => `<a href="${pathOf(x.topic.slug, x.region)}">${x.topic.name}</a>`))}</span></p>`;
    },
    insightsHtml: hasWeekend ? `<p class="note">주말만 따로 본 순위: <a href="${pathOf('weekend')}">전국 자연휴양림 주말 예약률 순위</a></p>` : '',
    guides: [{ name: '휴양림 순위', path: '/rank/', desc: '전국·지역별 주말·평일 예약률과 주말 1박 요금 순위(산식·기준 시각 표기)' }],
  };
}
