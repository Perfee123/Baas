import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Bell,
  Briefcase,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  FileText,
  MessageSquare,
  ShieldCheck,
  Wallet,
  Wrench,
  X,
  XCircle,
} from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import type { TranslationKey } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';

const titles = {
  request_received: 'notificationNewRequest',
  request_accepted: 'directWorkerAccepted',
  request_rejected: 'directRejected',
  request_cancelled: 'directCancelled',
  quote_received: 'directQuoteSent',
  quote_accepted: 'directQuoteAccepted',
  quote_declined: 'directQuoteDeclined',
  work_started: 'directInProgress',
  work_finished: 'directAwaitingConfirmation',
  work_confirmed: 'directAwaitingBalance',
  payment_succeeded: 'directPaymentSucceeded',
  payment_failed: 'directPaymentFailed',
  deposit_received: 'directDepositPaid',
  balance_received: 'directBalancePaid',
  message_received: 'notificationNewMessage',
  verification_approved: 'workerApproved',
  verification_rejected: 'workerRejected',
} satisfies Record<string, TranslationKey>;

type Notice = {
  id: string;
  kind: keyof typeof titles;
  job_id: string | null;
  job_title: string | null;
  created_at: string;
  read_at: string | null;
};

export function useBookingNotifications() {
  const { client } = useAuth();
  const [limit, setLimit] = useState(20);
  const read = useCallback(async () => {
    const [list, unread] = await Promise.all([
      client.from('booking_notifications').select('id,kind,job_id,job_title,created_at,read_at')
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit + 1),
      client.from('booking_notifications').select('id', { head: true, count: 'exact' }).is('read_at', null),
    ]);
    if (list.error || unread.error) throw list.error ?? unread.error;
    return { notices: list.data.slice(0, limit) as Notice[], unread: unread.count ?? 0, more: list.data.length > limit };
  }, [client, limit]);
  const feed = useFocusedBookingQuery(read);
  return { ...feed, loadMore: () => setLimit((value) => value + 20) };
}

const badgeListeners = new Set<() => void>();

export function notifyNotificationBadgeListeners() {
  for (const listener of badgeListeners) {
    listener();
  }
}

export async function markUnreadNotificationsByFilter(
  client: ReturnType<typeof useAuth>['client'],
  options: {
    kinds?: string[];
    excludeKinds?: string[];
    jobId?: string;
  }
) {
  const { data, error } = await client
    .from('booking_notifications')
    .select('id,kind,job_id')
    .is('read_at', null)
    .limit(99);
  if (error || !data || data.length === 0) return;

  const matchingIds = data
    .filter((row) => {
      const r = row as { id: string; kind: string; job_id: string | null };
      if (options.jobId && r.job_id !== options.jobId) return false;
      if (options.kinds && !options.kinds.includes(r.kind)) return false;
      if (options.excludeKinds && options.excludeKinds.includes(r.kind)) return false;
      return true;
    })
    .map((row) => (row as { id: string }).id);

  if (matchingIds.length === 0) return;

  if (matchingIds.length === data.length) {
    await client.rpc('mark_booking_notification', { notification: null }).retry(false);
  } else {
    await Promise.all(
      matchingIds.map((id) =>
        client.rpc('mark_booking_notification', { notification: id }).retry(false)
      )
    );
  }
  notifyNotificationBadgeListeners();
}

export function useUnreadBookingNotificationCounts(enabled = true) {
  const { client } = useAuth();
  const read = useCallback(async () => {
    if (!enabled) return { bookingCount: 0, messageCount: 0 };
    const { data, error } = await client
      .from('booking_notifications')
      .select('kind')
      .is('read_at', null)
      .limit(99);
    if (error) throw error;
    let bookingCount = 0;
    let messageCount = 0;
    for (const row of data ?? []) {
      const kind = (row as { kind?: string }).kind;
      if (kind === 'message_received') {
        messageCount += 1;
      } else if (kind !== 'verification_approved' && kind !== 'verification_rejected') {
        bookingCount += 1;
      }
    }
    return { bookingCount, messageCount };
  }, [client, enabled]);

  const query = useFocusedBookingQuery(read, 15000);
  const refresh = query.refresh;

  useEffect(() => {
    const listener = () => {
      void refresh();
    };
    badgeListeners.add(listener);
    return () => {
      badgeListeners.delete(listener);
    };
  }, [refresh]);

  return query.data ?? { bookingCount: 0, messageCount: 0 };
}

function formatRelativeNoticeTime(iso: string, language: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString(`${language}-LK`, {
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Colombo',
  });
}

