import { useEffect, useId, useRef, useState } from 'react';
import { focusLeft } from '../lib/dd-focus.mjs';

interface Option<T extends string> { value: T; label: string; short?: string }

interface Props<T extends string> {
  label: string;
  options: Option<T>[];
  value: T[];
  onChange: (v: T[]) => void;
  allLabel?: string;
  many?: (n: number) => string; // 둘 이상 골랐을 때 적는 말(칸이 좁은 곳)
}

// 펼침 화살표. 기본 select 의 화살표와 크기·굵기를 맞춘다(글자 '▾' 는 작게 보였다)
export const Caret = () => (
  <svg className="caret" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M2.5 4.25 6 7.75l3.5-3.5" />
  </svg>
);

// 여러 개를 고르는 드롭다운. 버튼에 선택 요약을 보여 주고, 펼치면 체크박스 목록이 나온다.
export function MultiSelect<T extends string>({ label, options, value, onChange, allLabel = '전체', many }: Props<T>) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = (focus = true) => { setOpen(false); if (focus) btn.current?.focus(); };

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent | TouchEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); btn.current?.focus(); } };
    // 키보드로 목록 밖으로 나가면 닫는다. 초점이 어디로 '갔는지'를 문서에서 본다
    const leave = (e: FocusEvent) => { if (focusLeft(box.current!, e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('touchstart', outside);
    document.addEventListener('keydown', esc);
    document.addEventListener('focusin', leave);
    // 열리면 첫 항목으로 초점 이동
    box.current?.querySelector<HTMLInputElement>('.dd-pop input')?.focus();
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('touchstart', outside);
      document.removeEventListener('keydown', esc);
      document.removeEventListener('focusin', leave);
    };
  }, [open]);

  const names = options.filter((o) => value.includes(o.value)).map((o) => o.short ?? o.label);
  const summary = names.length === 0 ? allLabel : names.length === 1 ? names[0] : many ? many(names.length) : `${names[0]} 외 ${names.length - 1}`;
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  return (
    <div className="dd" ref={box}>
      <button type="button" ref={btn} className={`dd-btn${names.length ? ' on' : ''}`} aria-haspopup="true" aria-expanded={open} aria-controls={id}
        onClick={() => setOpen((o) => !o)}>
        <span className="dd-k">{label}</span>
        <span className="dd-v">{summary}</span>
        <Caret />
      </button>
      {open && (
        <div className="dd-pop" id={id} role="group" aria-label={label}>
          {options.map((o) => (
            <label key={o.value} className="dd-opt">
              <input type="checkbox" checked={value.includes(o.value)} onChange={() => toggle(o.value)} />
              <span>{o.label}</span>
            </label>
          ))}
          <div className="dd-foot">
            <button type="button" onClick={() => onChange([])} disabled={!value.length}>선택 해제</button>
            <button type="button" className="ok" onClick={() => close()}>확인</button>
          </div>
        </div>
      )}
    </div>
  );
}

// 하나만 고르는 드롭다운은 모바일에서도 익숙한 기본 select를 쓴다.
export function Select<T extends string | number>({ label, value, options, onChange, id }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; id: string;
}) {
  const active = options[0] && value !== options[0].value;
  return (
    <div className={`field sel${active ? ' on' : ''}`}>
      <label htmlFor={id}>{label}</label>
      <select id={id} value={String(value)}
        onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value)!.value)}>
        {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
      </select>
    </div>
  );
}
