import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import {
  alternatives, compute, defaultFilters, firstDataIdx, filtersFromURL, filtersToURL, fmtDate, freshIndex, isoOf, SIDOS,
  type Change, type Filters, type Kind, type Forest, type Meta, type Status, type View,
} from './lib/data';
import { alertFromFilters, narrowOptions, openAlerts } from './lib/alerts';
import { useFavs } from './lib/favs';
import { FavStrip } from './components/FavStrip';
import { InstallBanner } from './components/InstallBanner';
import { FilterBar } from './components/FilterBar';
import { Summary, WeekendHead } from './components/Summary';
import { StayAd } from './components/StayAd';
import { SortSelect, TableView } from './components/TableView';
import { CalendarView } from './components/CalendarView';
import { GridView } from './components/GridView';
import { loadNewer } from './lib/live.mjs';
import { anyConditionOn, changesFilters, condTitle, quickChips, statsLinks, weekendRange } from './lib/quick.mjs';
import statsPages from './lib/stats-pages.json';
import { trimPast } from './lib/past.mjs';
import { searchStep, trackAlertClick, trackSearch } from './lib/track.mjs';

// 지도 라이브러리(maplibre)는 필요할 때만 불러온다
const MapView = lazy(() => import('./components/MapView').then((m) => ({ default: m.MapView })));
const ForestDrawer = lazy(() => import('./components/ForestDrawer').then((m) => ({ default: m.ForestDrawer })));

// 빠른 조건이 '조건 더보기'와 같은 줄에 들어가는 폭(CSS 의 1440px 과 같은 기준)
const WIDE = '(min-width: 1440px)';
const subscribeWide = (fn: () => void) => {
  const m = matchMedia(WIDE);
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
};

// index.html에서 미리 시작한 요청을 처음 한 번만 쓰고, 다시 시도할 때는 새로 요청한다
const takeStatusReq = (): Promise<Response> => {
  const w = window as unknown as { __statusReq?: Promise<Response> };
  const req = w.__statusReq;
  w.__statusReq = undefined;
  return req ? req.catch(() => fetch('/data/status.json')) : fetch('/data/status.json');
};

// 네트워크가 멈춰도 로딩 화면에 갇히지 않도록 일정 시간이 지나면 실패로 처리한다
const LOAD_TIMEOUT_MS = 30000;
const STATS_LINKS = statsLinks(statsPages);
const withTimeout = <T,>(p: Promise<T>) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('응답 시간 초과')), LOAD_TIMEOUT_MS))]);

// 수집은 하루 여러 번이나 데이터 전용 배포는 12시간 구간당 한 번(vercel-ignore.mjs, 이슈 #46). 14시간 넘게 묵으면 수집이 밀린 것으로 보고 알린다
const STALE_MIN = 840;
const ago = (min: number) => (min < 1 ? '방금 전' : min < 60 ? `${min}분 전` : min < 1440 ? `${Math.floor(min / 60)}시간 전` : `${Math.floor(min / 1440)}일 전`);

// 탭 아이콘 (24px 선 아이콘, 색은 CSS의 탭 색을 따른다)
const ICONS: Record<View, ReactNode> = {
  table: <><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1.2" /><circle cx="4.5" cy="12" r="1.2" /><circle cx="4.5" cy="18" r="1.2" /></>,
  map: <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14.5h2M14 14.5h2" /></>,
  grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
};

const VIEWS: { id: View; label: string }[] = [
  { id: 'table', label: '목록' },
  { id: 'map', label: '지도' },
  { id: 'calendar', label: '달력' },
  { id: 'grid', label: '월간 그리드' },
];

