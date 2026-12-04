const safeDatabaseMessages = new Set([
  'A Clerk session is required',
  'Clerk issuer is not configured',
  'Profile linking is pending',
  'permission denied for function get_or_create_profile',
]);

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? value as Record<string, unknown> : {};
}

function safeCode(value: unknown) {
  return typeof value === 'string' && /^[A-Za-z0-9_]{1,80}$/.test(value) ? value : undefined;
}

export function authDiagnostic(
  operation: string,
  hasSession: boolean,
  options: {
    error?: unknown;
    status?: number;
    source?: 'clerk' | 'supabase';
    mappingExists?: boolean;
    outcome?: string;
    responseMessage?: string;
  } = {}
) {
  if (!__DEV__) return;
  const error = record(options.error);
  const clerkError = record(Array.isArray(error.errors) ? error.errors[0] : undefined);
  const code = safeCode(error.code);
  const message = options.responseMessage ?? (typeof error.message === 'string' && safeDatabaseMessages.has(error.message)
    ? error.message : undefined);
  console.info('[BAAS auth]', {
    operation,
    outcome: options.outcome ?? (options.error ? 'failed' : 'ok'),
    hasSession,
    identityMappingExists: options.mappingExists ?? (message === 'Profile linking is pending' ? false : 'unknown'),
    status: options.status ?? (typeof error.status === 'number' ? error.status : undefined),
    errorCode: code,
    postgrestCode: options.source === 'supabase' ? code : undefined,
    clerkCode: options.source === 'clerk' ? safeCode(clerkError.code) ?? code : undefined,
    message,
  });
}
