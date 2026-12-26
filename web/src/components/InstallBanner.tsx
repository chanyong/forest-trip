import { useSyncExternalStore } from 'react';
import { bannerKind, dismiss, eligible, isInApp, isIOS, recordVisit, type InstallState } from '../lib/install.mjs';

interface PromptEvent extends Event { prompt: () => Promise<unknown> }

// 저장소 접근 자체가 막힌 환경에서는 안내를 띄우지 않는다
let state: InstallState = { visits: 0, dismissed: true };
try { state = recordVisit(localStorage, sessionStorage); } catch { /* 저장 불가 환경 */ }

const env = () => ({
  standalone: matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
  mobile: matchMedia('(pointer: coarse)').matches,
  ios: isIOS(navigator.userAgent, navigator.maxTouchPoints),
  inApp: isInApp(navigator.userAgent),
});

const close = () => {
  state = { ...state, dismissed: true };
  try { dismiss(localStorage); } catch { /* 저장 불가 환경 */ }
};

// 브라우저의 설치 가능 신호는 화면이 그려지기 전에 올 수 있어 모듈을 읽을 때부터 받아 둔다.
// 안내를 띄울 차례가 아니면 건드리지 않아 브라우저 기본 동작이 그대로다
let prompt: PromptEvent | null = null;
let version = 0;
const listeners = new Set<() => void>();
const changed = () => { version++; listeners.forEach((fn) => fn()); };
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
addEventListener('beforeinstallprompt', (e) => {
  if (!eligible(state, env())) return;
  e.preventDefault();
  prompt = e as PromptEvent;
  changed();
});
addEventListener('appinstalled', () => { close(); changed(); });

// 내용 위를 가리지 않는 한 줄 안내. 닫거나 설치 창을 연 뒤에는 다시 뜨지 않는다
export function InstallBanner() {
  useSyncExternalStore(subscribe, () => version);
  const kind = bannerKind(state, { ...env(), hasPrompt: !!prompt });
  if (!kind) return null;
  const dismissNow = () => { close(); changed(); };
  return (
    <div className="install" role="region" aria-label="홈 화면에 추가 안내">
      <p>
        <b>홈 화면에 추가</b>해 두면 빈자리를 바로 확인할 수 있어요.
        {kind === 'ios' && <span> 브라우저의 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>를 누르세요.</span>}
      </p>
      {kind === 'prompt' && (
        <button type="button" className="btn primary" onClick={() => { const p = prompt; dismissNow(); p?.prompt().catch(() => {}); }}>추가</button>
      )}
      <button type="button" className="icon-btn" aria-label="안내 닫기" onClick={dismissNow}><span aria-hidden>✕</span></button>
    </div>
  );
}
