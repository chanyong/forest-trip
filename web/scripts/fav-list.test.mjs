// 이슈 #81: 내 휴양림 저장(추가·삭제·없는 id)과 첫 화면 빈자리 계산, 정적 휴양림 페이지의 담기 버튼
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { FAV_KEY, favVacancies, parseFavs, toggleId } from '../src/lib/fav-list.mjs';
import { FAV_JS, favButton } from './forest-actions.mjs';

const forests = [
  { id: '0101', name: '가', goods: [{ s: '.FAA' }, { s: '.F1A' }] },
  { id: '0102', name: '나', goods: [{ s: 'FFFF' }] },
];

test('담기와 빼기는 원래 목록을 바꾸지 않는다', () => {
  const a = toggleId(new Set(), '0101');
  assert.deepEqual([...a], ['0101']);
  assert.deepEqual([...toggleId(a, '0101')], []);
  assert.deepEqual([...a], ['0101']);
});

test('저장 값이 깨졌거나 다른 형식이면 빈 목록', () => {
  for (const raw of [null, '', '{', '{"a":1}', '5']) assert.deepEqual(parseFavs(raw), []);
  assert.deepEqual(parseFavs('["0101",3,null,"0101"]'), ['0101']);
});

test('담은 순서대로 빈자리를 세고, 자료에 없는 휴양림 id 는 건너뛴다', () => {
  assert.deepEqual(favVacancies(forests, new Set(['0102', '9999', '0101']), [2, 3]), [
    { id: '0102', name: '나', total: 0, weekend: 0, nearest: null },
    { id: '0101', name: '가', total: 3, weekend: 2, nearest: 2 },
  ]);
  assert.deepEqual(favVacancies(forests, new Set(['9999']), [2]), []);
  assert.deepEqual(favVacancies(forests, new Set(), [2]), []);
});

function runPage(store, { broken = false } = {}) {
  const on = {};
  const btn = { hidden: true, textContent: '', attrs: { 'data-fav': '0101' }, getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener: (_, fn) => { on.click = fn; } };
  const note = { hidden: true };
  vm.runInNewContext(FAV_JS.replace(/^<script>|<\/script>$/g, ''), {
    document: { querySelector: (s) => (s === '[data-fav]' ? btn : note) },
    window: { addEventListener() {} },
    localStorage: {
      getItem: (k) => { if (broken) throw new Error('blocked'); return store[k] ?? null; },
      setItem: (k, v) => { store[k] = v; },
    },
  });
  return { btn, note, click: () => on.click() };
}

test('정적 휴양림 페이지 버튼은 앱과 같은 저장 값을 더하고 뺀다', () => {
  const store = { [FAV_KEY]: '["0102"]' };
  const { btn, note, click } = runPage(store);
  assert.equal(btn.hidden, false);
  assert.equal(btn.attrs['aria-pressed'], 'false');
  click();
  assert.deepEqual(parseFavs(store[FAV_KEY]), ['0102', '0101']);
  assert.equal(btn.attrs['aria-pressed'], 'true');
  assert.equal(note.hidden, false);
  click();
  assert.deepEqual(parseFavs(store[FAV_KEY]), ['0102']);
  assert.equal(note.hidden, true);
});

test('저장할 수 없는 환경에서는 버튼을 숨긴 채 둔다', () => {
  assert.equal(runPage({}, { broken: true }).btn.hidden, true);
  assert.match(favButton('0101', (s) => s), /data-fav="0101"[^>]* hidden>/);
});
