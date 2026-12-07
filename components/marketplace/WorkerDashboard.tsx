import { useCallback, useContext, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { Briefcase, CircleCheck, Inbox, MapPin, Star, UserRound, Wallet, type LucideIcon } from 'lucide-react-native';
import { Image } from 'expo-image';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { BookingNotificationBell, RecentBookingActivity, useBookingNotifications } from '@/components/home/NotificationsSheet';
import { Card } from '@/components/ui/Card';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { readWorkerDashboard, updateWorkerAvailability } from '@/lib/workerDashboard';
import { formatLkrMinorUnits } from '@/utils/validation';
import { useFocusedBookingQuery } from './useDirectBookings';
import { WorkerApplicationContext } from './WorkerRequestsScreen';

export function WorkerDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { client, profile } = useAuth();
  const { t, language } = useLanguage();
  const application = useContext(WorkerApplicationContext);
  const worker = application?.data;
  const workerId = worker?.verification === 'approved' ? worker.id : undefined;
  const read = useCallback(() => workerId ? readWorkerDashboard(client, workerId) : Promise.resolve(null), [client, workerId]);
  const dashboard = useFocusedBookingQuery(read, 30000);
  const feed = useBookingNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const [savingAvailability, setSavingAvailability] = useState(false);
  const [availabilityFailed, setAvailabilityFailed] = useState(false);
  const saving = useRef(false);
  const data = dashboard.data;
  const number = (value: number) => value.toLocaleString(`${language}-LK`);
  const money = (value: number) => formatLkrMinorUnits(value, `${language}-LK`);

  async function refresh() {
    setRefreshing(true);
    try {
      await Promise.all([application?.refresh(), dashboard.refresh(true), feed.refresh()]);
    } finally {
      setRefreshing(false);
    }
  }

  async function changeAvailability(available: boolean) {
    if (!workerId || saving.current) return;
    saving.current = true;
    setSavingAvailability(true);
    setAvailabilityFailed(false);
    try {
      await updateWorkerAvailability(client, available);
      await dashboard.refresh();
    } catch {
      setAvailabilityFailed(true);
      await dashboard.refresh();
    } finally {
      saving.current = false;
      setSavingAvailability(false);
    }
  }

  return (
    <ScrollView style={styles.screen} showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + 108 }]}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor={Colors.primaryBright} onRefresh={() => void refresh()} />}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('tabProfile')}
          onPress={() => router.push('/(worker)/worker-profile')} style={styles.avatar}>
          {profile?.avatarUrl ? <Image source={profile.avatarUrl} style={styles.avatarImage} contentFit="cover" />
            : <UserRound size={21} color={Colors.primaryBright} />}
        </Pressable>
        <View style={styles.grow}>
          <Text numberOfLines={1} style={styles.secondary}>{worker?.full_name || profile?.fullName || t('welcomeBack')}</Text>
          <Text accessibilityRole="header" style={styles.heading}>{t('workerDashboardTitle')}</Text>
        </View>
        <BookingNotificationBell feed={feed} />
      </View>

      {application?.loading || (workerId && dashboard.loading) ? <ConstructionLoader size="sm" message={t('loadingText')} /> : null}
      {application?.failed ? (
        <Card style={styles.stack}>
          <StatusBanner message={t(application.unavailable ? 'workerRegistrationUnavailable' : 'workerStatusFailed')} />
          <Button label={t('retry')} variant="outline" onPress={() => void refresh()} loading={refreshing} />
        </Card>
      ) : null}
      {application?.data !== undefined && !workerId ? (
        <Card style={styles.stack}>
          <StatusBanner message={t(!worker ? 'workerRecordUnavailable' : worker.verification === 'rejected' ? 'workerRejected' : 'workerPending')}
            tone={worker?.verification === 'rejected' ? 'error' : 'info'} />
          <Button label={t('tabProfile')} variant="outline" onPress={() => router.push('/(worker)/worker-profile')} />
        </Card>
      ) : null}
      {workerId && dashboard.failed ? (
        <Card style={styles.stack}>
          <StatusBanner message={t(dashboard.unavailable ? 'directBackendUnavailable' : 'directReadFailed')} />
          <Button label={t('retry')} variant="outline" loading={dashboard.refreshing}
            onPress={() => void dashboard.refresh(true)} />
        </Card>
      ) : null}
      {workerId && data ? (
        <>
          <Card style={styles.switchCard}>
            <View style={styles.grow}>
              <Text style={styles.cardTitle}>{t(data.available === false ? 'workerCurrentlyUnavailable' : 'workerAvailableForWork')}</Text>
              <Text style={styles.secondary}>{t(data.available === null ? 'workerAvailabilityUnavailable'
                : data.available ? 'workerReceivingRequests' : 'workerRequestsPaused')}</Text>
            </View>
            <Switch accessibilityLabel={t('workerAvailableForWork')}
              disabled={savingAvailability || data.available === null}
              trackColor={{ false: Colors.borderInput, true: Colors.success }} thumbColor={Colors.background}
              value={data.available === true} onValueChange={(value) => void changeAvailability(value)} />
          </Card>
          <StatusBanner message={t('workerApproved')} tone="success" />
          {availabilityFailed ? <StatusBanner message={t('workerAvailabilityFailed')} /> : null}

          <View style={styles.grid}>
            <View style={styles.gridRow}>
              <Metric icon={Wallet} label={t('workerTodayEarnings')}
                value={data.earnings === null ? t('workerEarningsUnavailable') : money(data.earnings)}
                onPress={() => router.push('/(worker)/worker-earnings')} />
              <Metric icon={Briefcase} label={t('workerActiveJobs')} value={number(data.active)}
                onPress={() => router.push('/(worker)/worker-bookings')} />
            </View>
            <View style={styles.gridRow}>
              <Metric icon={CircleCheck} label={t('earningsCompleted')} value={number(data.completed)}
                onPress={() => router.push({ pathname: '/(worker)/worker-bookings', params: { tab: 'completed' } })} />
            </View>
            <View style={styles.gridRow}>
              <Metric icon={Inbox} label={t('workerNewRequests')} value={number(data.incoming)} onPress={() => router.push('/(worker)/jobs')} />
              <Metric icon={Star} label={t('ratingLabel')}
                value={data.rating === null ? t('workerNotRated') : `${data.rating.toLocaleString(`${language}-LK`, { maximumFractionDigits: 1 })} / 5`} />
            </View>
          </View>

          <Text accessibilityRole="header" style={styles.sectionTitle}>{t('workerUpcomingJob')}</Text>
          <Card style={styles.stack}>
            {data.upcoming ? (
              <>
                <View style={styles.jobHeader}>
                  <Text style={[styles.cardTitle, styles.grow]}>{data.upcoming.title}</Text>
                  <View style={styles.badge}><Text style={styles.badgeText}>{t('directConfirmed')}</Text></View>
                </View>
                <View style={styles.schedule}>
                  <MapPin size={14} color={Colors.textSecondary} />
                  <Text style={[styles.secondary, styles.grow]}>
                    {data.upcoming.area ? `${data.upcoming.area} · ` : ''}
                    {new Date(data.upcoming.schedule).toLocaleString(`${language}-LK`, {
                      dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Colombo',
                    })}
                  </Text>
                </View>
                {data.upcoming.totalLkr != null ? <Text style={styles.metricValue}>{money(Math.round(data.upcoming.totalLkr * 100))}</Text> : null}
                <Button label={t('workerViewJob')} onPress={() => {
                  if (data.upcoming) router.push({ pathname: '/booking-detail', params: { requestId: data.upcoming.id } });
                }} />
              </>
            ) : <Text style={styles.secondary}>{t('workerNoUpcomingJob')}</Text>}
          </Card>
        </>
      ) : null}
      <RecentBookingActivity feed={feed} />
    </ScrollView>
  );
}

