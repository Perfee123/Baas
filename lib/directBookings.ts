import { toByteArray } from 'base64-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import type { TranslationKey } from '@/constants/translations';
import { isMissingBackendFeature } from '@/lib/backendErrors';
import type { createClerkSupabaseClient } from '@/lib/supabase';
import type {
  BookingQuotation, DirectBookingAction, DirectBookingParticipant, DirectBookingPayment, DirectBookingSnapshot, DirectBookingStatus, DirectBookingSummary, Message,
  SimulatedPaymentOutcome, SimulatedPaymentStage, SimulatedPaymentTransaction,
} from '@/types/database';

export type BookingClient = ReturnType<typeof createClerkSupabaseClient>;
export type BookingList = 'active' | 'closed' | 'completed' | 'cancelled' | 'rejected' | 'incoming' | 'all';
export type BookingPayload = Record<string, string | number | null>;
export type BookingMessage = Pick<Message, 'id' | 'sender_role' | 'body' | 'created_at'>;
type BookingPaymentPreview = { stage: SimulatedPaymentStage; version: number; amount: number };
export type DirectBookingListItem = DirectBookingSummary & {
  worker_id: string | null;
  category_id?: string;
  customer_id?: string;
  participant?: DirectBookingParticipant;
  messages?: Pick<Message, 'body' | 'created_at'>[];
  booking_quotations?: Pick<BookingQuotation, 'total_lkr' | 'decision' | 'proposed_schedule' | 'deposit_minor_units'>[];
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
  disputed: 'directPaymentDisputed',
} satisfies Record<DirectBookingStatus, TranslationKey>;

export const isClosedBooking = (status: DirectBookingStatus) => closedStatuses.includes(status);
export const isBookingId = (id: string) => bookingIdPattern.test(id);

export function getBookingPaymentPreview(status?: DirectBookingStatus, payment?: DirectBookingPayment): BookingPaymentPreview | null {
  if (!payment?.quotation_version) return null;
  if (status === 'awaiting_deposit' && payment.status === 'unpaid' && payment.deposit_minor_units) {
    return { stage: 'deposit', version: payment.quotation_version, amount: payment.deposit_minor_units };
  }
  if (status === 'awaiting_balance' && payment.status === 'partially_paid' && payment.deposit_paid && payment.balance_minor_units) {
    return { stage: 'balance', version: payment.quotation_version, amount: payment.balance_minor_units };
  }
  return null;
}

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
  contact_pref?: 'in_app' | 'phone' | 'whatsapp';
}) {
  const { contact_pref, ...coreInput } = input;
  let { data, error } = await client.rpc('create_direct_booking', {
    ...coreInput,
    contact_pref: contact_pref ?? 'in_app',
  }).retry(false);
  if (error && (error.code === 'PGRST202' || String(error.message ?? '').includes('contact_pref'))) {
    const fallback = await client.rpc('create_direct_booking', coreInput).retry(false);
    data = fallback.data;
    error = fallback.error;
  }
  if (error || typeof data !== 'string' || !isBookingId(data)) throw error ?? new Error('Booking was not returned');
  return data;
}

