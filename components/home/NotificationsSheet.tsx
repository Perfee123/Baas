import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { Bell, ChevronRight, Circle, X } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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

export function BookingNotificationBell({ feed }: { feed: ReturnType<typeof useBookingNotifications> }) {
  const { client, profile } = useAuth();
  const { t, language } = useLanguage();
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
      style={styles.bell} onPress={() => { setVisible(true); void feed.refresh(); }}>
      <Bell size={18} color={Colors.textPrimary} />
      {unread ? <Text style={styles.count}>{unread > 99 ? '99+' : unread}</Text> : null}
    </Pressable>
    <BottomSheetModal visible={visible} onClose={() => setVisible(false)} maxHeight="82%">
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.heading}>{t('notificationsLabel')}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('cancel')} hitSlop={10} onPress={() => setVisible(false)}>
          <X size={20} color={Colors.textPrimary} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {unread > 0 ? <Button label={t('markAllRead')} variant="outline" loading={saving} onPress={() => void mark()} /> : null}
        {feed.loading ? <Text style={styles.secondary}>{t('loadingText')}</Text> : null}
        {feed.failed || failed ? <>
          <StatusBanner message={t('notificationLoadFailed')} />
          <Button label={t('retry')} variant="outline" loading={feed.refreshing} onPress={() => {
            setFailed(false);
            void feed.refresh(true);
          }} />
        </> : null}
        {feed.data?.notices.length === 0 ? <Text style={styles.secondary}>{t('noNotificationsTitle')}</Text> : null}
        {feed.data?.notices.map((item) => (
          <Pressable key={item.id} accessibilityRole="button" disabled={saving}
            onPress={() => void mark(item)} style={[styles.notice, !item.read_at && styles.unread]}>
            <View style={styles.copy}>
              <Text style={styles.title}>{t(titles[item.kind] ?? 'notificationsLabel')}</Text>
              {item.job_title ? <Text numberOfLines={2} style={styles.secondary}>{item.job_title}</Text> : null}
              <Text style={styles.secondary}>{new Date(item.created_at).toLocaleString(language + '-LK', {
                dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
              })}</Text>
              {!item.read_at ? <Text style={styles.readLabel}>{t('markRead')}</Text> : null}
            </View>
            <ChevronRight size={16} color={Colors.textSecondary} />
          </Pressable>
        ))}
        {feed.data?.more ? <Button label={t('directLoadMore')} variant="outline" onPress={feed.loadMore} /> : null}
      </ScrollView>
    </BottomSheetModal>
  </>;
}

export function RecentBookingActivity({ feed }: { feed: ReturnType<typeof useBookingNotifications> }) {
  const { t } = useLanguage();
  if (!feed.data) return null;
  return <>
    <Text accessibilityRole="header" style={styles.heading}>{t('workerRecentActivity')}</Text>
    {feed.data.notices.length ? feed.data.notices.slice(0, 3).map((item) => (
      <View key={item.id} style={styles.notice}>
        <Circle size={9} color={Colors.primaryBright} fill={item.read_at ? 'none' : Colors.primaryBright} />
        <View style={styles.copy}>
          <Text style={styles.title}>{t(titles[item.kind] ?? 'notificationsLabel')}</Text>
          {item.job_title ? <Text numberOfLines={1} style={styles.secondary}>{item.job_title}</Text> : null}
        </View>
      </View>
    )) : <Text style={styles.secondary}>{t('noNotificationsTitle')}</Text>}
  </>;
}

const styles = StyleSheet.create({
  bell: { position: 'relative', width: 40, height: 40, borderRadius: Radii.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1 },
  count: { position: 'absolute', top: -4, right: -5, borderRadius: Radii.pill, minWidth: 17, textAlign: 'center', paddingHorizontal: 3,
    backgroundColor: Colors.primaryBright, color: Colors.textInverse, fontSize: 10, fontFamily: Typography.fonts.bodySemiBold },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.xl },
  heading: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3, color: Colors.textPrimary },
  content: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.lg, gap: Spacing.sm },
  notice: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, padding: Spacing.md, borderRadius: Radii.input,
    borderColor: Colors.border, borderWidth: 1, backgroundColor: Colors.background },
  unread: { backgroundColor: Colors.surfaceTint, borderColor: Colors.accentBorder },
  copy: { flex: 1, minWidth: 0, gap: Spacing.xs },
  title: { color: Colors.textPrimary, fontFamily: Typography.fonts.bodySemiBold },
  secondary: { color: Colors.textSecondary, fontFamily: Typography.fonts.bodyRegular, fontSize: Typography.sizes.caption },
  readLabel: { color: Colors.primary, fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.micro },
});
