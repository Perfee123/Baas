import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Info,
  MapPin,
  Star,
} from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import type { Worker } from '@/types/database';
import { formatLkr } from '@/utils/validation';

const TIME_SLOTS = ['9:00 AM', '11:30 AM', '2:00 PM', '4:30 PM'];

function buildUpcomingDays() {
  const days: { key: string; weekday: string; dayNum: string; label: string }[] = [];
  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  const today = new Date();
  for (let i = 0; i < 6; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    days.push({
      key: d.toISOString().slice(0, 10),
      weekday: i === 0 ? 'Today' : weekdayNames[d.getDay()],
      dayNum: String(d.getDate()),
      label: `${monthNames[d.getMonth()]} ${d.getDate()}`,
    });
  }
  return days;
}

export default function BookServiceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ workerId?: string }>();
  const { profile } = useAuth();

  const upcomingDays = useMemo(() => buildUpcomingDays(), []);
  const [worker, setWorker] = useState<Worker | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDayKey, setSelectedDayKey] = useState(upcomingDays[0].key);
  const [selectedTime, setSelectedTime] = useState(TIME_SLOTS[0]);
  const [issueDescription, setIssueDescription] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    const loadWorker = async () => {
      if (!params.workerId) {
        setLoading(false);
        return;
      }
      try {
        const { data, error } = await supabase
          .from('workers')
          .select('*, category:service_categories(*)')
          .eq('id', params.workerId)
          .maybeSingle();

        if (error) throw error;
        setWorker((data as Worker | null) ?? null);
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load professional.');
      } finally {
        setLoading(false);
      }
    };
    void loadWorker();
  }, [params.workerId]);

  const selectedDay = upcomingDays.find((d) => d.key === selectedDayKey) ?? upcomingDays[0];

  const handleConfirm = () => {
    if (issueDescription.trim().length < 6) {
      setErrorMessage('Please describe what needs to be fixed before confirming.');
      return;
    }
    setErrorMessage(null);
    setConfirmed(true);
  };

  if (loading) {
    return (
      <View style={[styles.loadingScreen, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={Colors.accent} />
      </View>
    );
  }

  if (confirmed && worker) {
    return (
      <View
        style={[
          styles.confirmedRoot,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
        ]}>
        <View style={styles.confirmedIcon}>
          <CheckCircle2 size={36} color={Colors.success} strokeWidth={2.2} />
        </View>
        <Text style={styles.confirmedTitle}>Booking Requested!</Text>
        <Text style={styles.confirmedSubtitle}>
          {worker.full_name} has received your request for {selectedDay.label} at {selectedTime}.
          You can discuss materials or arrival details in Chat.
        </Text>

        <Card surface="secondary" radius="lg" padding="lg" style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Professional</Text>
            <Text style={styles.summaryValue}>{worker.full_name}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Schedule</Text>
            <Text style={styles.summaryValue}>
              {selectedDay.label} • {selectedTime}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Hourly Rate</Text>
            <Text style={styles.summaryValue}>
              {formatLkr(Number(worker.hourly_rate_lkr))}/hr
            </Text>
          </View>
        </Card>

        <View style={styles.confirmedActions}>
          <Button
            label="Open Chat"
            onPress={() => router.replace('/(tabs)/chats')}
          />
          <Button
            label="Back to Home"
            variant="outline"
            onPress={() => router.replace('/(tabs)')}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
        </Pressable>
        <Text style={styles.topTitle}>Book Service</Text>
        <View style={styles.topBarSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
        keyboardVerticalOffset={0}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {errorMessage ? (
            <View style={styles.bannerWrap}>
              <StatusBanner message={errorMessage} tone="error" />
            </View>
          ) : null}

          {worker ? (
            <View style={styles.workerHeader}>
              <View style={styles.portraitWrap}>
                {worker.avatar_url ? (
                  <Image source={{ uri: worker.avatar_url }} style={styles.portraitImg} />
                ) : (
                  <Text style={styles.portraitFallback}>
                    {worker.full_name.slice(0, 2).toUpperCase()}
                  </Text>
                )}
              </View>

              <View style={styles.workerMeta}>
                <View style={styles.workerTopLine}>
                  <View style={styles.catBadge}>
                    <Text style={styles.catBadgeText}>
                      {(worker.category?.name ?? 'Specialist').toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.ratingPill}>
                    <Star size={12} color={Colors.warning} fill={Colors.warning} />
                    <Text style={styles.ratingText}>{Number(worker.rating).toFixed(1)}</Text>
                  </View>
                </View>

                <View style={styles.nameRow}>
                  <Text style={styles.workerName}>{worker.full_name}</Text>
                  {worker.is_verified ? (
                    <BadgeCheck size={16} color={Colors.success} strokeWidth={2.2} />
                  ) : null}
                </View>

                <Text style={styles.workerRate}>
                  {formatLkr(Number(worker.hourly_rate_lkr))}/hr • {worker.location_area}
                </Text>
              </View>
            </View>
          ) : null}

          {/* Select Date */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Select Date</Text>
            <Text style={styles.sectionSub}>{selectedDay.label}</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.daysRow}>
            {upcomingDays.map((day) => {
              const active = day.key === selectedDayKey;
              return (
                <Pressable
                  key={day.key}
                  onPress={() => setSelectedDayKey(day.key)}
                  style={[styles.dayCard, active && styles.dayCardActive]}>
                  <Text style={[styles.dayWeekday, active && styles.dayTextActive]}>
                    {day.weekday}
                  </Text>
                  <Text style={[styles.dayNum, active && styles.dayTextActive]}>
                    {day.dayNum}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.timeRow}>
            {TIME_SLOTS.map((slot) => {
              const active = slot === selectedTime;
              return (
                <Pressable
                  key={slot}
                  onPress={() => setSelectedTime(slot)}
                  style={[styles.timeChip, active && styles.timeChipActive]}>
                  <Text style={[styles.timeText, active && styles.timeTextActive]}>
                    {slot}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Location */}
          <Text style={styles.sectionTitle}>Location</Text>
          <View style={styles.locationCard}>
            <View style={styles.locationIcon}>
              <MapPin size={18} color={Colors.textPrimary} strokeWidth={2} />
            </View>
            <View style={styles.locationCopy}>
              <Text style={styles.locationTitle}>Home</Text>
              <Text style={styles.locationAddress} numberOfLines={2}>
                {profile?.homeAddress ?? 'Colombo, Sri Lanka'}
              </Text>
            </View>
            <Pressable onPress={() => router.push('/(auth)/about-you')} hitSlop={8}>
              <Text style={styles.editLink}>Edit</Text>
            </Pressable>
          </View>

          {/* Issue Description */}
          <Text style={styles.sectionTitle}>Issue Description</Text>
          <Input
            value={issueDescription}
            onChangeText={(text) => {
              setIssueDescription(text);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="Describe what needs to be fixed... e.g. The kitchen sink pipe is leaking."
            multiline
            numberOfLines={4}
            containerStyle={styles.issueInput}
          />

          <View style={styles.noticeCard}>
            <Info size={18} color={Colors.textSecondary} strokeWidth={2} />
            <Text style={styles.noticeText}>
              No default 20% upfront. Partial hours are billed at half price, and extra items are
              charged only if you approve them in chat.
            </Text>
          </View>
        </ScrollView>

        <View style={[styles.bottomBar, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
          <View>
            <Text style={styles.totalEyebrow}>TOTAL EST.</Text>
            <Text style={styles.totalAmount}>
              {worker ? formatLkr(Number(worker.hourly_rate_lkr)) : 'LKR 2,000'}
            </Text>
            <Text style={styles.totalSub}>for 1 hour</Text>
          </View>

          <Pressable onPress={handleConfirm} style={styles.confirmBtn}>
            <Text style={styles.confirmBtnText}>Confirm</Text>
            <ArrowRight size={17} color={Colors.textInverse} strokeWidth={2.2} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  loadingScreen: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  topBarSpacer: {
    width: 40,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxl,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  workerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.lg,
    marginBottom: Spacing.xxl,
  },
  portraitWrap: {
    width: 78,
    height: 78,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  portraitImg: {
    width: '100%',
    height: '100%',
  },
  portraitFallback: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 22,
    color: Colors.textPrimary,
  },
  workerMeta: {
    flex: 1,
    gap: 5,
  },
  workerTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
    borderWidth: 1,
    borderColor: Colors.warningBorder,
  },
  ratingText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.warning,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  workerName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h2,
    color: Colors.textPrimary,
  },
  workerRate: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  sectionSub: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  daysRow: {
    gap: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  dayCard: {
    width: 60,
    height: 70,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dayCardActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  dayWeekday: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  dayNum: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
  },
  dayTextActive: {
    color: Colors.textInverse,
  },
  timeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginBottom: Spacing.xxl,
  },
  timeChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
  },
  timeChipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  timeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  timeTextActive: {
    color: Colors.textInverse,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.xxl,
  },
  locationIcon: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationCopy: {
    flex: 1,
  },
  locationTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  locationAddress: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  editLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  issueInput: {
    marginBottom: Spacing.lg,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  noticeText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  totalEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    letterSpacing: 0.7,
    color: Colors.textSecondary,
  },
  totalAmount: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 22,
    color: Colors.textPrimary,
  },
  totalSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.accent,
    borderRadius: Radii.pill,
    paddingHorizontal: Spacing.xxl,
    height: 52,
  },
  confirmBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
  },
  confirmedRoot: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.xxl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmedIcon: {
    width: 72,
    height: 72,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xl,
  },
  confirmedTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 26,
    color: Colors.textPrimary,
  },
  confirmedSubtitle: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xxl,
  },
  summaryCard: {
    width: '100%',
    gap: Spacing.md,
    marginBottom: Spacing.xxl,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  summaryLabel: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  confirmedActions: {
    width: '100%',
    gap: Spacing.md,
  },
});
