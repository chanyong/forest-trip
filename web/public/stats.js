// 통계 조회 화면(/stats/)의 정렬·거르기·숙소/야영장 바꾸기(이슈 #65). 표 전체는 빌드 때 HTML 에 있고 여기서는 순서와 보임만 바꾼다.
// 순수 함수는 export 해 node --test(scripts/stats-table.test.mjs)가 같은 코드를 검사한다. 행(row)은 tr 의 data-* 를 그대로 담은 객체다.

export const TYPES = { national: '국립', public: '공립', private: '사립' };
const KINDS = { lodging: '01', camp: '02' };
const BY_KIND = ['weekday', 'weekend', 'change', 'price', 'open']; // 숙소·야영장 값이 따로 있는 열
const TEXT = { name: (r) => r.name, region: (r) => r.area, type: (r) => TYPES[r.type] };

export const DEFAULT_STATE = { sort: 'weekend', dir: 'desc', region: '', type: '', kind: 'lodging', q: '', only: '' };

// 자주 쓰는 고르기 단추. only 는 줄 거르기(open 이번 주말 자리 있음, down 지난주보다 예약률이 내린 곳)로 둘을 함께 켤 수 있고
// 'open,down' 꼴로 담는다. 순서를 바꾸는 단추(cheap, star)는 하나만 켜지며 거르기는 그대로 둔다
const ONLY = { open: (r, k) => Number(r[`open-${k}`]) > 0, down: (r, k) => Number(r[`change-${k}`]) < 0 };
const SORT_PRESETS = { cheap: { sort: 'price', dir: 'asc' }, star: { sort: 'rating', dir: 'desc' } };
const onlyList = (only) => Object.keys(ONLY).filter((n) => (only ?? '').split(',').includes(n)); // 늘 같은 순서

export const isPreset = (state, name) => (name in ONLY
  ? onlyList(state.only).includes(name)
  : state.sort === SORT_PRESETS[name].sort && state.dir === SORT_PRESETS[name].dir);

/** 단추를 누르면 그 고르기를 켜고, 켜져 있으면 끈다(다른 종류의 고르기는 그대로) */
export function applyPreset(state, name) {
  const on = isPreset(state, name);
  if (name in ONLY) {
    const list = onlyList(state.only);
    return { ...state, only: onlyList((on ? list.filter((n) => n !== name) : [...list, name]).join()).join() };
  }
  return { ...state, ...(on ? { sort: DEFAULT_STATE.sort, dir: DEFAULT_STATE.dir } : SORT_PRESETS[name]) };
}

const defaultDir = (sort) => (TEXT[sort] || sort === 'price' ? 'asc' : 'desc');

export const nextSort = (state, sort) => ({ ...state, sort, dir: state.sort !== sort ? defaultDir(sort) : state.dir === 'asc' ? 'desc' : 'asc' });

/** 주소 쿼리 → 상태. sorts 는 표에 있는 열, regions 는 지역 slug. 모르는 값은 기본값 */
export function parseQuery(search, { sorts, regions }) {
  const p = new URLSearchParams(search);
  const state = { ...DEFAULT_STATE };
  if (sorts.includes(p.get('sort'))) {
    state.sort = p.get('sort');
    state.dir = ['asc', 'desc'].includes(p.get('dir')) ? p.get('dir') : defaultDir(state.sort);
  }
  if (regions.includes(p.get('region'))) state.region = p.get('region');
  if (Object.hasOwn(TYPES, p.get('type') ?? '')) state.type = p.get('type');
  if (p.get('kind') === 'camp') state.kind = 'camp';
  state.q = p.get('q') ?? '';
  state.only = onlyList(p.get('only')).join();
  return state;
}

export function toQuery(state) {
  const p = new URLSearchParams();
  if (state.sort !== DEFAULT_STATE.sort || state.dir !== DEFAULT_STATE.dir) { p.set('sort', state.sort); p.set('dir', state.dir); }
  for (const key of ['region', 'type']) if (state[key]) p.set(key, state[key]);
  if (state.kind !== DEFAULT_STATE.kind) p.set('kind', state.kind);
  if (state.q) p.set('q', state.q);
  if (state.only) p.set('only', state.only);
  return p.size ? `?${p}` : '';
}

