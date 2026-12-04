import type { BookingClient } from '@/lib/directBookings';
import { validateAiMessage, validateAiQuote, type Mode, type ReplyAction } from '@/supabase/functions/booking-assistant/contract';
import type { AppLanguage } from '@/lib/customerPrefs';
import type { TranslationKey } from '@/constants/translations';

export const replyLabels = {
  more_information: 'aiAskInfo', photos: 'aiAskPhotos', issue: 'aiExplainIssue', quotation: 'aiExplainQuote',
  appointment: 'aiAppointment', professional: 'aiProfessional',
} satisfies Record<ReplyAction, TranslationKey>;

export async function requestBookingAssistant(client: BookingClient, booking: string, language: AppLanguage,
  options: { mode: Mode; action?: ReplyAction; messageId?: string; regenerate?: boolean }) {
  const { data, error } = await client.functions.invoke('booking-assistant', {
    body: { booking, language, ...options }, timeout: 45000,
  });
  if (error) {
    const response = error.context;
    if (response instanceof Response) {
      const payload = await response.json().catch(() => null);
      if (response.status === 429) throw new Error('aiQuota');
      if (response.status === 409) throw new Error('aiBusy');
      if (payload?.error === 'timeout') throw new Error('aiTimeout');
    }
    if (response?.name === 'TimeoutError' || response?.name === 'AbortError') throw new Error('aiTimeout');
    throw new Error('aiUnavailable');
  }
  if (options.mode === 'quote') {
    const quote = validateAiQuote(data);
    if (quote) return { quote } as const;
  } else {
    const text = validateAiMessage(data);
    if (text) return { text } as const;
  }
  throw new Error('aiUnavailable');
}

export function aiErrorLabel(error: unknown): TranslationKey {
  switch (error instanceof Error ? error.message : '') {
    case 'aiQuota': return 'aiQuota';
    case 'aiBusy': return 'aiBusy';
    case 'aiTimeout': return 'aiTimeout';
    default: return 'aiUnavailable';
  }
}
