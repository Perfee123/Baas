import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInRight,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  ZoomIn,
} from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Film,
  FolderOpen,
  Info,
  LocateFixed,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react-native';
import { LocationSheet } from '@/components/home/LocationSheet';
import { Button } from '@/components/ui/Button';
import { getCategoryLabel, type TranslationKey } from '@/constants/translations';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { saveGigCheckoutDraft } from '@/lib/customerPrefs';
import { useLanguage } from '@/context/LanguageContext';
import type { ServiceCategory } from '@/types/database';
import { formatLkr, sanitizeTextInput } from '@/utils/validation';

type PriorityLevel = 'standard' | 'urgent' | 'emergency';
type TimelineOption = 'Today' | 'Tomorrow' | 'This week' | 'Flexible';
type ContactPref = 'phone' | 'whatsapp';

export interface GigCheckoutPayload {
  categoryId: string;
  categorySlug: string;
  categoryName: string;
  title: string;
  description: string;
  address: string;
  minBudgetLkr: number;
  maxBudgetLkr: number;
  priorityLevel: PriorityLevel;
  priorityTitle: string;
  urgencyFeeLkr: number;
  timeline: TimelineOption;
  contactPrefLabel: 'Phone' | 'WhatsApp';
  photoUrls: string[];
}

interface AttachedVideo {
  uri: string;
  durationSec: number | null;
  fileName?: string | null;
}

const MAX_VIDEO_SECONDS = 300; // 5 minutes max

const EXTRA_GIG_CATEGORY: ServiceCategory = {
  id: 'cat-cleaner-extra',
  slug: 'cleaner',
  name: 'Cleaner',
  description: 'Home deep cleaning, kitchen & bathroom sanitization',
  icon_name: 'sparkles',
  base_hourly_rate_lkr: 1500,
  supports_half_hour: true,
  sort_order: 8,
  is_active: true,
  created_at: '2026-01-01T00:00:00.000Z',
};

const PRIORITY_OPTIONS: {
  key: PriorityLevel;
  titleKey: TranslationKey;
  subKey: TranslationKey;
  fee: number;
}[] = [
  {
    key: 'standard',
    titleKey: 'priorityStandard',
    subKey: 'priorityStandardSub',
    fee: 0,
  },
  {
    key: 'urgent',
    titleKey: 'priorityUrgent',
    subKey: 'priorityUrgentSub',
    fee: 500,
  },
  {
    key: 'emergency',
    titleKey: 'priorityEmergency',
    subKey: 'priorityEmergencySub',
    fee: 1000,
  },
];

const TIMELINE_OPTIONS: { key: TimelineOption; labelKey: TranslationKey }[] = [
  { key: 'Today', labelKey: 'timelineToday' },
  { key: 'Tomorrow', labelKey: 'timelineTomorrow' },
  { key: 'This week', labelKey: 'timelineThisWeek' },
  { key: 'Flexible', labelKey: 'timelineFlexible' },
];

const WORKER_PALETTES: Record<
  string,
  { bg: string; shirt: string; hat: string; hatBrim: string; badge: string }
> = {
  electrician: {
    bg: '#FEF3C7',
    shirt: '#1E40AF',
    hat: '#F59E0B',
    hatBrim: '#D97706',
    badge: '#FBBF24',
  },
  plumber: {
    bg: '#DBEAFE',
    shirt: '#2563EB',
    hat: '#1D4ED8',
    hatBrim: '#1E3A8A',
    badge: '#60A5FA',
  },
  carpenter: {
    bg: '#FFEDD5',
    shirt: '#9A3412',
    hat: '#EA580C',
    hatBrim: '#C2410C',
    badge: '#FDBA74',
  },
  painter: {
    bg: '#E0E7FF',
    shirt: '#0F766E',
    hat: '#4F46E5',
    hatBrim: '#3730A3',
    badge: '#818CF8',
  },
  gardener: {
    bg: '#D1FAE5',
    shirt: '#047857',
    hat: '#10B981',
    hatBrim: '#065F46',
    badge: '#6EE7B7',
  },
  contractor: {
    bg: '#FEF3C7',
    shirt: '#334155',
    hat: '#F59E0B',
    hatBrim: '#B45309',
    badge: '#FDE68A',
  },
  'ac-technician': {
    bg: '#CCFBF1',
    shirt: '#0F766E',
    hat: '#0284C7',
    hatBrim: '#0369A1',
    badge: '#5EEAD4',
  },
  cleaner: {
    bg: '#E0F2FE',
    shirt: '#0284C7',
    hat: '#38BDF8',
    hatBrim: '#0369A1',
    badge: '#BAE6FD',
  },
};

function formatVideoDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

/**
 * Worker/person SVG icon shown in front of each service category in Post a Gig.
 */
function ServiceWorkerIcon({
  slug,
  active,
  size = 36,
}: {
  slug: string;
  active?: boolean;
  size?: number;
}) {
  const palette = WORKER_PALETTES[slug] ?? {
    bg: '#EFF6FF',
    shirt: Colors.primary,
    hat: Colors.primaryBright,
    hatBrim: Colors.primary,
    badge: '#93C5FD',
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <Circle
        cx="20"
        cy="20"
        r="19"
        fill={active ? '#FFFFFF' : palette.bg}
        stroke={active ? Colors.primaryBright : 'transparent'}
        strokeWidth="1.5"
      />
      <Path
        d="M9 34.5C9.8 28.4 14.3 25.5 20 25.5C25.7 25.5 30.2 28.4 31 34.5"
        fill={palette.shirt}
      />
      <Path d="M16.5 25.8L20 30L23.5 25.8" fill={palette.badge} />
      <Rect x="17.8" y="21.5" width="4.4" height="4.5" rx="2" fill="#FDBA74" />
      <Circle cx="20" cy="17.5" r="5.5" fill="#FED7AA" />
      <Path
        d="M14 16C14 12.2 16.6 9.8 20 9.8C23.4 9.8 26 12.2 26 16H14Z"
        fill={palette.hat}
      />
      <Rect x="12.5" y="15.2" width="15" height="2.4" rx="1.2" fill={palette.hatBrim} />
      <Rect x="18.7" y="11" width="2.6" height="3.2" rx="1" fill="#FFFFFF" opacity={0.85} />
    </Svg>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function CategorySelectCard({
  cat,
  label,
  perHrLabel,
  active,
  onSelect,
}: {
  cat: ServiceCategory;
  label: string;
  perHrLabel: string;
  active: boolean;
  onSelect: () => void;
}) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      onPress={onSelect}
      onPressIn={() => {
        scale.value = withSpring(0.97, { damping: 16, stiffness: 280 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 16, stiffness: 280 });
      }}
      style={[styles.serviceCard, active && styles.serviceCardActive, animStyle]}>
      <ServiceWorkerIcon slug={cat.slug} active={active} size={36} />
      <View style={styles.serviceCardCopy}>
        <Text
          numberOfLines={2}
          style={[styles.serviceCardText, active && styles.serviceCardTextActive]}>
          {label}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.serviceRateText, active && styles.serviceRateTextActive]}>
          {formatLkr(Number(cat.base_hourly_rate_lkr))}
          {perHrLabel}
        </Text>
      </View>
      <View style={[styles.serviceCheckSlot, active && styles.serviceCheckSlotActive]}>
        {active ? <Check size={11} color={Colors.textInverse} strokeWidth={3} /> : null}
      </View>
    </AnimatedPressable>
  );
}

