import { useState } from 'react';
import { useRouter } from 'expo-router';
import { CheckCircle2, ChevronRight, CreditCard, MapPin, MessageSquare, Star, Tag } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors, Spacing } from '@/constants/theme';
import { getCategoryLabel } from '@/constants/translations';
import { useLanguage } from '@/context/LanguageContext';
import { bookingStatusLabel, type DirectBookingListItem } from '@/lib/directBookings';
import type { DirectoryWorker, DirectBookingStatus, ServiceCategory } from '@/types/database';
import { hapticLight } from '@/utils/haptics';
import { formatLkrMinorUnits } from '@/utils/validation';
import { BookingProgressTracker, DIRECT_TRACKER_STAGES } from './BookingStageTracker';
import { bookingCardStyles as card } from './bookingCardStyles';
import { ReviewWorkerSheet } from './ReviewWorkerSheet';

const trackerStage: Partial<Record<DirectBookingStatus, number>> = {
  confirmed: 1,
  in_progress: 3,
  awaiting_customer_confirmation: 4,
  awaiting_balance: 4,
  completed: 4,
};

export function DirectBookingCard({ booking, worker, category, canPay, workerView = false }: {
  booking: DirectBookingListItem;
  worker?: DirectoryWorker;
  category?: ServiceCategory;
  canPay: boolean;
  workerView?: boolean;
}) {
  const router = useRouter();
  const { t, language } = useLanguage();
  const { id, status } = booking;
  const latestQuote = booking.booking_quotations?.[0];
  const quote = latestQuote?.decision === 'declined' ? undefined : latestQuote;
  const schedule = (quote?.decision === 'accepted' ? quote.proposed_schedule : null) ?? booking.scheduled_for;
  const date = schedule ? new Date(schedule).toLocaleString(`${language}-LK`, {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
  }) : null;
  const categoryLabel = category ? getCategoryLabel(category.slug, category.name, language) : null;
  const incomingPending = status === 'discussing' && !booking.worker_accepted_at;
  const active = status === 'confirmed' || status === 'in_progress';
  const cancelled = status === 'cancelled' || status === 'rejected';
  const badgeLabel = incomingPending ? 'tabJobs' : active ? 'activeStatus' : bookingStatusLabel[status];
  const [badgeBackground, badgeText] = incomingPending ? [Colors.warningBg, Colors.amber]
    : active ? [Colors.successBg, Colors.success]
      : cancelled ? [Colors.dangerBg, Colors.danger]
        : status === 'completed' ? [Colors.surfaceMuted, Colors.textSecondary]
          : status === 'disputed' ? [Colors.warningBg, Colors.warning]
            : [Colors.surfaceTint, Colors.primaryBright];
  const paymentStage = canPay && quote?.decision === 'accepted' && quote.deposit_minor_units
    ? status === 'awaiting_deposit' ? 'deposit' : status === 'awaiting_balance' ? 'balance' : null
    : null;
  const details = { pathname: '/booking-detail', params: { requestId: id } } as const;
  const partyName = workerView
    ? (booking.participant?.customer_name || t('directCustomer'))
    : (booking.request_worker_name || booking.participant?.worker_name || '');
  const partyAvatar = workerView
    ? booking.participant?.customer_avatar_url
    : (worker?.avatar_url ?? booking.participant?.worker_avatar_url);
  const partyVerified = workerView ? false : worker?.is_verified;

  const canFinishFromCard = workerView && status === 'in_progress';
  const canConfirmFromCard = status === 'awaiting_customer_confirmation';
  const canRateFromCard =
    !workerView && canPay && (status === 'completed' || status === 'awaiting_balance');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [ratedReview, setRatedReview] = useState<{ rating: number; comment: string | null } | null>(null);

  return (
    <View style={card.jobCard}>
      <View style={card.jobTopLine}>
        <Text numberOfLines={2} style={card.jobTitle}>{booking.title}</Text>
        <View style={[card.statusBadge, styles.badge, { backgroundColor: badgeBackground }]}>
          <Text style={[card.statusBadgeText, { color: badgeText }]}>{t(badgeLabel)}</Text>
        </View>
      </View>
      <Text numberOfLines={2} style={card.jobDesc}>{booking.issue_description}</Text>

      <View style={card.metaChipsRow}>
        {categoryLabel ? (
          <View style={card.metaChip}>
            <Tag size={12} color={Colors.textSecondary} />
            <Text numberOfLines={1} style={card.metaChipText}>{categoryLabel}</Text>
          </View>
        ) : null}
        {booking.area ? (
          <View style={card.metaChip}>
            <MapPin size={12} color={Colors.textSecondary} />
            <Text numberOfLines={1} style={card.metaChipText}>{booking.area}</Text>
          </View>
        ) : null}
      </View>

      <View style={card.budgetRow}>
        {quote ? (
          <View style={styles.quote}>
            <Text style={card.budgetLabel}>{t('totalEstimate')}</Text>
            <Text style={card.budgetVal}>{formatLkrMinorUnits(Math.round(quote.total_lkr * 100), `${language}-LK`)}</Text>
          </View>
        ) : null}
        <View style={styles.schedule}>
          {date ? <Text style={[card.postedTime, styles.rightText]}>{date}</Text> : null}
          <Text numberOfLines={2} style={[card.proSub, styles.rightText]}>{partyName}</Text>
        </View>
      </View>

      {!cancelled && status !== 'disputed' ? (
        <BookingProgressTracker
          workerName={partyName}
          workerAvatar={partyAvatar}
          verified={partyVerified}
          stages={DIRECT_TRACKER_STAGES}
          stageIndex={trackerStage[status] ?? 0}
          stageTitleKey={incomingPending ? 'directWorkerPending' : bookingStatusLabel[status]}
        />
      ) : null}

      <Pressable accessibilityRole="button" onPress={() => { hapticLight(); router.push(details); }} style={card.viewDetailRow}>
        <Text style={card.viewDetailText}>{t('directRequestDetails')}</Text>
        <ChevronRight size={14} color={Colors.primaryBright} />
      </Pressable>
      <View style={card.actionsStack}>
        {booking.worker_id ? (
          <Pressable accessibilityRole="button" style={card.primaryFullBtn}
            onPress={() => { hapticLight(); router.push({ pathname: '/chat/[id]', params: { id, direct: '1' } }); }}>
            <MessageSquare size={15} color={Colors.textInverse} />
            <Text style={card.primaryFullBtnText}>{t('openChat')}</Text>
          </Pressable>
        ) : null}
        {canFinishFromCard ? (
          <Pressable
            accessibilityRole="button"
            style={[card.outlineFullBtn, { borderColor: Colors.successBorder, backgroundColor: Colors.successBg }]}
            onPress={() => {
              hapticLight();
              router.push({ pathname: '/job-completion', params: { bookingId: id } });
            }}>
            <CheckCircle2 size={15} color={Colors.success} />
            <Text style={[card.outlineFullBtnText, { color: Colors.success }]}>{t('markWorkAsDoneBtn')}</Text>
          </Pressable>
        ) : null}
        {canConfirmFromCard ? (
          <Pressable
            accessibilityRole="button"
            style={[card.outlineFullBtn, { borderColor: Colors.successBorder, backgroundColor: Colors.successBg }]}
            onPress={() => {
              hapticLight();
              router.push({ pathname: '/job-completion', params: { bookingId: id } });
            }}>
            <CheckCircle2 size={15} color={Colors.success} />
            <Text style={[card.outlineFullBtnText, { color: Colors.success }]}>
              {workerView ? t('workerReviewCompletionBtn') : t('directConfirmWork')}
            </Text>
          </Pressable>
        ) : null}
        {paymentStage ? (
          <Pressable accessibilityRole="button" style={card.outlineFullBtn}
            onPress={() => { hapticLight(); router.push({ ...details, params: { requestId: id, payment: paymentStage } }); }}>
            <CreditCard size={15} color={Colors.primaryBright} />
            <Text style={card.outlineFullBtnText}>{t('proceedToCheckout')}</Text>
          </Pressable>
        ) : null}
        {canRateFromCard ? (
          ratedReview ? (
            <Pressable
              accessibilityRole="button"
              style={[card.outlineFullBtn, { borderColor: '#FDE68A', backgroundColor: Colors.warningBg }]}
              onPress={() => {
                hapticLight();
                setReviewOpen(true);
              }}>
              <Star size={14} color={Colors.amber} fill={Colors.amber} />
              <Text style={[card.outlineFullBtnText, { color: Colors.textPrimary }]}>
                {t('ratedLabel')} ★ {ratedReview.rating} · {t('editGigBtn')}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              style={card.outlineFullBtn}
              onPress={() => {
                hapticLight();
                setReviewOpen(true);
              }}>
              <Star size={15} color={Colors.amber} fill={Colors.amber} />
              <Text style={card.outlineFullBtnText}>{t('tapToRateWorker')}</Text>
            </Pressable>
          )
        ) : null}
      </View>

      {canRateFromCard ? (
        <ReviewWorkerSheet
          visible={reviewOpen}
          jobId={id}
          workerName={partyName}
          workerAvatar={partyAvatar}
          workerRole={categoryLabel}
          verified={Boolean(partyVerified)}
          initialRating={ratedReview?.rating}
          initialComment={ratedReview?.comment}
          onClose={() => setReviewOpen(false)}
          onSubmitted={(rev) => setRatedReview(rev)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { maxWidth: '50%', alignItems: 'center', justifyContent: 'center' },
  quote: { flexShrink: 1, marginRight: Spacing.sm },
  schedule: { flex: 1, alignItems: 'flex-end', gap: 2 },
  rightText: { textAlign: 'right' },
});
