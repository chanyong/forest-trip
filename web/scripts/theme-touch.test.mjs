// 이슈 #54: 다크 전환 순간 탭 글자 대비, 터치 기기 FAQ 링크 높이
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

test('보기 탭은 hover 때만 색 전환 효과를 쓴다(테마 전환 때 옛 글자색이 남지 않게)', () => {
  for (const [, sel, body] of css.matchAll(/^\s*(\.tabs [^{\n]*)\{([^}]*)\}/gm)) {
    if (!sel.includes(':hover')) assert.doesNotMatch(body, /transition/, sel.trim());
  }
});

test('터치 기기에서 FAQ 링크 높이는 화면 너비와 무관하게 44px 이상', () => {
  const coarse = css.slice(css.indexOf('@media (pointer: coarse) {'));
  assert.match(coarse.slice(0, coarse.indexOf('\n}')), /\.faq-link[^{]*\{ min-height: 44px; \}/);
});
