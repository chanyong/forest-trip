import { fmtWon, kindName, type KindPrice } from '../lib/data';

const MATCHED_NOTE = '지금 조건과 날짜에 맞는 객실 가운데 가장 싼 주말 1박 요금(비수기 주말 기준)과 그 객실 정원';

// 휴양림의 주말 1박 평균 요금. 숙소·야영장이 다 있으면 둘 다 짧게 보여 준다.
// 객실 조건이 있으면(from) 평균 대신 조건에 맞는 객실의 최저 요금과 정원을 보여 준다.
export function Price({ prices }: { prices: KindPrice[] }) {
  if (!prices.length) return null;
  if (prices[0].from) {
    const items = prices.map((p) => ({
      ...p,
      text: `${prices.length > 1 || p.kind === '02' ? `${p.kind === '01' ? '숙소' : '야영'} ` : ''}${fmtWon(p.won)}부터${p.cap ? `(${p.cap}인${p.kind === '01' ? '실' : ''})` : ''}`,
    }));
    return (
      <span className="gprice" title={MATCHED_NOTE}>
        {items.map((p, i) => (
          <span className="gp" key={p.kind}>
            {i > 0 && <span className="gp-sep"> · </span>}
            {p.text}{p.big && <span className="big-room" title="정원이 요청 인원의 2배 이상인 객실"> 큰 객실</span>}
          </span>
        ))}
      </span>
    );
  }
  const full = prices.map((p) => `${kindName(p.kind)} ${fmtWon(p.won)}`).join(' · ');
  const text = prices.length === 1
    ? `${prices[0].kind === '01' ? '숙소' : '야영'} 주말 ${fmtWon(prices[0].won)}`
    : prices.map((p) => `${p.kind === '01' ? '숙소' : '야영'} ${fmtWon(p.won).replace('원', '')}`).join(' · ');
  return (
    <span className="gprice" title={`주말 1박 평균 요금(비수기 주말 기준) · ${full}`}>
      <span aria-hidden>{text}</span>
      <span className="sr-only">주말 1박 평균 요금 {full}</span>
    </span>
  );
}
