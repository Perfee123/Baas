import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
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
import { Image } from 'expo-image';
import { randomUUID } from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  MapPin,
  MessageCircle,
  MessageSquare,
  Minus,
  Phone,
  Plus,
  Star,
  X,
} from 'lucide-react-native';
import { LocationSheet } from '@/components/home/LocationSheet';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConstructionLoader } from '@/components/ui/ConstructionLoader';
import { HomeMap } from '@/components/ui/HomeMap';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { backendErrorCode, isMissingBackendFeature } from '@/lib/backendErrors';
import { createDirectBooking, findActiveWorkerBooking, getDirectBooking, parseBookingSchedule, uploadIssuePhoto } from '@/lib/directBookings';
import { useWorkerHiringAvailability } from '@/components/marketplace/useWorkerHiringAvailability';
import { supabase } from '@/lib/supabase';
import type { ContactPreference, DirectoryWorker as Worker } from '@/types/database';
import { hapticLight, hapticSelect, hapticSuccess } from '@/utils/haptics';
import { detectCurrentDeviceLocation } from '@/utils/locationHelper';
import { formatLkr, formatWorkerRating, sanitizeTextInput } from '@/utils/validation';

const WORKER_AVAILABLE_SLOTS = [
  '09:00 AM',
  '10:00 AM',
  '02:00 PM',
  '03:00 PM',
];

const MINUTES_OPTIONS = ['00', '15', '30', '45'];

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const FULL_MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

interface DayItem {
  key: string;
  weekday: string;
  dayNum: number;
  monthIndex: number;
  year: number;
  month: string;
  label: string;
}

function toDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function sriLankaCalendarDay() {
  const inSriLanka = new Date(Date.now() + 330 * 60_000);
  return new Date(inSriLanka.getUTCFullYear(), inSriLanka.getUTCMonth(), inSriLanka.getUTCDate());
}

function buildThirtyDays(): DayItem[] {
  const days: DayItem[] = [];
  const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  const today = sriLankaCalendarDay();
  for (let i = 0; i < 30; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    days.push({
      key: toDayKey(d),
      weekday: i === 0 ? 'Today' : weekdayNames[d.getDay()],
      dayNum: d.getDate(),
      monthIndex: d.getMonth(),
      year: d.getFullYear(),
      month: monthNames[d.getMonth()],
      label: `${i === 0 ? 'Today, ' : `${weekdayNames[d.getDay()]}, `}${monthNames[d.getMonth()]} ${d.getDate()}`,
    });
  }
  return days;
}

