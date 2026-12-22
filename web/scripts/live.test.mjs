// 이슈 #58: 배포본보다 새 수집본 반영. 가짜 응답으로 시험한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadNewer } from '../src/lib/live.mjs';

const OLD = '2026-12-21T13:00:00.000Z', NEW = '2026-12-22T03:00:00.000Z';
function fake(files) {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    const name = url.replace('/live/', '').replace('.json', '');
    return name in files ? new Response(JSON.stringify(files[name])) : new Response('', { status: 404 });
  };
  return { calls, fetchFn };
}
const newFiles = { meta: { generatedAt: NEW }, status: { generatedAt: NEW, forests: [] }, changes: { items: [1] } };

test('새 수집본이 있으면 status·changes 를 함께 준다', async () => {
  const r = await loadNewer(OLD, fake(newFiles).fetchFn);
  assert.equal(r.status.generatedAt, NEW);
  assert.deepEqual(r.changes, [1]);
});

test('같은 수집본이면 meta 한 번만 받고 끝', async () => {
  const f = fake(newFiles);
  assert.equal(await loadNewer(NEW, f.fetchFn), null);
  assert.deepEqual(f.calls, ['/live/meta.json']);
});

test('404·아직 옛 status·깨진 응답이면 배포본 유지', async () => {
  assert.equal(await loadNewer(OLD, fake({}).fetchFn), null);
  assert.equal(await loadNewer(OLD, fake({ ...newFiles, status: { generatedAt: OLD, forests: [] } }).fetchFn), null);
  assert.equal(await loadNewer(OLD, async () => new Response('<html>')), null);
});

test('vercel.json 이 /live/ 를 저장소의 세 파일로만 잇는다', () => {
  const v = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'));
  const r = v.rewrites.find((x) => x.source.startsWith('/live/'));
  assert.equal(r.source, '/live/:file(status|changes|meta).json');
  assert.match(r.destination, /^https:\/\/raw\.githubusercontent\.com\/.+\/main\/web\/public\/data\/:file\.json$/);
});
