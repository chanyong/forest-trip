// 페이지 전체의 가로 넘침(px). page.evaluate 로 브라우저에서 돌린다.
// 휴대폰 흉내에서는 넘친 만큼 innerWidth 도 늘어나므로 clientWidth 와 견준다(이슈 #79)
export const pageHScroll = (doc = document) => doc.documentElement.scrollWidth - doc.documentElement.clientWidth;
