export const ROOM_PREVIEW: number;
export const DATE_PREVIEW: number;
export function previewRooms<T extends { hits: number[]; fresh?: boolean; goods?: { kind: string } }>(goods: T[], limit?: number): { shown: T[]; more: number };
