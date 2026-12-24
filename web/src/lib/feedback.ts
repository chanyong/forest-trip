// 공통 '의견·질문' 블록(ddalkkakrank.kr/feedback.js, #site-feedback 의 Shadow DOM)을 사용자가 버튼을 누른 것처럼 연다.
// 블록은 페이지 흐름 안에 있어 상세 팝업에 가려지므로, 부르는 쪽이 팝업을 닫은 뒤 연다. 보내는 내용·방식은 그 스크립트 그대로다.
const root = () => document.getElementById('site-feedback')?.shadowRoot ?? null;

export const hasFeedback = () => !!root();

export function openFeedback() {
  const r = root();
  if (!r) return;
  r.querySelector<HTMLButtonElement>('.open-btn')?.click(); // 이미 열려 있으면 버튼이 없다
  document.getElementById('site-feedback')?.scrollIntoView({ block: 'center' });
  r.querySelector('textarea')?.focus({ preventScroll: true });
}
