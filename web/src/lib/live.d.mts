import type { Change, Meta, Status } from './data';
export function loadNewer(currentAt: string, fetchFn?: typeof fetch): Promise<{ status: Status; changes: Change[]; meta: Meta } | null>;
