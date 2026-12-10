import { randomUUID } from 'expo-crypto';
import { Redirect, Tabs, useRouter } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Briefcase, CheckCircle2, Compass, Home, Mail, User, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useUnreadBookingNotificationCounts } from '@/components/home/NotificationsSheet';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { FloatingTabBar } from '@/components/ui/FloatingTabBar';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { actOnBooking, listDirectBookings } from '@/lib/directBookings';
import { hapticLight, hapticSuccess } from '@/utils/haptics';
import { formatLkr } from '@/utils/validation';

const TAB_ICONS: Record<string, typeof Home> = {
  index: Home,
  explore: Compass,
  bookings: Briefcase,
  chats: Mail,
  profile: User,
};

function CustomerTabBar({
  bookingsBadge,
  chatsBadge,
  ...props
}: BottomTabBarProps & { bookingsBadge: number; chatsBadge: number }) {
  return (
    <FloatingTabBar
      {...props}
      icons={TAB_ICONS}
      badges={{
        bookings: bookingsBadge,
        chats: chatsBadge,
      }}
    />
  );
}

export default function TabLayout() {
  const router = useRouter();
  const { t } = useLanguage();
  const { client, isLoading, isProfileLoading, isSignedIn, profile } = useAuth();
  const { jobs, gigOffers, unreadChatCount } = useAppState();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState(false);

  const isCustomerReady = Boolean(
    isSignedIn &&
      profile?.role === 'customer' &&
      profile.roleSelected &&
      profile.onboardingCompleted &&
      profile.id
  );

  const readActiveBookings = useCallback(async () => {
    if (!isCustomerReady || !profile?.id) return [];
    const { bookings } = await listDirectBookings(client, 'active', 10, 'bookings', {
      customerId: profile.id,
    });
    return bookings;
  }, [client, isCustomerReady, profile?.id]);

  const activeBookings = useFocusedBookingQuery(readActiveBookings, 15000);
  const { bookingCount: unreadBookingNotifications, messageCount: unreadMessageNotifications } =
    useUnreadBookingNotificationCounts(isCustomerReady);

  const pendingGigOffersCount = useMemo(() => {
    const openGigIds = new Set(
      jobs
        .filter((j) => j.bookingType === 'public_post' && j.status === 'open')
        .map((j) => j.id)
    );
    return gigOffers.filter((o) => o.status === 'pending' && openGigIds.has(o.gigId)).length;
  }, [gigOffers, jobs]);

  const bookingsBadge = unreadBookingNotifications + pendingGigOffersCount;
  const chatsBadge = unreadChatCount + unreadMessageNotifications;

  const pendingConfirmBooking = useMemo(
    () =>
      activeBookings.data?.find(
        (b) => b.status === 'awaiting_customer_confirmation' && !dismissedIds.includes(b.id)
      ) ?? null,
    [activeBookings.data, dismissedIds]
  );

  const renderTabBar = useCallback(
    (props: BottomTabBarProps) => (
      <CustomerTabBar
        {...props}
        bookingsBadge={bookingsBadge}
        chatsBadge={chatsBadge}
      />
    ),
    [bookingsBadge, chatsBadge]
  );

  if (!isLoading && !isProfileLoading) {
    if (!isSignedIn) {
      return <Redirect href="/(auth)/login" />;
    }
    if (profile?.role === 'worker') {
      return <Redirect href="/(worker)" />;
    }
    if (!profile?.roleSelected) {
      return <Redirect href="/(auth)/choose-role" />;
    }
    if (!profile.onboardingCompleted) {
      return <Redirect href="/(auth)/about-you" />;
    }
  }

  const dismissModal = (id: string) => {
    setConfirmError(false);
    setDismissedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleConfirmAndProceed = async () => {
    if (!pendingConfirmBooking || confirming) return;
    hapticLight();
    setConfirming(true);
    setConfirmError(false);
    const targetId = pendingConfirmBooking.id;
    try {
      await actOnBooking(client, targetId, randomUUID(), 'confirm_work', {});
      hapticSuccess();
      dismissModal(targetId);
      void activeBookings.refresh();
      router.push({
        pathname: '/booking-detail',
        params: { requestId: targetId, payment: 'balance' },
      });
    } catch {
      setConfirmError(true);
    } finally {
      setConfirming(false);
    }
  };

  const quotedTotal = pendingConfirmBooking?.booking_quotations?.[0]?.total_lkr;

  return (
    <>
      <Tabs
        tabBar={renderTabBar}
        detachInactiveScreens={false}
        screenOptions={{
          headerShown: false,
          lazy: false,
          freezeOnBlur: false,
          animation: 'fade',
          transitionSpec: {
            animation: 'timing',
            config: {
              duration: 180,
              easing: Easing.out(Easing.cubic),
            },
          },
          sceneStyle: { backgroundColor: Colors.background },
        }}>
        <Tabs.Screen name="index" options={{ title: t('tabHome') }} />
        <Tabs.Screen name="explore" options={{ title: t('tabBrowse') }} />
        <Tabs.Screen name="bookings" options={{ title: t('tabBookings') }} />
        <Tabs.Screen name="chats" options={{ title: t('tabInbox') }} />
        <Tabs.Screen name="profile" options={{ title: t('tabProfile') }} />
      </Tabs>

      <BottomSheetModal
        visible={pendingConfirmBooking !== null}
        closeOnBackdropPress={!confirming}
        onClose={() => {
          if (pendingConfirmBooking && !confirming) {
            dismissModal(pendingConfirmBooking.id);
          }
        }}>
        {pendingConfirmBooking ? (
          <View style={styles.sheetRoot}>
            <View style={styles.dragHandle} />
            <View style={styles.sheetHeader}>
              <View style={styles.statusBadge}>
                <CheckCircle2 size={14} color={Colors.success} />
                <Text numberOfLines={1} style={styles.statusBadgeText}>
                  {t('directAwaitingConfirmation')}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('close')}
                disabled={confirming}
                onPress={() => dismissModal(pendingConfirmBooking.id)}
                style={styles.sheetCloseBtn}
                hitSlop={8}>
                <X size={18} color={Colors.textPrimary} />
              </Pressable>
            </View>

            <View style={styles.modalBody}>
              <View style={styles.titleBlock}>
                <Text style={styles.modalTitle}>{t('customerWorkDoneHeroTitle')}</Text>
                <Text style={styles.modalSub}>{t('customerWorkDoneHeroSub')}</Text>
              </View>

              <View style={styles.summaryBox}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>{t('serviceLabel')}</Text>
                  <Text numberOfLines={2} style={styles.summaryVal}>
                    {pendingConfirmBooking.title}
                  </Text>
                </View>
                {pendingConfirmBooking.request_worker_name ? (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>{t('professionalLabel')}</Text>
                    <Text numberOfLines={1} style={styles.summaryVal}>
                      {pendingConfirmBooking.request_worker_name}
                    </Text>
                  </View>
                ) : null}
                {quotedTotal != null ? (
                  <>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryRow}>
                      <Text style={styles.totalKey}>{t('totalEstimate')}</Text>
                      <Text style={styles.totalMeta}>{formatLkr(quotedTotal)}</Text>
                    </View>
                  </>
                ) : null}
              </View>

              {confirmError ? (
                <StatusBanner message={t('directActionFailed')} tone="error" />
              ) : null}

              <View style={styles.actionsWrap}>
                <Button
                  label={t('directConfirmWork')}
                  loading={confirming}
                  disabled={confirming}
                  leftIcon={<CheckCircle2 size={17} color={Colors.textInverse} />}
                  onPress={() => void handleConfirmAndProceed()}
                />
                <View style={styles.secondaryRow}>
                  <View style={styles.secondaryBtnWrap}>
                    <Button
                      label={t('bookingDetailsTitle')}
                      variant="outline"
                      disabled={confirming}
                      onPress={() => {
                        const targetId = pendingConfirmBooking.id;
                        dismissModal(targetId);
                        router.push({ pathname: '/job-completion', params: { bookingId: targetId } });
                      }}
                    />
                  </View>
                  <View style={styles.secondaryBtnWrap}>
                    <Button
                      label={t('close')}
                      variant="ghost"
                      disabled={confirming}
                      onPress={() => dismissModal(pendingConfirmBooking.id)}
                    />
                  </View>
                </View>
              </View>
            </View>
          </View>
        ) : null}
      </BottomSheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  sheetRoot: {
    paddingTop: Spacing.sm,
  },
  dragHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.borderInput,
    alignSelf: 'center',
    marginBottom: Spacing.sm,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    flexShrink: 1,
  },
  statusBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.success,
    flexShrink: 1,
  },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  modalBody: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xs,
    gap: Spacing.md,
  },
  titleBlock: {
    gap: 4,
  },
  modalTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  modalSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  summaryBox: {
    padding: Spacing.md,
    borderRadius: Radii.card,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  summaryKey: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    paddingTop: 1,
  },
  summaryVal: {
    flex: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    textAlign: 'right',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  totalKey: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  totalMeta: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  actionsWrap: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  secondaryBtnWrap: {
    flex: 1,
  },
});
