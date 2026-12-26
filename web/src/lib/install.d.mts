export declare const A2HS_KEY: string;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
export interface InstallState { visits: number; dismissed: boolean }
export interface InstallEnv { standalone: boolean; mobile: boolean; ios?: boolean; inApp?: boolean; hasPrompt?: boolean }
export declare function recordVisit(local: Store, session: Store): InstallState;
export declare function dismiss(local: Store): void;
export declare function eligible(s: InstallState, env: InstallEnv): boolean;
export declare function isIOS(ua: string, touchPoints?: number): boolean;
export declare function isInApp(ua: string): boolean;
export declare function bannerKind(state: InstallState, env: InstallEnv): 'prompt' | 'ios' | null;
