import { SyncError } from './provider';
import type { Auth } from './sheets';

// The browser is only for previewing the app; Google sync needs the phone.
const no = async (): Promise<never> => { throw new SyncError('setup'); };
export const signIn: () => Promise<string | null> = no;
export const signOut = async () => {};
export const googleAuth: Auth = { token: no, expire: no };
