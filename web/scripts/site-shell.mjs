// 첫 화면을 뺀 모든 페이지가 같이 쓰는 틀(이슈 #93): 글꼴, 색, 링크, 머리글, 바닥글.
// 만드는 페이지는 build-static.mjs 의 page() 가 쓰고, public/*.html 은 빌드 때 <!--SITE_HEAD--> 와 <!--SITE_HEADER--> 자리에 끼운다.
// 머리글 모양은 첫 화면(src/App.tsx 의 header·SiteMenu, src/index.css)을 따른다.
import fs from 'node:fs';
import { statsLinks } from '../src/lib/quick.mjs';

// 폭은 한 곳(src/lib/layout.css). 첫 화면은 같은 파일을 @import 한다
const LAYOUT_CSS = fs.readFileSync(new URL('../src/lib/layout.css', import.meta.url), 'utf8');

const FONT_CSS = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';
// index.html 과 같은 주소·같은 방식(화면 표시를 막지 않는다)
export const FONT_LINKS = `<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin />
<link rel="preload" as="style" href="${FONT_CSS}" onload="this.onload=null;this.rel='stylesheet'" />
<noscript><link rel="stylesheet" href="${FONT_CSS}" /></noscript>
<script src="/fit-feedback.js" defer></script>`;

const DARK = '--bg:#121614;--surface:#1a201c;--surface-2:#222a25;--line:#2f3933;--line-strong:#46534b;--ink:#e7ece8;--ink-2:#b4bfb8;--ink-3:#939f98;--brand:#7cc79c;--brand-soft:#1f3328;--open:#7cc79c;--new:#f2a65a;--new-soft:#3a2a1a;--rest:#ff8a7a';

export const SHELL_CSS = `
/* 웹 글꼴이 늦게 와도 줄이 덜 밀리게, Windows 기본 글꼴의 크기를 맞춘 대체 글꼴(이슈 #103) */
@font-face { font-family: 'Pretendard Fallback'; src: local('Malgun Gothic'); size-adjust: 88%; ascent-override: 108%; descent-override: 27%; line-gap-override: 0%; }
/* 의견 칸(feedback.js)이 늦게 끼어들어 바닥을 밀지 않게 자리를 잡아 둔다(이슈 #103) */
.fb-slot{height:121px}.fb-slot:has(+ #site-feedback){display:none}@media (max-width:640px){.fb-slot{height:176px}}
${LAYOUT_CSS}html{scrollbar-gutter:stable}
:root{--bg:#f6f5f0;--surface:#fff;--surface-2:#f0efe8;--line:#e2e0d6;--line-strong:#cfccbf;--ink:#1d2420;--ink-2:#4b5650;--ink-3:#646e68;--brand:#1f5f3f;--brand-soft:#e3efe6;--open:#1f7a4a;--new:#9a4508;--new-soft:#fdf0e3;--rest:#c0392b;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root:not([data-theme='light']){${DARK}}}
:root[data-theme='light']{color-scheme:light}
:root[data-theme='dark']{${DARK};color-scheme:dark}
*{box-sizing:border-box}
[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);line-height:1.65;font-family:'Pretendard Variable',Pretendard,'Pretendard Fallback', system-ui,-apple-system,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;word-break:keep-all;overflow-wrap:anywhere;-webkit-font-smoothing:antialiased}
::selection{background:var(--brand);color:var(--surface)}
a{color:var(--brand);text-decoration-line:underline;text-decoration-thickness:1px;text-underline-offset:.24em;text-decoration-color:color-mix(in srgb,currentColor 40%,transparent)}
a:hover{text-decoration-color:currentColor}
a:focus-visible,button:focus-visible,summary:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
main a[target="_blank"]:not([class])::after,footer a[target="_blank"]::after{content:"↗";content:"↗" / "";display:inline-block;margin-left:.15em;font-size:.8em}
.top{background:var(--surface);border-bottom:1px solid var(--line)}
.top .in{max-width:var(--page-w);margin:0 auto;padding:8px var(--page-pad);min-height:64px;display:flex;align-items:center;gap:12px}
.brand{display:inline-flex;align-items:center;gap:10px;min-height:44px;color:var(--ink);text-decoration:none}
.brand-mark{flex:none;width:32px;height:32px;border-radius:9px;background:#1f5f3f;display:grid;place-items:center}
.brand-mark svg{width:20px;height:20px}
.brand-name{white-space:nowrap;font-size:19px;font-weight:700;letter-spacing:-.02em;line-height:1.3}
.brand-name small{font-size:13px;font-weight:400;letter-spacing:0;color:var(--ink-3)}
.top .spacer{flex:1}
.menu-links,.menu-links[popover]{display:flex;align-items:center;gap:4px;position:static;inset:auto;width:auto;height:auto;margin:0;padding:0;border:0;background:none;color:inherit;overflow:visible}
.menu-links a{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;border-radius:8px;color:var(--ink);font-size:14px;font-weight:600;text-decoration:none;white-space:nowrap}
.menu-links a:hover{background:var(--surface-2)}
.menu-links a[aria-current]{background:var(--brand-soft);color:var(--brand)}
.menu-btn{display:none;border:0;background:none;color:var(--ink);font-family:inherit;min-height:44px;min-width:44px;padding:0 8px;border-radius:8px;font-size:14px;font-weight:600;white-space:nowrap;cursor:pointer}
.menu-btn:hover{background:var(--surface-2)}
.icon-btn{border:1px solid var(--line);background:var(--surface);color:var(--ink);border-radius:10px;width:44px;height:44px;display:grid;place-items:center;font:inherit;cursor:pointer;flex:none}
.find{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;padding:0 16px;border-radius:10px;background:#1f5f3f;color:#fff;font-size:14px;font-weight:700;white-space:nowrap;text-decoration:none}
.find:hover{background:#174a31}
.find svg{width:16px;height:16px;flex:none}
@media (max-width:960px){
.brand-name small{display:none}
.menu-btn{display:inline-flex;align-items:center;justify-content:center}
.menu-links[popover]{display:none;position:fixed;inset:58px max(12px,env(safe-area-inset-right)) auto auto;min-width:180px;flex-direction:column;align-items:stretch;padding:6px;border:1px solid var(--line);border-radius:12px;background:var(--surface);color:var(--ink);box-shadow:0 8px 28px rgba(0,0,0,.16)}
.menu-links[popover]:popover-open{display:flex}
.menu-links a{min-height:44px}
}
@media (max-width:640px){.find{padding:0}.find span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}.top .in{gap:6px}}
@media (max-width:640px){.menu{order:1}.icon-btn{order:2}}
footer{width:calc(100% - 2 * var(--page-pad));max-width:calc(var(--page-w) - 2 * var(--page-pad));margin:0 auto;padding:24px 0 96px;border-top:1px solid var(--line);font-size:.82rem;color:var(--ink-3)}
footer p{margin:0;color:inherit;font-size:inherit;max-width:80ch}
footer nav{display:flex;flex-wrap:wrap;gap:0 18px;margin:12px 0}
footer nav a{display:inline-flex;align-items:center;min-height:44px;min-width:24px;color:var(--ink-2);font-weight:600;text-decoration-color:transparent}
footer nav a:hover,footer nav a:focus-visible{color:var(--brand);text-decoration-color:currentColor}
`;

