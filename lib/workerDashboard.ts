import { isMissingBackendFeature } from '@/lib/backendErrors';
import type { BookingClient } from '@/lib/directBookings';

type DashboardJob = {
  id: string;
  title: string;
  area: string;
  status: string;
  scheduled_for: string | null;
  booking_quotations: { total_lkr: number; decision: string | null; proposed_schedule: string | null }[];
};

async function readPages<T>(
  read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const pageSize = 100;
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await read(from, from + pageSize - 1);
    if (error) throw error;
    if (!data) return rows;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

async function readTodayEarnings(client: BookingClient, workerId: string, now: Date) {
  const colomboOffset = 330 * 60_000;
  const date = new Date(now.getTime() + colomboOffset).toISOString().slice(0, 10);
  const start = new Date(`${date}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 86_400_000);
  try {
    const payments = await readPages<{ amount_minor_units: number }>((from, to) =>
      client.from('simulated_payment_transactions').select('amount_minor_units,jobs!inner(worker_id)')
        .eq('jobs.worker_id', workerId).eq('outcome', 'succeeded').eq('is_simulated', true)
        .gte('created_at', start.toISOString()).lt('created_at', end.toISOString())
        .order('id').range(from, to));
    return payments.reduce((total, payment) => total + Number(payment.amount_minor_units), 0);
  } catch (error) {
    if (isMissingBackendFeature(error)) return null;
    throw error;
  }
}

async function readLifetimeEarnings(client: BookingClient, workerId: string) {
  try {
    const payments = await readPages<{ amount_minor_units: number }>((from, to) =>
      client.from('simulated_payment_transactions').select('amount_minor_units,jobs!inner(worker_id)')
        .eq('jobs.worker_id', workerId).eq('outcome', 'succeeded').eq('is_simulated', true)
        .order('id').range(from, to));
    return payments.reduce((total, payment) => total + Number(payment.amount_minor_units), 0);
  } catch (error) {
    if (isMissingBackendFeature(error)) return null;
    throw error;
  }
}

export async function readWorkerDashboard(client: BookingClient, workerId: string, now = new Date()) {
  const jobs = () => client.from('jobs').select('id', { head: true, count: 'exact' })
    .eq('worker_id', workerId).eq('is_direct_request', true);
  const [listing, active, incoming, completed, appointments, nextIncoming, nextFinishable, awaitingConfirmation, reviews, earnings, lifetimeEarnings] = await Promise.all([
    client.from('worker_directory').select('is_available,rating,completed_jobs').eq('id', workerId).maybeSingle(),
    jobs().not('status', 'in', '(cancelled,rejected,completed)')
      .or('worker_accepted_at.not.is.null,status.neq.discussing'),
    jobs().eq('status', 'discussing').is('worker_accepted_at', null),
    jobs().eq('status', 'completed'),
    readPages<DashboardJob>((from, to) =>
      client.from('jobs').select('id,title,area,status,scheduled_for,booking_quotations(total_lkr,decision,proposed_schedule)')
        .eq('worker_id', workerId).eq('is_direct_request', true).in('status', ['confirmed', 'in_progress'])
        .order('version', { referencedTable: 'booking_quotations', ascending: false })
        .limit(1, { referencedTable: 'booking_quotations' }).order('id').range(from, to)
        .overrideTypes<DashboardJob[], { merge: false }>()),
    client.from('jobs').select('id,title,area,issue_description,updated_at')
      .eq('worker_id', workerId).eq('is_direct_request', true)
      .eq('status', 'discussing').is('worker_accepted_at', null)
      .order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    client.from('jobs').select('id,title,area,issue_description,updated_at')
      .eq('worker_id', workerId).eq('is_direct_request', true)
      .eq('status', 'in_progress')
      .order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    client.from('jobs').select('id,title,area,issue_description,updated_at')
      .eq('worker_id', workerId).eq('is_direct_request', true)
      .eq('status', 'awaiting_customer_confirmation')
      .order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    readPages<{ rating: number }>((from, to) =>
      client.from('worker_directory_reviews').select('rating').eq('worker_id', workerId).order('id').range(from, to)),
    readTodayEarnings(client, workerId, now),
    readLifetimeEarnings(client, workerId),
  ]);
  if (listing.error) throw listing.error;
  if (active.error) throw active.error;
  if (incoming.error) throw incoming.error;
  if (completed.error) throw completed.error;

  const upcoming = appointments
    .flatMap((job) => {
      const quote = job.booking_quotations[0];
      const accepted = quote?.decision === 'accepted' ? quote : undefined;
      const schedule = accepted?.proposed_schedule ?? job.scheduled_for;
      if (!schedule) return [];
      const ts = Date.parse(schedule);
      // Show scheduled jobs starting within the last 12h or in the future
      return ts >= now.getTime() - 12 * 3600_000
        ? [{ id: job.id, title: job.title, area: job.area, status: job.status, schedule, ts, totalLkr: accepted?.total_lkr }]
        : [];
    })
    .sort((first, second) => first.ts - second.ts)[0];

  return {
    available: listing.data?.is_available ?? null,
    active: active.count ?? 0,
    incoming: incoming.count ?? 0,
    completed: completed.count ?? 0,
    reviewCount: reviews.length,
    rating: reviews.length ? reviews.reduce((sum, review) => sum + Number(review.rating), 0) / reviews.length : null,
    earnings,
    lifetimeEarnings,
    platformFeeOwed: lifetimeEarnings === null ? null : Math.round(lifetimeEarnings * 0.05),
    upcoming,
    nextIncoming: nextIncoming.data ?? null,
    nextFinishable: nextFinishable.data ?? null,
    awaitingConfirmation: awaitingConfirmation.data ?? null,
  };
}

export async function updateWorkerAvailability(client: BookingClient, available: boolean) {
  const { data, error } = await client.rpc('set_worker_availability', { available }).retry(false);
  if (error || data !== available) throw error ?? new Error('Availability update was not confirmed');
}
