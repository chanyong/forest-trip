export const ROOM_PREVIEW: number;
export const DATE_PREVIEW: number;
export function previewRooms<T extends { hits: number[]; fresh?: boolean; goods?: { kind: string } }>(goods: T[], limit?: number): { shown: T[]; more: number };
export function noCampBooking(forest: { booking?: Partial<Record<'01' | '02', { we: [number, number]; wd: [number, number] }>> }): boolean;
export const CAMP_NOTE: string;
