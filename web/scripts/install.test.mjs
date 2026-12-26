// 이슈 #81: '홈 화면에 추가' 안내는 두 번째 방문부터, 모바일에서만, 닫으면 다시 안 뜬다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bannerKind, dismiss, isInApp, isIOS, recordVisit } from '../src/lib/install.mjs';

const storage = (m = new Map()) => ({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } });
const mobile = { standalone: false, mobile: true, hasPrompt: true };

test('첫 방문과 같은 탭의 새로고침은 띄우지 않고, 다음 방문에 띄운다', () => {
  const local = storage(), tab = storage();
  assert.equal(bannerKind(recordVisit(local, tab), mobile), null);
  assert.equal(bannerKind(recordVisit(local, tab), mobile), null);
  assert.equal(bannerKind(recordVisit(local, storage()), mobile), 'prompt');
});

test('닫은 뒤에는 새로고침해도, 다시 방문해도 뜨지 않는다', () => {
  const local = storage(), tab = storage();
  recordVisit(local, storage());
  recordVisit(local, tab);
  dismiss(local);
  assert.equal(bannerKind(recordVisit(local, tab), mobile), null);
  assert.equal(bannerKind(recordVisit(local, storage()), mobile), null);
});

test('PC·이미 설치한 화면·설치 창이 없는 안드로이드·앱 안 브라우저에는 띄우지 않고, iOS 는 글 안내', () => {
  const s = { visits: 2, dismissed: false };
  assert.equal(bannerKind(s, { ...mobile, mobile: false }), null);
  assert.equal(bannerKind(s, { ...mobile, standalone: true }), null);
  assert.equal(bannerKind(s, { ...mobile, hasPrompt: false }), null);
  assert.equal(bannerKind(s, { ...mobile, hasPrompt: false, ios: true }), 'ios');
  assert.equal(bannerKind(s, { ...mobile, hasPrompt: false, ios: true, inApp: true }), null);
  assert.ok(isIOS('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'));
  assert.ok(isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 5));
  assert.ok(!isIOS('Mozilla/5.0 (Macintosh; Intel Mac OS X)', 0));
  assert.ok(isInApp('... Mobile/15E148 KAKAOTALK 11.0'));
});

test('저장할 수 없거나 저장 값이 깨진 환경', () => {
  const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
  assert.equal(bannerKind(recordVisit(blocked, storage()), mobile), null);
  assert.doesNotThrow(() => dismiss(blocked));
  const local = storage(new Map([['a2hs', '{깨짐']]));
  assert.deepEqual(recordVisit(local, storage()), { visits: 1, dismissed: false });
});

test('카카오톡·네이버 앱 안에서는 설치 신호가 와도 안내하지 않는다', () => {
  for (const ua of ['... Mobile Safari/537.36 KAKAOTALK 11.0', '... Mobile Safari/537.36 NAVER(inapp; search; 1000; 12.0.0)']) {
    assert.equal(bannerKind({ visits: 2, dismissed: false }, { ...mobile, hasPrompt: true, inApp: isInApp(ua) }), null, ua);
  }
});
