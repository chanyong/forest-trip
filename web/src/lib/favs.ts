// 즐겨찾기(내 휴양림): 이 브라우저(localStorage)에만 저장하고 서버로 보내지 않는다.
import { useCallback, useEffect, useState } from 'react';
import { FAV_KEY, parseFavs, toggleId } from './fav-list.mjs';

const read = (): Set<string> => {
  try { return new Set(parseFavs(localStorage.getItem(FAV_KEY))); } catch { return new Set(); }
};

export function useFavs() {
  const [favs, setFavs] = useState<Set<string>>(read);
  // 다른 탭이나 정적 휴양림 페이지에서 담고 돌아온 경우(뒤로 가기 캐시 포함) 다시 읽는다
  useEffect(() => {
    const sync = () => setFavs(read());
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) sync(); };
    addEventListener('storage', sync);
    addEventListener('pageshow', onShow);
    return () => { removeEventListener('storage', sync); removeEventListener('pageshow', onShow); };
  }, []);
  const toggle = useCallback((id: string) => {
    setFavs((prev) => {
      const next = toggleId(prev, id);
      try { localStorage.setItem(FAV_KEY, JSON.stringify([...next])); } catch { /* 저장 불가 환경(사생활 보호 모드 등) */ }
      return next;
    });
  }, []);
  return { favs, toggle };
}
