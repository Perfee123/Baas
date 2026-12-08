import { Linking } from 'react-native';
import type { TranslationKey } from '@/constants/translations';
import type { ContactPreference } from '@/types/database';

export function normalizeWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('94')) return digits;
  if (digits.startsWith('0')) return `94${digits.slice(1)}`;
  return `94${digits}`;
}

export function formatSriLankaDisplayPhone(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('94') && digits.length === 11) {
    return `+94 ${digits.slice(2, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `+94 ${digits.slice(1, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
  }
  return phone;
}

export function contactPreferenceLabelKey(pref?: ContactPreference | null): TranslationKey {
  if (pref === 'phone') return 'phoneCall';
  if (pref === 'whatsapp') return 'whatsapp';
  return 'contactInAppChat';
}

export async function openPhoneDialer(phone?: string | null) {
  if (!phone) return;
  const clean = phone.replace(/[^\d+]/g, '');
  if (!clean) return;
  await Linking.openURL(`tel:${clean}`).catch(() => {});
}

export async function openWhatsAppChat(phone?: string | null, prefill?: string) {
  if (!phone) return;
  const digits = normalizeWhatsAppDigits(phone);
  if (!digits) return;
  const suffix = prefill ? `?text=${encodeURIComponent(prefill)}` : '';
  await Linking.openURL(`https://wa.me/${digits}${suffix}`).catch(() => {});
}