export async function listDirectBookings(
  client: BookingClient, list: BookingList, limit: number, presentation: 'requests' | 'chat' | 'bookings' = 'requests',
  { customerId, workerId }: { customerId?: string; workerId?: string } = {},
) {
  const columns =
    'id,title,customer_id,worker_id,request_worker_name,issue_description,area,scheduled_for,status,worker_accepted_at,updated_at';
  const projections = {
    chat: `${columns},messages(body,created_at)`,
    requests: `${columns},booking_quotations(total_lkr,decision)`,
    // Older backends omit deposit_minor_units from the embedded quotation.
    bookings: `${columns},category_id,customer_id,booking_quotations(*)`,
  } as const;
  let query = client.from('jobs').select(projections[presentation]).eq('is_direct_request', true);
  if (customerId) query = query.eq('customer_id', customerId);
  if (workerId) query = query.eq('worker_id', workerId);

  if (presentation === 'chat') {
    query = query.order('created_at', { ascending: false, referencedTable: 'messages' })
      .order('id', { ascending: false, referencedTable: 'messages' })
      .limit(1, { referencedTable: 'messages' });
  } else {
    query = query.order('version', { ascending: false, referencedTable: 'booking_quotations' })
      .limit(1, { referencedTable: 'booking_quotations' });
  }

  if (list === 'active') {
    query = query.not('status', 'in', `(${closedStatuses.join(',')})`);
    if (workerId) query = query.or('worker_accepted_at.not.is.null,status.neq.discussing');
  }
  if (list === 'closed') query = query.in('status', closedStatuses);
  if (list === 'completed') query = query.eq('status', 'completed');
  if (list === 'cancelled') query = query.in('status', ['cancelled', 'rejected']);
  if (list === 'rejected') query = query.in('status', ['rejected', 'cancelled']);
  if (list === 'incoming') query = query.eq('status', 'discussing').is('worker_accepted_at', null);

  const { data, error } = await query.order('updated_at', { ascending: false })
    .order('id', { ascending: false }).limit(limit + 1)
    .overrideTypes<DirectBookingListItem[], { merge: false }>();
  if (error) throw error;
  const page = data.slice(0, limit);
  if (page.length > 0 && (presentation === 'chat' || Boolean(workerId))) {
    try {
      const { data: participants, error: pError } = await client
        .rpc('get_chat_participants', { job_ids: page.map((item) => item.id) })
        .retry(false);
      if (!pError && Array.isArray(participants)) {
        const byJob = new Map(
          (participants as DirectBookingParticipant[]).map((p) => [p.job_id, p])
        );
        return {
          bookings: page.map((b) => ({ ...b, participant: byJob.get(b.id) })),
          hasMore: data.length > limit,
        };
      }
    } catch {
      // Fall back cleanly if get_chat_participants migration hasn't been applied yet.
    }
  }
  let resultBookings = page;
  if (presentation === 'chat') {
    const partnerKey = (item: DirectBookingListItem) => {
      const row = item as DirectBookingListItem & { customer_id?: string };
      return workerId
        ? (row.customer_id ?? item.participant?.customer_name ?? item.id)
        : (item.worker_id ?? item.request_worker_name ?? item.id);
    };

    const withoutEmptyRejected = page.filter(
      (item) => !(item.status === 'rejected' && (!item.messages || item.messages.length === 0))
    );

    resultBookings = withoutEmptyRejected.filter((item) => {
      if (item.status !== 'rejected' && item.status !== 'cancelled') return true;
      const partner = partnerKey(item);
      const itemTime = Date.parse(item.updated_at) || 0;
      const hasReplacement = withoutEmptyRejected.some((other) => {
        if (other.id === item.id || partnerKey(other) !== partner) return false;
        if (other.status !== 'rejected' && other.status !== 'cancelled') return true;
        return (Date.parse(other.updated_at) || 0) > itemTime;
      });
      return !hasReplacement;
    });
  }

  return { bookings: resultBookings, hasMore: data.length > limit };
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

export async function submitBookingIssueReport(
  client: BookingClient,
  id: string,
  mutationId: string,
  reason: string,
  details: string,
) {
  const cleanReason = reason.trim();
  const cleanDetails = details.trim();
  if (!cleanDetails) throw new Error('Issue details are required');

  const content = cleanReason
    ? `[Issue Reported] (${cleanReason}) ${cleanDetails}`
    : `[Issue Reported] ${cleanDetails}`;

  await actOnBooking(client, id, mutationId, 'send_message', { content });

  // Also record in structured issue_reports when deployed on the backend.
  try {
    const { error } = await client
      .rpc('submit_issue_report', {
        booking: id,
        report_reason: cleanReason || 'Issue reported',
        report_details: cleanDetails,
      })
      .retry(false);
    if (error && !isMissingBackendFeature(error)) {
      throw error;
    }
  } catch {
    // Do not fail user report if structured escalation RPC isn't available yet;
    // the [Issue Reported] message is already stored for admins in the thread.
  }
}

export async function simulateBookingPayment(
  client: BookingClient, id: string, paymentKey: string, version: number,
  stage: SimulatedPaymentStage, outcome: SimulatedPaymentOutcome,
) {
  const { data, error } = await client.rpc('simulate_booking_payment', {
    booking: id, payment_key: paymentKey, expected_quote_version: version,
    payment_stage: stage, simulated_outcome: outcome,
  }).retry(false);
  if (error || !data || typeof data.id !== 'string' || !isBookingId(data.id) || data.outcome !== outcome) {
    throw error ?? new Error('Simulated payment was not confirmed');
  }
  return outcome;
}

export async function listSimulatedPayments(client: BookingClient, id: string, limit: number) {
  const { data, error } = await client.from('simulated_payment_transactions')
    .select('id,quotation_version,stage,amount_minor_units,outcome,is_simulated,created_at')
    .eq('job_id', id).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit + 1);
  if (error) throw error;
  return { transactions: data.slice(0, limit) as SimulatedPaymentTransaction[], hasMore: data.length > limit };
}

// Native date/time pickers can use different device zones. Booking schedules use Sri Lanka time.
export function parseBookingSchedule(date: string, time: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const calendarDate = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== date) return null;
  return new Date(`${date}T${time}:00+05:30`).toISOString();
}