function buildMonthCells(year: number, monthIndex: number) {
  const firstDay = new Date(year, monthIndex, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: ({ key: string; dayNum: number } | null)[] = [];
  for (let i = 0; i < startDow; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateObj = new Date(year, monthIndex, d);
    cells.push({
      key: toDayKey(dateObj),
      dayNum: d,
    });
  }
  return cells;
}

export default function BookServiceScreen() {
  const { workerId, fromChat } = useLocalSearchParams<{ workerId?: string; fromChat?: string }>();
  const { sessionId } = useAuth();
  return <BookServiceForm key={`${sessionId}:${workerId}:${fromChat}`} workerId={workerId} fromChat={fromChat === '1'} />;
}

function BookServiceForm({ workerId, fromChat }: { workerId?: string; fromChat: boolean }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const { client, profile } = useAuth();
  const { workers, activeAddress } = useAppState();
  const scrollRef = useRef<ScrollView>(null);
  const submission = useRef<{ key: string; signature: string; uploaded: Set<string> } | null>(null);
  const submittingRef = useRef(false);
  const customerId = profile?.id;
  const readSupport = useCallback(async () => {
    // This read uses a sentinel UUID and cannot create a booking or access another account's data.
    await getDirectBooking(client, '00000000-0000-0000-0000-000000000000');
    const conversationId = fromChat && workerId && customerId
      ? await findActiveWorkerBooking(client, customerId, workerId) : null;
    return { conversationId };
  }, [client, customerId, fromChat, workerId]);
  const bookingSupport = useFocusedBookingQuery(readSupport, 0);
  const conversationId = bookingSupport.data?.conversationId;
  useEffect(() => {
    if (conversationId) router.replace({ pathname: '/chat/[id]', params: { id: conversationId, direct: '1' } });
  }, [conversationId, router]);

  const upcomingDays = useMemo(() => buildThirtyDays(), []);
  const selectableDayMap = useMemo(
    () => new Map(upcomingDays.map((d) => [d.key, d])),
    [upcomingDays]
  );

  const availableMonths = useMemo(() => {
    const seen = new Set<string>();
    const list: { year: number; monthIndex: number; label: string }[] = [];
    for (const d of upcomingDays) {
      const mk = `${d.year}-${d.monthIndex}`;
      if (!seen.has(mk)) {
        seen.add(mk);
        list.push({
          year: d.year,
          monthIndex: d.monthIndex,
          label: `${FULL_MONTH_NAMES[d.monthIndex]} ${d.year}`,
        });
      }
    }
    return list;
  }, [upcomingDays]);

  const weekendDay = useMemo(() => {
    const today = sriLankaCalendarDay();
    for (let i = 1; i < upcomingDays.length; i += 1) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      if (d.getDay() === 6 || d.getDay() === 0) {
        return upcomingDays[i];
      }
    }
    return upcomingDays[2] ?? upcomingDays[0];
  }, [upcomingDays]);

  const [worker, setWorker] = useState<Worker | null>(
    () => workers.find((w) => w.id === workerId) ?? null
  );
  const hiring = useWorkerHiringAvailability(workerId);
  const [loading, setLoading] = useState(!worker && Boolean(workerId));
  const [submitting, setSubmitting] = useState(false);

  const [monthPageIdx, setMonthPageIdx] = useState(0);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(upcomingDays[0].key);
  const [selectedTime, setSelectedTime] = useState<string>(WORKER_AVAILABLE_SLOTS[0]);
  const [isCustomTime, setIsCustomTime] = useState(false);
  const [customHour, setCustomHour] = useState(11);
  const [customMinuteIdx, setCustomMinuteIdx] = useState(0);
  const [customPeriod, setCustomPeriod] = useState<'AM' | 'PM'>('AM');

  const [serviceAddress, setServiceAddress] = useState(activeAddress.line);
  const [approximateArea, setApproximateArea] = useState('');
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);

  const [issueDescription, setIssueDescription] = useState('');
  const [contactPreference, setContactPreference] = useState<ContactPreference>('in_app');
  const [photos, setPhotos] = useState<(ImagePicker.ImagePickerAsset & { id: string })[]>([]);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const issueSectionYRef = useRef(0);

  // Allocated inline validation errors
  const [dateError, setDateError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [areaError, setAreaError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [confirmedThreadId, setConfirmedThreadId] = useState<string | null>(null);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        setKeyboardHeight(e.endCoordinates?.height ?? 260);
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setKeyboardHeight(0);
      }
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    setServiceAddress(activeAddress.line);
    setLocationError(null);
  }, [activeAddress.line]);

  useEffect(() => {
    if (worker || !workerId) {
      setLoading(false);
      return;
    }
    const foundLocal = workers.find((w) => w.id === workerId);
    if (foundLocal) {
      setWorker(foundLocal);
      setLoading(false);
      return;
    }

    let active = true;
    void supabase
      .from('worker_directory')
      .select('*')
      .eq('id', workerId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setWorker((data as Worker | null) ?? null);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [workerId, worker, workers]);

  const activeMonth = availableMonths[monthPageIdx] ?? availableMonths[0];
  const monthCells = useMemo(
    () => buildMonthCells(activeMonth.year, activeMonth.monthIndex),
    [activeMonth.monthIndex, activeMonth.year]
  );

  const selectedDay = useMemo(
    () => selectableDayMap.get(selectedDayKey) ?? null,
    [selectableDayMap, selectedDayKey]
  );

  const effectiveTime = useMemo(() => {
    if (isCustomTime) {
      return `${String(customHour).padStart(2, '0')}:${MINUTES_OPTIONS[customMinuteIdx]} ${customPeriod}`;
    }
    return selectedTime;
  }, [customHour, customMinuteIdx, customPeriod, isCustomTime, selectedTime]);

  const charCount = useMemo(() => issueDescription.trim().length, [issueDescription]);
  const charsValid = charCount >= 50;

  const scrollIssueIntoView = () => {
    const targetY = Math.max(0, issueSectionYRef.current - 28);
    scrollRef.current?.scrollTo({ y: targetY, animated: true });
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y: targetY, animated: true });
    }, 220);
  };

  const handleSelectDay = (dayKey: string) => {
    const match = selectableDayMap.get(dayKey);
    if (!match) return;
    hapticSelect();
    setSelectedDayKey(dayKey);
    const targetMonthIdx = availableMonths.findIndex(
      (m) => m.year === match.year && m.monthIndex === match.monthIndex
    );
    if (targetMonthIdx >= 0) {
      setMonthPageIdx(targetMonthIdx);
    }
    if (dateError) setDateError(null);
  };

  const handleDetectLocation = async () => {
    hapticLight();
    setDetectingLocation(true);
    setLocationError(null);
    try {
      const { result, error } = await detectCurrentDeviceLocation();
      if (error || !result) {
        setLocationError(error ?? t('errDetectLocationNow'));
        return;
      }
      setServiceAddress(result.address);
      hapticSuccess();
    } finally {
      setDetectingLocation(false);
    }
  };

  const handlePickPhotos = async () => {
    if (photos.length >= 10) return;
    hapticLight();
    setPhotoError(null);
    try {
      const remaining = 10 - photos.length;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 0.75,
      });
      if (!result.canceled && result.assets.length > 0) {
        const selected = result.assets.map((asset) => ({ ...asset, id: randomUUID() }));
        setPhotos((prev) => [...prev, ...selected].slice(0, 10));
        hapticSuccess();
      }
    } catch {
      setPhotoError(t('directPhotoFailed'));
    }
  };

  const handleRemovePhoto = (index: number) => {
    hapticLight();
    setPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleConfirm = async () => {
    if (submittingRef.current || !bookingSupport.data) return;
    Keyboard.dismiss();
    setSubmitError(null);
    const nextDateErr = !selectedDay ? t('errSelectDate') : null;
    const timeParts = /^(\d{2}):(\d{2}) (AM|PM)$/.exec(effectiveTime);
    const hour = timeParts ? (Number(timeParts[1]) % 12) + (timeParts[3] === 'PM' ? 12 : 0) : 0;
    const appointment = selectedDay && timeParts
      ? parseBookingSchedule(selectedDay.key, `${String(hour).padStart(2, '0')}:${timeParts[2]}`)
      : null;
    const nextTimeErr = !appointment || Date.parse(appointment) <= Date.now() ? t('directFutureSchedule') : null;
    const cleanAddr = sanitizeTextInput(serviceAddress);
    const area = sanitizeTextInput(approximateArea);
    const nextLocErr = cleanAddr.length < 5 ? t('errLocationRequired') : null;
    const nextAreaErr = !area || area.toLocaleLowerCase() === cleanAddr.toLocaleLowerCase() ? t('directAreaRequired') : null;
    const nextDescErr = charCount < 50 ? t('errDescriptionMinWords') : null;

    setDateError(nextDateErr);
    setTimeError(nextTimeErr);
    setLocationError(nextLocErr);
    setAreaError(nextAreaErr);
    setDescriptionError(nextDescErr);

    if (nextDateErr || nextTimeErr || nextLocErr || nextAreaErr || nextDescErr) {
      if (nextDateErr || nextTimeErr) {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      } else {
        scrollIssueIntoView();
      }
      return;
    }

    if (!worker || !profile || hiring.data !== true) return;

    hapticLight();
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const brief = sanitizeTextInput(issueDescription);
      const signature = JSON.stringify([worker.id, brief, area, cleanAddr, appointment, contactPreference, photos.map((photo) => photo.id)]);
      if (submission.current?.signature !== signature) {
        submission.current = { signature, key: randomUUID(), uploaded: new Set() };
      }
      const attempt = submission.current;
      const issuePhotos: string[] = [];
      for (const photo of photos) {
        const path = `${profile.id}/${attempt.key}/${photo.id}.jpg`;
        try {
          if (!attempt.uploaded.has(path)) await uploadIssuePhoto(client, path, photo);
          attempt.uploaded.add(path);
        } catch (error) {
          setSubmitError(t(backendErrorCode(error) === 'NoSuchBucket' ? 'directPhotoStorageUnavailable' : 'directPhotoFailed'));
          return;
        }
        issuePhotos.push(path);
      }
      const id = await createDirectBooking(client, {
        request_id: attempt.key, target_worker: worker.id, brief, approximate_area: area,
        exact_address: cleanAddr, appointment, issue_photos: issuePhotos,
        contact_pref: contactPreference,
      });
      hapticSuccess();
      setConfirmedThreadId(id);
    } catch (error) {
      setSubmitError(t(isMissingBackendFeature(error) ? 'directBackendUnavailable' : 'directCreateFailed'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading || conversationId || (fromChat && bookingSupport.loading)) {
    return (
      <View style={[styles.loadingScreen, { paddingTop: insets.top }]}>
        <ConstructionLoader message={t('loadingText')} />
      </View>
    );
  }

  if (!worker) {
    return (
      <View style={[styles.unavailable, { paddingTop: insets.top + Spacing.xl }]}>
        <StatusBanner message={t('directWorkerUnavailable')} tone="info" />
        <Button label={t('back')} variant="outline" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')} />
      </View>
    );
  }

  if (submitting) {
    return (
      <View style={[styles.loadingScreen, { paddingTop: insets.top }]}>
        <ConstructionLoader message={t('sendingBookingRequest')} size="lg" />
      </View>
    );
  }

  if (confirmedThreadId && worker && selectedDay) {
    return (
      <View
        style={[
          styles.confirmedRoot,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
        ]}>
        <View style={styles.confirmedIcon}>
          <CheckCircle2 size={38} color={Colors.success} strokeWidth={2.2} />
        </View>
        <Text style={styles.confirmedTitle}>{t('bookingRequested')}</Text>
        <Text style={styles.confirmedSubtitle}>
          {t('directRequestSubmitted')}
        </Text>

        <Card surface="secondary" radius="lg" padding="lg" style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('professionalLabel')}</Text>
            <Text numberOfLines={2} style={styles.summaryValue}>
              {worker.full_name}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('scheduleLabel')}</Text>
            <Text numberOfLines={2} style={styles.summaryValue}>
              {selectedDay.label} • {effectiveTime}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('locationLabel')}</Text>
            <Text numberOfLines={3} style={styles.summaryValue}>
              {serviceAddress}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{t('hourlyRateLabel')}</Text>
            <Text style={styles.summaryValue}>
              {formatLkr(Number(worker.hourly_rate_lkr))}
              {t('perHr')}
            </Text>
          </View>
        </Card>

        <View style={styles.confirmedActions}>
          <Button
            label={t('openChat')}
            onPress={() =>
              router.replace({ pathname: '/chat/[id]', params: { id: confirmedThreadId, direct: '1' } })
            }
          />
          <Button
            label={t('backToHome')}
            variant="outline"
            onPress={() => router.replace('/(tabs)')}
          />
        </View>
      </View>
    );
  }

  const rateFormatted = formatLkr(Number(worker.hourly_rate_lkr));
  const todayKey = upcomingDays[0].key;
  const tomorrowKey = upcomingDays[1]?.key;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => {
            hapticLight();
            if (router.canGoBack()) router.back();
            else router.replace('/(tabs)/explore');
          }}
          style={styles.backBtn}
          hitSlop={8}>
          <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
        </Pressable>
        <Text style={styles.topTitle}>{t('bookServiceTitle')}</Text>
        <View style={styles.topBarSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 56 : 0}>
        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom + 28, keyboardHeight > 0 ? keyboardHeight + 40 : 28) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          <StatusBanner message={submitError} />
          {hiring.data === false ? <StatusBanner tone="info" message={t('directWorkerUnavailable')} /> : null}
          {hiring.failed ? <Button label={t('retry')} variant="outline" onPress={() => void hiring.refresh(true)} /> : null}
          {bookingSupport.failed ? <>
            <StatusBanner message={t(bookingSupport.unavailable ? 'directBackendUnavailable' : 'directReadFailed')} tone="info" />
            <Button label={t('retry')} variant="outline" loading={bookingSupport.refreshing}
              onPress={() => void bookingSupport.refresh(true)} />
          </> : null}
          {fromChat && bookingSupport.data && !conversationId
            ? <StatusBanner message={t('directChatNeedsRequest')} tone="info" /> : null}
          {/* Worker Summary Card */}
          {worker ? (
            <View style={styles.workerCard}>
              <View style={styles.avatarContainer}>
                <View style={styles.portraitWrap}>
                  {worker.avatar_url ? (
                    <Image
                      source={{ uri: worker.avatar_url }}
                      style={styles.portraitImg}
                      contentFit="cover"
                      cachePolicy="memory-disk"
                    />
                  ) : (
                    <Text style={styles.portraitFallback}>
                      {worker.full_name.slice(0, 2).toUpperCase()}
                    </Text>
                  )}
                </View>
                {hiring.data ? <View style={styles.onlineDot} /> : null}
              </View>

              <View style={styles.workerMeta}>
                <View style={styles.workerTopLine}>
                  <View style={styles.nameRow}>
                    <Text numberOfLines={1} style={styles.workerName}>
                      {worker.full_name}
                    </Text>
                    {worker.is_verified ? (
                      <BadgeCheck size={16} color={Colors.primaryBright} strokeWidth={2.3} />
                    ) : null}
                  </View>
                  <View style={styles.ratePill}>
                    <Text style={styles.ratePillText}>
                      {rateFormatted}
                      {t('perHr')}
                    </Text>
                  </View>
                </View>

                <Text numberOfLines={1} style={styles.workerRoleLine}>
                  {worker.category?.name ?? 'Expert'} • {worker.location_area}
                </Text>

                <View style={styles.workerStatsLine}>
                  <View style={styles.ratingBadge}>
                    <Star size={11} color={Colors.amber} fill={Colors.amber} />
                    <Text style={styles.ratingText}>
                      {formatWorkerRating(worker.rating, worker.completed_jobs)}
                    </Text>
                  </View>
                  <Text style={styles.jobsCountText}>
                    {worker.completed_jobs} {t('jobsDone')}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}

          {/* 1. Redesigned Select Date (Clean Calendar Grid + Quick Pills) */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t('selectDate')}</Text>
              <Text style={styles.sectionSub}>{selectedDay?.label ?? ''}</Text>
            </View>

            <View style={[styles.calendarCard, dateError && styles.fieldBoxError]}>
              {/* Quick shortcuts */}
              <View style={styles.quickDateRow}>
                {[
                  { key: todayKey, label: t('timelineToday') },
                  ...(tomorrowKey ? [{ key: tomorrowKey, label: t('timelineTomorrow') }] : []),
                  { key: weekendDay.key, label: t('thisWeekendLabel') },
                ].map((opt) => {
                  const active = selectedDayKey === opt.key;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => handleSelectDay(opt.key)}
                      style={[styles.quickDatePill, active && styles.quickDatePillActive]}>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[
                          styles.quickDateText,
                          active && styles.quickDateTextActive,
                        ]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Month Header */}
              <View style={styles.calHeader}>
                <View style={styles.calMonthLeft}>
                  <Calendar size={15} color={Colors.primaryBright} />
                  <Text style={styles.calMonthTitle}>{activeMonth.label}</Text>
                </View>
                <View style={styles.calNavBtns}>
                  <Pressable
                    onPress={() => {
                      if (monthPageIdx > 0) {
                        hapticSelect();
                        setMonthPageIdx((i) => i - 1);
                      }
                    }}
                    disabled={monthPageIdx === 0}
                    style={[styles.calNavBtn, monthPageIdx === 0 && styles.calNavBtnDisabled]}
                    hitSlop={6}>
                    <ChevronLeft size={16} color={Colors.textPrimary} />
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      if (monthPageIdx < availableMonths.length - 1) {
                        hapticSelect();
                        setMonthPageIdx((i) => i + 1);
                      }
                    }}
                    disabled={monthPageIdx >= availableMonths.length - 1}
                    style={[
                      styles.calNavBtn,
                      monthPageIdx >= availableMonths.length - 1 && styles.calNavBtnDisabled,
                    ]}
                    hitSlop={6}>
                    <ChevronRight size={16} color={Colors.textPrimary} />
                  </Pressable>
                </View>
              </View>

              {/* Weekday Headers */}
              <View style={styles.calWeekRow}>
                {WEEKDAY_INITIALS.map((w, idx) => (
                  <Text key={`${w}-${idx}`} style={styles.calWeekLabel}>
                    {w}
                  </Text>
                ))}
              </View>

              {/* 7-Col Date Grid */}
              <View style={styles.calGrid}>
                {monthCells.map((cell, idx) => {
                  if (!cell) {
                    return <View key={`empty-${idx}`} style={styles.calCellSlot} />;
                  }
                  const isAllowed = selectableDayMap.has(cell.key);
                  const isSelected = selectedDayKey === cell.key;
                  const isToday = cell.key === todayKey;

                  return (
                    <View key={cell.key} style={styles.calCellSlot}>
                      <Pressable
                        disabled={!isAllowed}
                        onPress={() => handleSelectDay(cell.key)}
                        style={[
                          styles.calCellBtn,
                          isSelected && styles.calCellBtnActive,
                          !isAllowed && styles.calCellBtnDisabled,
                        ]}>
                        <Text
                          style={[
                            styles.calCellNum,
                            isSelected && styles.calCellNumActive,
                            !isAllowed && styles.calCellNumDisabled,
                          ]}>
                          {cell.dayNum}
                        </Text>
                        {isToday && !isSelected ? <View style={styles.calTodayDot} /> : null}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>

            {dateError ? (
              <View style={styles.inlineErrorBox}>
                <Text style={styles.inlineErrorText}>{dateError}</Text>
              </View>
            ) : null}
          </View>

          {/* 2. Select Time */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t('selectTime')}</Text>
              <Text style={styles.sectionSub}>{effectiveTime}</Text>
            </View>

            <View style={[styles.timeSectionWrap, timeError && styles.fieldBoxError]}>
              <View style={styles.timeGrid}>
                {WORKER_AVAILABLE_SLOTS.map((slot) => {
                  const active = !isCustomTime && slot === selectedTime;
                  return (
                    <Pressable
                      key={slot}
                      onPress={() => {
                        hapticSelect();
                        setIsCustomTime(false);
                        setSelectedTime(slot);
                        if (timeError) setTimeError(null);
                      }}
                      style={[styles.timePill, active && styles.timePillActive]}>
                      <Text style={[styles.timeText, active && styles.timeTextActive]}>
                        {slot}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={() => {
                  hapticSelect();
                  setIsCustomTime((prev) => !prev);
                  if (timeError) setTimeError(null);
                }}
                style={[styles.customTimeBtn, isCustomTime && styles.customTimeBtnActive]}>
                <Text
                  style={[
                    styles.customTimeBtnText,
                    isCustomTime && styles.customTimeBtnTextActive,
                  ]}>
                  + {t('customTimeLabel')}
                </Text>
              </Pressable>

              {isCustomTime ? (
                <View style={styles.customTimeAdjuster}>
                  <View style={styles.stepperGroup}>
                    <Pressable
                      onPress={() => {
                        hapticSelect();
                        setCustomHour((h) => (h <= 1 ? 12 : h - 1));
                      }}
                      style={styles.stepBtn}>
                      <Minus size={14} color={Colors.textPrimary} />
                    </Pressable>
                    <Text style={styles.stepValue}>{String(customHour).padStart(2, '0')}</Text>
                    <Pressable
                      onPress={() => {
                        hapticSelect();
                        setCustomHour((h) => (h >= 12 ? 1 : h + 1));
                      }}
                      style={styles.stepBtn}>
                      <Plus size={14} color={Colors.textPrimary} />
                    </Pressable>
                  </View>

                  <Text style={styles.colon}>:</Text>

                  <View style={styles.stepperGroup}>
                    <Pressable
                      onPress={() => {
                        hapticSelect();
                        setCustomMinuteIdx((i) =>
                          i <= 0 ? MINUTES_OPTIONS.length - 1 : i - 1
                        );
                      }}
                      style={styles.stepBtn}>
                      <Minus size={14} color={Colors.textPrimary} />
                    </Pressable>
                    <Text style={styles.stepValue}>{MINUTES_OPTIONS[customMinuteIdx]}</Text>
                    <Pressable
                      onPress={() => {
                        hapticSelect();
                        setCustomMinuteIdx((i) =>
                          i >= MINUTES_OPTIONS.length - 1 ? 0 : i + 1
                        );
                      }}
                      style={styles.stepBtn}>
                      <Plus size={14} color={Colors.textPrimary} />
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => {
                      hapticSelect();
                      setCustomPeriod((p) => (p === 'AM' ? 'PM' : 'AM'));
                    }}
                    style={styles.ampmToggle}>
                    <Text style={styles.ampmText}>{customPeriod}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
            {timeError ? (
              <View style={styles.inlineErrorBox}>
                <Text style={styles.inlineErrorText}>{timeError}</Text>
              </View>
            ) : null}
          </View>

          {/* 3. Service Location + Map without custom location overlay chip */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>{t('locationSection')}</Text>
            <Pressable
              onPress={() => {
                hapticLight();
                setLocationSheetOpen(true);
              }}
              style={[styles.locationCard, locationError && styles.locationCardError]}>
              <Text style={styles.locationAddress} numberOfLines={2}>
                {serviceAddress || t('selectServiceAddress')}
              </Text>
              <View style={styles.locationRightIcons}>
                <MapPin size={17} color={Colors.textSecondary} />
                <ChevronDown size={16} color={Colors.textSecondary} />
              </View>
            </Pressable>

            <Pressable
              onPress={() => void handleDetectLocation()}
              disabled={detectingLocation}
              style={styles.detectExternalBtn}>
              {detectingLocation ? (
                <ActivityIndicator size="small" color={Colors.primaryBright} />
              ) : (
                <LocateFixed size={16} color={Colors.primaryBright} strokeWidth={2.2} />
              )}
              <Text style={styles.detectExternalText}>
                {detectingLocation ? t('detecting') : t('detectLocation')}
              </Text>
            </Pressable>

            <HomeMap
              address={serviceAddress || activeAddress.line}
              latitude={activeAddress.latitude}
              longitude={activeAddress.longitude}
              height={120}
              showAddressChip={false}
            />

            {locationError ? (
              <View style={styles.inlineErrorBox}>
                <Text style={styles.inlineErrorText}>{locationError}</Text>
              </View>
            ) : null}
            <Input label={t('directArea')} placeholder={t('directAreaExample')}
              value={approximateArea} maxLength={120} error={areaError}
              helperText={t('directAreaPrivacy')}
              onChangeText={(value) => { setApproximateArea(value); setAreaError(null); }} />
          </View>

          {/* 4. Issue Description (scrolls into view above keyboard when focused) */}
          <View
            style={styles.sectionBlock}
            onLayout={(e) => {
              issueSectionYRef.current = e.nativeEvent.layout.y;
            }}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t('issueDescription')}</Text>
              <View
                style={[
                  styles.wordCounterPill,
                  charsValid && styles.wordCounterPillValid,
                  Boolean(descriptionError) && styles.wordCounterPillError,
                ]}>
                <Text
                  style={[
                    styles.wordCounterText,
                    charsValid && styles.wordCounterTextValid,
                    Boolean(descriptionError) && styles.wordCounterTextError,
                  ]}>
                  {charCount} / 50 {t('wordsCounterLabel')}
                </Text>
              </View>
            </View>

            <Input
              value={issueDescription}
              onFocus={scrollIssueIntoView}
              onChangeText={(text) => {
                setIssueDescription(text);
                if (descriptionError && text.trim().length >= 50) {
                  setDescriptionError(null);
                }
              }}
              placeholder={t('issuePlaceholder')}
              helperText={t('directSharedDetails')}
              maxLength={4000}
              multiline
              numberOfLines={4}
              error={descriptionError}
            />
          </View>

          {/* 5. Attach Photos */}
          <View style={styles.sectionBlock}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t('photosSection')}</Text>
              <Text style={styles.photoCountText}>{photos.length} / 10</Text>
            </View>

            <View style={styles.photoGrid}>
              {photos.map((photo, idx) => (
                <View key={photo.id} style={styles.photoSlot}>
                  <Image source={{ uri: photo.uri }} style={styles.photoThumb} contentFit="cover" />
                  <Pressable
                    onPress={() => handleRemovePhoto(idx)}
                    style={styles.removePhotoBtn}
                    hitSlop={6}>
                    <X size={11} color={Colors.textInverse} strokeWidth={2.5} />
                  </Pressable>
                </View>
              ))}

              {photos.length < 10 ? (
                <Pressable onPress={() => void handlePickPhotos()} style={styles.addPhotoAction}>
                  <Plus size={18} color={Colors.primaryBright} strokeWidth={2.2} />
                  <Text style={styles.addPhotoText}>{t('addPhotos')}</Text>
                </Pressable>
              ) : null}
            </View>
            <StatusBanner message={photoError} />
          </View>

          {/* 6. Preferred Contact Method */}
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>{t('preferredContactTitle')}</Text>
            <View style={styles.contactPrefList}>
              {(
                [
                  {
                    key: 'in_app',
                    label: t('contactInAppChat'),
                    sub: t('directSharedDetails'),
                    Icon: MessageSquare,
                  },
                  {
                    key: 'phone',
                    label: t('phoneCall'),
                    sub: profile?.phone || '+94 77 ••• ••••',
                    Icon: Phone,
                  },
                  {
                    key: 'whatsapp',
                    label: t('whatsapp'),
                    sub: profile?.phone || '+94 77 ••• ••••',
                    Icon: MessageCircle,
                  },
                ] as const
              ).map((option) => {
                const active = contactPreference === option.key;
                const IconComp = option.Icon;
                return (
                  <Pressable
                    key={option.key}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      hapticSelect();
                      setContactPreference(option.key);
                    }}
                    style={[styles.contactPrefCard, active && styles.contactPrefCardActive]}>
                    <View style={[styles.contactPrefIcon, active && styles.contactPrefIconActive]}>
                      <IconComp
                        size={17}
                        color={active ? Colors.primary : Colors.textSecondary}
                      />
                    </View>
                    <View style={styles.contactPrefCopy}>
                      <Text style={[styles.contactPrefTitle, active && styles.contactPrefTitleActive]}>
                        {option.label}
                      </Text>
                      <Text numberOfLines={1} style={styles.contactPrefSub}>
                        {option.sub}
                      </Text>
                    </View>
                    <View style={[styles.contactPrefRadio, active && styles.contactPrefRadioActive]}>
                      {active ? <Check size={12} color={Colors.textInverse} strokeWidth={3} /> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* 7. Service Details Card */}
          <View style={styles.serviceDetailsCard}>
            <View style={styles.sdHeader}>
              <Text style={styles.sdTitle}>{t('serviceDetailsTitle')}</Text>
            </View>

            <View style={styles.sdRow}>
              <Text style={styles.sdKey}>{t('hourlyRateLabel')}:</Text>
              <Text style={styles.sdVal}>{rateFormatted}</Text>
            </View>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>

      <View style={[styles.stickyFooter, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
        <Pressable
          onPress={() => void handleConfirm()}
          disabled={submitting || !bookingSupport.data || hiring.data !== true}
          style={[styles.confirmFullBtn, !bookingSupport.data && { opacity: 0.5 }]}>
          <Text style={styles.confirmFullBtnText}>{t('directSendRequest')}</Text>
          <ArrowRight size={17} color={Colors.textInverse} strokeWidth={2.2} />
        </Pressable>
        <Text style={styles.totalHintFooter}>
          {t('directQuoteBeforeDeposit')}
        </Text>
      </View>

      <LocationSheet
        visible={locationSheetOpen}
        onClose={() => setLocationSheetOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  unavailable: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.lg,
  },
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
    backgroundColor: Colors.background,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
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
    paddingTop: Spacing.lg,
    gap: Spacing.xl,
  },
  workerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 20,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  avatarContainer: {
    position: 'relative',
  },
  portraitWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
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
    fontSize: 18,
    color: Colors.primary,
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: Colors.background,
  },
  workerMeta: {
    flex: 1,
    gap: 3,
  },
  workerTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  nameRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  workerName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  ratePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
  },
  ratePillText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 11.5,
    color: Colors.primaryBright,
  },
  workerRoleLine: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  workerStatsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 2,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.warningBg,
  },
  ratingText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.textPrimary,
  },
  jobsCountText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textMuted,
  },
  sectionBlock: {
    gap: Spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sectionSub: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  calendarCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  quickDateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  quickDatePill: {
    flex: 1,
    minHeight: 36,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickDatePillActive: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.primaryBright,
  },
  quickDateText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  quickDateTextActive: {
    color: Colors.primary,
  },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  calMonthLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  calMonthTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  calNavBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  calNavBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calNavBtnDisabled: {
    opacity: 0.35,
  },
  calWeekRow: {
    flexDirection: 'row',
  },
  calWeekLabel: {
    width: '14.28%',
    textAlign: 'center',
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textMuted,
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 4,
  },
  calCellSlot: {
    width: '14.28%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  calCellBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  calCellBtnActive: {
    backgroundColor: Colors.primaryBright,
  },
  calCellBtnDisabled: {
    opacity: 0.3,
  },
  calCellNum: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  calCellNumActive: {
    color: Colors.textInverse,
    fontFamily: Typography.fonts.headingBold,
  },
  calCellNumDisabled: {
    color: Colors.textMuted,
  },
  calTodayDot: {
    position: 'absolute',
    bottom: 4,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.primaryBright,
  },
  fieldBoxError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  inlineErrorBox: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  inlineErrorText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
  },
  timeSectionWrap: {
    gap: Spacing.sm,
    borderRadius: 16,
  },
  timeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.sm,
  },
  timePill: {
    width: '48.5%',
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePillActive: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  timeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  timeTextActive: {
    color: Colors.textInverse,
  },
  customTimeBtn: {
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customTimeBtnActive: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.primaryBright,
  },
  customTimeBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  customTimeBtnTextActive: {
    color: Colors.primary,
  },
  customTimeAdjuster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  stepperGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    borderRadius: 12,
    padding: 4,
  },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    minWidth: 24,
    textAlign: 'center',
  },
  colon: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
  },
  ampmToggle: {
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ampmText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderRadius: Radii.input,
    backgroundColor: Colors.surface,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
  },
  locationCardError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  locationAddress: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  locationRightIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detectExternalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
  },
  detectExternalText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  wordCounterPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
  },
  wordCounterPillValid: {
    backgroundColor: Colors.successBg,
  },
  wordCounterPillError: {
    backgroundColor: Colors.dangerBg,
  },
  wordCounterText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  wordCounterTextValid: {
    color: Colors.success,
  },
  wordCounterTextError: {
    color: Colors.danger,
  },
  photoCountText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },
  photoSlot: {
    width: 72,
    height: 72,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  photoThumb: {
    width: '100%',
    height: '100%',
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(11, 19, 36, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPhotoAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    paddingHorizontal: Spacing.lg,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  addPhotoText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  serviceDetailsCard: {
    padding: Spacing.lg,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.sm,
  },
  sdHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  sdTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sdRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  sdKey: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    flexShrink: 0,
  },
  sdVal: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  confirmFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 54,
    borderRadius: Radii.pill,
    backgroundColor: Colors.textPrimary,
  },
  confirmFullBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
  },
  totalHintFooter: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textMuted,
    textAlign: 'center',
    marginTop: 2,
  },
  stickyFooter: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
    gap: 6,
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
    borderRadius: 36,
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
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  summaryLabel: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    flexShrink: 0,
  },
  summaryValue: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  confirmedActions: {
    width: '100%',
    gap: Spacing.md,
  },
  sheetCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactPrefList: {
    gap: Spacing.xs,
  },
  contactPrefCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  contactPrefCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  contactPrefIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactPrefIconActive: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  contactPrefCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  contactPrefTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  contactPrefTitleActive: {
    color: Colors.primary,
  },
  contactPrefSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  contactPrefRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
  },
  contactPrefRadioActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
  },
});
