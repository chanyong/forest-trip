// 이슈 #67: 객실 날짜 칸의 패널 내용, 복사 문구, 범례, 방향키 이동
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellAria, cellPanel, copyLine, LEGEND, moveCell, priceLine, roomName, statusLabel, statusShort } from '../src/lib/cell.mjs';

test('복사 문구는 휴양림 · 객실 · 날짜(요일) 1박', () => {
  assert.equal(copyLine('양평설매재자연휴양림', '달빛 산장', '2026-12-25'), '양평설매재자연휴양림 · 달빛 산장 · 12.25(금) 1박');
  assert.equal(copyLine('유명산자연휴양림', '101호', '2027-01-03'), '유명산자연휴양림 · 101호 · 1.3(일) 1박');
});

test('칸의 읽어 주는 이름은 객실 · 날짜 · 요일 · 상태', () => {
  assert.equal(cellAria('달빛 산장', '2026-12-25', 'A'), '달빛 산장 12월 25일 금요일 예약가능');
  assert.equal(cellAria('달빛 산장', '2027-01-02', '.'), '달빛 산장 1월 2일 토요일 정보 없음');
});

test('상태별로 예약·알림·설명 중 하나를 보여 준다', () => {
  assert.equal(cellPanel('A').action, 'reserve');
  for (const c of ['F', '1', '9']) assert.equal(cellPanel(c).action, 'alert', c);
  for (const c of ['C', 'R', 'P', '.']) assert.equal(cellPanel(c).action, 'info', c);
  assert.match(cellPanel('3').text, /대기 순번은 3번/);
  for (const c of ['A', 'F', '1', 'C', 'R', 'P', '.']) assert.ok(cellPanel(c).text, c);
});

test('범례의 글자와 말은 칸·statusLabel 과 같다', () => {
  assert.deepEqual(LEGEND.map((x) => `${x.short}=${x.label}`), [
    '예=예약가능', '대1=대기1', '완=완료', '휴=휴무', '공=공사·점검', '추=추첨·우선예약', '빈칸=정보 없음',
  ]);
  for (const c of ['A', '1', 'F', 'C', 'R', 'P']) {
    assert.ok(LEGEND.some((x) => x.short === statusShort(c) && x.label === statusLabel(c)), c);
  }
});

test('1박 요금은 주말·평일에 맞는 비수기 요금과 성수기 요금', () => {
  const fmt = (n) => `${n}원`;
  const pr = [50000, 70000, 80000, 90000];
  assert.equal(priceLine(pr, true, fmt), '비수기 주말 70000원 · 성수기 90000원');
  assert.equal(priceLine(pr, false, fmt), '비수기 평일 50000원 · 성수기 80000원');
  assert.equal(priceLine([0, 0, 0, 90000], true, fmt), '성수기 90000원');
  assert.equal(priceLine(undefined, true, fmt), '요금 정보 없음');
});

test('방향키·Home·End 는 표 안에서만 움직이고 다른 키는 무시한다', () => {
  const at = (r, c, key) => moveCell({ r, c }, key, 3, 5);
  assert.deepEqual(at(1, 2, 'ArrowRight'), { r: 1, c: 3 });
  assert.deepEqual(at(1, 2, 'ArrowLeft'), { r: 1, c: 1 });
  assert.deepEqual(at(1, 2, 'ArrowUp'), { r: 0, c: 2 });
  assert.deepEqual(at(1, 2, 'ArrowDown'), { r: 2, c: 2 });
  assert.deepEqual(at(0, 0, 'ArrowUp'), { r: 0, c: 0 });
  assert.deepEqual(at(2, 4, 'ArrowRight'), { r: 2, c: 4 });
  assert.deepEqual(at(1, 2, 'Home'), { r: 1, c: 0 });
  assert.deepEqual(at(1, 2, 'End'), { r: 1, c: 4 });
  assert.equal(at(1, 2, 'Tab'), null);
  assert.equal(at(1, 2, 'Enter'), null);
});

test('객실 이름에 종류를 붙여 "달빛 산장"처럼 부르고, 이미 들어 있으면 다시 붙이지 않는다', () => {
  assert.equal(roomName({ name: '달빛', cls: '산장' }), '달빛 산장');
  assert.equal(roomName({ name: '야영데크(101)', cls: '야영데크' }), '야영데크(101)');
  assert.equal(roomName({ name: '숲속의집 27호', cls: '숲속의 집' }), '숲속의집 27호');
  assert.equal(roomName({ name: 'K-1(2인용) 침대룸', cls: '가족 · 친구 · 연인' }), 'K-1(2인용) 침대룸'); // 묶음 이름은 붙이지 않는다
  assert.equal(roomName({ name: '101호', cls: '' }), '101호');
});
