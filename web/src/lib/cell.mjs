// 빠른 보기 객실 날짜 칸(이슈 #67): 상태 말, 패널 내용, 복사 문구, 범례, 방향키 이동.
// 상태 코드: A 예약가능 · 1~9 대기(다음 대기 순번) · F 완료 · C 휴무 · R 공사 · P 추첨·우선예약 · . 정보 없음

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const isWait = (c) => c >= '1' && c <= '9';

export const statusLabel = (c) =>
  c === 'A' ? '예약가능' : isWait(c) ? `대기${c}` : c === 'F' ? '완료' : c === 'C' ? '휴무' : c === 'R' ? '공사·점검' : c === 'P' ? '추첨·우선예약' : '-';
export const statusShort = (c) =>
  c === 'A' ? '예' : isWait(c) ? `대${c}` : c === 'F' ? '완' : c === 'C' ? '휴' : c === 'R' ? '공' : c === 'P' ? '추' : '';

// 화면에 읽히는 말('-' 대신 '정보 없음')
export const statusName = (c) => (statusLabel(c) === '-' ? '정보 없음' : statusLabel(c));

export const LEGEND = ['A', '1', 'F', 'C', 'R', 'P', '.'].map((c) => ({ code: c, short: statusShort(c) || '빈칸', label: statusName(c) }));

const md = (iso) => [+iso.slice(5, 7), +iso.slice(8, 10)];
const weekday = (iso) => WEEKDAY[new Date(`${iso}T00:00:00Z`).getUTCDay()];

/** 객실을 부르는 이름: 이름 뒤에 종류('달빛 산장'). 이름에 이미 있거나 종류가 묶음 이름('가족 · 단체')이면 이름만 */
export function roomName({ name, cls }) {
  const flat = (s) => s.replace(/\s/g, '');
  return !cls || cls.includes('·') || flat(name).includes(flat(cls)) ? name : `${name} ${cls}`;
}

export function copyLine(forestName, goodsName, iso) {
  const [m, d] = md(iso);
  return `${forestName} · ${goodsName} · ${m}.${d}(${weekday(iso)}) 1박`;
}

export function cellAria(goodsName, iso, code) {
  const [m, d] = md(iso);
  return `${goodsName} ${m}월 ${d}일 ${weekday(iso)}요일 ${statusName(code)}`;
}

/** 요금표 pr = [비수기 평일, 비수기 주말, 성수기 평일, 성수기 주말]. 성수기 기간은 알 수 없어 둘 다 보여 준다 */
export function priceLine(pr, weekend, fmt) {
  const day = weekend ? '주말' : '평일';
  const off = pr?.[weekend ? 1 : 0], peak = pr?.[weekend ? 3 : 2];
  return [off ? `비수기 ${day} ${fmt(off)}` : '', peak ? `성수기 ${fmt(peak)}` : ''].filter(Boolean).join(' · ') || '요금 정보 없음';
}

const INFO = {
  C: '휴무일이라 예약을 받지 않는 날짜입니다.',
  R: '공사·점검으로 예약을 받지 않는 날짜입니다.',
  P: '추첨·우선예약으로 따로 받는 날짜입니다. 일정은 숲나들e 공지를 확인하세요.',
  '.': '예약 상태 정보가 없는 날짜입니다. 아직 예약을 받는 기간이 아닐 수 있습니다.',
};

/** 누른 칸에 보여 줄 것: action 'reserve'(예약 안내) · 'alert'(빈자리 알림) · 'info'(설명만) */
export function cellPanel(code) {
  if (code === 'A') return { action: 'reserve', text: '숲나들e 에 로그인한 뒤 이 휴양림에서 날짜와 객실을 골라 예약하세요. 위 내용을 복사해 두면 찾기 쉽습니다.' };
  if (code === 'F') return { action: 'alert', text: '예약이 끝난 날짜입니다.' };
  if (isWait(code)) return { action: 'alert', text: `예약은 찼고 대기 신청을 받는 날짜입니다. 수집 시점 기준 다음 대기 순번은 ${code}번입니다.` };
  return { action: 'info', text: INFO[code] || INFO['.'] };
}

/** 칸을 가리키는 이름(data-cell) */
export const cellKey = ({ goods, i }) => `${goods}:${i}`;

/** 방향키·Home·End 로 옮길 칸. 그 밖의 키는 null */
export function moveCell({ r, c }, key, rows, cols) {
  const clamp = (v, n) => Math.max(0, Math.min(n - 1, v));
  switch (key) {
    case 'ArrowLeft': return { r, c: clamp(c - 1, cols) };
    case 'ArrowRight': return { r, c: clamp(c + 1, cols) };
    case 'ArrowUp': return { r: clamp(r - 1, rows), c };
    case 'ArrowDown': return { r: clamp(r + 1, rows), c };
    case 'Home': return { r, c: 0 };
    case 'End': return { r, c: cols - 1 };
    default: return null;
  }
}