// 조건을 바꾼 뒤 결과 수 문구와 첫 줄이 보이게 옮긴다. 빠른 칩부터 보여 주고(이어서 고를 수 있게),
// 그래도 결과 수 문구가 화면 위쪽 절반에 안 들어오면 탭 줄부터 보여 준다
function showResults(quick: HTMLElement | null, tabs: HTMLElement | null, count: HTMLElement | null) {
  if (!quick || !tabs) return;
  const sticky = document.querySelector<HTMLElement>('.filters');
  const pinned = !!sticky && getComputedStyle(sticky).position === 'sticky';
  const covered = pinned ? sticky.offsetHeight : 0; // PC 는 필터 막대가 위에 붙는다
  const line = count ?? tabs; // 결과 수는 탭 줄 안에 있다
  const fromQuick = line.getBoundingClientRect().bottom - quick.getBoundingClientRect().top;
  // 넓은 화면의 빠른 칩은 위에 붙는 막대 안에 있어 늘 보이므로 탭 줄부터 보여 준다
  const inBar = pinned && sticky.contains(quick);
  const top = (!inBar && covered + fromQuick <= innerHeight / 2 ? quick : tabs).getBoundingClientRect().top - covered;
  scrollTo({ top: scrollY + top - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// 머리글 링크. 넓은 화면은 한 줄로, 좁은 화면은 '메뉴' 하나로(CSS 960px 기준)
function SiteMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    const events = ['mousedown', 'touchstart', 'focusin'] as const; // focusin: 키보드로 밖에 나가면 닫는다
    events.forEach((t) => document.addEventListener(t, outside));
    document.addEventListener('keydown', esc);
    return () => {
      events.forEach((t) => document.removeEventListener(t, outside));
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <button type="button" ref={btn} className="menu-btn" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen((o) => !o)}>메뉴</button>
      <nav id="site-menu" className={`menu-links${open ? ' open' : ''}`} aria-label="주요 메뉴">
        <a href="/reservation/" title="예약 오픈·추첨 일정">예약 일정</a>
        {STATS_LINKS.map((l) => <a key={l.href} href={l.href}>{l.label}</a>)}
        <a href="/forest/">휴양림 목록</a>
        <a className="faq-link" href="/faq.html" title="자주 묻는 질문">도움말</a>
      </nav>
    </div>
  );
}

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [changes, setChanges] = useState<Change[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<Filters | null>(null);
  const [base, setBase] = useState<Filters | null>(null);
  const [forestId, setForestId] = useState<string | null>(() => new URLSearchParams(location.search).get('forest'));
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [theme, setTheme] = useState<string>(() => {
    try { return localStorage.getItem('theme') || ''; } catch { return ''; }
  });

  const load = useCallback(() => {
    setError('');
    Promise.all([
      withTimeout(takeStatusReq().then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })),
      fetch('/data/changes.json').then((r) => (r.ok ? r.json() : { items: [] })).catch(() => ({ items: [] })),
      fetch('/data/meta.json').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([raw, c, m]: [Status, { items: Change[] }, Meta | null]) => {
      const s = trimPast(raw);
      setStatus(s);
      setChanges(c.items || []);
      setMeta(m);
      const b = defaultFilters(isoOf(s.start), s.days, firstDataIdx(s));
      setBase(b);
      setFilters((f) => f ?? filtersFromURL(b));
      // 배포본은 최대 12시간 늦을 수 있어, 먼저 보여 준 뒤 새 수집본이 있으면 바꿔 끼운다(이슈 #58)
      loadNewer(s.generatedAt).then((n) => {
        if (!n) return;
        const ns = trimPast(n.status);
        const nb = defaultFilters(isoOf(ns.start), ns.days, firstDataIdx(ns));
        setStatus(ns);
        setChanges(n.changes);
        setMeta(n.meta);
        setBase(nb);
        // 사용자가 바꾸지 않은 기간만 새 기본값을 따른다
        setFilters((f) => f && { ...f, from: f.from === b.from ? nb.from : f.from, to: f.to === b.to ? nb.to : f.to });
      });
    }).catch((e) => setError(`데이터를 불러오지 못했습니다 (${e.message})`));
  }, []);
  useEffect(load, [load]);

  // '몇 분 전' 표시를 1분마다 갱신
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    try { theme ? localStorage.setItem('theme', theme) : localStorage.removeItem('theme'); } catch { /* 저장 불가 환경 */ }
  }, [theme]);

  useEffect(() => { if (filters && base) filtersToURL(filters, base); }, [filters, base]);

  const opener = useRef<HTMLElement | null>(null);
  const pushed = useRef(false);
  const urlWithForest = (id: string | null) => {
    const p = new URLSearchParams(location.search);
    if (id) p.set('forest', id); else p.delete('forest');
    const qs = p.toString();
    return `${location.pathname}${qs ? '?' + qs : ''}`;
  };
  const [toRooms, setToRooms] = useState<Kind>(); // '객실 N개 더 보기'로 열면 객실 표 자리부터(이슈 #103)
  const openForest = useCallback((id: string, rooms?: Kind) => {
    setToRooms(rooms);
    opener.current = document.activeElement as HTMLElement | null;
    setForestId(id);
    history.pushState({ forest: id }, '', urlWithForest(id));
    pushed.current = true;
  }, []);
  useEffect(() => {
    const onPop = () => {
      const id = new URLSearchParams(location.search).get('forest');
      setForestId(id);
      // 연 곳으로 초점을 한 번만 돌려준다(다음 뒤로 가기는 조건 복귀라 화면을 옮기지 않는다)
      if (!id) { pushed.current = false; const el = opener.current; opener.current = null; requestAnimationFrame(() => el?.focus?.()); }
    };
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, []);

  // 뒤로·앞으로 가면 주소의 조건을 다시 읽는다(대안 칩은 방문 기록을 하나 남긴다)
  useEffect(() => {
    if (!base) return;
    const onPop = () => setFilters(filtersFromURL(base));
    addEventListener('popstate', onPop);
    return () => removeEventListener('popstate', onPop);
  }, [base]);

  const { favs, toggle: toggleFav } = useFavs();
  const fresh = useMemo(() => (status ? freshIndex(status, changes) : null), [status, changes]);
  const results = useMemo(
    () => (status && filters ? compute(status, filters, origin, { favs, fresh: fresh?.fresh, latestAt: fresh?.latestAt }) : []),
    [status, filters, origin, favs, fresh],
  );

  // GA4 search: 검색어 입력이 1.5초 멈추면 한 번 보낸다(주소로 들어온 처음 검색어는 사용자가 실행한 검색이 아니라 뺀다)
  const q = filters?.q ?? '';
  const ready = !!filters;
  const skipQ = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!ready) return;
    const step = searchStep(skipQ.current, q);
    skipQ.current = step.skip;
    if (!step.send) return;
    const t = setTimeout(() => trackSearch(q, results.length), 1500);
    return () => clearTimeout(t);
  }, [ready, q, results.length]);

  // 빈자리 이메일 알림: 지금 조건으로 공통 알림 창을 연다. 알림 모듈이 아직 없으면 안내만 보여 준다
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(t);
  }, [notice]);
  const [narrow, setNarrow] = useState(false); // 범위가 넓을 때 좁힌 조건을 고르는 창
  // 주소의 끝 날짜가 시작보다 앞서면 기간 끝까지 보여 주므로 그렇게 알린다(이슈 #103)
  const [reversed] = useState(() => { const p = new URLSearchParams(location.search); const a = p.get('from'); const b = p.get('to'); return !!a && !!b && b < a; });
  // 좁히기 창: 열면 창 안으로 초점, Esc 로 닫고 누른 곳으로 돌아간다(이슈 #103)
  const narrowBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!narrow) return;
    const from = document.activeElement as HTMLElement | null;
    narrowBox.current?.querySelector('button')?.focus();
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { setNarrow(false); from?.focus(); } };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [narrow]);
  const askAlert = useCallback((place: string, fo?: Forest | null, patch?: Partial<Filters>) => {
    if (!status || !filters) return;
    trackAlertClick(place);
    const req = alertFromFilters(status, patch ? { ...filters, ...patch } : filters, favs, fo);
    if ('error' in req) { if (req.broad) setNarrow(true); else { setNarrow(false); setNotice(req.error); } return; }
    setNarrow(false);
    openAlerts(req).then((ok) => { if (!ok) setNotice('빈자리 이메일 알림은 곧 제공됩니다. 준비되면 이 버튼으로 바로 신청할 수 있어요.'); });
  }, [status, filters, favs]);

  const set = (patch: Partial<Filters>) => setFilters((f) => (f ? { ...f, ...patch } : f));

  const locate = () => {
    navigator.geolocation?.getCurrentPosition(
      (p) => { setOrigin({ lat: p.coords.latitude, lng: p.coords.longitude }); set({ sort: 'dist' }); },
      () => alert('위치 정보를 가져오지 못했습니다.'),
      { timeout: 8000 },
    );
  };

  const toggleTheme = () => {
    const dark = theme ? theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(dark ? 'light' : 'dark');
  };

  const closeDrawer = useCallback(() => {
    if (pushed.current) { history.back(); return; } // popstate에서 닫힘
    setForestId(null);
    history.replaceState(null, '', urlWithForest(null));
    requestAnimationFrame(() => opener.current?.focus?.());
  }, []);
  const forest = status && forestId ? status.forests.find((f) => f.id === forestId) : null;
  const withHits = results.filter((r) => r.total > 0);
  // 결과가 적으면 조건 하나를 바꿨을 때의 휴양림 수를 알려 준다(이슈 #69)
  const alts = useMemo(
    () => (status && filters && base ? alternatives(status, filters, base, { favs }) : []),
    [status, filters, base, favs],
  );
  // 요약 칸·빠른 칩·대안 칩: 뒤로 가기로 되돌릴 수 있게 바꾸고 결과가 시작하는 곳을 보여 준다(이슈 #68)
  const quickRef = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [jump, setJump] = useState(0);
  const wide = useSyncExternalStore(subscribeWide, () => matchMedia(WIDE).matches);
  const applyQuick = (patch: Partial<Filters>) => {
    if (filters && changesFilters(filters, patch)) {
      history.pushState(null, '', location.href); // 지금 주소를 남기고, 바뀐 조건은 새 항목에 덮어쓴다
      set(patch);
    }
    setJump((n) => n + 1);
  };
  useEffect(() => { if (jump) showResults(quickRef.current, tabsRef.current, countRef.current); }, [jump]);
  const altChips = alts.map((a) => (
    <button key={a.key} className="chip" title={a.hint} onClick={() => applyQuick(a.patch)}>{a.label}</button>
  ));
  // 별을 누르면 맨 위 '내 휴양림 빈자리'의 높이가 바뀐다. 아래를 보고 있었다면 누른 자리가 밀리지 않게 한다
  const keepAt = useRef<number | null>(null);
  const toggleInPlace = (id: string) => {
    keepAt.current = scrollY > 0 ? tabsRef.current?.getBoundingClientRect().top ?? null : null;
    toggleFav(id);
  };
  useLayoutEffect(() => {
    if (keepAt.current == null || !tabsRef.current) return;
    const moved = tabsRef.current.getBoundingClientRect().top - keepAt.current;
    keepAt.current = null;
    if (moved) scrollBy({ top: moved, behavior: 'instant' });
  }, [favs]);
  const fewRows = alts.length > 0 && withHits.length > 0; // 빈 화면은 칩을 안내 상자 안에 둔다

  // 알림 창(공통 모듈)에 없는 안내라 알림 단추 곁에 둔다
  const alertNote = <p className="alert-note">알림은 예약을 보장하지 않아요. 도착했을 때는 마감됐을 수 있어요.</p>;

  const onTabKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!filters) return;
    const i = VIEWS.findIndex((v) => v.id === filters.view);
    const n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: VIEWS.length - 1 }[e.key];
    if (n == null) return;
    e.preventDefault();
    const next = VIEWS[(n + VIEWS.length) % VIEWS.length].id;
    set({ view: next });
    requestAnimationFrame(() => document.getElementById(`tab-${next}`)?.focus());
  };

  return (
    <>
      <a className="skip" href="#main">본문 바로가기</a>
      <header className="top">
        <div className="wrap">
          <a className="brand" href="/">
            <span className="brand-mark" aria-hidden>
              <svg viewBox="0 0 32 32"><path d="M16 3l-8 11h4.5l-6 8H13v6h6v-6h6.5l-6-8H24z" fill="#e8f3ea" /></svg>
            </span>
            <span>
              <h1 className="brand-name">숲가자<small className="hide-sm"> · 전국 자연휴양림 예약 빈자리 찾기</small></h1>
            </span>
          </a>
          <span className="spacer" />
          {status && (() => {
            const age = Math.max(0, Math.round((now - Date.parse(status.generatedAt)) / 60000));
            const stale = age > STALE_MIN;
            return (
              <span className={`stamp${stale ? ' stale' : ''}`}
                title={`숲나들e 예약현황을 하루 여러 번 모읍니다. 그 사이 예약이 바뀌었을 수 있으니 예약 전에 숲나들e에서 다시 확인하세요.${stale ? ' 최근 수집이 지연되고 있습니다.' : ''}`}>
                <span aria-hidden>{stale ? '⚠' : '🕒'}</span> 수집<span className="stamp-date"> {new Date(status.generatedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} ·</span>
                <span className="stamp-ago"> {ago(age)}</span>
              </span>
            );
          })()}
          <SiteMenu />
          <a className="find" href="/" aria-current="page">
            <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
            <span>빈자리 찾기</span>
          </a>
          <button className="icon-btn" onClick={toggleTheme} aria-label="라이트/다크 모드 전환"><span aria-hidden>◐</span></button>
        </div>
      </header>

      <main className="wrap" id="main" tabIndex={-1}>
        {error && (
          <div className="loading" role="alert">
            <p>{error}</p>
            <p className="fsub">네트워크 상태를 확인한 뒤 다시 시도해 주세요.</p>
            <button className="btn primary" onClick={load}>다시 시도</button>
          </div>
        )}
        {!status && !error && (
          <div className="skeleton" aria-busy="true" aria-label="전국 휴양림 데이터를 불러오는 중">
            <div className="sk sk-hero" />
            <div className="sk sk-filters" />
            <div className="sk sk-quick" />
            <div className="sk sk-recent" />
            <div className="sk sk-tabs" />
            <div className="sk sk-panel" />
            <p className="fsub" style={{ textAlign: 'center' }}>전국 휴양림 데이터를 불러오는 중…</p>
          </div>
        )}
        {status && filters && base && (
          <>
            {forestId && !forest && (
              <p className="hint" role="status">찾는 휴양림이 없어요. 아래 목록에서 다시 골라 주세요.</p>
            )}
            <FavStrip status={status} favs={favs} weekend={weekendRange(base.from, base.to, 0)} onOpen={openForest} />
            <InstallBanner />
            <WeekendHead status={status} weekend={weekendRange(base.from, base.to, 0)} count={withHits.length}
              beyond={filters.from > base.to ? `예약 자료는 ${fmtDate(base.from, false)}~${fmtDate(base.to, false)} 체크인까지 있어요` : ''}
              cond={condTitle(filters, base, SIDOS.filter((s) => filters.sidos.includes(s.code)).map((s) => s.name))} />
            {reversed && filters.to === base.to && <p className="fsub" role="status">주소의 끝 날짜가 시작 날짜보다 앞이라 수집 기간 끝까지 보여 드려요.</p>}
            {(() => {
              const quick = (
                <div className="quick" ref={quickRef}>
                  <div className="quick-chips" role="group" aria-label="빠른 조건">
                    {quickChips(filters, base).map((c) => (
                      <button key={c.key} type="button" className="chip" aria-pressed={c.pressed} onClick={() => applyQuick(c.patch)}>{c.label}</button>
                    ))}
                    <button type="button" className="chip" aria-pressed={!!origin} onClick={locate}><span aria-hidden>📍</span> 내 위치</button>
                  </div>
                  {/* 휴대폰은 결과가 카드와 탭 아래라, 조건을 걸면 바로 가는 단추를 둔다 */}
                  {anyConditionOn(filters, base) && (
                    <button type="button" className="chip jump" onClick={() => tabsRef.current?.scrollIntoView({ block: 'start' })}>{withHits.length}곳 보기 ↓</button>
                  )}
                </div>
              );
              return (
                <>
                  <FilterBar
                    favCount={favs.size}
                    filters={filters}
                    base={base}
                    set={set}
                    reset={() => setFilters({ ...base, view: filters.view })}
                    quick={wide ? quick : null}
                  />
                  {!wide && quick}
                </>
              );
            })()}
            <Summary status={status} changes={changes} meta={meta} onOpen={openForest}
              weekend={weekendRange(base.from, base.to, 0)} />
            <div className="tabbar" ref={tabsRef}>
              <div className="tabs" role="tablist" aria-label="보기 방식" onKeyDown={onTabKey}>
                {VIEWS.map((v) => (
                  <button key={v.id} role="tab" id={`tab-${v.id}`} className={`v-${v.id}`} aria-selected={filters.view === v.id} aria-controls="view-panel"
                    tabIndex={filters.view === v.id ? 0 : -1} onClick={() => set({ view: v.id })}>
                    <span className="tab-ico" aria-hidden>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{ICONS[v.id]}</svg>
                    </span>
                    {v.label}
                  </button>
                ))}
              </div>
              <div className="tabtools">
                {/* PC 의 초기화는 여기에 둔다. 찾는 칸 줄에 나타나면 빠른 조건이 밀린다(휴대폰은 찾는 칸 줄, CSS) */}
                {anyConditionOn(filters, base) && (
                  <button type="button" className="chip ghost reset" onClick={() => { setFilters({ ...base, view: filters.view }); document.querySelector<HTMLElement>('.more-btn')?.focus({ preventScroll: true }); }}>
                    <span aria-hidden>⟳</span> 초기화
                  </button>
                )}
                <span className="count" ref={countRef} aria-live="polite" aria-atomic="true">
                  <span className="sr-only">조건에 맞는 휴양림 </span><b>{withHits.length}</b>곳
                </span>
                {filters.view === 'table' && withHits.length > 0 && (
                  <SortSelect sort={filters.sort} hasDist={withHits.some((r) => r.dist != null)} set={set} />
                )}
                {!fewRows && (
                  <div className="alertbox">
                    {alertNote}
                    <button className="alert-btn" onClick={() => askAlert('bar')}><span aria-hidden>🔔</span> 빈자리 알림 받기</button>
                  </div>
                )}
              </div>
            </div>
            {fewRows && (
              <div className="alts" role="group" aria-label="조건을 바꿔 보기">
                <span className="alts-k">조건을 하나만 바꾸면</span>
                {altChips}
                <button className="alert-btn" onClick={() => askAlert('bar')}><span aria-hidden>🔔</span> 이 조건 알림 받기</button>
                {alertNote}
              </div>
            )}
            {filters.mine && favs.size === 0 && (
              <p className="hint">아직 내 휴양림이 없습니다. 목록이나 상세 화면의 ☆를 눌러 자주 보는 휴양림을 추가하세요(이 브라우저에만 저장).</p>
            )}
            <div role="tabpanel" id="view-panel" aria-labelledby={`tab-${filters.view}`}>
            {withHits.length === 0 ? (
              <div className="panel empty">
                <p><b>조건에 맞는 빈자리가 없습니다.</b></p>
                <p className="fsub">{filters.from > base.to ? `예약 자료는 ${fmtDate(base.from, false)}~${fmtDate(base.to, false)} 체크인까지 있어요. 그 안에서 날짜를 골라 주세요.` : filters.from > filters.to ? '체크인 끝 날짜가 시작 날짜보다 앞서 있어요. 날짜를 바꿔 주세요.' : "기간을 넓히거나, 지역이나 다른 조건을 줄이거나, '대기 포함'을 켜 보세요."}</p>
                {alts.length > 0 && (
                  <div className="alts center" role="group" aria-label="조건을 바꿔 보기">
                    <span className="alts-k">조건을 하나만 바꾸면</span>
                    {altChips}
                  </div>
                )}
                <div className="empty-actions">
                  <button className="btn" onClick={() => askAlert('empty')}><span aria-hidden>🔔</span> 빈자리 나면 알림 받기</button>
                  {!filters.wait && <button className="btn" onClick={() => set({ wait: true })}>대기 포함하기</button>}
                  <button className="btn primary" onClick={() => setFilters({ ...base, view: filters.view })}>조건 초기화</button>
                </div>
                <StayAd />
              </div>
            ) : <>
            {filters.view === 'table' && <TableView results={results} status={status} filters={filters} set={set} onOpen={openForest} favs={favs} toggleFav={toggleInPlace} fresh={fresh} onAlert={(fo) => askAlert('row', fo)} />}
            {filters.view === 'map' && (
              <Suspense fallback={<div className="panel loading">지도를 불러오는 중…</div>}>
                <MapView results={results} status={status} filters={filters} origin={origin} onOpen={openForest} locate={locate} />
              </Suspense>
            )}
            {filters.view === 'calendar' && <CalendarView results={results} status={status} filters={filters} onOpen={openForest} />}
            {filters.view === 'grid' && <GridView results={results} status={status} filters={filters} onOpen={openForest} />}
            </>}
            </div>
          </>
        )}
        {status && <p className="basis">출처 숲나들e 월별 예약현황 · 기준 1박 체크인 날짜, 하루 여러 번 갱신</p>}
        <footer>
          <p>
            숲가자는 <a href="https://www.foresttrip.go.kr" target="_blank" rel="noreferrer" data-ga-item="site">숲나들e(foresttrip.go.kr)</a>에 공개된 월별 예약현황을 주기적으로 모아 보여 주는 <b>비공식 참고용</b> 서비스입니다.
            국립자연휴양림관리소 및 각 지자체와 제휴하지 않았습니다.
          </p>
          <p>
            실제 예약 가능 여부는 수집 시점 이후 바뀌었을 수 있습니다. 예약·결제·취소는 반드시{' '}
            <a href="https://www.foresttrip.go.kr" target="_blank" rel="noreferrer" data-ga-item="site">숲나들e</a>에서 진행하세요.
            공휴일은 주말 판단에만 쓰이며 연 1회 갱신합니다.
          </p>
          <p>
            <b>개인정보 처리 안내</b> · 회원가입·로그인이 없습니다. 테마·내 휴양림(즐겨찾기)·홈 화면 안내를 닫았는지는 이 브라우저에만 저장되고, '내 위치'는 브라우저 안에서 거리 계산에만 씁니다.
            방문 통계(Google Analytics 쿠키)와 빈자리 알림 신청 때 받는 이메일 등 자세한 내용은 <a href="/privacy">개인정보처리방침</a>을 보세요.
          </p>
          <p>
            <b>문의·수집 중단 요청</b> · 화면 아래 '의견·질문' 버튼으로 알려 주세요.
          </p>
          <p className="biz">
            <b>사업자 정보</b> · 대표: 홍지혜(넥스트웨이브) · 사업자등록번호: 311-11-67514
          </p>
          <nav className="links" aria-label="사이트 링크">
            <a href="/">빈자리 찾기</a>
            <a href="/forest/">휴양림 전체 목록</a>
            <a href="/vacancy/all/this-weekend/">이번 주말 빈자리</a>
            <a href="/reservation/">예약 오픈·추첨 일정</a>
            <a href="/about">소개</a>
            <a href="/faq.html">자주 묻는 질문</a>
            <a href="/privacy">개인정보처리방침</a>
            <a href="/terms">이용약관</a>
            <a href="/network">운영자의 다른 서비스</a>
          </nav>
        </footer>
      </main>

      {forest && status && filters && (
        <Suspense fallback={null}>
          <ForestDrawer forest={forest} status={status} filters={filters} onClose={closeDrawer} toRooms={toRooms}
            fav={favs.has(forest.id)} toggleFav={() => toggleFav(forest.id)} onAlert={() => askAlert('drawer', forest)} />
        </Suspense>
      )}
      {narrow && (
        <div className="narrow-back" onClick={() => setNarrow(false)}>
          <div className="narrow" ref={narrowBox} role="dialog" aria-modal="true" aria-label="알림 범위 좁히기" onClick={(e) => e.stopPropagation()}>
            <b>전국·긴 기간은 알림이 너무 많아져요</b>
            <p>아래 중 하나를 고르면 바로 알림 신청 창이 열려요.</p>
            <div className="narrow-opts">
              {narrowOptions(filters!).map((o) => (
                <button key={o.label} className="btn" onClick={() => askAlert('narrow', null, o.patch)}>{o.label}</button>
              ))}
            </div>
            <button className="btn" onClick={() => setNarrow(false)}>닫기</button>
          </div>
        </div>
      )}
      {notice && <div className="toast" role="status" onClick={() => setNotice('')}>{notice}</div>}
    </>
  );
}
