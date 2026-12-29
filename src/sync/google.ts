import { SyncError } from './provider';
import type { Auth } from './sheets';

type GoogleModule = typeof import('@react-native-google-signin/google-signin');
let loaded: GoogleModule | null = null;
/** Loaded on first use, because Expo Go does not include it and must still be able to run the rest of the app. */
function google(): GoogleModule {
  if (loaded) return loaded;
  try { loaded = require('@react-native-google-signin/google-signin') as GoogleModule; } catch { throw new SyncError('setup'); }
  // Only files this app created: it cannot see anything else in the person's Drive.
  loaded.GoogleSignin.configure({ scopes: ['https://www.googleapis.com/auth/drive.file'] });
  return loaded;
}

function translate(e: unknown): never {
  if (e instanceof SyncError) throw e;
  const { isErrorWithCode, statusCodes } = google();
  const code = isErrorWithCode(e) ? String(e.code) : '';
  if (code === '7' || /network/i.test(String(e))) throw new SyncError('offline');
  if (code === '10' || /DEVELOPER_ERROR/.test(String(e))) throw new SyncError('setup');
  if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) throw new SyncError('setup');
  throw new SyncError('auth', String(e));
}

/** Returns the account's email, or null if the person backed out. */
export async function signIn(): Promise<string | null> {
  const { GoogleSignin, isSuccessResponse } = google();
  try {
    await GoogleSignin.hasPlayServices();
    const r = await GoogleSignin.signIn();
    return isSuccessResponse(r) ? r.data.user.email : null;
  } catch (e) { return translate(e); }
}
export async function signOut() { await google().GoogleSignin.signOut(); }

export const googleAuth: Auth = {
  async token() {
    const { GoogleSignin } = google();
    try {
      if (!GoogleSignin.getCurrentUser()) {
        const r = await GoogleSignin.signInSilently();
        if (r.type !== 'success') throw new SyncError('auth');
      }
      return (await GoogleSignin.getTokens()).accessToken;
    } catch (e) { return translate(e); }
  },
  expire: async (token) => { await google().GoogleSignin.clearCachedAccessToken(token); },
};