export default function PostGigScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { duplicateId, editId } = useLocalSearchParams<{
    duplicateId?: string;
    editId?: string;
  }>();
  const { language, t } = useLanguage();
  const { profile } = useAuth();
  const { categories, activeAddress, jobs, createGig, updateGig } = useAppState();
  const isEditMode = Boolean(editId);

  const gigCategories = useMemo(() => {
    const hasCleaner = categories.some(
      (c) => c.slug === 'cleaner' || c.name.toLowerCase().includes('clean')
    );
    return hasCleaner ? categories : [...categories, EXTRA_GIG_CATEGORY];
  }, [categories]);

  const scrollRef = useRef<ScrollView>(null);
  const scrollYRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const focusedInputRef = useRef<TextInput | null>(null);
  const titleInputRef = useRef<TextInput>(null);
  const descInputRef = useRef<TextInput>(null);
  const notesInputRef = useRef<TextInput>(null);
  const minBudgetRef = useRef<TextInput>(null);
  const maxBudgetRef = useRef<TextInput>(null);
  const isKeyboardOpenRef = useRef(false);
  const prevActiveAddressLineRef = useRef(activeAddress.line);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1 state
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    gigCategories[0]?.id ?? ''
  );
  const [title, setTitle] = useState('');
  const [titleFocused, setTitleFocused] = useState(false);
  const [description, setDescription] = useState('');
  const [descFocused, setDescFocused] = useState(false);
  const [descHeight, setDescHeight] = useState(104);
  const [address, setAddress] = useState(activeAddress.line);
  const [detecting, setDetecting] = useState(false);
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);

  // Step 2 state
  const [photos, setPhotos] = useState<string[]>([]);
  const [videoAsset, setVideoAsset] = useState<AttachedVideo | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [minBudgetInput, setMinBudgetInput] = useState('3000');
  const [maxBudgetInput, setMaxBudgetInput] = useState('5000');
  const [minBudgetFocused, setMinBudgetFocused] = useState(false);
  const [maxBudgetFocused, setMaxBudgetFocused] = useState(false);
  const [priorityLevel, setPriorityLevel] = useState<PriorityLevel>('standard');

  // Step 3 state
  const [additionalNotes, setAdditionalNotes] = useState('');
  const [notesFocused, setNotesFocused] = useState(false);
  const [notesHeight, setNotesHeight] = useState(88);
  const [timeline, setTimeline] = useState<TimelineOption>('Today');
  const [contactPref, setContactPref] = useState<ContactPref>('phone');
  const [offerNotifications, setOfferNotifications] = useState(true);

  // Step 4 state
  const [agreedTerms, setAgreedTerms] = useState(true);

  // Inline errors
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descError, setDescError] = useState<string | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [termsError, setTermsError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [published, setPublished] = useState(false);

  // Keep ScrollView at top whenever navigating between steps
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    });
    return () => cancelAnimationFrame(id);
  }, [step]);

  const scrollInputIntoView = useCallback((input: TextInput | null) => {
    focusedInputRef.current = input;
    if (!input || !scrollRef.current) return;
    const kbH = keyboardHeightRef.current;
    if (kbH <= 0) return;
    setTimeout(() => {
      if (!focusedInputRef.current || !scrollRef.current) return;
      focusedInputRef.current.measureInWindow((_x, y, _w, h) => {
        const winH = Dimensions.get('window').height;
        const safeFloor = winH - kbH - 28;
        const inputBottom = y + h;
        if (inputBottom > safeFloor) {
          const delta = inputBottom - safeFloor;
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current + delta),
            animated: true,
          });
        }
      });
    }, 90);
  }, []);

  // Blur active inputs when soft keyboard is dismissed so re-tapping always reopens keyboard
  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        isKeyboardOpenRef.current = true;
        const nextH = e.endCoordinates?.height ?? 280;
        keyboardHeightRef.current = nextH;
        setKeyboardHeight(nextH);
        if (focusedInputRef.current) {
          scrollInputIntoView(focusedInputRef.current);
        }
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        isKeyboardOpenRef.current = false;
        keyboardHeightRef.current = 0;
        setKeyboardHeight(0);
        focusedInputRef.current = null;
        titleInputRef.current?.blur();
        descInputRef.current?.blur();
        notesInputRef.current?.blur();
        minBudgetRef.current?.blur();
        maxBudgetRef.current?.blur();
      }
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollInputIntoView]);

  useEffect(() => {
    if (!selectedCategoryId && gigCategories.length > 0) {
      setSelectedCategoryId(gigCategories[0].id);
    }
  }, [gigCategories, selectedCategoryId]);

  useEffect(() => {
    if (activeAddress.line !== prevActiveAddressLineRef.current) {
      prevActiveAddressLineRef.current = activeAddress.line;
      setAddress(activeAddress.line);
      setLocationError(null);
    }
  }, [activeAddress.line]);

  useEffect(() => {
    const sourceId = editId || duplicateId;
    if (!sourceId) return;
    const source = jobs.find((j) => j.id === sourceId);
    if (!source) return;
    setSelectedCategoryId(source.categoryId || gigCategories[0]?.id || '');
    setTitle(source.title);
    setDescription(source.description);
    setAddress(source.address);
    const baseBudget = source.budgetLkr ?? source.hourlyRateLkr * 2;
    setMinBudgetInput(String(baseBudget));
    setMaxBudgetInput(String(baseBudget + 2000));
    if (source.photoUrls?.length) {
      setPhotos(source.photoUrls);
    }
  }, [duplicateId, editId, gigCategories, jobs]);

  const focusInputReliably = useCallback((ref: React.RefObject<TextInput | null>) => {
    const node = ref.current;
    if (!node) return;
    if (node.isFocused() && !isKeyboardOpenRef.current) {
      node.blur();
      requestAnimationFrame(() => {
        node.focus();
      });
    } else {
      node.focus();
    }
  }, []);

  const selectedCategory = useMemo(
    () => gigCategories.find((c) => c.id === selectedCategoryId) ?? gigCategories[0],
    [gigCategories, selectedCategoryId]
  );

  const minBudget = Number(minBudgetInput.replace(/\D/g, '')) || 0;
  const maxBudget = Number(maxBudgetInput.replace(/\D/g, '')) || 0;
  const selectedPriority =
    PRIORITY_OPTIONS.find((p) => p.key === priorityLevel) ?? PRIORITY_OPTIONS[0];
  const selectedPriorityLabel = t(selectedPriority.titleKey);
  const activeTimelineOption =
    TIMELINE_OPTIONS.find((opt) => opt.key === timeline) ?? TIMELINE_OPTIONS[0];
  const timelineDisplay = t(activeTimelineOption.labelKey);

  const handleDetectLocation = async () => {
    setDetecting(true);
    setLocationError(null);
    try {
      const enabled = await Location.hasServicesEnabledAsync();
      if (!enabled) {
        setLocationError(t('errLocationServices'));
        return;
      }
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationError(t('errLocationDenied'));
        return;
      }
      const pos =
        (await Location.getLastKnownPositionAsync()) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const geo = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      const place = geo[0];
      if (place) {
        const formatted = [
          place.streetNumber,
          place.street || place.name,
          place.district || place.city,
          'Sri Lanka',
        ]
          .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i)
          .join(', ');
        if (formatted) {
          setAddress(formatted);
          return;
        }
      }
      setAddress(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}, Colombo`);
    } catch {
      setLocationError(t('errLocationDetect'));
    } finally {
      setDetecting(false);
    }
  };

  const handlePickPhotos = async () => {
    if (photos.length >= 10) return;
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 10 - photos.length,
        quality: 0.75,
      });
      if (!result.canceled && result.assets.length > 0) {
        setPhotos((prev) => [...prev, ...result.assets.map((a) => a.uri)].slice(0, 10));
      }
    } catch {
      // ignore
    }
  };

  const applyPickedVideo = (asset: ImagePicker.ImagePickerAsset) => {
    const durationSec =
      typeof asset.duration === 'number' && asset.duration > 0
        ? Math.round(asset.duration / 1000)
        : null;
    if (durationSec !== null && durationSec > MAX_VIDEO_SECONDS) {
      setVideoError(t('errVideoMax5Min'));
      return;
    }
    setVideoError(null);
    setVideoAsset({
      uri: asset.uri,
      durationSec,
      fileName: asset.fileName,
    });
  };

  const handleRecordVideo = async () => {
    setVideoError(null);
    try {
      const camPerm = await ImagePicker.requestCameraPermissionsAsync();
      if (camPerm.granted) {
        const result = await ImagePicker.launchCameraAsync({
          mediaTypes: ['videos'],
          videoMaxDuration: MAX_VIDEO_SECONDS,
          quality: 0.6,
        });
        if (!result.canceled && result.assets.length > 0) {
          applyPickedVideo(result.assets[0]);
        }
        return;
      }
      setVideoError(t('errCameraPerm'));
    } catch {
      await handlePickVideoFromLibrary();
    }
  };

  const handlePickVideoFromLibrary = async () => {
    setVideoError(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setVideoError(t('errMediaPerm'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        videoMaxDuration: MAX_VIDEO_SECONDS,
        quality: 0.6,
      });
      if (!result.canceled && result.assets.length > 0) {
        applyPickedVideo(result.assets[0]);
      }
    } catch {
      setVideoError(t('errVideoAttach'));
    }
  };

  const handleNextStep = () => {
    Keyboard.dismiss();

    if (step === 1) {
      const cleanTitle = sanitizeTextInput(title);
      const cleanDesc = sanitizeTextInput(description);
      const cleanAddr = sanitizeTextInput(address);
      const tErr = cleanTitle.length < 4 ? t('errGigTitle') : null;
      const dErr = cleanDesc.length < 20 ? t('errGigDescMin') : null;
      const lErr = cleanAddr.length < 5 ? t('errLocationRequired') : null;

      setTitleError(tErr);
      setDescError(dErr);
      setLocationError(lErr);
      if (tErr || dErr || lErr) return;
      setStep(2);
      return;
    }

    if (step === 2) {
      if (minBudget < 500 || maxBudget < minBudget) {
        setBudgetError(t('errBudgetRange'));
        return;
      }
      setBudgetError(null);
      setStep(3);
      return;
    }

    if (step === 3) {
      setStep(4);
    }
  };

  const handleBackStep = () => {
    Keyboard.dismiss();
    if (step > 1) {
      setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
    } else {
      router.back();
    }
  };

  const handlePublish = async () => {
    if (!agreedTerms) {
      setTermsError(t('errAcceptTos'));
      requestAnimationFrame(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      });
      return;
    }
    if (!selectedCategory) return;

    setTermsError(null);
    const cleanTitle = sanitizeTextInput(title);
    const cleanAddr = sanitizeTextInput(address);
    const extraNote = sanitizeTextInput(additionalNotes);
    const fullDesc = extraNote
      ? `${sanitizeTextInput(description)}\n\nNote: ${extraNote}`
      : sanitizeTextInput(description);
    const contactLabel: 'Phone' | 'WhatsApp' =
      contactPref === 'whatsapp' ? 'WhatsApp' : 'Phone';

    if (isEditMode && editId) {
      setSubmitting(true);
      try {
        updateGig(editId, {
          category: selectedCategory,
          title: cleanTitle,
          description: fullDesc,
          address: cleanAddr,
          budgetLkr: minBudget,
          scheduledDateLabel: timelineDisplay,
          scheduledTimeLabel: contactPref === 'whatsapp' ? t('whatsapp') : t('phoneCall'),
          photoUrls: photos,
        });
        setPublished(true);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Urgent (LKR 500) & Emergency (LKR 1,000) must be paid before posting the gig out
    if (selectedPriority.fee > 0) {
      const payload: GigCheckoutPayload = {
        categoryId: selectedCategory.id,
        categorySlug: selectedCategory.slug,
        categoryName: getCategoryLabel(selectedCategory.slug, selectedCategory.name, language),
        title: cleanTitle,
        description: fullDesc,
        address: cleanAddr,
        minBudgetLkr: minBudget,
        maxBudgetLkr: maxBudget,
        priorityLevel,
        priorityTitle: selectedPriorityLabel,
        urgencyFeeLkr: selectedPriority.fee,
        timeline,
        contactPrefLabel: contactLabel,
        photoUrls: photos,
      };
      if (!profile) return;
      setSubmitting(true);
      try {
        const draftId = await saveGigCheckoutDraft(profile.id, payload);
        router.push({ pathname: '/checkout', params: { mode: 'gig', draftId } });
      } catch {
        setTermsError(t('missingGigDetailsSub'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      await createGig({
        category: selectedCategory,
        title: cleanTitle,
        description: fullDesc,
        address: cleanAddr,
        budgetLkr: minBudget,
        priorityBoost: false,
        priorityBoostLkr: 0,
        photoUrls: photos,
        scheduledDateLabel: timelineDisplay,
        scheduledTimeLabel: contactPref === 'whatsapp' ? t('whatsapp') : t('phoneCall'),
        paymentStatus: 'unpaid',
      });
      setPublished(true);
    } finally {
      setSubmitting(false);
    }
  };

  if (published) {
    return (
      <View
        style={[
          styles.publishedRoot,
          { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + Spacing.xl },
        ]}>
        <Animated.View entering={ZoomIn.duration(260)} style={styles.publishedIcon}>
          <CheckCircle2 size={40} color={Colors.success} strokeWidth={2.2} />
        </Animated.View>
        <Animated.Text entering={FadeInDown.delay(60).duration(220)} style={styles.publishedTitle}>
          {isEditMode ? t('gigUpdatedTitle') : t('gigPublishedTitle')}
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(110).duration(220)} style={styles.publishedSub}>
          {isEditMode ? t('gigUpdatedSub') : t('gigPublishedSub')}
        </Animated.Text>
        <Animated.View entering={FadeInDown.delay(150).duration(220)} style={styles.publishedActions}>
          <Button
            label={t('viewBookingsAndGigs')}
            onPress={() => router.replace('/(tabs)/bookings')}
          />
          <Button
            label={t('backToHome')}
            variant="outline"
            onPress={() => router.replace('/(tabs)')}
          />
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      {/* Top Bar + 4-Step Progress */}
      <View style={styles.topHeader}>
        <View style={styles.topBar}>
          <Pressable onPress={handleBackStep} style={styles.circleIconBtn} hitSlop={8}>
            <ArrowLeft size={19} color={Colors.textPrimary} strokeWidth={2} />
          </Pressable>
          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.topTitle}>
            {step === 4
              ? t('reviewYourGig')
              : isEditMode
                ? t('editGigTitle')
                : t('postGigTitle')}
          </Text>
          <Pressable onPress={() => router.back()} style={styles.circleIconBtn} hitSlop={8}>
            <X size={19} color={Colors.textPrimary} strokeWidth={2} />
          </Pressable>
        </View>

        <View style={styles.progressRow}>
          {[1, 2, 3, 4].map((seg) => (
            <Animated.View
              key={seg}
              layout={LinearTransition.duration(180)}
              style={[styles.progressSeg, seg <= step && styles.progressSegActive]}
            />
          ))}
          <Text style={styles.progressCount}>{step}/4</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scrollRef}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={16}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingBottom: Math.max(
                insets.bottom + 24,
                keyboardHeight > 0 ? keyboardHeight + 96 : 24
              ),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {step === 1 ? (
            <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
              {/* Service Category selector with worker/person icons in front & zero layout shift */}
              <View style={styles.sectionBlock}>
                <Text style={styles.groupLabel}>{t('selectCategory')}</Text>
                <View style={styles.serviceGrid}>
                  {gigCategories.map((cat) => (
                    <CategorySelectCard
                      key={cat.id}
                      cat={cat}
                      label={getCategoryLabel(cat.slug, cat.name, language)}
                      perHrLabel={t('perHr')}
                      active={selectedCategory?.id === cat.id}
                      onSelect={() => setSelectedCategoryId(cat.id)}
                    />
                  ))}
                </View>
              </View>

              {/* Gig Title */}
              <View style={styles.sectionBlock}>
                <Text style={styles.groupLabel}>{t('gigTitleLabel')}</Text>
                <Pressable
                  onPress={() => focusInputReliably(titleInputRef)}
                  style={[
                    styles.titleInputBox,
                    titleFocused && styles.inputBoxFocused,
                    Boolean(titleError) && styles.inputBoxError,
                  ]}>
                  <TextInput
                    ref={titleInputRef}
                    value={title}
                    onChangeText={(txt) => {
                      setTitle(txt);
                      if (titleError) setTitleError(null);
                    }}
                    placeholder={t('gigTitlePlaceholder')}
                    placeholderTextColor={Colors.textMuted}
                    cursorColor={Colors.primaryBright}
                    selectionColor="rgba(37, 99, 235, 0.22)"
                    returnKeyType="next"
                    onSubmitEditing={() => focusInputReliably(descInputRef)}
                    onFocus={() => {
                      setTitleFocused(true);
                      scrollInputIntoView(titleInputRef.current);
                    }}
                    onBlur={() => setTitleFocused(false)}
                    style={styles.titleTextInput}
                  />
                </Pressable>
                {titleError ? (
                  <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                    <AlertCircle size={14} color={Colors.danger} />
                    <Text style={styles.errorText}>{titleError}</Text>
                  </Animated.View>
                ) : null}
              </View>

              {/* Auto-scaling Description Box */}
              <View style={styles.sectionBlock}>
                <View style={styles.labelRow}>
                  <Text style={[styles.groupLabel, styles.flexLabel]}>{t('describeIssue')}</Text>
                  <Text
                    style={[
                      styles.charCount,
                      description.trim().length >= 20 && styles.charCountValid,
                    ]}>
                    {description.trim().length}/20 {t('charsMin')}
                  </Text>
                </View>
                <Pressable
                  onPress={() => focusInputReliably(descInputRef)}
                  style={[
                    styles.descInputBox,
                    descFocused && styles.inputBoxFocused,
                    Boolean(descError) && styles.inputBoxError,
                  ]}>
                  <TextInput
                    ref={descInputRef}
                    value={description}
                    onChangeText={(txt) => {
                      setDescription(txt);
                      if (descError && txt.trim().length >= 20) setDescError(null);
                    }}
                    placeholder={t('issueDescPlaceholder')}
                    placeholderTextColor={Colors.textMuted}
                    cursorColor={Colors.primaryBright}
                    selectionColor="rgba(37, 99, 235, 0.22)"
                    multiline
                    scrollEnabled={descHeight >= 280}
                    onContentSizeChange={(e) => {
                      const nextH = Math.ceil(e.nativeEvent.contentSize.height) + 18;
                      setDescHeight(Math.min(280, Math.max(104, nextH)));
                    }}
                    onFocus={() => {
                      setDescFocused(true);
                      scrollInputIntoView(descInputRef.current);
                    }}
                    onBlur={() => setDescFocused(false)}
                    style={[styles.descTextInput, { height: descHeight }]}
                  />
                </Pressable>
                {descError ? (
                  <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                    <AlertCircle size={14} color={Colors.danger} />
                    <Text style={styles.errorText}>{descError}</Text>
                  </Animated.View>
                ) : null}
              </View>

              {/* Service Location with icon on the LEFT */}
              <View style={styles.sectionBlock}>
                <Text style={styles.groupLabel}>{t('locationSection')}</Text>
                <Pressable
                  onPress={() => setLocationSheetOpen(true)}
                  style={[styles.locationCard, locationError && styles.locationCardError]}>
                  <View style={styles.locationIconLeft}>
                    <MapPin
                      size={18}
                      color={locationError ? Colors.danger : Colors.primaryBright}
                      strokeWidth={2.2}
                    />
                  </View>
                  <Text numberOfLines={2} style={styles.locationText}>
                    {address}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleDetectLocation()}
                  disabled={detecting}
                  style={styles.detectExternalBtn}>
                  {detecting ? (
                    <ActivityIndicator size="small" color={Colors.primaryBright} />
                  ) : (
                    <LocateFixed size={16} color={Colors.primaryBright} strokeWidth={2.2} />
                  )}
                  <Text numberOfLines={1} style={styles.detectExternalText}>
                    {detecting ? t('detecting') : t('detectLocation')}
                  </Text>
                </Pressable>
                {locationError ? (
                  <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                    <AlertCircle size={14} color={Colors.danger} />
                    <Text style={styles.errorText}>{locationError}</Text>
                  </Animated.View>
                ) : null}
              </View>
            </Animated.View>
          ) : null}

          {step === 2 ? (
            <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
              {/* Add Pictures (Max 10) */}
              <View style={styles.sectionBlock}>
                <View style={styles.labelRow}>
                  <Text style={[styles.groupLabel, styles.flexLabel]}>{t('addPicturesMax')}</Text>
                  <Text style={styles.charCount}>{photos.length} / 10</Text>
                </View>

                {photos.length === 0 ? (
                  <Animated.View entering={FadeInDown.duration(180)}>
                    <Pressable
                      onPress={() => void handlePickPhotos()}
                      style={styles.emptyAddPhotoCard}>
                      <View style={styles.enlargedAddBadge}>
                        <Plus size={32} color={Colors.textInverse} strokeWidth={2.5} />
                      </View>
                      <View style={styles.emptyAddCopy}>
                        <Text style={styles.emptyAddTitle}>{t('addPhotos')}</Text>
                        <Text style={styles.emptyAddSub}>{t('tapToUploadPhotos')}</Text>
                      </View>
                      <Camera size={22} color={Colors.primary} strokeWidth={1.9} />
                    </Pressable>
                  </Animated.View>
                ) : (
                  <Animated.View layout={LinearTransition.duration(180)} style={styles.photoGrid}>
                    {photos.map((uri, idx) => (
                      <Animated.View
                        key={`${uri}-${idx}`}
                        entering={ZoomIn.duration(180)}
                        style={styles.photoSlot}>
                        <Image source={{ uri }} style={styles.photoThumb} contentFit="cover" />
                        <Pressable
                          onPress={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                          style={styles.removePhotoBtn}
                          hitSlop={6}>
                          <X size={12} color={Colors.textInverse} strokeWidth={2.5} />
                        </Pressable>
                      </Animated.View>
                    ))}

                    {photos.length < 10 ? (
                      <Pressable onPress={() => void handlePickPhotos()} style={styles.addSlot}>
                        <Plus size={32} color={Colors.primaryBright} strokeWidth={2.4} />
                      </Pressable>
                    ) : null}
                  </Animated.View>
                )}

                <Text style={styles.proTip}>{t('proTipPhotos')}</Text>
              </View>

              {/* Record a video (optional, max 5 mins / 300s) */}
              <Animated.View entering={FadeInDown.delay(40).duration(200)} style={styles.videoCard}>
                <View style={styles.videoLeft}>
                  <View style={styles.videoIconBadge}>
                    <Video size={19} color={Colors.primaryBright} strokeWidth={2.1} />
                  </View>
                  <View style={styles.videoCopy}>
                    <View style={styles.videoTitleRow}>
                      <Text style={styles.videoTitle}>{t('recordVideoOptional')}</Text>
                      <View style={styles.maxLenPill}>
                        <Text style={styles.maxLenText}>{t('max5Min')}</Text>
                      </View>
                    </View>
                    <Text style={styles.videoSub}>{t('videoHintSub')}</Text>
                  </View>
                </View>

                {videoAsset ? (
                  <Animated.View entering={FadeIn.duration(180)} style={styles.videoAttachedBadge}>
                    <View style={styles.videoAttachedLeft}>
                      <View style={styles.videoFilmThumb}>
                        <Film size={16} color={Colors.success} />
                      </View>
                      <View style={styles.videoAttachedCopy}>
                        <Text numberOfLines={1} style={styles.videoAttachedTitle}>
                          {videoAsset.fileName || t('recordedVideoClip')}
                        </Text>
                        <Text numberOfLines={1} style={styles.videoAttachedMeta}>
                          {videoAsset.durationSec !== null
                            ? `${formatVideoDuration(videoAsset.durationSec)} / 5:00 • ${t('videoAttachedReady')}`
                            : t('videoAttachedReady')}
                        </Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => {
                        setVideoAsset(null);
                        setVideoError(null);
                      }}
                      hitSlop={8}
                      style={styles.removeVideoBtn}>
                      <X size={14} color={Colors.textSecondary} strokeWidth={2.3} />
                    </Pressable>
                  </Animated.View>
                ) : (
                  <View style={styles.videoActionsRow}>
                    <Pressable onPress={() => void handleRecordVideo()} style={styles.recordBtn}>
                      <Video size={14} color={Colors.textInverse} />
                      <Text style={styles.recordBtnText}>{t('recordVideoBtn')}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handlePickVideoFromLibrary()}
                      style={styles.chooseVideoBtn}>
                      <FolderOpen size={14} color={Colors.primary} />
                      <Text style={styles.chooseVideoText}>{t('uploadVideoBtn')}</Text>
                    </Pressable>
                  </View>
                )}

                {videoError ? (
                  <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                    <AlertCircle size={14} color={Colors.danger} />
                    <Text style={styles.errorText}>{videoError}</Text>
                  </Animated.View>
                ) : null}
              </Animated.View>

              {/* Adjust Budget Range */}
              <Animated.View
                entering={FadeInDown.delay(70).duration(200)}
                style={styles.sectionBlock}>
                <Text style={styles.groupLabel}>{t('adjustBudgetRange')}</Text>
                <View style={styles.budgetRangeCard}>
                  <View style={styles.budgetRangeInputs}>
                    <View style={styles.flex}>
                      <Text numberOfLines={1} style={styles.smallFieldLabel}>
                        {t('minLkr')}
                      </Text>
                      <Pressable
                        onPress={() => focusInputReliably(minBudgetRef)}
                        style={[
                          styles.budgetInputBox,
                          minBudgetFocused && styles.inputBoxFocused,
                          Boolean(budgetError) && styles.inputBoxError,
                        ]}>
                        <TextInput
                          ref={minBudgetRef}
                          value={minBudgetInput}
                          onChangeText={(v) => {
                            setMinBudgetInput(v.replace(/\D/g, ''));
                            if (budgetError) setBudgetError(null);
                          }}
                          placeholder="3000"
                          placeholderTextColor={Colors.textMuted}
                          keyboardType="number-pad"
                          onFocus={() => {
                            setMinBudgetFocused(true);
                            scrollInputIntoView(minBudgetRef.current);
                          }}
                          onBlur={() => setMinBudgetFocused(false)}
                          style={styles.budgetTextInput}
                        />
                      </Pressable>
                    </View>
                    <Text style={styles.rangeDash}>–</Text>
                    <View style={styles.flex}>
                      <Text numberOfLines={1} style={styles.smallFieldLabel}>
                        {t('maxLkr')}
                      </Text>
                      <Pressable
                        onPress={() => focusInputReliably(maxBudgetRef)}
                        style={[
                          styles.budgetInputBox,
                          maxBudgetFocused && styles.inputBoxFocused,
                          Boolean(budgetError) && styles.inputBoxError,
                        ]}>
                        <TextInput
                          ref={maxBudgetRef}
                          value={maxBudgetInput}
                          onChangeText={(v) => {
                            setMaxBudgetInput(v.replace(/\D/g, ''));
                            if (budgetError) setBudgetError(null);
                          }}
                          placeholder="5000"
                          placeholderTextColor={Colors.textMuted}
                          keyboardType="number-pad"
                          onFocus={() => {
                            setMaxBudgetFocused(true);
                            scrollInputIntoView(maxBudgetRef.current);
                          }}
                          onBlur={() => setMaxBudgetFocused(false)}
                          style={styles.budgetTextInput}
                        />
                      </Pressable>
                    </View>
                  </View>
                  <Text style={styles.budgetPreview}>
                    {t('yourBudget')}:{' '}
                    <Text style={styles.budgetPreviewBold}>
                      {formatLkr(minBudget)} – {formatLkr(maxBudget)}
                    </Text>
                  </Text>
                  {budgetError ? (
                    <View style={styles.errorRow}>
                      <AlertCircle size={14} color={Colors.danger} />
                      <Text style={styles.errorText}>{budgetError}</Text>
                    </View>
                  ) : null}
                </View>
              </Animated.View>

              {/* Priority Level */}
              <Animated.View
                entering={FadeInDown.delay(100).duration(200)}
                style={styles.sectionBlock}>
                <Text style={styles.groupLabel}>{t('priorityLevel')}</Text>
                <View style={styles.priorityList}>
                  {PRIORITY_OPTIONS.map((opt) => {
                    const active = priorityLevel === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => setPriorityLevel(opt.key)}
                        style={[styles.priorityCard, active && styles.priorityCardActive]}>
                        <View style={styles.priorityCopy}>
                          <Text
                            style={[
                              styles.priorityTitle,
                              active && styles.priorityTitleActive,
                            ]}>
                            {t(opt.titleKey)}
                          </Text>
                          <Text style={styles.prioritySub}>{t(opt.subKey)}</Text>
                        </View>
                        <Text
                          style={[
                            styles.priorityFee,
                            active && styles.priorityFeeActive,
                          ]}>
                          {opt.fee === 0 ? t('freeLabel') : formatLkr(opt.fee)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                {selectedPriority.fee > 0 ? (
                  <Animated.View entering={FadeIn.duration(160)} style={styles.upfrontNote}>
                    <ShieldCheck size={16} color={Colors.primary} />
                    <Text style={styles.upfrontNoteText}>
                      {t('paidBeforePostingNote')} ({selectedPriorityLabel}:{' '}
                      {formatLkr(selectedPriority.fee)})
                    </Text>
                  </Animated.View>
                ) : null}
              </Animated.View>
            </Animated.View>
          ) : null}

          {step === 3 ? (
            <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
              <View style={styles.sectionBlock}>
                <Text style={styles.groupLabel}>{t('additionalDetailsLabel')}</Text>
                <Pressable
                  onPress={() => focusInputReliably(notesInputRef)}
                  style={[styles.descInputBox, notesFocused && styles.inputBoxFocused]}>
                  <TextInput
                    ref={notesInputRef}
                    value={additionalNotes}
                    onChangeText={setAdditionalNotes}
                    placeholder={t('additionalDetailsPlaceholder')}
                    placeholderTextColor={Colors.textMuted}
                    cursorColor={Colors.primaryBright}
                    selectionColor="rgba(37, 99, 235, 0.22)"
                    multiline
                    scrollEnabled={notesHeight >= 220}
                    onContentSizeChange={(e) => {
                      const nextH = Math.ceil(e.nativeEvent.contentSize.height) + 18;
                      setNotesHeight(Math.min(220, Math.max(88, nextH)));
                    }}
                    onFocus={() => {
                      setNotesFocused(true);
                      scrollInputIntoView(notesInputRef.current);
                    }}
                    onBlur={() => setNotesFocused(false)}
                    style={[styles.descTextInput, { height: notesHeight }]}
                  />
                </Pressable>
              </View>

              {/* When do you need this done? */}
              <Animated.View
                entering={FadeInDown.delay(40).duration(180)}
                style={styles.sectionBlock}>
                <Text style={styles.groupLabel}>{t('whenNeedDone')}</Text>
                <View style={styles.timelineList}>
                  {TIMELINE_OPTIONS.map((opt) => {
                    const active = timeline === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => setTimeline(opt.key)}
                        style={[styles.timelinePill, active && styles.timelinePillActive]}>
                        <Text
                          style={[
                            styles.timelineText,
                            active && styles.timelineTextActive,
                          ]}>
                          {t(opt.labelKey)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Animated.View>

              {/* Contact Preference (Phone & WhatsApp only) */}
              <Animated.View
                entering={FadeInDown.delay(70).duration(180)}
                style={styles.sectionBlock}>
                <Text style={styles.groupLabel}>{t('contactPreference')}</Text>
                <View style={styles.contactList}>
                  {(
                    [
                      {
                        key: 'phone',
                        title: t('phoneCall'),
                        sub: profile?.phone ?? '+94 77 123 4567',
                        Icon: Phone,
                      },
                      {
                        key: 'whatsapp',
                        title: t('whatsapp'),
                        sub: profile?.phone ?? '+94 77 123 4567',
                        Icon: MessageCircle,
                      },
                    ] as const
                  ).map((item) => {
                    const active = contactPref === item.key;
                    const IconComp = item.Icon;
                    return (
                      <Pressable
                        key={item.key}
                        onPress={() => setContactPref(item.key)}
                        style={[styles.contactCard, active && styles.contactCardActive]}>
                        <IconComp
                          size={18}
                          color={active ? Colors.primaryBright : Colors.textSecondary}
                        />
                        <View style={styles.contactCopy}>
                          <Text
                            style={[
                              styles.contactTitle,
                              active && styles.contactTitleActive,
                            ]}>
                            {item.title}
                          </Text>
                          <Text style={styles.contactSub}>{item.sub}</Text>
                        </View>
                        <View style={[styles.serviceCheckSlot, active && styles.serviceCheckSlotActive]}>
                          {active ? (
                            <Check size={11} color={Colors.textInverse} strokeWidth={3} />
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </Animated.View>

              {/* Offer Notifications Toggle */}
              <Pressable
                onPress={() => setOfferNotifications((v) => !v)}
                style={styles.notifCheckCard}>
                <View style={[styles.checkbox, offerNotifications && styles.checkboxChecked]}>
                  {offerNotifications ? (
                    <Check size={13} color={Colors.textInverse} strokeWidth={3} />
                  ) : null}
                </View>
                <View style={styles.flex}>
                  <Text style={styles.notifTitle}>{t('getOfferNotifications')}</Text>
                  <Text style={styles.notifSub}>{t('offerNotificationsSub')}</Text>
                </View>
              </Pressable>

              {/* Mini Gig Summary */}
              <View style={styles.summaryBox}>
                <Text style={styles.summaryTitle}>{t('gigSummary')}</Text>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('serviceLabel')}</Text>
                  <Text style={styles.sumValWrap}>
                    {selectedCategory
                      ? getCategoryLabel(selectedCategory.slug, selectedCategory.name, language)
                      : t('serviceLabel')}
                  </Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('budgetLabel')}</Text>
                  <Text style={styles.sumValWrap}>
                    {formatLkr(minBudget)} – {formatLkr(maxBudget)}
                  </Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('locationLabel')}</Text>
                  <Text numberOfLines={2} style={styles.sumValWrap}>
                    {address}
                  </Text>
                </View>
                <View style={styles.sumDivider} />
                <View style={styles.sumRow}>
                  <Text style={styles.sumTotalKey}>
                    {t('postingPriority')} ({selectedPriorityLabel})
                  </Text>
                  <Text style={styles.sumTotalVal}>
                    {selectedPriority.fee === 0 ? t('freeLabel') : formatLkr(selectedPriority.fee)}
                  </Text>
                </View>
              </View>
            </Animated.View>
          ) : null}

          {step === 4 ? (
            <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
              {/* Green Ready Banner */}
              <Animated.View entering={FadeInDown.duration(180)} style={styles.readyBanner}>
                <CheckCircle2 size={20} color={Colors.success} strokeWidth={2.2} />
                <View style={styles.flex}>
                  <Text style={styles.readyTitle}>{t('almostThere')}</Text>
                  <Text style={styles.readySub}>
                    {selectedPriority.fee > 0
                      ? t('reviewBeforePaymentSub')
                      : t('reviewConfirmSub')}
                  </Text>
                </View>
              </Animated.View>

              <Animated.View entering={FadeInDown.delay(40).duration(180)} style={styles.reviewCard}>
                <Text style={styles.reviewEyebrow}>{t('serviceDetailsEyebrow')}</Text>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('serviceLabel')}</Text>
                  <Text style={styles.sumValWrap}>
                    {selectedCategory
                      ? getCategoryLabel(selectedCategory.slug, selectedCategory.name, language)
                      : t('serviceLabel')}
                  </Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('titleLabel')}</Text>
                  <Text numberOfLines={2} style={styles.sumValWrap}>
                    {title}
                  </Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('descriptionLabel')}</Text>
                  <Text numberOfLines={3} style={styles.sumValWrap}>
                    {description}
                  </Text>
                </View>
                {photos.length > 0 ? (
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('photosLabel')}</Text>
                    <Text style={styles.sumValWrap}>
                      {photos.length} {t('attachedCount')}
                    </Text>
                  </View>
                ) : null}
                {videoAsset ? (
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('videoLabel')}</Text>
                    <Text style={styles.sumValWrap}>
                      {videoAsset.durationSec !== null
                        ? `${t('attachedLabel')} (${formatVideoDuration(videoAsset.durationSec)})`
                        : t('attachedLabel')}
                    </Text>
                  </View>
                ) : null}
              </Animated.View>

              <Animated.View entering={FadeInDown.delay(70).duration(180)} style={styles.reviewCard}>
                <Text style={styles.reviewEyebrow}>{t('locationBudgetEyebrow')}</Text>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('locationLabel')}</Text>
                  <Text numberOfLines={2} style={styles.sumValWrap}>
                    {address}
                  </Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('budgetLabel')}</Text>
                  <Text style={styles.sumValWrap}>
                    {formatLkr(minBudget)} – {formatLkr(maxBudget)}
                  </Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('timelineLabel')}</Text>
                  <Text style={styles.sumValWrap}>{timelineDisplay}</Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('contactLabel')}</Text>
                  <Text style={styles.sumValWrap}>
                    {contactPref === 'whatsapp' ? t('whatsapp') : t('phoneCall')}
                  </Text>
                </View>
              </Animated.View>

              <Animated.View entering={FadeInDown.delay(100).duration(180)} style={styles.reviewCard}>
                <Text style={styles.reviewEyebrow}>{t('pricingEyebrow')}</Text>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>{t('basePostingFee')}</Text>
                  <Text style={styles.sumValWrap}>{t('freeLabel')}</Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={styles.sumKey}>
                    {t('postingPriority')} ({selectedPriorityLabel})
                  </Text>
                  <Text style={styles.sumValWrap}>
                    {selectedPriority.fee === 0 ? t('freeLabel') : formatLkr(selectedPriority.fee)}
                  </Text>
                </View>
                <View style={styles.sumDivider} />
                <View style={styles.sumRow}>
                  <Text style={styles.sumTotalKey}>
                    {selectedPriority.fee > 0 ? t('dueAtCheckout') : t('totalDueToday')}
                  </Text>
                  <Text style={styles.sumTotalVal}>
                    {selectedPriority.fee === 0 ? t('freeLabel') : formatLkr(selectedPriority.fee)}
                  </Text>
                </View>
              </Animated.View>

              <View style={styles.importantCard}>
                <View style={styles.importantHeader}>
                  <Info size={16} color={Colors.primaryBright} />
                  <Text style={styles.importantTitle}>{t('importantTitle')}</Text>
                </View>
                <Text style={styles.importantBullet}>• {t('gigLive7Days')}</Text>
                <Text style={styles.importantBullet}>• {t('prosRespond24h')}</Text>
                <Text style={styles.importantBullet}>
                  • {selectedPriority.fee > 0 ? t('gigLiveAfterPay') : t('pauseOrCancelAnytime')}
                </Text>
              </View>

              {/* ToS Acceptance with crisp inline validation */}
              <View style={styles.sectionBlock}>
                <Pressable
                  onPress={() => {
                    setAgreedTerms((v) => !v);
                    setTermsError(null);
                  }}
                  style={[
                    styles.termsCheckRow,
                    Boolean(termsError) && styles.termsCheckRowError,
                  ]}>
                  <View
                    style={[
                      styles.checkbox,
                      agreedTerms && styles.checkboxChecked,
                      Boolean(termsError) && !agreedTerms && styles.checkboxError,
                    ]}>
                    {agreedTerms ? (
                      <Check size={13} color={Colors.textInverse} strokeWidth={3} />
                    ) : null}
                  </View>
                  <Text style={styles.termsText}>
                    {t('iAgreeTo')}
                    <Text
                      style={styles.termsLink}
                      onPress={() => router.push({ pathname: '/legal', params: { tab: 'terms' } })}>
                      {t('termsOfService')}
                    </Text>
                    {t('andWord')}
                    <Text
                      style={styles.termsLink}
                      onPress={() =>
                        router.push({ pathname: '/legal', params: { tab: 'privacy' } })
                      }>
                      {t('privacyPolicy')}
                    </Text>
                  </Text>
                </Pressable>
                {termsError ? (
                  <Animated.View entering={FadeIn.duration(160)} style={styles.termsErrorInline}>
                    <AlertCircle size={15} color={Colors.danger} strokeWidth={2.2} />
                    <Text style={styles.termsErrorText}>{termsError}</Text>
                  </Animated.View>
                ) : null}
              </View>
            </Animated.View>
          ) : null}
        </ScrollView>

        {/* Bottom Wizard Action Bar */}
        {step < 4 ? (
          <View style={[styles.bottomBar, { paddingBottom: Math.max(14, insets.bottom + 8) }]}>
            <Pressable onPress={handleBackStep} style={styles.backPillBtn}>
              <Text numberOfLines={1} style={styles.backPillText}>
                {t('back')}
              </Text>
            </Pressable>

            <Pressable onPress={handleNextStep} style={styles.nextPillBtn}>
              <Text numberOfLines={1} style={styles.nextPillText}>
                {t('nextBtn')}
              </Text>
              <ArrowRight size={17} color={Colors.textInverse} strokeWidth={2.2} />
            </Pressable>
          </View>
        ) : (
          <View
            style={[styles.bottomReviewBar, { paddingBottom: Math.max(14, insets.bottom + 8) }]}>
            <Pressable
              onPress={() => void handlePublish()}
              disabled={submitting}
              style={styles.darkPublishBtn}>
              {submitting ? (
                <ActivityIndicator size="small" color={Colors.textInverse} />
              ) : (
                <>
                  <Text numberOfLines={2} style={styles.darkPublishText}>
                    {isEditMode
                      ? t('saveChanges')
                      : selectedPriority.fee > 0
                        ? `${t('continueToPayment')} • ${formatLkr(selectedPriority.fee)}`
                        : t('postGigBtn')}
                  </Text>
                  <ArrowRight size={17} color={Colors.textInverse} strokeWidth={2.2} />
                </>
              )}
            </Pressable>
            <Pressable onPress={handleBackStep} style={styles.reviewBackBtn}>
              <Text numberOfLines={1} style={styles.backPillText}>
                {t('back')}
              </Text>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>

      <LocationSheet
        visible={locationSheetOpen}
        onClose={() => setLocationSheetOpen(false)}
      />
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
    minWidth: 0,
  },
  topHeader: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  circleIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  topTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressSeg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.surfaceMuted,
  },
  progressSegActive: {
    backgroundColor: Colors.primaryBright,
  },
  progressCount: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  scrollContent: {
    padding: Spacing.xl,
  },
  stepBody: {
    gap: Spacing.lg,
  },
  sectionBlock: {
    gap: Spacing.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    flexWrap: 'wrap',
  },
  groupLabel: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  flexLabel: {
    flexShrink: 1,
  },
  smallFieldLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  charCount: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.textMuted,
    flexShrink: 0,
  },
  charCountValid: {
    color: Colors.success,
  },
  serviceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: Spacing.sm,
  },
  serviceCard: {
    width: '48.5%',
    minHeight: 74,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  serviceCardActive: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.primaryBright,
  },
  serviceCardCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  serviceCardText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 12.5,
    color: Colors.textPrimary,
    lineHeight: 16,
  },
  serviceCardTextActive: {
    color: Colors.primary,
  },
  serviceRateText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  serviceRateTextActive: {
    color: Colors.primaryBright,
  },
  serviceCheckSlot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  serviceCheckSlotActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
  },
  titleInputBox: {
    height: 50,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    justifyContent: 'center',
  },
  titleTextInput: {
    flex: 1,
    height: '100%',
    paddingTop: 0,
    paddingBottom: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  descInputBox: {
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
  },
  descTextInput: {
    width: '100%',
    paddingTop: 0,
    paddingBottom: 0,
    includeFontPadding: false,
    textAlignVertical: 'top',
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    lineHeight: 22,
  },
  inputBoxFocused: {
    borderColor: Colors.borderFocused,
    backgroundColor: Colors.background,
  },
  inputBoxError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 14,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
  },
  locationCardError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  locationIconLeft: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  locationText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  detectExternalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
  },
  detectExternalText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
    flexShrink: 1,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  errorText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
  },
  emptyAddPhotoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  enlargedAddBadge: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  emptyAddCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  emptyAddTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.primary,
  },
  emptyAddSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  photoSlot: {
    width: 78,
    height: 78,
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
    backgroundColor: 'rgba(11, 19, 36, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addSlot: {
    width: 78,
    height: 78,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  proTip: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  videoCard: {
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
    gap: Spacing.md,
  },
  videoLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  videoIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  videoCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  videoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  videoTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
    flexShrink: 1,
  },
  maxLenPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    flexShrink: 0,
  },
  maxLenText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.primaryBright,
  },
  videoSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  videoActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  recordBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  recordBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textInverse,
  },
  chooseVideoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  chooseVideoText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.primary,
  },
  videoAttachedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  videoAttachedLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minWidth: 0,
  },
  videoFilmThumb: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  videoAttachedCopy: {
    flex: 1,
    minWidth: 0,
  },
  videoAttachedTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13,
    color: Colors.textPrimary,
  },
  videoAttachedMeta: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.success,
  },
  removeVideoBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  budgetRangeCard: {
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  budgetRangeInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  budgetInputBox: {
    height: 48,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.md,
    justifyContent: 'center',
  },
  budgetTextInput: {
    flex: 1,
    height: '100%',
    paddingTop: 0,
    paddingBottom: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  rangeDash: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textMuted,
    marginTop: 20,
  },
  budgetPreview: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  budgetPreviewBold: {
    fontFamily: Typography.fonts.headingBold,
    color: Colors.textPrimary,
  },
  priorityList: {
    gap: Spacing.sm,
  },
  priorityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  priorityCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  priorityCopy: {
    flex: 1,
    minWidth: 0,
  },
  priorityTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  priorityTitleActive: {
    color: Colors.primary,
  },
  prioritySub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  priorityFee: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    flexShrink: 0,
    textAlign: 'right',
  },
  priorityFeeActive: {
    color: Colors.primaryBright,
  },
  upfrontNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  upfrontNoteText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12,
    color: Colors.primary,
    lineHeight: 17,
  },
  timelineList: {
    gap: Spacing.sm,
  },
  timelinePill: {
    minHeight: 46,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
  },
  timelinePillActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  timelineText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  timelineTextActive: {
    color: Colors.primary,
  },
  contactList: {
    gap: Spacing.sm,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  contactCardActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.surfaceTint,
  },
  contactCopy: {
    flex: 1,
    minWidth: 0,
  },
  contactTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  contactTitleActive: {
    color: Colors.primary,
  },
  contactSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  notifCheckCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    flexShrink: 0,
  },
  checkboxChecked: {
    backgroundColor: Colors.primaryBright,
    borderColor: Colors.primaryBright,
  },
  checkboxError: {
    borderColor: Colors.danger,
  },
  notifTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  notifSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  summaryBox: {
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    gap: Spacing.sm,
  },
  summaryTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  sumKey: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    flexShrink: 1,
    maxWidth: '48%',
  },
  sumValWrap: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  sumDivider: {
    height: 1,
    backgroundColor: Colors.accentBorder,
    marginVertical: 4,
  },
  sumTotalKey: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sumTotalVal: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 16,
    color: Colors.primaryBright,
    flexShrink: 0,
  },
  readyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 16,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  readyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  readySub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  reviewCard: {
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  reviewEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: Colors.textMuted,
    marginBottom: 2,
  },
  importantCard: {
    padding: Spacing.lg,
    borderRadius: 16,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    gap: 4,
  },
  importantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  importantTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  importantBullet: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  termsCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 14,
    borderWidth: 1.25,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  termsCheckRowError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  termsText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  termsLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
    textDecorationLine: 'underline',
  },
  termsErrorInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  termsErrorText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 12.5,
    color: Colors.danger,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  backPillBtn: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPillText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  nextPillBtn: {
    flex: 1.4,
    minHeight: 50,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextPillText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
    textAlign: 'center',
  },
  bottomReviewBar: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
    gap: Spacing.sm,
  },
  darkPublishBtn: {
    minHeight: 52,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.textPrimary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  darkPublishText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
    textAlign: 'center',
    flexShrink: 1,
  },
  reviewBackBtn: {
    minHeight: 46,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishedRoot: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: Spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  publishedIcon: {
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
  publishedTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 26,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  publishedSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.sm,
    marginBottom: Spacing.xxl,
    lineHeight: 22,
  },
  publishedActions: {
    width: '100%',
    gap: Spacing.md,
  },
});
