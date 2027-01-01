// 이슈 #98: 여러 개 고르기에서 이름 글자를 누르면 목록이 닫히고 골라지지 않던 문제
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { focusLeft } from '../src/lib/dd-focus.mjs';

// DOM 의 contains 처럼 자기 자신과 자손을 참으로 본다
const node = (parent) => {
  const n = { parent, contains: (x) => !!x && (x === n || n.contains(x.parent)) };
  return n;
};
const main = node();
const box = node(main);
const inside = node(box);
const outside = node(main);

test('목록을 감싸는 조상이 초점을 받으면 닫지 않는다', () => {
  assert.equal(focusLeft(box, main), false);
  assert.equal(focusLeft(box, inside), false);
  assert.equal(focusLeft(box, box), false);
});

test('목록 밖의 다른 곳으로 초점이 가면 닫는다', () => {
  assert.equal(focusLeft(box, outside), true);
});

test('Dropdown 은 문서의 초점 이동을 이 판단으로 닫는다', () => {
  const src = readFileSync(new URL('../src/components/Dropdown.tsx', import.meta.url), 'utf8');
  assert.match(src, /focusLeft\(box\.current!, e\.target as Node\)/);
  assert.match(src, /document\.addEventListener\('focusin', leave\)/);
  assert.doesNotMatch(src, /focusout/);
});
