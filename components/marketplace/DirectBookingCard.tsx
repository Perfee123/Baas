import { useRouter } from 'expo-router';
import { ChevronRight, CreditCard, MapPin, MessageSquare, Tag } from 'lucide-react-native';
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

const trackerStage: Partial<Record<DirectBookingStatus, number>> = {
  confirmed: 1,
  in_progress: 2,
  awaiting_customer_confirmation: 2,
  awaiting_balance: 2,
  completed: 3,
};

export function DirectBookingCard({ booking, worker, category, canPay }: {
  booking: DirectBookingListItem;
  worker?: DirectoryWorker;
  category?: ServiceCategory;
  canPay: boolean;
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
  const active = status === 'confirmed' || status === 'in_progress';
  const cancelled = status === 'cancelled' || status === 'rejected';
  const badgeLabel = active ? 'activeStatus' : bookingStatusLabel[status];
  const [badgeBackground, badgeText] = active ? [Colors.successBg, Colors.success]
    : cancelled ? [Colors.dangerBg, Colors.danger]
      : status === 'completed' ? [Colors.surfaceMuted, Colors.textSecondary]
        : status === 'disputed' ? [Colors.warningBg, Colors.warning]
          : [Colors.surfaceTint, Colors.primaryBright];
  const paymentStage = canPay && quote?.decision === 'accepted' && quote.deposit_minor_units
    ? status === 'awaiting_deposit' ? 'deposit' : status === 'awaiting_balance' ? 'balance' : null
    : null;
  const details = { pathname: '/booking-detail', params: { requestId: id } } as const;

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
          <Text numberOfLines={2} style={[card.proSub, styles.rightText]}>{booking.request_worker_name}</Text>
        </View>
      </View>

      {!cancelled && status !== 'disputed' ? (
        <BookingProgressTracker
          workerName={booking.request_worker_name}
          workerAvatar={worker?.avatar_url}
          verified={worker?.is_verified}
          stages={DIRECT_TRACKER_STAGES}
          stageIndex={trackerStage[status] ?? 0}
          stageTitleKey={bookingStatusLabel[status]}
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
        {paymentStage ? (
          <Pressable accessibilityRole="button" style={card.outlineFullBtn}
            onPress={() => { hapticLight(); router.push({ ...details, params: { requestId: id, payment: paymentStage } }); }}>
            <CreditCard size={15} color={Colors.primaryBright} />
            <Text style={card.outlineFullBtnText}>{t('proceedToCheckout')}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { maxWidth: '48%' },
  quote: { flexShrink: 1, marginRight: Spacing.sm },
  schedule: { flex: 1, alignItems: 'flex-end', gap: 2 },
  rightText: { textAlign: 'right' },
});
