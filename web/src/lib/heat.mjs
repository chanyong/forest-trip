// 달력 칸 배경에 빈자리 색(--open)을 섞는 비율. 빈자리가 있는 휴양림이 많을수록 진하다.
// 상한 0.28: 더 진하면 가장 진한 칸의 토·일 날짜 글자 대비가 4.5:1 아래로 내려간다(이슈 #79, scripts/screen-copy.test.mjs)
export const heatAlpha = (forests, maxForests) => 0.06 + 0.22 * (forests / maxForests);
