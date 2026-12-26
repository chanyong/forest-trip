// 정적 휴양림 페이지의 '휴양림 홈페이지' 버튼. 예약 버튼이 같은 곳을 열면 내지 않는다(이슈 #79, 판단은 앱의 빠른 보기와 같은 homepageUrl)
import { homepageUrl } from '../src/lib/reserve.mjs';
import { FAV_KEY } from '../src/lib/fav-list.mjs';

export function homepageButton(url, esc) {
  const href = homepageUrl(url);
  return href ? `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">휴양림 홈페이지 ↗</a>` : '';
}

// '내 휴양림' 담기 버튼(이슈 #81). 앱과 같은 localStorage 키·형식(src/lib/fav-list.mjs)이고 서버로 보내지 않는다.
// 스크립트를 못 돌리거나 저장할 수 없으면 숨긴 채로 둔다
export function favButton(id, esc) {
  return `<button type="button" class="btn" data-fav="${esc(id)}" aria-pressed="false" hidden>☆ 내 휴양림에 담기</button>`;
}
export const FAV_NOTE = '<p class="fsub" data-fav-note hidden>첫 화면 맨 위에서 이 휴양림의 빈자리를 바로 볼 수 있어요(이 브라우저에만 저장). <a href="/">첫 화면 보기</a></p>';
export const FAV_JS = `<script>(function(){var b=document.querySelector('[data-fav]');if(!b)return;var n=document.querySelector('[data-fav-note]'),id=b.getAttribute('data-fav'),K='${FAV_KEY}';
function read(){var v;try{v=JSON.parse(localStorage.getItem(K)||'[]')}catch(e){if(!(e instanceof SyntaxError))throw e}return Array.isArray(v)?v.filter(function(x){return typeof x==='string'}):[]}
function draw(){var on=read().indexOf(id)>=0;b.setAttribute('aria-pressed',String(on));b.textContent=on?'★ 내 휴양림에서 빼기':'☆ 내 휴양림에 담기';n.hidden=!on;b.hidden=false}
b.addEventListener('click',function(){try{var v=read(),i=v.indexOf(id);if(i<0)v.push(id);else v.splice(i,1);localStorage.setItem(K,JSON.stringify(v));draw()}catch(e){}});
window.addEventListener('pageshow',function(e){if(e.persisted)draw()});
try{draw()}catch(e){}})()</script>`;
