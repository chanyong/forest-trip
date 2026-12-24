// 주간 스냅샷: 그 주의 첫 수집 결과를 data/weekly/YYYY-Www.json 에 한 번 남긴다. 지우지 않는다. (이슈 #62)
// 주는 KST 기준 ISO 주(월요일 시작). 리포트는 이 파일만으로 만든다(순위는 web/src/lib/rank.mjs).
//
// { week, monday, generatedAt, start(조회 시작일), days(조회 일수),
//   requests: [성공, 실패],     // 그 회차의 수집 요청 수(수집기가 넘길 때만)
//   naverAt,                    // 네이버 별점·리뷰 수를 모은 날짜(YYYY-MM-DD, 월 1회 수동 갱신이라 스냅샷보다 오래됐을 수 있다)
//   weekends: { this: [체크인 날짜], next: [체크인 날짜] },
//   changes: { total, since },   // 센 새 빈자리 건수와 가장 이른 시각. changes.json 이 2,000건에서 잘리므로 72시간보다 짧을 수 있다
//   forests: [{ id, name, type, sido, sidoName, sigungu,
//     fresh,                     // 최근 72시간에 새로 빈 자리 수
//     naver: [별점 | null, 방문자 리뷰 수, 블로그 리뷰 수] | null,   // 네이버 지도(플레이스). 별점 구역은 stats-pages.json 의 naverRating 으로 따로 끈다
//     kinds: { '01' 숙소 | '02' 야영장: {
//       we, wd,                  // forest.booking 그대로 [예약된 칸, 받는 칸] (조회 기간 전체)
//       open: [이번 주말, 다음 주말],  // 예약가능 객실·날짜 칸 수
//       price: [평균, 최저] | null     // 비수기 주말 1박 요금(원)
//     } } }] }
import fs from 'node:fs/promises';
import path from 'node:path';
import { weekendMask } from './stats.mjs';

const KINDS = ['01', '02'];
export const MAX_FAIL_RATIO = 0.05; // 요청 실패가 이보다 많은 회차는 그 주 값으로 굳히지 않는다
const DAY = 864e5;
const ymdMs = (ymd) => Date.UTC(+ymd.slice(0, 4), +ymd.slice(4, 6) - 1, +ymd.slice(6, 8));
const isoOf = (ms) => new Date(ms).toISOString().slice(0, 10);

/** 시각(ISO 문자열) → { week: 'YYYY-Www', monday: 'YYYY-MM-DD' } (KST) */
export function isoWeek(iso) {
  const day = Math.floor((Date.parse(iso) + 9 * 3600e3) / DAY) * DAY;
  const monday = day - ((new Date(day).getUTCDay() + 6) % 7) * DAY;
  const thursday = new Date(monday + 3 * DAY); // ISO 주의 해는 목요일이 속한 해
  const year = thursday.getUTCFullYear();
  const n = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1;
  return { week: `${year}-W${String(n).padStart(2, '0')}`, monday: isoOf(monday) };
}

// 이번 주말·다음 주말 체크인 칸 번호. 정적 페이지(build-static.mjs PERIODS)와 같은 규칙:
// 자료가 있는 첫 날짜 이후의 첫 토요일과 그 전날, 그리고 한 주 뒤. 주말 숙박 판단은 weekendMask.
function weekendIndexes(status) {
  let first = 0;
  outer: for (; first < status.days; first++) {
    for (const f of status.forests) for (const g of f.goods) if (g.s[first] && g.s[first] !== '.') break outer;
  }
  if (first === status.days) first = 0;
  const mask = weekendMask(status.start, status.days);
  const sat = first + ((6 - new Date(ymdMs(status.start) + first * DAY).getUTCDay() + 7) % 7);
  return [0, 7].map((w) => [sat + w - 1, sat + w].filter((i) => i >= first && i < status.days && mask[i]));
}

// 평균 규칙은 web/src/lib/data.ts 의 weekendPriceOf 와 같다(요금표가 있는 객실만, 100원 단위 반올림)
function priceOf(goods) {
  const xs = goods.filter((g) => g.pr?.[1]).map((g) => g.pr[1]);
  return xs.length ? [Math.round(xs.reduce((a, b) => a + b, 0) / xs.length / 100) * 100, Math.min(...xs)] : null;
}

/** @param {object} status status.json 꼴  @param {object[]} changes changes.json 의 items */
export function buildWeekly(status, changes, req) {
  const [thisWe, nextWe] = weekendIndexes(status);
  const dateOf = (i) => isoOf(ymdMs(status.start) + i * DAY);
  const fresh = new Map();
  for (const c of changes) fresh.set(c.forest, (fresh.get(c.forest) || 0) + 1);

  const forests = status.forests.map((f) => {
    const kinds = {};
    for (const k of KINDS) {
      const goods = f.goods.filter((g) => g.kind === k);
      if (!goods.length) continue;
      const open = (idx) => goods.reduce((n, g) => n + idx.filter((i) => g.s[i] === 'A').length, 0);
      const b = f.booking?.[k];
      kinds[k] = { we: b?.we ?? [0, 0], wd: b?.wd ?? [0, 0], open: [open(thisWe), open(nextWe)], price: priceOf(goods) };
    }
    const { id, name, type, sido, sidoName, sigungu } = f;
    const naver = f.naver ? [f.naver.s ?? null, f.naver.v, f.naver.b] : null;
    return { id, name, type, sido, sidoName, sigungu, fresh: fresh.get(id) || 0, naver, kinds };
  });

  return {
    ...isoWeek(status.generatedAt),
    generatedAt: status.generatedAt,
    start: dateOf(0),
    days: status.days,
    ...(req?.ok != null ? { requests: [req.ok, req.fail] } : {}),
    ...(req?.naverAt ? { naverAt: req.naverAt } : {}),
    weekends: { this: thisWe.map(dateOf), next: nextWe.map(dateOf) },
    changes: { total: changes.length, since: changes.reduce((m, c) => (!m || c.at < m ? c.at : m), null) },
    forests,
  };
}

/** 이번 주 파일이 없을 때만 쓴다. 만들었으면 주 키, 이미 있으면 null. */
export async function writeWeekly(dir, status, changes, req) {
  const snapshot = buildWeekly(status, changes, req);
  await fs.mkdir(dir, { recursive: true });
  try {
    await fs.writeFile(path.join(dir, `${snapshot.week}.json`), JSON.stringify(snapshot), { flag: 'wx' });
  } catch (e) {
    if (e.code === 'EEXIST') return null;
    throw e;
  }
  return snapshot.week;
}

/** 수집기용: 실패해도 던지지 않는다(수집은 계속). 요청 실패가 많은 회차는 건너뛰고 다음 수집에 맡긴다. */
export async function recordWeekly(dir, status, changes, req) {
  try {
    if (req?.ok != null && req.fail / (req.ok + req.fail) > MAX_FAIL_RATIO) {
      console.error(`주간 스냅샷 건너뜀: 요청 실패 ${req.fail}/${req.ok + req.fail}`);
      return null;
    }
    return await writeWeekly(dir, status, changes, req);
  } catch (e) {
    console.error('주간 스냅샷 실패(수집은 계속)', e.message);
    return null;
  }
}
