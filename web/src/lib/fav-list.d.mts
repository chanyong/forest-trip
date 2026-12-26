export declare const FAV_KEY: string;
export declare function parseFavs(raw: string | null): string[];
export declare function toggleId(favs: Set<string>, id: string): Set<string>;
export interface FavVacancy { id: string; name: string; total: number; weekend: number; nearest: number | null }
export declare function favVacancies(
  forests: { id: string; name: string; goods: { s: string }[] }[], favs: Set<string>, weekendIdx: number[],
): FavVacancy[];
