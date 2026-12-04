import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { Input } from '@/components/ui/Input';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { bookingStatusLabel, getDirectBooking, getIssuePhotoUrls, parseBookingSchedule, type BookingPayload } from '@/lib/directBookings';
import type { BookingQuotation, DirectBookingAction, DirectBookingSnapshot } from '@/types/database';
import { formatLkr } from '@/utils/validation';
import { useDirectBookingAction, useFocusedBookingQuery } from './useDirectBookings';

const eventLabels = {
  request_created: 'directSent', accept_request: 'directWorkerAccepted', reject_request: 'directRejected',
  cancel_request: 'directCancelled', submit_quotation: 'directQuoteSent', accept_quotation: 'directQuoteAccepted',
  decline_quotation: 'directQuoteDeclined', start_work: 'directInProgress', finish_work: 'directAwaitingConfirmation',
  confirm_work: 'directAwaitingBalance',
} satisfies Record<DirectBookingSnapshot['events'][number]['action'], TranslationKey>;

export function DirectBookingDetails({ id }: { id: string }) {
  const { sessionId } = useAuth();
  return <ScopedDetails key={`${sessionId}:${id}`} id={id} />;
}

function ScopedDetails({ id }: { id: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, language } = useLanguage();
  const { client, profile } = useAuth();
  const read = useCallback(() => getDirectBooking(client, id), [client, id]);
  const { data, failed, unavailable, loading, refreshing, refresh } = useFocusedBookingQuery(read);
  const { run, pending, feedback } = useDirectBookingAction(id, refresh);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [showQuote, setShowQuote] = useState(false);
  const [confirm, setConfirm] = useState<'reject_request' | 'cancel_request' | null>(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', (event) => setKeyboardHeight(event.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const worker = profile?.role === 'worker';
  const job = data?.job;
  const quotes = data?.quotations ?? [];
  const latest = quotes[0];
  const discussing = job?.status === 'discussing';
  const awaitingDeposit = job?.status === 'awaiting_deposit';
  const awaitingWorker = discussing && !job?.worker_accepted_at;
  const canEditQuote = worker && Boolean(job?.worker_accepted_at) && (discussing || awaitingDeposit);
  const displayTime = (value: string) => new Date(value).toLocaleString(`${language}-LK`, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
  });

  function actionButton(action: DirectBookingAction, label: TranslationKey, payload?: BookingPayload, secondary = false) {
    return <Button label={t(label)} variant={secondary ? 'outline' : 'primary'} loading={pending === action}
      disabled={Boolean(pending)} onPress={() => { Keyboard.dismiss(); void run(action, payload); }} />;
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <ScreenHeader title={t('directRequestDetails')} onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace(worker ? '/(worker)/jobs' : '/(tabs)/bookings');
      }} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh(true)} />}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xl + keyboardHeight }]}>
          {loading ? <ConstructionLoader message={t('loadingText')} /> : null}
          {failed ? <>
            <StatusBanner message={t(unavailable ? 'directBackendUnavailable' : 'directReadFailed')} />
            <Button label={t('retry')} variant="outline" onPress={() => void refresh(true)} />
          </> : null}
          {data === null ? <StatusBanner message={t('directUnavailable')} tone="info" /> : null}
          {job ? <>
            <Card surface="secondary" style={styles.stack}>
              <Text style={styles.heading}>{worker ? job.title : job.request_worker_name}</Text>
              <Text style={styles.status}>{t(bookingStatusLabel[job.status])}</Text>
              {discussing ? <Text style={styles.secondary}>{t(awaitingWorker ? 'directWorkerPending' : 'directWorkerAccepted')}</Text> : null}
              <Text style={styles.body}>{job.issue_description}</Text>
              <Text style={styles.secondary}>{t('directArea')} · {job.area}</Text>
              {job.scheduled_for ? <Text style={styles.secondary}>{t('scheduleLabel')} · {displayTime(job.scheduled_for)}</Text> : null}
              {data.address ? <Text style={styles.secondary}>{t('locationLabel')} · {data.address}</Text> : null}
              {job.rejection_reason ? <Text style={styles.body}>{t('directReason')} · {job.rejection_reason}</Text> : null}
              <Button label={t('openChat')} variant="outline" onPress={() => router.push({
                pathname: '/chat/[id]', params: { id, direct: '1' },
              })} />
            </Card>
            {job.shared_issue_photos.length ? <IssuePhotos pathKey={job.shared_issue_photos.join('|')} /> : null}
            {feedback ? <View accessibilityLiveRegion="polite"><StatusBanner message={t(feedback.message)}
              tone={feedback.error ? 'error' : 'success'} /></View> : null}
            {awaitingDeposit ? <StatusBanner message={t('directDepositPendingInfo')} tone="info" /> : null}

            {worker && awaitingWorker && !confirm ? <>
              {actionButton('accept_request', 'directAcceptRequest')}
              <Button label={t('directRejectRequest')} variant="outline" disabled={Boolean(pending)}
                onPress={() => setConfirm('reject_request')} />
            </> : null}
            {!worker && (discussing || awaitingDeposit) && !confirm ? (
              <Button label={t('cancelBookingBtn')} variant="outline" disabled={Boolean(pending)} onPress={() => setConfirm('cancel_request')} />
            ) : null}
            {confirm && (confirm === 'reject_request' ? awaitingWorker : discussing || awaitingDeposit) ? (
              <Card style={styles.stack}>
                {confirm === 'reject_request'
                  ? <Input label={t('directReasonOptional')} value={reason} onChangeText={setReason} maxLength={1000} />
                  : <Text style={styles.body}>{t('cancelBookingConfirmTitle')}</Text>}
                <Button label={t(confirm === 'reject_request' ? 'directRejectRequest' : 'cancelBookingBtn')} variant="danger"
                  loading={pending === confirm} disabled={Boolean(pending)} onPress={async () => {
                    Keyboard.dismiss();
                    if (await run(confirm, confirm === 'reject_request' ? { content: reason } : {})) setConfirm(null);
                  }} />
                <Button label={t('back')} variant="ghost" disabled={Boolean(pending)} onPress={() => setConfirm(null)} />
              </Card>
            ) : null}
            {worker && job.status === 'confirmed' ? actionButton('start_work', 'directStartWork') : null}
            {worker && job.status === 'in_progress' ? actionButton('finish_work', 'directFinishWork') : null}
            {!worker && job.status === 'awaiting_customer_confirmation' ? actionButton('confirm_work', 'directConfirmWork') : null}

            <Text style={styles.heading}>{t('directQuotations')}</Text>
            {quotes.length === 0 ? <Text style={styles.secondary}>{t('directNoQuotes')}</Text> : null}
            {quotes.map((quote, index) => (
              <Card style={styles.stack} key={quote.id}>
                <Text style={styles.status}>{t('directQuoteVersion')} {quote.version} · {t(quote.decision === 'accepted'
                  ? index === 0 ? 'directQuoteAccepted' : 'directPreviouslyAccepted'
                  : quote.decision === 'declined' ? 'directQuoteDeclined' : index === 0 && discussing ? 'directQuotePending' : 'directSuperseded')}</Text>
                <Text style={styles.heading}>{formatLkr(Number(quote.total_lkr))}</Text>
                <Text style={styles.body}>{quote.work_description}</Text>
                <Text style={styles.secondary}>{t('directDuration')} · {quote.duration_minutes} {t('directMinutes')}</Text>
                {quote.proposed_schedule ? <Text style={styles.secondary}>{t('directProposedSchedule')} · {displayTime(quote.proposed_schedule)}</Text> : null}
                {quote.notes ? <Text style={styles.body}>{t('directNotes')} · {quote.notes}</Text> : null}
                {quote.responded_at ? <Text style={styles.secondary}>{displayTime(quote.responded_at)}</Text> : null}
                {!worker && index === 0 && discussing && !quote.decision ? <>
                  {actionButton('accept_quotation', 'directAcceptQuote', { quotation_id: quote.id })}
                  {actionButton('decline_quotation', 'directDeclineQuote', { quotation_id: quote.id }, true)}
                </> : null}
              </Card>
            ))}
            {canEditQuote && !showQuote ? <Button label={t(latest ? 'directReviseQuote' : 'directSubmitQuote')}
              disabled={Boolean(pending)} onPress={() => setShowQuote(true)} /> : null}
            {canEditQuote && showQuote ? <QuotationForm quote={latest} pending={pending} onClose={() => setShowQuote(false)}
              actionError={feedback?.error ? t(feedback.message) : undefined}
              onSubmit={async (payload) => {
                Keyboard.dismiss();
                if (await run('submit_quotation', payload)) setShowQuote(false);
              }} /> : null}
            <Text style={styles.heading}>{t('directHistory')}</Text>
            <Card style={styles.stack}>
              {data.events.map((event) => (
                <View key={event.id}>
                  <Text style={styles.body}>{t(eventLabels[event.action] ?? 'directActionSaved')}</Text>
                  <Text style={styles.secondary}>{t(event.actor_role === 'worker' ? 'directWorker'
                    : event.actor_role === 'customer' ? 'directCustomer' : 'directSystem')} · {displayTime(event.created_at)}</Text>
                </View>
              ))}
            </Card>
          </> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function IssuePhotos({ pathKey }: { pathKey: string }) {
  const { t } = useLanguage();
  const { client } = useAuth();
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const read = useCallback(() => getIssuePhotoUrls(client, pathKey.split('|')), [client, pathKey]);
  const { data, failed, loading, refresh } = useFocusedBookingQuery(read, 90000);
  const preview = previewIndex === null ? null : data?.[previewIndex];
  return (
    <Card style={styles.stack}>
      <Text style={styles.heading}>{t('photosSection')}</Text>
      {loading ? <Text style={styles.secondary}>{t('loadingText')}</Text> : null}
      {failed ? <Button label={t('directPhotoRetry')} variant="outline" onPress={() => void refresh(true)} /> : null}
      {data ? <ScrollView horizontal contentContainerStyle={styles.photos}>
        {data.map((uri, index) => (
          <Pressable key={pathKey.split('|')[index]} accessibilityRole="button"
            accessibilityLabel={`${t('photosSection')} ${index + 1}`} onPress={() => setPreviewIndex(index)}>
            <Image source={{ uri }} style={styles.photo} contentFit="cover" cachePolicy="none" />
          </Pressable>
        ))}
      </ScrollView> : null}
      <BottomSheetModal visible={Boolean(preview)} onClose={() => setPreviewIndex(null)}>
        <View style={styles.photoPreview}>
          {preview ? <Image source={{ uri: preview }} style={styles.previewImage} contentFit="contain" cachePolicy="none" /> : null}
          <Button label={t('close')} variant="outline" onPress={() => setPreviewIndex(null)} />
        </View>
      </BottomSheetModal>
    </Card>
  );
}

function QuotationForm({ quote, pending, actionError, onClose, onSubmit }: {
  quote?: BookingQuotation; pending: DirectBookingAction | null; onClose: () => void;
  actionError?: string;
  onSubmit: (payload: BookingPayload) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [price, setPrice] = useState(quote ? String(quote.total_lkr) : '');
  const [details, setDetails] = useState(quote?.work_description ?? '');
  const [duration, setDuration] = useState(quote ? String(quote.duration_minutes) : '');
  const [notes, setNotes] = useState(quote?.notes ?? '');
  const existingSchedule = quote?.proposed_schedule ? new Date(Date.parse(quote.proposed_schedule) + 330 * 60_000).toISOString() : '';
  const [date, setDate] = useState(existingSchedule.slice(0, 10));
  const [time, setTime] = useState(existingSchedule.slice(11, 16));
  const [invalid, setInvalid] = useState(false);
  const [scheduleInvalid, setScheduleInvalid] = useState(false);

  function submit() {
    const amount = price.trim().replace(',', '.');
    const wholeMinutes = duration.trim();
    const schedule = date.trim() || time.trim() ? parseBookingSchedule(date.trim(), time.trim()) : null;
    const badSchedule = Boolean((date.trim() || time.trim()) && (!schedule || Date.parse(schedule) <= Date.now()));
    const badTerms = !/^\d{1,8}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0 || !details.trim()
      || !/^\d{1,6}$/.test(wholeMinutes) || Number(wholeMinutes) < 1 || Number(wholeMinutes) > 525600;
    setInvalid(badTerms);
    setScheduleInvalid(badSchedule);
    if (!badSchedule && !badTerms) void onSubmit({
      total_lkr: Number(amount), work_description: details.trim(), duration_minutes: Number(wholeMinutes),
      proposed_schedule: schedule, notes: notes.trim() || null,
    });
  }

  return (
    <Card style={styles.stack}>
      {quote?.decision === 'accepted' ? <StatusBanner message={t('directReacceptInfo')} tone="info" /> : null}
      <Input label={t('directQuoteTotal')} keyboardType="decimal-pad" value={price} onChangeText={setPrice} maxLength={11} editable={!pending} />
      <Input label={t('directWorkDescription')} multiline value={details} onChangeText={setDetails} maxLength={4000} editable={!pending} />
      <Input label={t('directDurationMinutes')} keyboardType="number-pad" value={duration} onChangeText={setDuration} maxLength={6} editable={!pending} />
      <Input label={t('directScheduleDate')} placeholder="YYYY-MM-DD" value={date} onChangeText={setDate} maxLength={10} editable={!pending} />
      <Input label={t('directScheduleTime')} placeholder="HH:MM" value={time} onChangeText={setTime} maxLength={5} editable={!pending} />
      <Input label={t('directNotesOptional')} multiline value={notes} onChangeText={setNotes} maxLength={4000} editable={!pending} />
      {invalid ? <StatusBanner message={t('directInvalidQuote')} /> : null}
      {scheduleInvalid ? <StatusBanner message={t('directFutureSchedule')} /> : null}
      {actionError ? <StatusBanner message={actionError} /> : null}
      <Button label={t('directSubmitQuote')} loading={pending === 'submit_quotation'} disabled={Boolean(pending)} onPress={submit} />
      <Button label={t('cancel')} variant="ghost" disabled={Boolean(pending)} onPress={onClose} />
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  fill: { flex: 1 },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: Spacing.xl, gap: Spacing.lg },
  stack: { gap: Spacing.md },
  heading: { color: Colors.textPrimary, fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3 },
  body: { color: Colors.textPrimary, fontFamily: Typography.fonts.bodyRegular, fontSize: Typography.sizes.body },
  status: { color: Colors.primary, fontFamily: Typography.fonts.bodySemiBold },
  secondary: { color: Colors.textSecondary, fontFamily: Typography.fonts.bodyRegular, fontSize: Typography.sizes.caption },
  photos: { gap: Spacing.sm },
  photo: { width: 160, height: 150, borderRadius: Radii.sm, backgroundColor: Colors.surface },
  photoPreview: { padding: Spacing.lg, gap: Spacing.md },
  previewImage: { width: '100%', aspectRatio: 1.15 },
});