function noticeVisual(kind: Notice['kind']) {
  if (kind === 'message_received') {
    return { Icon: MessageSquare, color: Colors.primaryBright, bg: Colors.surfaceTint };
  }
  if (kind === 'deposit_received' || kind === 'balance_received' || kind === 'payment_succeeded') {
    return { Icon: Wallet, color: Colors.success, bg: Colors.successBg };
  }
  if (kind === 'payment_failed' || kind === 'request_rejected' || kind === 'request_cancelled' || kind === 'quote_declined' || kind === 'verification_rejected') {
    return { Icon: XCircle, color: Colors.danger, bg: Colors.dangerBg };
  }
  if (kind === 'quote_received' || kind === 'quote_accepted') {
    return { Icon: FileText, color: Colors.primary, bg: Colors.surfaceTint };
  }
  if (kind === 'work_started') {
    return { Icon: Wrench, color: Colors.amber, bg: Colors.warningBg };
  }
  if (kind === 'work_finished' || kind === 'work_confirmed' || kind === 'request_accepted') {
    return { Icon: CheckCircle2, color: Colors.success, bg: Colors.successBg };
  }
  if (kind === 'verification_approved') {
    return { Icon: ShieldCheck, color: Colors.success, bg: Colors.successBg };
  }
  return { Icon: Briefcase, color: Colors.primaryBright, bg: Colors.surfaceTint };
}

export function BookingNotificationBell({ feed }: { feed: ReturnType<typeof useBookingNotifications> }) {
  const { client, profile } = useAuth();
  const { t, language } = useLanguage();
  const { height: windowHeight } = useWindowDimensions();
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const locked = useRef(false);
  const unread = feed.data?.unread ?? 0;

  async function mark(item?: Notice) {
    if (locked.current) return;
    locked.current = true;
    setSaving(true);
    setFailed(false);
    try {
      if (!item?.read_at) {
        const { error } = await client.rpc('mark_booking_notification', { notification: item?.id ?? null }).retry(false);
        if (error) throw error;
        void feed.refresh();
        notifyNotificationBadgeListeners();
      }
      if (!item) return;
      setVisible(false);
      if (item.job_id && item.kind === 'message_received') {
        router.push({ pathname: '/chat/[id]', params: { id: item.job_id, direct: '1' } });
      } else if (item.job_id) {
        router.push({ pathname: '/booking-detail', params: { requestId: item.job_id } });
      } else if (profile?.role === 'worker') {
        router.push('/(worker)/worker-profile');
      }
    } catch {
      setFailed(true);
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={t('notificationsLabel') + (unread ? ' (' + unread + ')' : '')}
      style={[styles.bell, unread > 0 && styles.bellActive]} onPress={() => { setVisible(true); void feed.refresh(); }}>
      <Bell size={18} color={unread > 0 ? Colors.primary : Colors.textPrimary} />
      {unread > 0 ? (
        <View style={styles.countBadge}>
          <Text style={styles.count}>{unread > 99 ? '99+' : unread}</Text>
        </View>
      ) : null}
    </Pressable>
    <BottomSheetModal visible={visible} onClose={() => setVisible(false)} maxHeight="84%" bottomInsetPadding={Spacing.lg}>
      <View style={styles.dragHandleWrap}>
        <View style={styles.dragHandle} />
      </View>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text accessibilityRole="header" style={styles.heading}>{t('notificationsLabel')}</Text>
          {unread > 0 ? (
            <View style={styles.unreadHeaderPill}>
              <Text style={styles.unreadHeaderPillText}>{unread}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.headerRight}>
          {unread > 0 ? (
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void mark()}
              style={[styles.markAllPill, saving && { opacity: 0.6 }]}
              hitSlop={6}>
              <CheckCheck size={14} color={Colors.primary} />
              <Text numberOfLines={1} style={styles.markAllText}>{t('markAllRead')}</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('cancel')}
            hitSlop={10}
            onPress={() => setVisible(false)}
            style={styles.closeBtn}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
      </View>
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ maxHeight: Math.round(windowHeight * 0.62) }}
        contentContainerStyle={styles.content}>
        {feed.loading ? <Text style={styles.secondary}>{t('loadingText')}</Text> : null}
        {feed.failed || failed ? <>
          <StatusBanner message={t('notificationLoadFailed')} />
          <Button label={t('retry')} variant="outline" loading={feed.refreshing} onPress={() => {
            setFailed(false);
            void feed.refresh(true);
          }} />
        </> : null}
        {feed.data?.notices.length === 0 ? (
          <View style={styles.emptyBox}>
            <View style={styles.emptyIconCircle}>
              <Bell size={22} color={Colors.textMuted} strokeWidth={1.8} />
            </View>
            <Text style={styles.emptyTitle}>{t('noNotificationsTitle')}</Text>
          </View>
        ) : null}
        {feed.data?.notices.map((item) => {
          const { Icon, color, bg } = noticeVisual(item.kind);
          const isUnread = !item.read_at;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              disabled={saving}
              onPress={() => void mark(item)}
              style={({ pressed }) => [
                styles.notice,
                isUnread && styles.unread,
                pressed && { opacity: 0.88 },
              ]}>
              <View style={[styles.noticeIconWrap, { backgroundColor: bg }]}>
                <Icon size={17} color={color} strokeWidth={2.1} />
              </View>
              <View style={styles.copy}>
                <View style={styles.noticeTopRow}>
                  <Text numberOfLines={1} style={[styles.title, isUnread && styles.titleUnread]}>
                    {t(titles[item.kind] ?? 'notificationsLabel')}
                  </Text>
                  <Text style={styles.timeText}>{formatRelativeNoticeTime(item.created_at, language)}</Text>
                </View>
                {item.job_title ? (
                  <Text numberOfLines={1} style={styles.jobTitleText}>{item.job_title}</Text>
                ) : null}
              </View>
              {isUnread ? <View style={styles.unreadDot} /> : <ChevronRight size={15} color={Colors.textMuted} />}
            </Pressable>
          );
        })}
        {feed.data?.more ? <Button label={t('directLoadMore')} variant="outline" onPress={feed.loadMore} /> : null}
      </ScrollView>
    </BottomSheetModal>
  </>;
}