const LOGO = '<svg viewBox="0 0 32 32"><path d="M16 3l-8 11h4.5l-6 8H13v6h6v-6h6.5l-6-8H24z" fill="#e8f3ea" /></svg>';
const SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>';

/** 머리글. current: 지금 주소, stats: 통계 화면(순위·비교표)을 만드는지 */
export function siteHeader({ current = '', stats = true } = {}) {
  const links = [
    { href: '/reservation/', label: '예약 일정' },
    ...statsLinks({ enabled: stats }),
    { href: '/forest/', label: '휴양림 목록' },
    { href: '/faq.html', label: '도움말' },
  ];
  // '예약률 통계'는 탭 셋(/weekly/ · /rank/ · /stats/) 어디서나 지금 위치다
  const inStats = /^\/(weekly|rank|stats)\//.test(current);
  const mark = (href) => (current === href || `${current}/` === href ? ' aria-current="page"' : current.startsWith(href) || (href === '/rank/' && inStats) ? ' aria-current="true"' : '');
  return `<header class="top"><div class="in">
  <a class="brand" href="/"><span class="brand-mark" aria-hidden="true">${LOGO}</span><span class="brand-name">숲가자<small> · 전국 자연휴양림 예약 빈자리 찾기</small></span></a>
  <span class="spacer"></span>
  <div class="menu"><button type="button" class="menu-btn" popovertarget="site-menu">메뉴</button><nav id="site-menu" class="menu-links" popover aria-label="주요 메뉴">${links.map((l) => `<a href="${l.href}"${mark(l.href)}>${l.label}</a>`).join('')}</nav></div>
  <a class="find" href="/">${SEARCH}<span>빈자리 찾기</span></a>
  <button type="button" class="icon-btn" aria-label="라이트/다크 모드 전환" data-theme-toggle><span aria-hidden="true">◐</span></button>
</div></header>
<script>document.querySelector('[data-theme-toggle]').addEventListener('click',function(){var r=document.documentElement,dark=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;r.dataset.theme=dark?'light':'dark';try{localStorage.setItem('theme',r.dataset.theme)}catch(e){}});</script>`;
}

/** public/*.html 의 표시 자리에 글꼴·공통 모양·머리글을 끼운다(자리가 있는지는 시험이 본다) */
export function fillShell(html, { current, stats }) {
  return html
    .replace('<!--SITE_HEAD-->', () => `${FONT_LINKS}\n<style>${SHELL_CSS}</style>`)
    .replace('<!--SITE_HEADER-->', () => siteHeader({ current, stats }));
}

/** ' · ' 로 이어 쓰던 링크 나열을 누르기 쉬운 이름표로. 글자는 그대로 두고 가운뎃점만 화면에서 숨긴다 */
export const tagLinks = (links) => links.join('<span class="sep"> · </span>');
