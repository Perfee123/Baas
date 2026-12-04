const missingSchemaCodes = new Set(['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42703', '42883']);

export function backendErrorCode(error: unknown) {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code : undefined;
}

export function isMissingBackendFeature(error: unknown) {
  return missingSchemaCodes.has(backendErrorCode(error) ?? '');
}

export function isSessionTokenUnavailable(error: unknown) {
  // Supabase wraps exceptions from its accessToken callback in a fetch error.
  return error instanceof SessionTokenUnavailable || Boolean(error && typeof error === 'object'
    && 'message' in error && typeof error.message === 'string' && error.message.startsWith('SessionTokenUnavailable:'));
}

export class SessionTokenUnavailable extends Error {
  constructor() {
    super('The current Clerk session token is unavailable');
    this.name = 'SessionTokenUnavailable';
  }
}
