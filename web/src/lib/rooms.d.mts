export const ROOM_PREVIEW: number;
export const DATE_PREVIEW: number;
export function previewRooms<T extends { hits: number[]; fresh?: boolean; goods?: { kind: string } }>(goods: T[], limit?: number): { shown: T[]; more: number };
export function campNote(forest: { goods: { kind: string; s: string }[] }, start: string): string | null;
type Found = { total: number; first: number; hitDates: Map<number, number> };
export function nearestRooms(r: Found): number;
export function byRooms(a: Found, b: Found): number;