function valueOf(row, sort, kind) {
  if (TEXT[sort]) return TEXT[sort](row);
  const v = row[BY_KIND.includes(sort) ? `${sort}-${KINDS[kind]}` : sort];
  return v == null ? null : Number(v);
}

/** 값이 없는 행(표본 부족·없음)은 방향과 관계없이 뒤, 동률은 이름순 */
export function sortRows(rows, { sort, dir, kind }) {
  const sign = dir === 'asc' ? 1 : -1;
  return rows.map((row) => [valueOf(row, sort, kind), row])
    .sort(([a, x], [b, y]) => {
      const byName = x.name.localeCompare(y.name, 'ko');
      if (a == null || b == null) return (a == null) - (b == null) || byName;
      const diff = typeof a === 'string' ? a.localeCompare(b, 'ko') : a - b;
      return sign * diff || byName;
    })
    .map(([, row]) => row);
}

const squash = (s) => s.replace(/\s+/g, '').toLowerCase();
export const matches = (row, { region, type, q, only, kind }) =>
  onlyList(only).every((n) => ONLY[n](row, KINDS[kind])) && (!region || row.region === region) && (!type || row.type === type) && squash(row.name).includes(squash(q));

function init(root) {
  const ctl = root.querySelector('.stats-ctl');
  const body = root.querySelector('tbody');
  const heads = [...root.querySelectorAll('thead th[data-col]')];
  const count = root.querySelector('.stats-count');
  const empty = root.querySelector('.stats-empty');
  const presets = [...root.querySelectorAll('[data-preset]')];
  const fields = Object.fromEntries(['region', 'type', 'kind', 'q'].map((n) => [n, ctl.querySelector(`[name="${n}"]`)]));
  const rows = [...body.rows].map((tr) => Object.assign(Object.fromEntries([...tr.attributes].map((a) => [a.name.slice(5), a.value])), { tr }));

  let state = parseQuery(location.search, {
    sorts: heads.map((th) => th.dataset.col),
    regions: [...fields.region.options].map((o) => o.value).filter(Boolean),
  });
  let order = 'weekend desc lodging'; // HTML 에 적힌 순서

  function render() {
    const key = `${state.sort} ${state.dir} ${state.kind}`;
    if (key !== order) { order = key; body.append(...sortRows(rows, state).map((r) => r.tr)); }
    let shown = 0;
    for (const r of rows) { r.tr.hidden = !matches(r, state); if (!r.tr.hidden) shown++; }
    root.dataset.kind = state.kind;
    for (const th of heads) {
      if (th.dataset.col === state.sort) th.setAttribute('aria-sort', state.dir === 'asc' ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
    }
    for (const b of presets) b.setAttribute('aria-pressed', String(isPreset(state, b.dataset.preset)));
    count.textContent = `${rows.length}곳 중 ${shown}곳`;
    empty.hidden = shown > 0;
  }

  function update(next) {
    state = next;
    render();
    history.replaceState(history.state, '', location.pathname + toQuery(state) + location.hash);
  }

  for (const th of heads) {
    const button = document.createElement('button');
    button.type = 'button';
    button.append(...th.childNodes);
    button.addEventListener('click', () => update(nextSort(state, th.dataset.col)));
    th.append(button);
  }
  for (const b of presets) b.addEventListener('click', () => update(applyPreset(state, b.dataset.preset)));
  for (const [name, el] of Object.entries(fields)) {
    el.value = state[name];
    el.addEventListener('input', () => update({ ...state, [name]: el.value }));
  }
  // 휴대폰: 줄의 나머지 값 펼치기(값은 처음부터 HTML 에 있다)
  body.addEventListener('click', (e) => {
    const more = e.target.closest('.stats-more');
    if (more) more.setAttribute('aria-expanded', String(more.closest('tr').classList.toggle('open')));
  });
  // '#how' 로 들어오면 접힌 '자료 기준'을 연다
  if (location.hash === '#how') document.getElementById('how')?.setAttribute('open', '');
  empty.querySelector('button').addEventListener('click', () => {
    for (const name of ['region', 'type', 'q']) fields[name].value = '';
    update({ ...state, region: '', type: '', q: '', only: '' });
    fields.q.focus();
  });
  ctl.hidden = false;
  render();
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('.stats');
  if (root) init(root);
}