function Metric({ icon: Icon, label, value, onPress }: {
  icon: LucideIcon; label: string; value: string; onPress?: () => void;
}) {
  const content = (
    <Card padding="md" style={styles.metric}>
      <Icon size={18} color={Colors.primaryBright} strokeWidth={1.9} />
      <Text style={styles.secondary}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </Card>
  );
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value}`} onPress={onPress}
      style={({ pressed }) => [styles.grow, pressed && styles.pressed]}>
      {content}
    </Pressable>
  ) : <View style={styles.grow}>{content}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.surfaceMuted },
  content: { alignSelf: 'center', width: '100%', maxWidth: 760, paddingHorizontal: Spacing.lg, gap: Spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingBottom: Spacing.xs },
  grow: { flex: 1, minWidth: 0 },
  heading: { marginTop: Spacing.xs, fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h1, color: Colors.textPrimary },
  sectionTitle: { marginTop: Spacing.xs, fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3, color: Colors.textPrimary },
  cardTitle: { fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.body, color: Colors.textPrimary },
  secondary: { fontFamily: Typography.fonts.bodyRegular, fontSize: Typography.sizes.caption, color: Colors.textSecondary },
  avatar: { width: 44, height: 44, borderRadius: Radii.pill, alignItems: 'center', justifyContent: 'center',
    overflow: 'hidden', backgroundColor: Colors.accentSoft },
  avatarImage: { width: '100%', height: '100%' },
  switchCard: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  stack: { gap: Spacing.md },
  grid: { gap: Spacing.sm },
  gridRow: { flexDirection: 'row', gap: Spacing.sm },
  metric: { flex: 1, gap: Spacing.sm, minHeight: 100 },
  metricValue: { fontFamily: Typography.fonts.headingBold, fontSize: Typography.sizes.h3, color: Colors.textPrimary },
  pressed: { opacity: 0.75 },
  jobHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  badge: { borderRadius: Radii.pill, backgroundColor: Colors.successBg, paddingVertical: Spacing.xs, paddingHorizontal: Spacing.sm, maxWidth: '50%' },
  badgeText: { fontFamily: Typography.fonts.bodySemiBold, fontSize: Typography.sizes.micro, color: Colors.success },
  schedule: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
});