export function RecentBookingActivity({ feed }: { feed: ReturnType<typeof useBookingNotifications> }) {
  const { t, language } = useLanguage();
  if (!feed.data) return null;
  return <>
    <Text accessibilityRole="header" style={styles.heading}>{t('workerRecentActivity')}</Text>
    {feed.data.notices.length ? feed.data.notices.slice(0, 3).map((item) => {
      const { Icon, color, bg } = noticeVisual(item.kind);
      const isUnread = !item.read_at;
      return (
        <View key={item.id} style={[styles.notice, isUnread && styles.unread]}>
          <View style={[styles.noticeIconWrap, { backgroundColor: bg }]}>
            <Icon size={16} color={color} strokeWidth={2.1} />
          </View>
          <View style={styles.copy}>
            <View style={styles.noticeTopRow}>
              <Text numberOfLines={1} style={[styles.title, isUnread && styles.titleUnread]}>
                {t(titles[item.kind] ?? 'notificationsLabel')}
              </Text>
              <Text style={styles.timeText}>{formatRelativeNoticeTime(item.created_at, language)}</Text>
            </View>
            {item.job_title ? <Text numberOfLines={1} style={styles.jobTitleText}>{item.job_title}</Text> : null}
          </View>
          {isUnread ? <View style={styles.unreadDot} /> : null}
        </View>
      );
    }) : <Text style={styles.secondary}>{t('noNotificationsTitle')}</Text>}
  </>;
}

const styles = StyleSheet.create({
  bell: {
    position: 'relative',
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderWidth: 1,
  },
  bellActive: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.accentBorder,
  },
  countBadge: {
    position: 'absolute',
    top: -4,
    right: -5,
    borderRadius: Radii.pill,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    backgroundColor: Colors.primaryBright,
    borderWidth: 1.5,
    borderColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    color: Colors.textInverse,
    fontSize: 10,
    fontFamily: Typography.fonts.bodySemiBold,
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: Spacing.sm,
    paddingBottom: 2,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs + 2,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  unreadHeaderPill: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadHeaderPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textInverse,
  },
  markAllPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  markAllText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3, color: Colors.textPrimary },
  content: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.md, paddingBottom: Spacing.lg, gap: Spacing.sm },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: 16,
    borderColor: Colors.border,
    borderWidth: 1,
    backgroundColor: Colors.background,
  },
  unread: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.accentBorder,
  },
  noticeIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  noticeTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  title: {
    flex: 1,
    minWidth: 0,
    color: Colors.textPrimary,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 13.5,
  },
  titleUnread: {
    fontFamily: Typography.fonts.headingSemiBold,
  },
  timeText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textMuted,
    flexShrink: 0,
  },
  jobTitleText: {
    color: Colors.textSecondary,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.primaryBright,
    flexShrink: 0,
  },
  secondary: { color: Colors.textSecondary, fontFamily: Typography.fonts.bodyRegular, fontSize: Typography.sizes.caption },
  emptyBox: {
    paddingVertical: Spacing.xxl,
    alignItems: 'center',
    gap: Spacing.sm,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
