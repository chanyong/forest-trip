import type { Filters } from './data';
export function weekendRange(min: string, max: string, offset: number): { from: string; to: string };
export interface QuickChip { key: 'w0' | 'w1' | 'capital' | 'p4'; label: string; pressed: boolean; patch: Partial<Filters> }
export function quickChips(f: Filters, base: Filters): QuickChip[];
export function changesFilters(f: Filters, patch: Partial<Filters>): boolean;
export function statsLinks(config: { enabled: boolean }): { href: string; label: string }[];
export function byWeekendRate(a: { rate: { we: number | null }; total: number }, b: { rate: { we: number | null }; total: number }): number;
export function hiddenOnCount(f: Filters, narrow: boolean): number;
export function anyConditionOn(f: Filters, base: Filters): boolean;
export function condTitle(f: Filters, base: Filters, sidoNames: string[]): string;
