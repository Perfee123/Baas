const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PasswordChecklist {
  minLength: boolean;
  hasUppercase: boolean;
  hasNumberOrSymbol: boolean;
  isValid: boolean;
}

/**
 * Strips control characters and normalizes whitespace from user text input.
 */
export function sanitizeTextInput(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

/**
 * Evaluates live password requirements for Create Account.
 */
export function getPasswordChecklist(password: string): PasswordChecklist {
  const minLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumberOrSymbol = /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password);
  return {
    minLength,
    hasUppercase,
    hasNumberOrSymbol,
    isValid: minLength && hasUppercase && hasNumberOrSymbol,
  };
}

/**
 * Validates an email address and returns an error message or null.
 */
export function validateEmail(email: string): string | null {
  const trimmed = sanitizeTextInput(email);
  if (!trimmed) {
    return 'Please enter your email address.';
  }
  if (!EMAIL_REGEX.test(trimmed)) {
    return 'Please enter a valid email address.';
  }
  return null;
}

/**
 * Validates password for sign in or sign up (enforcing all checklist rules on sign up).
 */
export function validatePassword(password: string, isSignUp = false): string | null {
  if (!password) {
    return 'Please enter your password.';
  }
  if (isSignUp) {
    const check = getPasswordChecklist(password);
    if (!check.isValid) {
      return 'Please satisfy all password requirements below.';
    }
  }
  return null;
}

/**
 * Validates a full name for onboarding.
 */
export function validateFullName(name: string): string | null {
  const trimmed = sanitizeTextInput(name);
  if (!trimmed) {
    return 'Please enter your full name.';
  }
  if (trimmed.length < 2) {
    return 'Please enter at least 2 characters for your name.';
  }
  return null;
}

/**
 * Counts words cleanly for minimum-word validations (e.g. 50-word issue description).
 */
export function countWords(text: string): number {
  const cleaned = sanitizeTextInput(text);
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

/**
 * Extracts raw 9 local Sri Lankan digits from user input.
 */
export function normalizeSriLankaDigits(input: string): string {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('94')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.slice(0, 9);
}

/**
 * Formats 9 local digits as "77 123 4567" for display inside the +94 input.
 */
export function formatSriLankaLocalInput(input: string): string {
  const digits = normalizeSriLankaDigits(input);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)} ${digits.slice(2)}`;
  return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
}

/**
 * Converts user-entered Sri Lankan phone input to E.164 format (+94XXXXXXXXX).
 */
export function toSriLankaE164(input: string): string {
  const digits = normalizeSriLankaDigits(input);
  return `+94${digits}`;
}

/**
 * Validates Sri Lankan phone number (9 digits after +94).
 */
export function validateSriLankaPhone(input: string): string | null {
  const digits = normalizeSriLankaDigits(input);
  if (!digits) {
    return 'Please enter your Sri Lankan phone number.';
  }
  if (digits.length !== 9) {
    return 'Enter 9 digits after +94 (e.g. 77 123 4567).';
  }
  if (!/^[1-9]\d{8}$/.test(digits)) {
    return 'Please enter a valid Sri Lankan phone number.';
  }
  return null;
}

/**
 * Normalizes a Sri Lankan NIC string (removes spaces/hyphens, uppercases trailing V/X).
 */
export function normalizeSriLankaNic(input: string): string {
  return input.replace(/[\s-]/g, '').toUpperCase();
}

/**
 * Validates Sri Lankan NIC (old: 9 digits + V/X; new: 12 digits).
 */
export function validateSriLankaNic(input: string): string | null {
  const nic = normalizeSriLankaNic(input);
  if (!nic) {
    return 'Please enter your NIC number.';
  }
  if (!/^(?:\d{9}[VX]|\d{12})$/.test(nic)) {
    return 'Enter a valid Sri Lankan NIC (e.g., 951234567V or 199512304567).';
  }
  return null;
}

/**
 * Formats an LKR numeric amount cleanly (e.g., "LKR 2,200").
 */
export function formatLkr(amount: number): string {
  return `LKR ${Math.round(amount).toLocaleString('en-LK')}`;
}

/**
 * Returns the effective numeric rating (0 when the worker has no reviews/jobs yet,
 * avoiding the database schema's default 5.00 placeholder).
 */
export function effectiveWorkerRating(
  rating: number | null | undefined,
  completedJobs?: number | null,
  reviewCount?: number | null
): number {
  if (reviewCount != null) {
    return reviewCount > 0 && rating != null ? Number(rating) : 0;
  }
  const numeric = Number(rating ?? 0);
  if (completedJobs === 0 && numeric === 5) {
    return 0;
  }
  return Number.isFinite(numeric) ? numeric : 0;
}

/**
 * Formats a worker's rating to one decimal place (e.g., "0.0" or "4.8").
 */
export function formatWorkerRating(
  rating: number | null | undefined,
  completedJobs?: number | null,
  reviewCount?: number | null
): string {
  return effectiveWorkerRating(rating, completedJobs, reviewCount).toFixed(1);
}

export function formatLkrMinorUnits(amount: number, locale = 'en-LK'): string {
  return `LKR ${(amount / 100).toLocaleString(locale, {
    minimumFractionDigits: amount % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}
