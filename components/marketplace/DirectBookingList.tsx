import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { ChevronRight, Clock3, FileText, Inbox, MapPin, MessageSquare } from 'lucide-react-native';
import { type ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { bookingStatusLabel, listDirectBookings, type BookingList } from '@/lib/directBookings';
import { formatLkr } from '@/utils/validation';
import { useFocusedBookingQuery } from './useDirectBookings';
import { DirectBookingCard } from './DirectBookingCard';

export function DirectBookingList({ list, workerId, chat = false, bookingCards = false, showEmpty = false, emptyState, search = '' }: {
  list: BookingList;
  workerId?: string;
  chat?: boolean;
  bookingCards?: boolean;
  showEmpty?: boolean;
  emptyState?: ReactNode;
  search?: string;
}) {
  const { sessionId } = useAuth();
  return <ScopedList key={`${sessionId}:${workerId ?? ''}:${list}`} list={list} workerId={workerId} chat={chat} bookingCards={bookingCards}
    showEmpty={showEmpty} emptyState={emptyState} search={search} />;
}

function ScopedList({ list, workerId, chat, bookingCards, showEmpty, emptyState, search }: {
  list: BookingList; workerId?: string; chat: boolean; bookingCards: boolean; showEmpty: boolean; emptyState?: ReactNode; search: string;
}) {
  const { client, profile } = useAuth();
  const { t, language } = useLanguage();
  const { workers, categories } = useAppState();
  const router = useRouter();
  const [limit, setLimit] = useState(20);
  const presentation = chat ? 'chat' : bookingCards ? 'bookings' : 'requests';
  const read = useCallback(() => listDirectBookings(client, list, limit, presentation, { workerId }),
    [client, list, limit, presentation, workerId]);
  const { data, failed, unavailable, loading, refreshing, refresh } = useFocusedBookingQuery(read);
  const searchText = search.trim().toLocaleLowerCase();
  const matches = data?.bookings.filter((booking) => !searchText || [
    booking.title, booking.request_worker_name, booking.issue_description, booking.area, booking.messages?.[0]?.body,
  ].some((value) => value?.toLocaleLowerCase().includes(searchText))) ?? [];

  if (!failed && !loading && matches.length === 0 && !showEmpty && !emptyState && !data?.hasMore) return null;

  const formatChatTime = (value: string) => {
    const dateVal = new Date(value);
    const now = new Date();
    const sameDay =
      dateVal.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' }) ===
      now.toLocaleDateString('en-CA', { timeZone: 'Asia/Colombo' });
    if (sameDay) {
      return dateVal.toLocaleTimeString(`${language}-LK`, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Colombo',
      });
    }
    return dateVal.toLocaleDateString(`${language}-LK`, {
      month: 'short',
      day: 'numeric',
      timeZone: 'Asia/Colombo',
    });
  };

  return (
    <View style={styles.list}>
      {!chat && !bookingCards && !showEmpty ? <Text style={styles.heading}>{t('directRequests')}</Text> : null}
      {loading ? <ActivityIndicator color={Colors.primaryBright} accessibilityLabel={t('loadingText')} /> : null}
      {failed ? (
        <>
          <StatusBanner message={t(unavailable ? 'directBackendUnavailable' : 'directReadFailed')} tone="error" />
          <Button label={t('retry')} variant="outline" loading={refreshing} onPress={() => void refresh(true)} />
        </>
      ) : null}
      {(showEmpty || emptyState) && data && matches.length === 0 && !data.hasMore ? (
        emptyState ?? (
          <Card surface="secondary" radius="lg" padding="lg" style={styles.emptyCard}>
            <View style={styles.emptyIconBadge}>
              {chat ? (
                <MessageSquare size={26} color={Colors.primaryBright} strokeWidth={2} />
              ) : (
                <Inbox size={26} color={Colors.primaryBright} strokeWidth={2} />
              )}
            </View>
            <Text style={styles.emptyText}>
              {t(chat
                ? (searchText ? 'noMatchingChats' : 'directNoConversations')
                : list === 'incoming'
                  ? 'workerIncomingEmpty'
                  : list === 'rejected'
                    ? 'workerDeclinedEmpty'
                    : list === 'active' && workerId
                      ? 'workerAcceptedEmpty'
                      : 'directNoRequests')}
            </Text>
          </Card>
        )
      ) : null}
      {matches.length > 0 ? (
        <View style={chat ? styles.chatRowsContainer : styles.list}>
          {matches.map((booking) => {
        const isWorker = profile?.role === 'worker';
        const worker = workers.find((worker) => worker.id === booking.worker_id);
        const avatar = isWorker
          ? booking.participant?.customer_avatar_url
          : (worker?.avatar_url ?? booking.participant?.worker_avatar_url);
        const partyName = isWorker
          ? (booking.participant?.customer_name || t('directCustomer'))
          : (booking.request_worker_name || booking.participant?.worker_name || t('baasMember'));
        const active = booking.status === 'in_progress';
        const status = t(bookingStatusLabel[booking.status]);
        const message = booking.messages?.[0];
        const quote = booking.booking_quotations?.[0];
        const date = (value: string) => new Date(value).toLocaleString(`${language}-LK`, {
          month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Colombo',
        });

        if (chat) {
          const dotColor =
            booking.status === 'in_progress' || booking.status === 'confirmed'
              ? Colors.success
              : booking.status === 'awaiting_customer_confirmation'
                ? Colors.amber
                : booking.status === 'rejected' || booking.status === 'cancelled'
                  ? Colors.danger
                  : Colors.primaryBright;
          return (
            <Pressable
              key={booking.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/chat/[id]', params: { id: booking.id, direct: '1' } })}
              style={({ pressed }) => [styles.chatRow, pressed && styles.chatRowPressed]}>
              <View style={styles.chatAvatar}>
                <Text style={styles.chatInitials}>
                  {partyName.trim().slice(0, 2).toLocaleUpperCase()}
                </Text>
                {avatar ? <Image source={avatar} style={styles.avatarImage} contentFit="cover" /> : null}
                {active || booking.status === 'confirmed' ? <View style={styles.chatOnlineDot} /> : null}
              </View>
              <View style={styles.chatRowBody}>
                <View style={styles.chatRowTop}>
                  <Text style={styles.chatPartyName} numberOfLines={1}>
                    {partyName}
                  </Text>
                  <Text style={styles.chatTime}>
                    {formatChatTime(message?.created_at ?? booking.updated_at)}
                  </Text>
                </View>
                <View style={styles.chatTopicRow}>
                  <View style={[styles.chatStatusDot, { backgroundColor: dotColor }]} />
                  <Text style={styles.chatTopicText} numberOfLines={1}>
                    {booking.title} · {status}
                  </Text>
                </View>
                <Text style={styles.chatPreviewText} numberOfLines={1}>
                  {message?.body ?? booking.issue_description}
                </Text>
              </View>
            </Pressable>
          );
        }

        if (bookingCards) {
          return <DirectBookingCard key={booking.id} booking={booking} worker={worker}
            category={categories.find((category) => category.id === booking.category_id)}
            workerView={isWorker}
            canPay={profile?.role === 'customer' && profile.id === booking.customer_id} />;
        }

        return (
          <Pressable key={booking.id} accessibilityRole="button"
            onPress={() => router.push({ pathname: '/booking-detail', params: { requestId: booking.id } })}
            style={({ pressed }) => [styles.request, pressed && styles.pressed]}>
            <View style={styles.requestHeader}>
              {active ? <View style={styles.liveDot} /> : null}
              <Text numberOfLines={1} style={[styles.eyebrow, styles.grow]}>
                {t(active ? 'happeningNow' : 'directRequests')}
              </Text>
              <View style={[styles.statusPill, active && styles.statusPillActive]}>
                <Text style={[styles.status, active && styles.statusActive]}>{active ? t('inProgress') : status}</Text>
              </View>
            </View>
            <View style={styles.requestBody}>
              <View style={styles.row}>
                <Avatar name={booking.request_worker_name} uri={avatar} active={active} />
                <View style={styles.copy}>
                  <Text style={styles.title} numberOfLines={1}>{booking.title}</Text>
                  <Text style={styles.secondary} numberOfLines={1}>{booking.request_worker_name}</Text>
                </View>
                {quote && quote.decision !== 'declined' ? (
                  <View style={styles.amountPill}><Text style={styles.amount}>{formatLkr(quote.total_lkr)}</Text></View>
                ) : null}
              </View>
              <View style={styles.requestFooter}>
                {booking.scheduled_for ? <Clock3 size={14} color={Colors.success} /> : <MapPin size={14} color={Colors.secondary} />}
                <Text style={[styles.footerText, styles.grow]} numberOfLines={1}>
                  {booking.scheduled_for ? date(booking.scheduled_for) : booking.area}
                </Text>
                <View style={styles.detailsPill}>
                  <FileText size={12} color={Colors.primary} />
                  <Text style={styles.detailsLabel} numberOfLines={1}>{t('directRequestDetails')}</Text>
                  <ChevronRight size={13} color={Colors.primary} />
                </View>
              </View>
            </View>
          </Pressable>
          );
          })}
        </View>
      ) : null}
      {data?.hasMore ? <Button label={t('directLoadMore')} variant="outline" onPress={() => setLimit(limit + 20)} /> : null}
    </View>
  );
}

function Avatar({ name, uri, active = false }: { name: string; uri?: string | null; active?: boolean }) {
  return (
    <View style={styles.avatar}>
      <Text style={styles.initials}>{name.trim().slice(0, 2).toLocaleUpperCase()}</Text>
      {uri ? <Image source={uri} style={styles.avatarImage} contentFit="cover" /> : null}
      {active ? <View style={styles.avatarDot} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.md },
  chatRowsContainer: {
    gap: 0,
    marginHorizontal: -Spacing.xl,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingVertical: 14,
    backgroundColor: Colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  chatRowPressed: {
    backgroundColor: Colors.surface,
  },
  chatAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  chatInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.primary,
  },
  chatOnlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: Colors.success,
    borderWidth: 2,
    borderColor: Colors.background,
  },
  chatRowBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  chatRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  chatPartyName: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  chatTime: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.textMuted,
    flexShrink: 0,
  },
  chatTopicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  chatStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  chatTopicText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  chatPreviewText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxl,
    gap: Spacing.md,
    borderRadius: 22,
  },
  emptyIconBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  conversation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    shadowColor: '#0B1324',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  request: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    overflow: 'hidden',
    shadowColor: '#0B1324',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  pressed: { opacity: 0.72 },
  requestHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, backgroundColor: Colors.surfaceTint, borderBottomWidth: 1, borderBottomColor: Colors.accentBorder },
  requestBody: { padding: Spacing.md, gap: Spacing.md },
  requestFooter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.sm, backgroundColor: Colors.surfaceMuted, borderRadius: Radii.input, borderWidth: 1, borderColor: Colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  copy: { flex: 1, minWidth: 0, gap: Spacing.xs },
  grow: { flex: 1, minWidth: 0 },
  heading: { color: Colors.textPrimary, fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3 },
  title: { color: Colors.textPrimary, fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.body },
  secondary: { color: Colors.textSecondary, fontFamily: Typography.fonts.bodyRegular, fontSize: Typography.sizes.caption },
  chatRoleSub: { color: Colors.primaryBright, fontFamily: Typography.fonts.bodySemiBold, fontSize: 11.5 },
  eyebrow: { color: Colors.primary, fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.micro, letterSpacing: 0.5, textTransform: 'uppercase' },
  statusPill: { maxWidth: '55%', borderRadius: Radii.pill, backgroundColor: Colors.background, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  statusPillActive: { backgroundColor: Colors.primaryBright },
  status: { color: Colors.primary, fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.micro, textAlign: 'center' },
  statusActive: { color: Colors.textInverse },
  amountPill: { borderWidth: 1, borderColor: Colors.accentBorder, borderRadius: Radii.pill, backgroundColor: Colors.surfaceTint, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  amount: { color: Colors.primary, fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.caption },
  time: { color: Colors.textSecondary, fontFamily: Typography.fonts.bodyRegular, fontSize: Typography.sizes.micro },
  footerText: { color: Colors.textPrimary, fontFamily: Typography.fonts.bodyMedium, fontSize: Typography.sizes.caption },
  detailsPill: { maxWidth: '65%', flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderWidth: 1, borderColor: Colors.accentBorder, backgroundColor: Colors.surfaceTint, borderRadius: Radii.pill },
  detailsLabel: { flexShrink: 1, color: Colors.primary, fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.micro },
  avatar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: Radii.pill, backgroundColor: Colors.surfaceTint },
  avatarImage: { ...StyleSheet.absoluteFillObject, borderRadius: Radii.pill },
  initials: { color: Colors.primary, fontFamily: Typography.fonts.bodySemiBold },
  avatarDot: { position: 'absolute', right: 0, bottom: 0, width: 13, height: 13, borderRadius: Radii.pill, borderWidth: 2, borderColor: Colors.background, backgroundColor: Colors.success },
  liveDot: { width: 12, height: 12, borderRadius: Radii.pill, borderWidth: 2, borderColor: Colors.successBorder, backgroundColor: Colors.success },
});
