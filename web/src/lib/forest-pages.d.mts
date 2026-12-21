interface ForestLike { goods?: { s: string }[] }
export function hasUniqueData(f: ForestLike | null | undefined): boolean;
export function splitForests<T extends ForestLike>(forests: T[]): { pages: T[]; skipped: T[] };
