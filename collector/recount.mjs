#!/usr/bin/env node
// 이슈 #86 다시 계산: 2026-10-28부터 WEEKEND_DRLTS(주말 추첨)·NOTOPEN(아직 열리지 않음) 칸이 '완료(F)'로 저장됐다.
// 저장된 status.json 에는 원래 상태값이 없어, git 이력으로 칸을 확실히 가려낼 수 있는 것만 다시 계산한다.
//   - 가려낼 수 있음: 국립 휴양림 전체에 그 날짜 빈자리·대기가 한 칸도 없는 날의 '완료' 칸(국립 주말·명절 추첨)
//   - 가려낼 수 없음: 공립·사립의 추첨 칸과 NOTOPEN 칸. 그 회차의 건수(meta.json)만 남긴다
// 원래 기록(data/history, data/weekly)은 고치지 않는다. 결과:
//   data/recount/history.json          날짜별(KST 그날 마지막 회차) 다시 계산한 값(달라진 휴양림만)
//   web/src/lib/miscounted-weeks.json  주간 스냅샷 가운데 틀린 칸이 섞인 주(화면 안내에 쓴다)
// 사용: node collector/recount.mjs  (저장소 전체 이력이 필요하다)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bookingStats, weekendMask } from './stats.mjs';
import { summarizeForest, kstDate } from './history.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BAD_CODES = ['WEEKEND_DRLTS', 'NOTOPEN'];

/** 국립 추첨 날짜의 '완료' 칸을 추첨(P)으로 바꾼 사본과 바꾼 칸 수. 예약률(booking)도 다시 계산한다 */
export function fixLottery(status) {
  const national = status.forests.filter((f) => f.type === '국립').flatMap((f) => f.goods);
  const days = [];
  for (let i = 0; i < status.days; i++) {
    const cells = national.map((g) => g.s[i]);
    if (cells.includes('F') && !cells.some((c) => c === 'A' || (c >= '1' && c <= '9'))) days.push(i);
  }
  const mask = weekendMask(status.start, status.days);
  let changed = 0;
  const forests = status.forests.map((f) => {
    if (f.type !== '국립' || !days.length) return f;
    const goods = f.goods.map((g) => {
      const s = [...g.s];
      for (const i of days) if (s[i] === 'F') { s[i] = 'P'; changed++; }
      return { ...g, s: s.join('') };
    });
    return { ...f, goods, booking: bookingStats(goods, mask) };
  });
  return { status: { ...status, forests }, changed };
}

const git = (...args) => execFileSync('git', args, { cwd: ROOT, maxBuffer: 1 << 28 }).toString();
const show = (sha, file) => JSON.parse(git('show', `${sha}:${file}`));
const badOf = (meta) => Object.fromEntries(BAD_CODES.flatMap((k) => (meta.unknownCodes?.[k] ? [[k, meta.unknownCodes[k]]] : [])));

function main() {
  const commits = git('log', '--reverse', '--format=%H', '--', 'web/public/data/meta.json').trim().split('\n');
  const byDay = new Map(); // KST 날짜 → 그날 마지막 회차
  const byTime = new Map(); // generatedAt → meta
  for (const sha of commits) {
    const meta = show(sha, 'web/public/data/meta.json');
    byDay.set(kstDate(meta.generatedAt), { sha, meta });
    byTime.set(meta.generatedAt, { sha, meta });
  }

  const days = {};
  for (const [date, { sha, meta }] of byDay) {
    const unknown = badOf(meta);
    if (!Object.keys(unknown).length) continue;
    const before = show(sha, 'web/public/data/status.json');
    const { status, changed } = fixLottery(before);
    const f = {};
    status.forests.forEach((x, i) => {
      const next = summarizeForest(x);
      if (JSON.stringify(next) !== JSON.stringify(summarizeForest(before.forests[i]))) f[x.id] = next;
    });
    days[date] = { sha: sha.slice(0, 7), at: meta.generatedAt, unknown, fixed: changed, f };
  }
  fs.mkdirSync(path.join(ROOT, 'data/recount'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'data/recount/history.json'), `${JSON.stringify(days)}\n`);

  const weeks = {};
  const dir = path.join(ROOT, 'data/weekly');
  for (const n of fs.readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) {
    const snap = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
    const hit = byTime.get(snap.generatedAt);
    if (!hit) { console.warn(`${snap.week}: 같은 시각의 수집 커밋이 없어 확인하지 못함`); continue; }
    const unknown = badOf(hit.meta);
    if (Object.keys(unknown).length) weeks[snap.week] = { at: snap.generatedAt, notOpen: unknown.NOTOPEN || 0, lottery: unknown.WEEKEND_DRLTS || 0 };
  }
  fs.writeFileSync(path.join(ROOT, 'web/src/lib/miscounted-weeks.json'), `${JSON.stringify(weeks, null, 1)}\n`);

  const list = Object.entries(days);
  console.log(`틀린 칸이 있는 날 ${list.length} (${list[0]?.[0]}~${list.at(-1)?.[0]}) · 국립 추첨 칸을 다시 계산한 날 ${list.filter(([, d]) => d.fixed).length} · 주간 ${Object.keys(weeks).join(', ')}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main();
