// 공통 '의견·질문' 칸(딸깍랭크 feedback.js, 열린 Shadow DOM)은 안쪽 최대 폭이 1120px 이라 본문과 끝이 어긋난다.
// 모양은 그대로 두고 폭과 좌우 여백만 이 사이트 값(src/lib/layout.css)으로 맞춘다(이슈 #96).
(function () {
  var CSS = '.wrap{max-width:var(--page-w,1280px);padding-left:var(--page-pad,20px);padding-right:var(--page-pad,20px)}.wrap.inset{padding-left:0;padding-right:0}';
  function fit() {
    var host = document.getElementById('site-feedback');
    if (!host || !host.shadowRoot) return false;
    var s = document.createElement('style');
    s.textContent = CSS;
    host.shadowRoot.appendChild(s);
    return true;
  }
  if (fit()) return;
  var mo = new MutationObserver(function () { if (fit()) mo.disconnect(); });
  mo.observe(document.documentElement, { childList: true, subtree: true });
})();
