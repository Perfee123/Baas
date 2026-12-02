import { isClerkAPIResponseError } from '@clerk/expo';

export type ClerkErrorTarget = 'email' | 'password' | 'code' | 'general';

export interface ClassifiedClerkError {
  target: ClerkErrorTarget;
  message: string;
}

const CODE_MESSAGES: Record<string, ClassifiedClerkError> = {
  form_identifier_not_found: {
    target: 'email',
    message: 'No account found with this email address.',
  },
  form_identifier_exists: {
    target: 'email',
    message: 'An account with this email already exists.',
  },
  form_param_format_invalid: {
    target: 'email',
    message: 'Please enter a valid email address.',
  },
  form_password_incorrect: {
    target: 'password',
    message: 'Incorrect password. Please try again.',
  },
  form_password_pwned: {
    target: 'password',
    message: 'Please choose a stronger, less common password.',
  },
  form_password_length_too_short: {
    target: 'password',
    message: 'Password must be at least 8 characters long.',
  },
  form_password_no_uppercase: {
    target: 'password',
    message: 'Include at least 1 uppercase letter (A–Z).',
  },
  form_password_no_number: {
    target: 'password',
    message: 'Include at least 1 number or symbol.',
  },
  form_code_incorrect: {
    target: 'code',
    message: 'Incorrect 6-digit code. Please check your inbox.',
  },
  verification_expired: {
    target: 'code',
    message: 'This code has expired. Tap Resend Code for a new one.',
  },
  verification_failed: {
    target: 'code',
    message: 'Verification failed. Please request a fresh code.',
  },
  too_many_requests: {
    target: 'general',
    message: 'Too many attempts. Please wait a moment and try again.',
  },
  session_exists: {
    target: 'general',
    message: 'You are already signed in.',
  },
};

function inferTargetFromParam(paramName?: string): ClerkErrorTarget {
  if (!paramName) return 'general';
  const lower = paramName.toLowerCase();
  if (lower.includes('password')) return 'password';
  if (lower.includes('email') || lower.includes('identifier')) return 'email';
  if (lower.includes('code')) return 'code';
  return 'general';
}

/**
 * Classifies a Clerk error into a target field ('email' | 'password' | 'code' | 'general')
 * and a concise, user-friendly message.
 */
export function classifyClerkError(err: unknown): ClassifiedClerkError {
  if (isClerkAPIResponseError(err)) {
    const first = err.errors?.[0];
    if (first?.code && CODE_MESSAGES[first.code]) {
      return CODE_MESSAGES[first.code];
    }
    const target = inferTargetFromParam(first?.meta?.paramName);
    const msg = first?.longMessage || first?.message || err.message;
    if (msg) {
      return { target, message: msg };
    }
  }

  if (err && typeof err === 'object') {
    const maybe = err as {
      errors?: Array<{ code?: string; message?: string; longMessage?: string; meta?: { paramName?: string } }>;
      message?: string;
    };

    const first = maybe.errors?.[0];
    if (first?.code && CODE_MESSAGES[first.code]) {
      return CODE_MESSAGES[first.code];
    }
    if (first?.message || first?.longMessage) {
      return {
        target: inferTargetFromParam(first.meta?.paramName),
        message: first.longMessage || first.message || 'Something went wrong.',
      };
    }

    if (typeof maybe.message === 'string' && maybe.message.trim().length > 0) {
      const lower = maybe.message.toLowerCase();
      if (lower.includes('network') || lower.includes('fetch')) {
        return {
          target: 'general',
          message: 'Network error. Check your internet connection and try again.',
        };
      }
      return { target: 'general', message: maybe.message };
    }
  }

  if (typeof err === 'string' && err.trim().length > 0) {
    return { target: 'general', message: err };
  }

  return {
    target: 'general',
    message: 'Something went wrong. Please try again.',
  };
}

/**
 * Convenience string formatter for non-field banners.
 */
export function formatClerkError(err: unknown): string {
  return classifyClerkError(err).message;
}
