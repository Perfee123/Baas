import { toByteArray } from 'base64-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import type { TranslationKey } from '@/constants/translations';
import type { createClerkSupabaseClient } from '@/lib/supabase';
import type { BookingQuotation, DirectBookingAction, DirectBookingSnapshot, DirectBookingStatus, DirectBookingSummary, Message } from '@/types/database';

export type BookingClient = ReturnType<typeof createClerkSupabaseClient>;
export type BookingList = 'active' | 'closed' | 'incoming' | 'assigned' | 'all';
export type BookingPayload = Record<string, string | number | null>;
export type BookingMessage = Pick<Message, 'id' | 'sender_role' | 'body' | 'created_at'>;
type DirectBookingListItem = DirectBookingSummary & {
  worker_id: string | null;
  messages?: Pick<Message, 'body' | 'created_at'>[];
  booking_quotations?: Pick<BookingQuotation, 'total_lkr' | 'decision'>[];
};

const photoBucket = 'direct-request-photos';
const closedStatuses: DirectBookingStatus[] = ['cancelled', 'rejected', 'completed'];
const messagePageSize = 40;
const bookingIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export const bookingStatusLabel = {
  discussing: 'directDiscussing',
  awaiting_deposit: 'directAwaitingDeposit',
  confirmed: 'directConfirmed',
  in_progress: 'directInProgress',
  awaiting_customer_confirmation: 'directAwaitingConfirmation',
  awaiting_balance: 'directAwaitingBalance',
  completed: 'completedTab',
  cancelled: 'directCancelled',
  rejected: 'directRejected',
} satisfies Record<DirectBookingStatus, TranslationKey>;

export const isClosedBooking = (status: DirectBookingStatus) => closedStatuses.includes(status);
export const isBookingId = (id: string) => bookingIdPattern.test(id);

export async function uploadIssuePhoto(
  client: BookingClient, path: string, photo: { uri: string; width: number; height: number },
) {
  const bucket = client.storage.from(photoBucket);
  const context = ImageManipulator.manipulate(photo.uri);
  try {
    const longestSide = Math.max(photo.width, photo.height);
    if (longestSide > 1600) {
      context.resize(photo.width >= photo.height ? { width: 1600 } : { height: 1600 });
    }
    const image = await context.renderAsync();
    try {
      const jpeg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.78, base64: true });
      if (Platform.OS === 'web') URL.revokeObjectURL(jpeg.uri);
      if (!jpeg.base64) throw new Error('Missing encoded issue photo');
      const bytes = toByteArray(jpeg.base64);
      const { error } = await bucket.upload(path, bytes.buffer as ArrayBuffer, {
        contentType: 'image/jpeg',
        cacheControl: '0',
        upsert: false,
      });
      if (error) {
        // A retry may follow an upload whose response never reached the app.
        const { data } = await bucket.exists(path);
        if (!data) throw error;
      }
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

export async function createDirectBooking(client: BookingClient, input: {
  request_id: string;
  target_worker: string;
  brief: string;
  approximate_area: string;
  exact_address: string;
  appointment: string | null;
  issue_photos: string[];
}) {
  const { data, error } = await client.rpc('create_direct_booking', input).retry(false);
  if (error || typeof data !== 'string' || !isBookingId(data)) throw error ?? new Error('Booking was not returned');
  return data;
}

export async function listDirectBookings(client: BookingClient, list: BookingList, limit: number, chat = false) {
  const columns = 'id,title,worker_id,request_worker_name,issue_description,area,scheduled_for,status,worker_accepted_at,updated_at';
  let query = client.from('jobs').select(chat
    ? `${columns},messages(body,created_at)`
    : `${columns},booking_quotations(total_lkr,decision)`).eq('is_direct_request', true);

  if (chat) {
    query = query.order('created_at', { ascending: false, referencedTable: 'messages' })
      .order('id', { ascending: false, referencedTable: 'messages' })
      .limit(1, { referencedTable: 'messages' });
  } else {
    query = query.order('version', { ascending: false, referencedTable: 'booking_quotations' })
      .limit(1, { referencedTable: 'booking_quotations' });
  }

  if (list === 'active') query = query.not('status', 'in', `(${closedStatuses.join(',')})`);
  if (list === 'closed') query = query.in('status', closedStatuses);
  if (list === 'incoming') query = query.eq('status', 'discussing').is('worker_accepted_at', null);
  if (list === 'assigned') query = query.or('worker_accepted_at.not.is.null,status.neq.discussing');

  const { data, error } = await query.order('updated_at', { ascending: false })
    .order('id', { ascending: false }).limit(limit + 1);
  if (error) throw error;
  const bookings = data as DirectBookingListItem[];
  return { bookings: bookings.slice(0, limit), hasMore: bookings.length > limit };
}

export async function getDirectBooking(client: BookingClient, id: string) {
  if (!isBookingId(id)) return null;
  const { data, error } = await client.rpc('get_direct_booking', { booking: id }).retry(false);
  if (error) throw error;
  return data as DirectBookingSnapshot | null;
}

export async function findActiveWorkerBooking(client: BookingClient, customerId: string, workerId: string) {
  if (!isBookingId(workerId)) return null;
  const { data, error } = await client.from('jobs').select('id').eq('is_direct_request', true)
    .eq('customer_id', customerId).eq('worker_id', workerId).not('status', 'in', `(${closedStatuses.join(',')})`)
    .order('updated_at', { ascending: false }).order('id', { ascending: false }).limit(1).maybeSingle().retry(false);
  if (error) throw error;
  return data?.id ?? null;
}

export async function getBookingConversation(client: BookingClient, id: string) {
  const { data, error } = await client.from('jobs').select('title,request_worker_name,status')
    .eq('id', id).eq('is_direct_request', true).maybeSingle();
  if (error) throw error;
  return data as Pick<DirectBookingSummary, 'title' | 'request_worker_name' | 'status'> | null;
}

export async function getIssuePhotoUrls(client: BookingClient, paths: string[]) {
  const { data, error } = await client.storage.from(photoBucket).createSignedUrls(paths, 120);
  if (error) throw error;
  return data.map(({ signedUrl }) => {
    if (!signedUrl) throw new Error('Photo unavailable');
    return signedUrl;
  });
}

export async function listBookingMessages(client: BookingClient, id: string, before?: BookingMessage) {
  let query = client.from('messages').select('id,sender_role,body,created_at').eq('job_id', id);
  if (before) {
    query = query.or(`created_at.lt.${before.created_at},and(created_at.eq.${before.created_at},id.lt.${before.id})`);
  }
  const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
    .limit(messagePageSize + 1);
  if (error) throw error;
  return { messages: data.slice(0, messagePageSize) as BookingMessage[], hasMore: data.length > messagePageSize };
}

export async function actOnBooking(client: BookingClient, id: string, mutationId: string,
  action: DirectBookingAction, payload: BookingPayload) {
  const { data, error } = await client.rpc('act_on_direct_booking', {
    booking: id, mutation_id: mutationId, action, payload,
  }).retry(false);
  if (error || typeof data !== 'string' || !isBookingId(data)) throw error ?? new Error('Booking action was not confirmed');
}

// Native date/time pickers can use different device zones. Booking schedules use Sri Lanka time.
export function parseBookingSchedule(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const calendarDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== date) return null;
  return new Date(`${date}T${time}:00+05:30`).toISOString();
}
