// '홈 화면에 추가' 안내를 보여 줄지 판단한다(이슈 #81). 두 번째 방문부터, 모바일에서만, 닫으면 다시 안 뜬다.
// 저장은 이 브라우저의 localStorage(방문 수·닫음)뿐이고, 저장할 수 없으면 닫은 것을 기억할 수 없으므로 아예 띄우지 않는다
export const A2HS_KEY = 'a2hs';
const SEEN_KEY = 'a2hsSeen'; // sessionStorage: 같은 탭의 새로고침은 한 번의 방문
const OFF = { visits: 0, dismissed: true };

const read = (local) => {
  let v = null;
  try { v = JSON.parse(local.getItem(A2HS_KEY) || 'null'); } catch (e) { if (!(e instanceof SyntaxError)) throw e; }
  return { visits: Number(v?.visits) || 0, dismissed: v?.dismissed === true };
};

export function recordVisit(local, session) {
  try {
    const s = read(local);
    if (!session.getItem(SEEN_KEY)) {
      s.visits += 1;
      local.setItem(A2HS_KEY, JSON.stringify(s));
      session.setItem(SEEN_KEY, '1');
    }
    return s;
  } catch { return OFF; }
}

export function dismiss(local) {
  try { local.setItem(A2HS_KEY, JSON.stringify({ ...read(local), dismissed: true })); } catch { /* 저장 불가 환경 */ }
}

export const eligible = (s, { standalone, mobile }) => !s.dismissed && s.visits >= 2 && mobile && !standalone;

export const isIOS = (ua, touchPoints = 0) => /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
// 앱 안 브라우저(카카오톡·네이버 등)는 '홈 화면에 추가'가 없어 안내하지 않는다
export const isInApp = (ua) => /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps/i.test(ua);

// 'prompt': 브라우저 설치 창을 여는 버튼, 'ios': 공유 메뉴 글 안내, null: 아무것도 안 띄움
export function bannerKind(state, env) {
  if (!eligible(state, env)) return null;
  if (env.hasPrompt) return 'prompt';
  return env.ios && !env.inApp ? 'ios' : null;
}
