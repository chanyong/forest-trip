// 여러 개 고르기 목록(Dropdown)을 초점 이동 때문에 닫아야 하는가(이슈 #98).
// 글자·빈 곳을 누르면 목록을 감싸는 <main tabindex="-1"> 이 초점을 받는데, 이것은 밖으로 나간 것이 아니다.
export const focusLeft = (box, next) => !box.contains(next) && !next.contains(box);
