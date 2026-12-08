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
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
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
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  Info,
  LocateFixed,
  Lock,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react-native';
import { KeyboardScrollContext } from '@/components/auth/AuthScaffold';
import { ServiceWorkerIcon } from '@/components/marketplace/ServiceWorkerIcon';
import { useFocusedBookingQuery } from '@/components/marketplace/useDirectBookings';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Button } from '@/components/ui/Button';
import { ClockTimePickerModal } from '@/components/ui/ClockTimePickerModal';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import {
  ALL_SRI_LANKA_CITIES,
  matchDistrictForArea,
  searchSriLankaCitiesOnline,
  SRI_LANKA_DISTRICTS,
} from '@/constants/sriLankaCities';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { getCategoryLabel } from '@/constants/translations';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import {
  DEFAULT_WORKER_HOURS,
  getWorkerExtendedDetails,
} from '@/lib/workerPrefs';
import type { WorkerDaySchedule, WorkerPortfolioItem, WorkerWorkingHours } from '@/types/database';
import { hapticLight, hapticSelect } from '@/utils/haptics';
import { detectCurrentDeviceLocation } from '@/utils/locationHelper';
import {
  formatLkr,
  formatSriLankaLocalInput,
  normalizeSriLankaNic,
  sanitizeTextInput,
  toSriLankaE164,
  validateFullName,
  validateSriLankaNic,
  validateSriLankaPhone,
} from '@/utils/validation';

export interface WorkerApplication {
  id: string;
  full_name: string;
  phone: string | null;
  location_area: string;
  hourly_rate_lkr: number;
  bio: string;
  category_ids: string[];
  verification: 'pending' | 'approved' | 'rejected';
  is_available?: boolean | null;
  nic_number?: string | null;
  home_address?: string | null;
  work_places?: string[] | null;
  working_hours?: WorkerWorkingHours | null;
  years_experience?: string | null;
  portfolio_urls?: string[] | null;
  portfolio_items?: WorkerPortfolioItem[] | null;
  admin_review_note?: string | null;
  admin_reviewed_at?: string | null;
}

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  base_hourly_rate_lkr?: number;
}

const EXTRA_CLEANER_CATEGORY: CategoryItem = {
  id: 'cat-cleaner-extra',
  slug: 'cleaner',
  name: 'Cleaner',
  base_hourly_rate_lkr: 1500,
};

type WizardStep = 1 | 2 | 3 | 4 | 5;
type DayKey = keyof WorkerWorkingHours;
type TimePickerTarget = { dayKey: DayKey; field: 'start' | 'end' } | null;
type DropdownMode = 'district' | 'primaryCity' | 'additionalCities' | null;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function extractShortCity(fullAddress: string): string {
  const parts = fullAddress
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s.toLowerCase() !== 'sri lanka');
  if (parts.length === 0) return fullAddress.trim();
  return parts[parts.length - 1] || parts[0];
}

function WorkerCategoryCard({
  category,
  label,
  perHrLabel,
  primaryLabel,
  selected,
  isPrimary,
  disabled,
  onToggle,
}: {
  category: CategoryItem;
  label: string;
  perHrLabel: string;
  primaryLabel: string;
  selected: boolean;
  isPrimary: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={() => {
        hapticSelect();
        onToggle();
      }}
      onPressIn={() => {
        if (!disabled) scale.value = withSpring(0.97, { damping: 16, stiffness: 280 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 16, stiffness: 280 });
      }}
      style={[
        styles.serviceCard,
        selected && styles.serviceCardActive,
        disabled && styles.serviceCardDisabled,
        animStyle,
      ]}>
      <ServiceWorkerIcon slug={category.slug} active={selected} size={36} />
      <View style={styles.serviceCardCopy}>
        <Text
          numberOfLines={2}
          style={[styles.serviceCardText, selected && styles.serviceCardTextActive]}>
          {label}
        </Text>
        {isPrimary ? (
          <View style={styles.primaryBadge}>
            <Text numberOfLines={1} style={styles.primaryBadgeText}>
              {primaryLabel}
            </Text>
          </View>
        ) : category.base_hourly_rate_lkr ? (
          <Text
            numberOfLines={1}
            style={[styles.serviceRateText, selected && styles.serviceRateTextActive]}>
            {formatLkr(Number(category.base_hourly_rate_lkr))}
            {perHrLabel}
          </Text>
        ) : null}
      </View>
      <View style={[styles.serviceCheckSlot, selected && styles.serviceCheckSlotActive]}>
        {selected ? <Check size={11} color={Colors.textInverse} strokeWidth={3} /> : null}
      </View>
    </AnimatedPressable>
  );
}

export function WorkerRegistrationForm({
  application,
  initialStep = 1,
  onBack,
  onSaved,
  bottomPadding,
}: {
  application?: WorkerApplication;
  initialStep?: WizardStep;
  onBack: () => void;
  onSaved?: () => void;
  bottomPadding?: number;
}) {
  const insets = useSafeAreaInsets();
  const { client, profile, saveWorkerRegistration } = useAuth();
  const { t, language } = useLanguage();

  const approved = application?.verification === 'approved';
  const scrollRef = useRef<ScrollView | null>(null);
  const scrollYRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const focusedInputRef = useRef<unknown>(null);
  const inFlight = useRef(false);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [step, setStep] = useState<WizardStep>(initialStep);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);

  // Stage 1: Identity & Mandatory Verification (NIC + NIC Front/Back + Residential Address)
  const [photo, setPhoto] = useState<string | null>(profile?.avatarUrl ?? null);
  const [name, setName] = useState(application?.full_name ?? profile?.fullName ?? '');
  const [phone, setPhone] = useState(
    formatSriLankaLocalInput(application?.phone ?? profile?.phone ?? '')
  );
  const [nicNumber, setNicNumber] = useState(application?.nic_number ?? '');
  const [nicFrontUri, setNicFrontUri] = useState<string | null>(null);
  const [nicBackUri, setNicBackUri] = useState<string | null>(null);
  const [homeAddress, setHomeAddress] = useState(
    application?.home_address ?? profile?.homeAddress ?? ''
  );
  const [detectingHome, setDetectingHome] = useState(false);

  // Stage 2: Service Categories (8 roles) & Hourly Rate
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    application?.category_ids ?? []
  );
  const [rate, setRate] = useState(application ? String(application.hourly_rate_lkr) : '');

  // Stage 3: Work Places & Service Areas (Dropdowns + Sri Lankan Cities + Auto-Detect, NO Map)
  const [selectedDistrict, setSelectedDistrict] = useState<string>(() =>
    application?.location_area ? matchDistrictForArea(application.location_area) : 'Colombo'
  );
  const [workArea, setWorkArea] = useState(application?.location_area ?? '');
  const [workPlaces, setWorkPlaces] = useState<string[]>(() => {
    const initial = application?.work_places?.filter(Boolean) ?? [];
    if (initial.length > 0) return initial;
    return application?.location_area ? [application.location_area] : [];
  });
  const [detectingWorkArea, setDetectingWorkArea] = useState(false);
  const [dropdownMode, setDropdownMode] = useState<DropdownMode>(null);
  const [lastDropdownMode, setLastDropdownMode] = useState<Exclude<DropdownMode, null>>('district');
  const [dropdownSearch, setDropdownSearch] = useState('');
  const [onlineCityResults, setOnlineCityResults] = useState<string[]>([]);
  const [searchingOnlineCities, setSearchingOnlineCities] = useState(false);

  // Stage 4: Working Hours (Round Clock Dial), Typed Years of Experience, Past Work & Bio
  const [workingHours, setWorkingHours] = useState<WorkerWorkingHours>(
    application?.working_hours ?? DEFAULT_WORKER_HOURS
  );
  const [timePickerTarget, setTimePickerTarget] = useState<TimePickerTarget>(null);
  const [yearsExperience, setYearsExperience] = useState(application?.years_experience ?? '');
  const [portfolioItems, setPortfolioItems] = useState<WorkerPortfolioItem[]>(() => {
    if (application?.portfolio_items && application.portfolio_items.length > 0) {
      return application.portfolio_items.map((item) => ({
        url: item.url,
        title: item.title ?? '',
        description: item.description ?? '',
      }));
    }
    return (application?.portfolio_urls ?? []).map((url) => ({
      url,
      title: '',
      description: '',
    }));
  });
  const [portfolioError, setPortfolioError] = useState<string | null>(null);
  const [bio, setBio] = useState(application?.bio ?? '');
  const [bioFocused, setBioFocused] = useState(false);
  const [bioHeight, setBioHeight] = useState(112);

  // Stage 5: Review & Confirm
  const [confirmedAccurate, setConfirmedAccurate] = useState(Boolean(application));
  const [saving, setSaving] = useState(false);

  // Field-level inline errors
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [nicError, setNicError] = useState<string | null>(null);
  const [nicPhotosError, setNicPhotosError] = useState<string | null>(null);
  const [homeAddrError, setHomeAddrError] = useState<string | null>(null);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [rateError, setRateError] = useState<string | null>(null);
  const [workAreaError, setWorkAreaError] = useState<string | null>(null);
  const [yearsError, setYearsError] = useState<string | null>(null);
  const [bioError, setBioError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Load categories and ensure all 8 roles (including Cleaner) are present
  const readCategories = useCallback(async () => {
    const { data, error: loadError } = await client
      .from('service_categories')
      .select('id,name,slug,base_hourly_rate_lkr')
      .eq('is_active', true)
      .order('sort_order');
    if (loadError) throw loadError;
    return data as CategoryItem[];
  }, [client]);
  const categoriesQuery = useFocusedBookingQuery(readCategories, 0);

  const allCategories = useMemo(() => {
    const list = categoriesQuery.data ?? [];
    if (list.length === 0) return [];
    const hasCleaner = list.some(
      (c) => c.slug === 'cleaner' || c.name.toLowerCase().includes('clean')
    );
    return hasCleaner ? list : [...list, EXTRA_CLEANER_CATEGORY];
  }, [categoriesQuery.data]);

  // Hydrate locally saved extended details
  useEffect(() => {
    if (!profile?.id) return;
    let active = true;
    void getWorkerExtendedDetails(profile.id).then((saved) => {
      if (!active || !saved) return;
      if (!application?.nic_number && saved.nicNumber) setNicNumber(saved.nicNumber);
      if (saved.nicFrontUri) setNicFrontUri(saved.nicFrontUri);
      if (saved.nicBackUri) setNicBackUri(saved.nicBackUri);
      if (!application?.home_address && saved.homeAddress) setHomeAddress(saved.homeAddress);
      if (saved.district) setSelectedDistrict(saved.district);
      if ((!application?.work_places || application.work_places.length === 0) && saved.workPlaces.length > 0) {
        setWorkPlaces(saved.workPlaces);
      }
      if (!application?.working_hours && saved.workingHours) setWorkingHours(saved.workingHours);
      if (!application?.years_experience && saved.yearsExperience) {
        setYearsExperience(saved.yearsExperience);
      }
      if (saved.portfolioItems && saved.portfolioItems.length > 0 && (!application?.portfolio_items || application.portfolio_items.length === 0)) {
        setPortfolioItems(saved.portfolioItems);
      } else if ((!application?.portfolio_urls || application.portfolio_urls.length === 0) && saved.pastWorkPhotos.length > 0) {
        setPortfolioItems((prev) =>
          prev.length > 0
            ? prev
            : saved.pastWorkPhotos.map((url) => ({ url, title: '', description: '' }))
        );
      }
      if (
        saved.extraRoleSlugs?.includes('cleaner') &&
        !selectedCategories.includes(EXTRA_CLEANER_CATEGORY.id)
      ) {
        const dbCleaner = categoriesQuery.data?.find((c) => c.slug === 'cleaner');
        setSelectedCategories((prev) =>
          dbCleaner
            ? prev.includes(dbCleaner.id)
              ? prev
              : [...prev, dbCleaner.id]
            : prev.includes(EXTRA_CLEANER_CATEGORY.id)
              ? prev
              : [...prev, EXTRA_CLEANER_CATEGORY.id]
        );
      }
    });
    return () => {
      active = false;
    };
  }, [application, categoriesQuery.data, profile?.id, selectedCategories]);

  // Scroll to top when changing step
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    });
    return () => cancelAnimationFrame(id);
  }, [step]);

  // Live OpenStreetMap Sri Lanka city search when user types in city dropdowns
  useEffect(() => {
    if (dropdownMode !== 'primaryCity' && dropdownMode !== 'additionalCities') {
      setOnlineCityResults([]);
      setSearchingOnlineCities(false);
      return;
    }
    const q = dropdownSearch.trim();
    if (q.length < 2) {
      setOnlineCityResults([]);
      setSearchingOnlineCities(false);
      return;
    }
    let active = true;
    setSearchingOnlineCities(true);
    const timer = setTimeout(() => {
      void searchSriLankaCitiesOnline(q).then((results) => {
        if (active) {
          setOnlineCityResults(results);
          setSearchingOnlineCities(false);
        }
      });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [dropdownMode, dropdownSearch]);

  const scrollToInput = useCallback((inputNode: unknown) => {
    focusedInputRef.current = inputNode;
    if (!inputNode || !scrollRef.current || keyboardHeightRef.current <= 0) return;
    const node = inputNode as {
      measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void;
    };
    if (typeof node.measureInWindow !== 'function') return;
    setTimeout(() => {
      const kbH = keyboardHeightRef.current;
      if (!scrollRef.current || kbH <= 0) return;
      node.measureInWindow?.((_x, y, _w, h) => {
        const winH = Dimensions.get('window').height;
        const safeFloor = winH - kbH - 36;
        if (y + h > safeFloor) {
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current + (y + h - safeFloor)),
            animated: true,
          });
        }
      });
    }, 90);
  }, []);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        const nextH = e.endCoordinates?.height ?? 280;
        keyboardHeightRef.current = nextH;
        setKeyboardHeight(nextH);
        if (focusedInputRef.current) scrollToInput(focusedInputRef.current);
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        keyboardHeightRef.current = 0;
        setKeyboardHeight(0);
        focusedInputRef.current = null;
      }
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollToInput]);

  const keyboardContextValue = useMemo(
    () => ({ scrollToInput, scrollViewRef: scrollRef }),
    [scrollToInput]
  );

  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [name]);

  const primaryCategory = useMemo(
    () => allCategories.find((c) => c.id === selectedCategories[0]),
    [allCategories, selectedCategories]
  );

  const selectedCategoryItems = useMemo(
    () =>
      selectedCategories
        .map((id) => allCategories.find((c) => c.id === id))
        .filter((item): item is CategoryItem => Boolean(item)),
    [allCategories, selectedCategories]
  );

  const filteredDistricts = useMemo(() => {
    const q = dropdownSearch.trim().toLowerCase();
    if (!q) return SRI_LANKA_DISTRICTS;
    return SRI_LANKA_DISTRICTS.filter(
      (d) => d.district.toLowerCase().includes(q) || d.province.toLowerCase().includes(q)
    );
  }, [dropdownSearch]);

  const cityDropdownOptions = useMemo(() => {
    const districtObj =
      SRI_LANKA_DISTRICTS.find((d) => d.district === selectedDistrict) ?? SRI_LANKA_DISTRICTS[0];
    const q = dropdownSearch.trim().toLowerCase();
    const localPool = q
      ? ALL_SRI_LANKA_CITIES.filter((c) => c.city.toLowerCase().includes(q)).map((c) => c.city)
      : districtObj.cities;
    const merged = Array.from(new Set([...localPool, ...onlineCityResults]));
    return merged.slice(0, 60);
  }, [dropdownSearch, onlineCityResults, selectedDistrict]);

  async function selectAvatarPhoto() {
    setFormError(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setFormError(t('errPhotoPermission'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        setPhoto(result.assets[0].uri);
      }
    } catch {
      setFormError(t('errOpenPhotoLib'));
    }
  }

  async function selectNicPhoto(side: 'front' | 'back') {
    setFormError(null);
    setNicPhotosError(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setFormError(t('errPhotoPermission'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [16, 10],
        quality: 0.75,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        if (side === 'front') setNicFrontUri(result.assets[0].uri);
        else setNicBackUri(result.assets[0].uri);
      }
    } catch {
      setFormError(t('errOpenPhotoLib'));
    }
  }

  async function pickPastWorkPhotos() {
    if (portfolioItems.length >= 10) return;
    setFormError(null);
    setPortfolioError(null);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setFormError(t('errMediaPerm'));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 10 - portfolioItems.length,
        quality: 0.78,
      });
      if (!result.canceled && result.assets.length > 0) {
        setPortfolioItems((prev) => [
          ...prev,
          ...result.assets.map((a) => ({ url: a.uri, title: '', description: '' })),
        ].slice(0, 10));
      }
    } catch {
      setFormError(t('errOpenPhotoLib'));
    }
  }

  async function handleDetectHomeAddress() {
    setDetectingHome(true);
    setHomeAddrError(null);
    try {
      const { result, error } = await detectCurrentDeviceLocation();
      if (error || !result) {
        setHomeAddrError(error ?? t('errDetectLocationNow'));
        return;
      }
      setHomeAddress(result.address);
    } finally {
      setDetectingHome(false);
    }
  }

  function addWorkPlaceUnique(place: string) {
    const clean = sanitizeTextInput(place);
    if (clean.length < 2) return;
    setWorkPlaces((prev) =>
      prev.some((p) => p.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
    );
  }

  async function handleDetectWorkArea() {
    setDetectingWorkArea(true);
    setWorkAreaError(null);
    try {
      const { result, error } = await detectCurrentDeviceLocation();
      if (error || !result) {
        setWorkAreaError(error ?? t('errDetectLocationNow'));
        return;
      }
      const city = extractShortCity(result.address);
      const matchedDistrict = matchDistrictForArea(result.address);
      setSelectedDistrict(matchedDistrict);
      setWorkArea(city);
      addWorkPlaceUnique(city);
    } finally {
      setDetectingWorkArea(false);
    }
  }

  function toggleAdditionalCity(city: string) {
    hapticSelect();
    setWorkPlaces((prev) => {
      const exists = prev.some((p) => p.toLowerCase() === city.toLowerCase());
      if (exists) {
        return prev.filter((p) => p.toLowerCase() !== city.toLowerCase());
      }
      return [...prev, city];
    });
  }

  function updateDaySchedule(dayKey: DayKey, patch: Partial<WorkerDaySchedule>) {
    setWorkingHours((prev) => ({
      ...prev,
      [dayKey]: { ...prev[dayKey], ...patch },
    }));
  }

  function validateStep(targetStep: 1 | 2 | 3 | 4): boolean {
    if (targetStep === 1) {
      const cleanName = sanitizeTextInput(name);
      const cleanAddr = sanitizeTextInput(homeAddress);
      const nErr = validateFullName(cleanName);
      const pErr = validateSriLankaPhone(phone);
      const nicErr = validateSriLankaNic(nicNumber) ? t('errWorkerNic') : null;
      const nicPhotoErr = !nicFrontUri || !nicBackUri ? t('errWorkerNicPhotos') : null;
      const addrErr = cleanAddr.length < 5 ? t('errWorkerAddress') : null;

      setNameError(nErr);
      setPhoneError(pErr);
      setNicError(nicErr);
      setNicPhotosError(nicPhotoErr);
      setHomeAddrError(addrErr);
      return !(nErr || pErr || nicErr || nicPhotoErr || addrErr);
    }

    if (targetStep === 2) {
      const activeCats = selectedCategories.filter((id) =>
        allCategories.some((c) => c.id === id)
      );
      const catErr = !approved && activeCats.length === 0 ? t('errWorkerCategories') : null;
      const amount = rate.trim().replace(',', '.');
      const rErr =
        !/^\d{1,8}(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0
          ? t('errWorkerRate')
          : null;

      setCategoriesError(catErr);
      setRateError(rErr);
      return !(catErr || rErr);
    }

    if (targetStep === 3) {
      const cleanArea = sanitizeTextInput(workArea);
      const wErr = cleanArea.length < 2 ? t('errWorkerWorkArea') : null;
      setWorkAreaError(wErr);
      return !wErr;
    }

    const cleanYears = sanitizeTextInput(yearsExperience);
    const yErr = !cleanYears ? t('errWorkerYears') : null;
    const missingDesc = portfolioItems.some((item) => item.description.trim().length < 3);
    const pErr = missingDesc ? t('portfolioPhotoDescRequired') : null;
    const cleanBio = sanitizeTextInput(bio);
    const bErr = cleanBio.length < 10 ? t('errWorkerBio') : null;
    setYearsError(yErr);
    setPortfolioError(pErr);
    setBioError(bErr);
    return !(yErr || pErr || bErr);
  }

  function handleNextStep() {
    Keyboard.dismiss();
    hapticLight();
    if (step === 1 && validateStep(1)) setStep(2);
    else if (step === 2 && validateStep(2)) setStep(3);
    else if (step === 3 && validateStep(3)) setStep(4);
    else if (step === 4 && validateStep(4)) setStep(5);
  }

  function handleBackStep() {
    Keyboard.dismiss();
    if (inFlight.current) return;
    if (step > 1) {
      setStep((s) => (s - 1) as WizardStep);
    } else {
      onBack();
    }
  }

  async function save() {
    if (inFlight.current) return;
    for (const s of [1, 2, 3, 4] as const) {
      if (!validateStep(s)) {
        setStep(s);
        return;
      }
    }
    if (!confirmedAccurate) {
      setConfirmError(t('errWorkerConfirm'));
      requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
      return;
    }

    const cleanName = sanitizeTextInput(name);
    const cleanArea = sanitizeTextInput(workArea);
    const cleanBio = sanitizeTextInput(bio);
    const cleanHomeAddr = sanitizeTextInput(homeAddress);
    const cleanNic = normalizeSriLankaNic(nicNumber);
    const cleanYears = sanitizeTextInput(yearsExperience);
    const amount = rate.trim().replace(',', '.');

    const dbCategories = categoriesQuery.data ?? [];
    const validDbSelection = selectedCategories.filter((id) =>
      dbCategories.some((c) => c.id === id)
    );
    const hasExtraCleaner = selectedCategories.includes(EXTRA_CLEANER_CATEGORY.id);
    const rpcCategoryIds =
      validDbSelection.length > 0
        ? validDbSelection
        : dbCategories[0]?.id
          ? [dbCategories[0].id]
          : [];

    const mergedPlaces = Array.from(
      new Set([cleanArea, ...workPlaces.map((p) => sanitizeTextInput(p)).filter(Boolean)])
    );

    inFlight.current = true;
    setSaving(true);
    setFormError(null);
    setConfirmError(null);

    try {
      await saveWorkerRegistration({
        fullName: cleanName,
        phone: toSriLankaE164(phone),
        workArea: cleanArea,
        hourlyRate: Number(amount),
        bio: cleanBio,
        categoryIds: rpcCategoryIds,
        avatarUri: photo,
        nicNumber: cleanNic,
        nicFrontUri,
        nicBackUri,
        homeAddress: cleanHomeAddr,
        district: selectedDistrict,
        workPlaces: mergedPlaces,
        workingHours,
        yearsExperience: cleanYears,
        pastWorkPhotos: portfolioItems.map((item) => item.url),
        portfolioItems: portfolioItems.map((item) => ({
          url: item.url,
          title: (item.title ?? '').trim() || undefined,
          description: sanitizeTextInput(item.description),
        })),
        extraRoleSlugs: hasExtraCleaner ? ['cleaner'] : [],
      });
      onSaved?.();
    } catch (err) {
      const known =
        err instanceof Error &&
        (err.message === t('workerRegistrationUnavailable') ||
          err.message === t('workerNicUploadFailed') ||
          err.message === t('authSessionExpired'));
      setFormError(known ? err.message : t('authSaveProfileError'));
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const stageMeta = [
    { title: t('workerStep1Title'), sub: t('workerStep1Sub') },
    { title: t('workerStep2Title'), sub: t('workerStep2Sub') },
    { title: t('workerStep3PlacesTitle'), sub: t('workerStep3PlacesSub') },
    { title: t('workerStep4ScheduleTitle'), sub: t('workerStep4ScheduleSub') },
    { title: t('workerStep5ReviewTitle'), sub: t('workerStep5ReviewSub') },
  ][step - 1];

  const dayRows: { key: DayKey; label: string }[] = [
    { key: 'monFri', label: t('monToFri') },
    { key: 'saturday', label: t('saturdayLabel') },
    { key: 'sunday', label: t('sundayLabel') },
  ];

  const openDropdown = (mode: Exclude<DropdownMode, null>) => {
    hapticLight();
    setDropdownSearch('');
    setLastDropdownMode(mode);
    setDropdownMode(mode);
  };
  const renderedDropdownMode = dropdownMode ?? lastDropdownMode;

  return (
    <KeyboardScrollContext.Provider value={keyboardContextValue}>
      <View style={[styles.root, { paddingTop: insets.top }]}>
        {/* Top Bar + 5-Stage Progress Bar (single step/5 counter next to lines) */}
        <View style={styles.topHeader}>
          <View style={styles.topBar}>
            <Pressable
              onPress={handleBackStep}
              style={styles.circleIconBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('back')}>
              <ArrowLeft size={19} color={Colors.textPrimary} strokeWidth={2} />
            </Pressable>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.topTitle}>
              {t('workerApplicationTitle')}
            </Text>
            <Pressable
              onPress={() => {
                hapticLight();
                setInfoSheetOpen(true);
              }}
              style={styles.circleIconBtn}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('workerInfoTitle')}>
              <Info size={19} color={Colors.primary} strokeWidth={2} />
            </Pressable>
          </View>

          <View style={styles.progressRow}>
            {[1, 2, 3, 4, 5].map((seg) => (
              <Animated.View
                key={seg}
                layout={LinearTransition.duration(180)}
                style={[styles.progressSeg, seg <= step && styles.progressSegActive]}
              />
            ))}
            <Text style={styles.progressCount}>{step}/5</Text>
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
                  insets.bottom + 28,
                  keyboardHeight > 0 ? keyboardHeight + 96 : 28
                ),
              },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}>
            {/* Stage Heading */}
            <View style={styles.stageHeader}>
              <Text style={styles.stageHeading}>{stageMeta.title}</Text>
              <Text style={styles.stageSubheading}>{stageMeta.sub}</Text>
            </View>

            {formError ? (
              <View style={styles.bannerWrap}>
                <StatusBanner message={formError} tone="error" />
              </View>
            ) : null}

            {/* STAGE 1: Identity, Mandatory NIC & Residential Address */}
            {step === 1 ? (
              <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
                <View style={styles.avatarRow}>
                  <Pressable
                    onPress={() => void selectAvatarPhoto()}
                    disabled={saving}
                    style={styles.avatarButton}
                    accessibilityRole="button"
                    accessibilityLabel={t('tapChangePhoto')}>
                    <View style={styles.avatarCircle}>
                      {photo ? (
                        <Image source={{ uri: photo }} style={styles.avatarImage} contentFit="cover" />
                      ) : initials ? (
                        <Text style={styles.avatarInitials}>{initials}</Text>
                      ) : (
                        <UserIcon size={34} color={Colors.primaryBright} strokeWidth={1.8} />
                      )}
                    </View>
                    <View style={styles.cameraBadge}>
                      <Camera size={15} color={Colors.textInverse} strokeWidth={2.2} />
                    </View>
                  </Pressable>
                  <Text style={styles.photoHint}>
                    {photo ? t('tapChangePhoto') : t('tapAddProfilePic')}
                  </Text>
                </View>

                <Input
                  label={t('fullNameLabel')}
                  value={name}
                  onChangeText={(txt) => {
                    setName(txt);
                    if (nameError) setNameError(null);
                  }}
                  error={nameError}
                  placeholder={t('fullNamePlaceholder')}
                  maxLength={200}
                  autoCapitalize="words"
                  autoComplete="name"
                  editable={!saving}
                />

                <Input
                  label={t('phoneNumberLabel')}
                  value={phone}
                  onChangeText={(value) => {
                    setPhone(formatSriLankaLocalInput(value));
                    if (phoneError) setPhoneError(null);
                  }}
                  error={phoneError}
                  placeholder={t('phoneNumberPlaceholder')}
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  maxLength={12}
                  editable={!saving}
                  leftAdornment={
                    <View style={styles.prefixPill}>
                      <Text style={styles.flag}>🇱🇰</Text>
                      <Text style={styles.countryCode}>+94</Text>
                    </View>
                  }
                />

                {/* Mandatory NIC Number + Mandatory Front & Back Photos */}
                <View style={styles.sectionBlock}>
                  <Input
                    label={t('workerNicLabel')}
                    value={nicNumber}
                    onChangeText={(txt) => {
                      setNicNumber(txt.toUpperCase());
                      if (nicError) setNicError(null);
                    }}
                    error={nicError}
                    helperText={t('workerNicHint')}
                    placeholder={t('workerNicPlaceholder')}
                    autoCapitalize="characters"
                    maxLength={14}
                    editable={!saving}
                    leftAdornment={
                      <CreditCard size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                    }
                  />

                  <Text style={styles.smallFieldLabel}>{t('workerNicPhotosLabel')}</Text>
                  <View style={styles.nicPhotoRow}>
                    {(
                      [
                        { side: 'front', label: t('workerNicFront'), uri: nicFrontUri },
                        { side: 'back', label: t('workerNicBack'), uri: nicBackUri },
                      ] as const
                    ).map((slot) => (
                      <Pressable
                        key={slot.side}
                        onPress={() => void selectNicPhoto(slot.side)}
                        style={[
                          styles.nicPhotoCard,
                          Boolean(nicPhotosError) && !slot.uri && styles.nicPhotoCardError,
                        ]}>
                        {slot.uri ? (
                          <>
                            <Image
                              source={{ uri: slot.uri }}
                              style={styles.nicPhotoImg}
                              contentFit="cover"
                            />
                            <Pressable
                              onPress={() =>
                                slot.side === 'front' ? setNicFrontUri(null) : setNicBackUri(null)
                              }
                              style={styles.removePhotoBtn}
                              hitSlop={6}>
                              <X size={12} color={Colors.textInverse} strokeWidth={2.5} />
                            </Pressable>
                          </>
                        ) : (
                          <View style={styles.nicPhotoEmpty}>
                            <Camera size={18} color={Colors.primaryBright} strokeWidth={2} />
                            <Text numberOfLines={1} style={styles.nicPhotoLabel}>
                              {slot.label}
                            </Text>
                          </View>
                        )}
                      </Pressable>
                    ))}
                  </View>
                  {nicPhotosError ? (
                    <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                      <AlertCircle size={14} color={Colors.danger} />
                      <Text style={styles.errorText}>{nicPhotosError}</Text>
                    </Animated.View>
                  ) : null}
                </View>

                {/* Clean Residential Address (no inline Admin Only tag; privacy shown in Info dropup) */}
                <View style={styles.sectionBlock}>
                  <Input
                    label={t('workerPrivateAddressLabel')}
                    value={homeAddress}
                    onChangeText={(txt) => {
                      setHomeAddress(txt);
                      if (homeAddrError) setHomeAddrError(null);
                    }}
                    error={homeAddrError}
                    helperText={t('workerPrivateAddressHint')}
                    placeholder={t('workerPrivateAddressPlaceholder')}
                    autoCapitalize="words"
                    autoComplete="street-address"
                    editable={!saving}
                    leftAdornment={
                      <MapPin size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                    }
                  />

                  <Pressable
                    onPress={() => void handleDetectHomeAddress()}
                    disabled={detectingHome || saving}
                    style={({ pressed }) => [
                      styles.detectBtnExternal,
                      pressed && styles.detectBtnPressed,
                    ]}>
                    {detectingHome ? (
                      <ActivityIndicator size="small" color={Colors.primaryBright} />
                    ) : (
                      <LocateFixed size={16} color={Colors.primaryBright} strokeWidth={2.2} />
                    )}
                    <Text style={styles.detectBtnText}>
                      {detectingHome ? t('detecting') : t('detectLocation')}
                    </Text>
                  </Pressable>
                </View>
              </Animated.View>
            ) : null}

            {/* STAGE 2: Service Categories (All 8 Roles with Gig Icons) & Hourly Rate */}
            {step === 2 ? (
              <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
                <View style={styles.sectionBlock}>
                  <View style={styles.labelRow}>
                    <Text style={styles.groupLabel}>{t('workerCategories')}</Text>
                    <Text style={styles.charCount}>{selectedCategories.length}/10</Text>
                  </View>
                  <Text style={styles.helperCopy}>
                    {approved ? t('workerCategoriesLockedNote') : t('workerCategoriesHint')}
                  </Text>

                  {categoriesQuery.loading ? (
                    <ActivityIndicator color={Colors.primaryBright} style={styles.loaderPad} />
                  ) : null}

                  {categoriesQuery.failed ? (
                    <Button
                      label={t('retry')}
                      variant="outline"
                      onPress={() => void categoriesQuery.refresh(true)}
                    />
                  ) : null}

                  <View style={styles.serviceGrid}>
                    {allCategories
                      .filter((cat) => !approved || selectedCategories.includes(cat.id))
                      .map((category) => {
                        const isSelected = selectedCategories.includes(category.id);
                        const isPrimary = selectedCategories[0] === category.id;
                        const label = getCategoryLabel(category.slug, category.name, language);
                        return (
                          <WorkerCategoryCard
                            key={category.id}
                            category={category}
                            label={label}
                            perHrLabel={t('perHr')}
                            primaryLabel={t('workerPrimaryCategory')}
                            selected={isSelected}
                            isPrimary={isPrimary}
                            disabled={approved || saving}
                            onToggle={() => {
                              setCategoriesError(null);
                              setSelectedCategories((current) =>
                                current.includes(category.id)
                                  ? current.filter((id) => id !== category.id)
                                  : current.length < 10
                                    ? [...current, category.id]
                                    : current
                              );
                            }}
                          />
                        );
                      })}
                  </View>

                  {categoriesError ? (
                    <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                      <AlertCircle size={14} color={Colors.danger} />
                      <Text style={styles.errorText}>{categoriesError}</Text>
                    </Animated.View>
                  ) : null}
                </View>

                <View style={styles.sectionBlock}>
                  <Input
                    label={t('workerRate')}
                    value={rate}
                    onChangeText={(txt) => {
                      setRate(txt);
                      if (rateError) setRateError(null);
                    }}
                    error={rateError}
                    placeholder="2000"
                    maxLength={11}
                    keyboardType="decimal-pad"
                    editable={!saving}
                    leftAdornment={<Text style={styles.currencyPrefix}>LKR</Text>}
                    rightAdornment={<Text style={styles.rateSuffix}>{t('perHr')}</Text>}
                  />
                  {primaryCategory?.base_hourly_rate_lkr ? (
                    <View style={styles.suggestedRateRow}>
                      <Text style={styles.helperCopy}>
                        {t('workerSuggestedRate')}{' '}
                        <Text style={styles.suggestedRateBold}>
                          {formatLkr(Number(primaryCategory.base_hourly_rate_lkr))}
                          {t('perHr')}
                        </Text>
                      </Text>
                      <Pressable
                        onPress={() => {
                          hapticLight();
                          setRate(String(Math.round(Number(primaryCategory.base_hourly_rate_lkr))));
                          setRateError(null);
                        }}
                        style={styles.useRateChip}>
                        <Text style={styles.useRateText}>{t('workerUseRateBtn')}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </Animated.View>
            ) : null}

            {/* STAGE 3: Work Places & Service Areas (Dedicated Stage, Dropdowns, Sri Lankan Cities, NO Map) */}
            {step === 3 ? (
              <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
                {/* Auto-Detect Current City & District */}
                <Pressable
                  onPress={() => void handleDetectWorkArea()}
                  disabled={detectingWorkArea || saving}
                  style={({ pressed }) => [
                    styles.detectHeroBtn,
                    pressed && styles.detectBtnPressed,
                  ]}>
                  {detectingWorkArea ? (
                    <ActivityIndicator size="small" color={Colors.primaryBright} />
                  ) : (
                    <LocateFixed size={18} color={Colors.primaryBright} strokeWidth={2.2} />
                  )}
                  <Text style={styles.detectHeroText}>
                    {detectingWorkArea ? t('detecting') : t('detectLocation')}
                  </Text>
                </Pressable>

                {/* District Dropdown Box */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.groupLabel}>{t('workerDistrictLabel')}</Text>
                  <Pressable
                    onPress={() => openDropdown('district')}
                    style={styles.dropdownBox}>
                    <MapPin size={18} color={Colors.primaryBright} strokeWidth={2} />
                    <Text style={styles.dropdownValue}>
                      {selectedDistrict || t('workerSelectDistrict')}
                    </Text>
                    <ChevronDown size={18} color={Colors.textSecondary} />
                  </Pressable>
                </View>

                {/* Primary City Dropdown Box */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.groupLabel}>{t('workerPrimaryCityLabel')}</Text>
                  <Pressable
                    onPress={() => openDropdown('primaryCity')}
                    style={[
                      styles.dropdownBox,
                      Boolean(workAreaError) && styles.dropdownBoxError,
                    ]}>
                    <MapPin size={18} color={Colors.primaryBright} strokeWidth={2} />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.dropdownValue,
                        !workArea && styles.dropdownPlaceholder,
                      ]}>
                      {workArea || t('workerSelectCity')}
                    </Text>
                    <ChevronDown size={18} color={Colors.textSecondary} />
                  </Pressable>
                  {workAreaError ? (
                    <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                      <AlertCircle size={14} color={Colors.danger} />
                      <Text style={styles.errorText}>{workAreaError}</Text>
                    </Animated.View>
                  ) : null}
                </View>

                {/* Additional Service Cities Dropdown Box + Selected Locations Box */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.groupLabel}>{t('workerAdditionalCitiesLabel')}</Text>
                  <Pressable
                    onPress={() => openDropdown('additionalCities')}
                    style={styles.dropdownBox}>
                    <Plus size={18} color={Colors.primaryBright} strokeWidth={2.2} />
                    <Text numberOfLines={1} style={[styles.dropdownValue, styles.dropdownPlaceholder]}>
                      {t('workerAddCitiesBtn')}
                    </Text>
                    <ChevronDown size={18} color={Colors.textSecondary} />
                  </Pressable>
                </View>

                {/* Structured Selected Locations Box */}
                <View style={styles.selectedLocationsCard}>
                  <View style={styles.selectedLocationsHeader}>
                    <Text style={styles.selectedLocationsTitle}>
                      {t('selectedLocationsTitle')}
                    </Text>
                    <View style={styles.selectedCountBadge}>
                      <Text style={styles.selectedCountText}>{workPlaces.length}</Text>
                    </View>
                  </View>

                  {workPlaces.length === 0 ? (
                    <Text style={styles.noLocationsText}>{t('noLocationsSelected')}</Text>
                  ) : (
                    <View style={styles.selectedLocationsList}>
                      {workPlaces.map((place, idx) => {
                        const isPrimaryPlace =
                          workArea.trim().toLowerCase() === place.toLowerCase();
                        return (
                          <View
                            key={place}
                            style={[
                              styles.selectedLocationRow,
                              idx < workPlaces.length - 1 && styles.selectedLocationDivider,
                            ]}>
                            <View style={styles.selectedLocationLeft}>
                              <MapPin
                                size={15}
                                color={isPrimaryPlace ? Colors.primaryBright : Colors.textSecondary}
                                strokeWidth={2}
                              />
                              <Text numberOfLines={1} style={styles.selectedLocationName}>
                                {place}
                              </Text>
                              {isPrimaryPlace ? (
                                <View style={styles.primaryBadge}>
                                  <Text style={styles.primaryBadgeText}>
                                    {t('workerPrimaryCategory')}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            {!isPrimaryPlace ? (
                              <Pressable
                                onPress={() => toggleAdditionalCity(place)}
                                hitSlop={8}
                                style={styles.locationRemoveBtn}>
                                <X size={14} color={Colors.textSecondary} strokeWidth={2.3} />
                              </Pressable>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </Animated.View>
            ) : null}

            {/* STAGE 4: Working Hours (Clock Dial), Typed Years of Experience, Past Work & Bio */}
            {step === 4 ? (
              <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
                {/* Working Hours */}
                <View style={styles.sectionBlock}>
                  <View style={styles.labelRow}>
                    <Text style={styles.groupLabel}>{t('workerWorkingHoursLabel')}</Text>
                    <Clock size={16} color={Colors.primaryBright} />
                  </View>

                  <View style={styles.scheduleList}>
                    {dayRows.map((row) => {
                      const dayData = workingHours[row.key];
                      return (
                        <View key={row.key} style={styles.scheduleCard}>
                          <View style={styles.scheduleTopRow}>
                            <View style={styles.scheduleDayCopy}>
                              <Text style={styles.scheduleDayTitle}>{row.label}</Text>
                              <Text style={styles.scheduleStatusSub}>
                                {dayData.enabled ? `${dayData.start} – ${dayData.end}` : t('workerDayOff')}
                              </Text>
                            </View>
                            <Switch
                              value={dayData.enabled}
                              onValueChange={(next) => {
                                hapticSelect();
                                updateDaySchedule(row.key, { enabled: next });
                              }}
                              trackColor={{ false: Colors.border, true: Colors.primaryBright }}
                              thumbColor={Colors.background}
                            />
                          </View>

                          {dayData.enabled ? (
                            <View style={styles.timeRangeRow}>
                              <Pressable
                                onPress={() => setTimePickerTarget({ dayKey: row.key, field: 'start' })}
                                style={styles.timeBtn}>
                                <Text style={styles.timeBtnLabel}>{t('workerStartTime')}</Text>
                                <Text style={styles.timeBtnValue}>{dayData.start}</Text>
                              </Pressable>
                              <Text style={styles.timeDash}>–</Text>
                              <Pressable
                                onPress={() => setTimePickerTarget({ dayKey: row.key, field: 'end' })}
                                style={styles.timeBtn}>
                                <Text style={styles.timeBtnLabel}>{t('workerEndTime')}</Text>
                                <Text style={styles.timeBtnValue}>{dayData.end}</Text>
                              </Pressable>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                </View>

                {/* Years of Experience (Typed Input) */}
                <Input
                  label={t('workerYearsExpLabel')}
                  value={yearsExperience}
                  onChangeText={(txt) => {
                    setYearsExperience(txt);
                    if (yearsError) setYearsError(null);
                  }}
                  error={yearsError}
                  placeholder={t('workerYearsExpPlaceholder')}
                  keyboardType="number-pad"
                  maxLength={20}
                  editable={!saving}
                  leftAdornment={
                    <Briefcase size={18} color={Colors.textSecondary} strokeWidth={1.9} />
                  }
                  rightAdornment={<Text style={styles.rateSuffix}>{t('workerYearsUnit')}</Text>}
                />

                {/* Past Work Photos with Descriptions */}
                <View style={styles.sectionBlock}>
                  <View style={styles.labelRow}>
                    <Text style={[styles.groupLabel, styles.flexLabel]}>
                      {t('workerPastWorkTitle')}
                    </Text>
                    <Text style={styles.charCount}>{portfolioItems.length} / 10</Text>
                  </View>

                  {portfolioItems.length === 0 ? (
                    <Animated.View entering={FadeInDown.duration(180)}>
                      <Pressable
                        onPress={() => void pickPastWorkPhotos()}
                        style={styles.emptyAddPhotoCard}>
                        <View style={styles.enlargedAddBadge}>
                          <Plus size={26} color={Colors.textInverse} strokeWidth={2.5} />
                        </View>
                        <View style={styles.emptyAddCopy}>
                          <Text style={styles.emptyAddTitle}>{t('addPhotos')}</Text>
                          <Text style={styles.emptyAddSub}>{t('workerPastWorkSub')}</Text>
                        </View>
                        <Camera size={20} color={Colors.primary} strokeWidth={1.9} />
                      </Pressable>
                    </Animated.View>
                  ) : (
                    <Animated.View layout={LinearTransition.duration(180)} style={styles.portfolioCardsList}>
                      {portfolioItems.map((item, idx) => (
                        <Animated.View
                          key={`${item.url}-${idx}`}
                          entering={ZoomIn.duration(180)}
                          style={styles.portfolioEditCard}>
                          <View style={styles.portfolioEditTop}>
                            <View style={styles.photoSlot}>
                              <Image source={{ uri: item.url }} style={styles.photoThumb} contentFit="cover" />
                            </View>
                            <View style={styles.portfolioEditFields}>
                              <TextInput
                                value={item.title ?? ''}
                                onChangeText={(title) => {
                                  setPortfolioItems((prev) =>
                                    prev.map((row, at) => (at === idx ? { ...row, title } : row))
                                  );
                                }}
                                placeholder={t('portfolioPhotoTitlePlaceholder')}
                                placeholderTextColor={Colors.textMuted}
                                maxLength={80}
                                style={styles.portfolioMiniInput}
                              />
                              <TextInput
                                value={item.description}
                                onChangeText={(description) => {
                                  setPortfolioError(null);
                                  setPortfolioItems((prev) =>
                                    prev.map((row, at) => (at === idx ? { ...row, description } : row))
                                  );
                                }}
                                placeholder={t('portfolioPhotoDescPlaceholder')}
                                placeholderTextColor={Colors.textMuted}
                                multiline
                                maxLength={240}
                                style={[
                                  styles.portfolioMiniInput,
                                  styles.portfolioMiniDesc,
                                  item.description.trim().length < 3 && Boolean(portfolioError) && styles.portfolioInputError,
                                ]}
                              />
                            </View>
                            <Pressable
                              onPress={() =>
                                setPortfolioItems((prev) => prev.filter((_, i) => i !== idx))
                              }
                              style={styles.removePhotoInlineBtn}
                              hitSlop={6}>
                              <X size={14} color={Colors.danger} strokeWidth={2.5} />
                            </Pressable>
                          </View>
                        </Animated.View>
                      ))}

                      {portfolioItems.length < 10 ? (
                        <Pressable
                          onPress={() => void pickPastWorkPhotos()}
                          style={styles.addMorePhotoBtn}>
                          <Plus size={17} color={Colors.primaryBright} strokeWidth={2.4} />
                          <Text style={styles.addMorePhotoText}>{t('addPhotos')}</Text>
                        </Pressable>
                      ) : null}
                    </Animated.View>
                  )}

                  {portfolioError ? (
                    <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                      <AlertCircle size={14} color={Colors.danger} />
                      <Text style={styles.errorText}>{portfolioError}</Text>
                    </Animated.View>
                  ) : null}

                  <Text style={styles.proTip}>{t('workerPastWorkTip')}</Text>
                </View>

                {/* Auto-expanding Bio */}
                <View style={styles.sectionBlock}>
                  <View style={styles.labelRow}>
                    <Text style={[styles.groupLabel, styles.flexLabel]}>{t('workerBio')}</Text>
                    <Text
                      style={[
                        styles.charCount,
                        bio.trim().length >= 10 && styles.charCountValid,
                      ]}>
                      {bio.trim().length}/10 {t('charsMin')}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.descInputBox,
                      bioFocused && styles.inputBoxFocused,
                      Boolean(bioError) && styles.inputBoxError,
                    ]}>
                    <TextInput
                      value={bio}
                      onChangeText={(txt) => {
                        setBio(txt);
                        if (bioError && txt.trim().length >= 10) setBioError(null);
                      }}
                      placeholder={t('workerBioPlaceholder')}
                      placeholderTextColor={Colors.textMuted}
                      cursorColor={Colors.primaryBright}
                      selectionColor="rgba(37, 99, 235, 0.22)"
                      multiline
                      maxLength={4000}
                      editable={!saving}
                      scrollEnabled={bioHeight >= 240}
                      onContentSizeChange={(e) => {
                        const nextH = Math.ceil(e.nativeEvent.contentSize.height) + 18;
                        setBioHeight(Math.min(240, Math.max(112, nextH)));
                      }}
                      onFocus={(e) => {
                        setBioFocused(true);
                        scrollToInput(e.target);
                      }}
                      onBlur={() => setBioFocused(false)}
                      style={[styles.descTextInput, { height: bioHeight }]}
                    />
                  </View>
                  {bioError ? (
                    <Animated.View entering={FadeIn.duration(160)} style={styles.errorRow}>
                      <AlertCircle size={14} color={Colors.danger} />
                      <Text style={styles.errorText}>{bioError}</Text>
                    </Animated.View>
                  ) : null}
                </View>
              </Animated.View>
            ) : null}

            {/* STAGE 5: Review & Submit */}
            {step === 5 ? (
              <Animated.View entering={FadeInRight.duration(200)} style={styles.stepBody}>
                <Animated.View entering={FadeInDown.duration(180)} style={styles.readyBanner}>
                  <CheckCircle2 size={20} color={Colors.success} strokeWidth={2.2} />
                  <View style={styles.flex}>
                    <Text style={styles.readyTitle}>{t('almostThere')}</Text>
                    <Text style={styles.readySub}>{t('workerStep5ReviewSub')}</Text>
                  </View>
                </Animated.View>

                {/* Review Card 1: Identity & NIC */}
                <Animated.View entering={FadeInDown.delay(35).duration(180)} style={styles.reviewCard}>
                  <View style={styles.reviewHeadRow}>
                    <Text style={styles.reviewEyebrow}>{t('workerReviewIdentity')}</Text>
                    <Pressable onPress={() => setStep(1)} hitSlop={8}>
                      <Text style={styles.editJumpText}>{t('workerEditSection')}</Text>
                    </Pressable>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('fullNameLabel')}</Text>
                    <Text style={styles.sumValWrap}>{name}</Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('phoneNumberLabel')}</Text>
                    <Text style={styles.sumValWrap}>+94 {phone}</Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerNicLabel')}</Text>
                    <Text style={styles.sumValWrap}>{normalizeSriLankaNic(nicNumber)}</Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerNicPhotosLabel')}</Text>
                    <Text style={styles.sumValWrap}>2 {t('attachedCount')}</Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerPrivateAddressLabel')}</Text>
                    <Text numberOfLines={2} style={styles.sumValWrap}>
                      {homeAddress}
                    </Text>
                  </View>
                </Animated.View>

                {/* Review Card 2: Services & Rate */}
                <Animated.View entering={FadeInDown.delay(65).duration(180)} style={styles.reviewCard}>
                  <View style={styles.reviewHeadRow}>
                    <Text style={styles.reviewEyebrow}>{t('workerReviewServices')}</Text>
                    <Pressable onPress={() => setStep(2)} hitSlop={8}>
                      <Text style={styles.editJumpText}>{t('workerEditSection')}</Text>
                    </Pressable>
                  </View>
                  <View style={styles.reviewCatsWrap}>
                    {selectedCategoryItems.map((cat, idx) => (
                      <View key={cat.id} style={styles.reviewCatPill}>
                        <ServiceWorkerIcon slug={cat.slug} active size={22} />
                        <Text style={styles.reviewCatText}>
                          {getCategoryLabel(cat.slug, cat.name, language)}
                          {idx === 0 ? ` • ${t('workerPrimaryCategory')}` : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerRate')}</Text>
                    <Text style={styles.sumValWrap}>
                      {formatLkr(Number(rate.replace(',', '.')) || 0)}
                      {t('perHr')}
                    </Text>
                  </View>
                </Animated.View>

                {/* Review Card 3: Work Places */}
                <Animated.View entering={FadeInDown.delay(95).duration(180)} style={styles.reviewCard}>
                  <View style={styles.reviewHeadRow}>
                    <Text style={styles.reviewEyebrow}>{t('workerReviewPlaces')}</Text>
                    <Pressable onPress={() => setStep(3)} hitSlop={8}>
                      <Text style={styles.editJumpText}>{t('workerEditSection')}</Text>
                    </Pressable>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerDistrictLabel')}</Text>
                    <Text style={styles.sumValWrap}>{selectedDistrict}</Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerPrimaryCityLabel')}</Text>
                    <Text style={styles.sumValWrap}>{workArea}</Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerAdditionalCitiesLabel')}</Text>
                    <Text numberOfLines={3} style={styles.sumValWrap}>
                      {Array.from(new Set([workArea, ...workPlaces].filter(Boolean))).join(', ')}
                    </Text>
                  </View>
                </Animated.View>

                {/* Review Card 4: Hours, Experience & Past Work */}
                <Animated.View entering={FadeInDown.delay(125).duration(180)} style={styles.reviewCard}>
                  <View style={styles.reviewHeadRow}>
                    <Text style={styles.reviewEyebrow}>{t('workerReviewSchedule')}</Text>
                    <Pressable onPress={() => setStep(4)} hitSlop={8}>
                      <Text style={styles.editJumpText}>{t('workerEditSection')}</Text>
                    </Pressable>
                  </View>
                  {dayRows.map((row) => {
                    const day = workingHours[row.key];
                    return (
                      <View key={row.key} style={styles.sumRow}>
                        <Text style={styles.sumKey}>{row.label}</Text>
                        <Text style={styles.sumValWrap}>
                          {day.enabled ? `${day.start} – ${day.end}` : t('workerDayOff')}
                        </Text>
                      </View>
                    );
                  })}
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerYearsExpLabel')}</Text>
                    <Text style={styles.sumValWrap}>
                      {yearsExperience} {t('workerYearsUnit')}
                    </Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('pastWork')}</Text>
                    <Text style={styles.sumValWrap}>
                      {portfolioItems.length} {t('attachedCount')}
                    </Text>
                  </View>
                  <View style={styles.sumRow}>
                    <Text style={styles.sumKey}>{t('workerBio')}</Text>
                    <Text numberOfLines={3} style={styles.sumValWrap}>
                      {bio}
                    </Text>
                  </View>
                </Animated.View>

                <View style={styles.importantCard}>
                  <View style={styles.importantHeader}>
                    <Info size={16} color={Colors.primaryBright} />
                    <Text style={styles.importantTitle}>{t('importantTitle')}</Text>
                  </View>
                  <Text style={styles.importantBullet}>• {t('workerGoodToKnow1')}</Text>
                  <Text style={styles.importantBullet}>• {t('workerGoodToKnow2')}</Text>
                  <Text style={styles.importantBullet}>• {t('workerGoodToKnow3')}</Text>
                </View>

                <View style={styles.sectionBlock}>
                  <Pressable
                    onPress={() => {
                      setConfirmedAccurate((v) => !v);
                      setConfirmError(null);
                    }}
                    style={[
                      styles.termsCheckRow,
                      Boolean(confirmError) && styles.termsCheckRowError,
                    ]}>
                    <View
                      style={[
                        styles.checkbox,
                        confirmedAccurate && styles.checkboxChecked,
                        Boolean(confirmError) && !confirmedAccurate && styles.checkboxError,
                      ]}>
                      {confirmedAccurate ? (
                        <Check size={13} color={Colors.textInverse} strokeWidth={3} />
                      ) : null}
                    </View>
                    <Text style={styles.termsText}>{t('workerConfirmAccurate')}</Text>
                  </Pressable>
                  {confirmError ? (
                    <Animated.View entering={FadeIn.duration(160)} style={styles.termsErrorInline}>
                      <AlertCircle size={15} color={Colors.danger} strokeWidth={2.2} />
                      <Text style={styles.termsErrorText}>{confirmError}</Text>
                    </Animated.View>
                  ) : null}
                </View>
              </Animated.View>
            ) : null}
          </ScrollView>

          {/* Bottom Wizard Action Bar */}
          {step < 5 ? (
            <View style={[styles.bottomBar, { paddingBottom: Math.max(14, bottomPadding ?? insets.bottom + 8) }]}>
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
              style={[
                styles.bottomReviewBar,
                { paddingBottom: Math.max(14, bottomPadding ?? insets.bottom + 8) },
              ]}>
              <Pressable
                onPress={() => void save()}
                disabled={saving || (!approved && !allCategories.length)}
                style={styles.darkPublishBtn}>
                {saving ? (
                  <ActivityIndicator size="small" color={Colors.textInverse} />
                ) : (
                  <>
                    <ShieldCheck size={18} color={Colors.textInverse} strokeWidth={2.2} />
                    <Text numberOfLines={2} style={styles.darkPublishText}>
                      {t(application ? 'saveChanges' : 'workerSubmit')}
                    </Text>
                  </>
                )}
              </Pressable>
              <Pressable onPress={handleBackStep} disabled={saving} style={styles.reviewBackBtn}>
                <Text numberOfLines={1} style={styles.backPillText}>
                  {t('back')}
                </Text>
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      </View>

      {/* Info Dropup Sheet (Verification & Privacy) */}
      <BottomSheetModal visible={infoSheetOpen} onClose={() => setInfoSheetOpen(false)}>
        <View style={styles.sheetHeader}>
          <View style={styles.infoSheetTitleRow}>
            <View style={styles.infoIconBadge}>
              <Lock size={16} color={Colors.primary} strokeWidth={2.2} />
            </View>
            <Text style={styles.sheetTitle}>{t('workerInfoTitle')}</Text>
          </View>
          <Pressable onPress={() => setInfoSheetOpen(false)} style={styles.closeBtn} hitSlop={8}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>
        <View style={styles.sheetBody}>
          <View style={styles.infoCard}>
            <Text style={styles.infoBullet}>• {t('workerInfoBody1')}</Text>
            <Text style={styles.infoBullet}>• {t('workerInfoBody2')}</Text>
            <Text style={styles.infoBullet}>• {t('workerInfoBody3')}</Text>
          </View>
          <Button label={t('close')} onPress={() => setInfoSheetOpen(false)} />
        </View>
      </BottomSheetModal>

      {/* Sri Lanka Districts & Cities Searchable Dropdown Modal */}
      <BottomSheetModal
        visible={Boolean(dropdownMode)}
        onClose={() => setDropdownMode(null)}
        avoidKeyboard>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>
            {renderedDropdownMode === 'district'
              ? t('workerDistrictLabel')
              : renderedDropdownMode === 'primaryCity'
                ? t('workerPrimaryCityLabel')
                : t('workerAdditionalCitiesLabel')}
          </Text>
          <Pressable onPress={() => setDropdownMode(null)} style={styles.closeBtn} hitSlop={8}>
            <X size={18} color={Colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.sheetBody}>
          <View style={styles.searchBarBox}>
            <Search size={16} color={Colors.textMuted} />
            <TextInput
              value={dropdownSearch}
              onChangeText={setDropdownSearch}
              placeholder={
                renderedDropdownMode === 'district'
                  ? t('workerSearchDistrictPlaceholder')
                  : t('workerSearchCityPlaceholder')
              }
              placeholderTextColor={Colors.textMuted}
              style={styles.searchBarInput}
            />
            {searchingOnlineCities ? (
              <ActivityIndicator size="small" color={Colors.primaryBright} />
            ) : dropdownSearch ? (
              <Pressable onPress={() => setDropdownSearch('')} hitSlop={8}>
                <X size={15} color={Colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            style={styles.dropdownListScroll}
            contentContainerStyle={styles.dropdownListContent}
            nestedScrollEnabled
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator>
            {renderedDropdownMode === 'district'
              ? filteredDistricts.map((item) => {
                  const active = selectedDistrict === item.district;
                  return (
                    <Pressable
                      key={item.district}
                      onPress={() => {
                        hapticSelect();
                        setSelectedDistrict(item.district);
                        if (workArea && !item.cities.includes(workArea)) {
                          setWorkArea('');
                        }
                        setDropdownMode(null);
                      }}
                      style={[styles.dropdownOption, active && styles.dropdownOptionActive]}>
                      <View style={styles.flex}>
                        <Text
                          style={[
                            styles.dropdownOptionText,
                            active && styles.dropdownOptionTextActive,
                          ]}>
                          {item.district}
                        </Text>
                        <Text style={styles.dropdownOptionSub}>{item.province}</Text>
                      </View>
                      {active ? <Check size={16} color={Colors.primaryBright} strokeWidth={2.5} /> : null}
                    </Pressable>
                  );
                })
              : cityDropdownOptions.map((city) => {
                  const isSelected =
                    renderedDropdownMode === 'primaryCity'
                      ? workArea.toLowerCase() === city.toLowerCase()
                      : workPlaces.some((p) => p.toLowerCase() === city.toLowerCase());
                  return (
                    <Pressable
                      key={city}
                      onPress={() => {
                        hapticSelect();
                        if (renderedDropdownMode === 'primaryCity') {
                          setWorkArea(city);
                          addWorkPlaceUnique(city);
                          setWorkAreaError(null);
                          setDropdownMode(null);
                        } else {
                          toggleAdditionalCity(city);
                        }
                      }}
                      style={[styles.dropdownOption, isSelected && styles.dropdownOptionActive]}>
                      <Text
                        style={[
                          styles.dropdownOptionText,
                          styles.flex,
                          isSelected && styles.dropdownOptionTextActive,
                        ]}>
                        {city}
                      </Text>
                      {isSelected ? (
                        <Check size={16} color={Colors.primaryBright} strokeWidth={2.5} />
                      ) : null}
                    </Pressable>
                  );
                })}
          </ScrollView>

          {renderedDropdownMode === 'additionalCities' ? (
            <Button label={t('confirm')} onPress={() => setDropdownMode(null)} />
          ) : null}
        </View>
      </BottomSheetModal>

      {/* Round Analog Clock Time Picker Dropup */}
      <ClockTimePickerModal
        visible={Boolean(timePickerTarget)}
        title={timePickerTarget?.field === 'start' ? t('workerStartTime') : t('workerEndTime')}
        initialTime={
          timePickerTarget
            ? workingHours[timePickerTarget.dayKey][timePickerTarget.field]
            : '08:00 AM'
        }
        cancelLabel={t('cancel')}
        confirmLabel={t('workerSetTime')}
        onClose={() => setTimePickerTarget(null)}
        onConfirm={(formattedTime) => {
          if (timePickerTarget) {
            updateDaySchedule(timePickerTarget.dayKey, {
              [timePickerTarget.field]: formattedTime,
            });
          }
          setTimePickerTarget(null);
        }}
      />
    </KeyboardScrollContext.Provider>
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
  stageHeader: {
    marginBottom: Spacing.xl,
  },
  stageHeading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 24,
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  stageSubheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    lineHeight: 20,
    marginTop: 4,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  stepBody: {
    gap: Spacing.lg,
  },
  sectionBlock: {
    gap: Spacing.sm,
  },
  avatarRow: {
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  avatarButton: {
    position: 'relative',
  },
  avatarCircle: {
    width: 96,
    height: 96,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 30,
    color: Colors.primary,
    letterSpacing: -0.5,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
    borderWidth: 2.5,
    borderColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoHint: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
  },
  prefixPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: Spacing.md,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  flag: {
    fontSize: 16,
  },
  countryCode: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  smallFieldLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  nicPhotoRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  nicPhotoCard: {
    flex: 1,
    height: 88,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderStyle: 'dashed',
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nicPhotoCardError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  nicPhotoImg: {
    width: '100%',
    height: '100%',
  },
  nicPhotoEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: Spacing.sm,
  },
  nicPhotoLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
  },
  detectBtnExternal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  detectBtnPressed: {
    opacity: 0.78,
  },
  detectBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  detectHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  detectHeroText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  dropdownBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 46,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
  },
  dropdownBoxError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  dropdownValue: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  dropdownPlaceholder: {
    color: Colors.textMuted,
    fontFamily: Typography.fonts.bodyRegular,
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
  helperCopy: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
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
  loaderPad: {
    marginVertical: Spacing.lg,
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
  serviceCardDisabled: {
    opacity: 0.85,
  },
  serviceCardCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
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
  primaryBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
  },
  primaryBadgeText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.textInverse,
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
  currencyPrefix: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
    paddingRight: Spacing.sm,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  rateSuffix: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  suggestedRateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  suggestedRateBold: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
  },
  useRateChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  useRateText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primaryBright,
  },
  selectedLocationsCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  selectedLocationsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  selectedLocationsTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  selectedCountBadge: {
    minWidth: 24,
    height: 22,
    paddingHorizontal: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedCountText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11.5,
    color: Colors.primary,
  },
  noLocationsText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textMuted,
    paddingVertical: Spacing.xs,
  },
  selectedLocationsList: {
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  selectedLocationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 11,
  },
  selectedLocationDivider: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  selectedLocationLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  selectedLocationName: {
    flexShrink: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  locationRemoveBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scheduleList: {
    gap: Spacing.sm,
  },
  scheduleCard: {
    padding: Spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: Spacing.sm,
  },
  scheduleTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  scheduleDayCopy: {
    flex: 1,
  },
  scheduleDayTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  scheduleStatusSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  timeRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  timeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.background,
  },
  timeBtnLabel: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: 11.5,
    color: Colors.textSecondary,
  },
  timeBtnValue: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 12.5,
    color: Colors.primary,
  },
  timeDash: {
    fontFamily: Typography.fonts.headingBold,
    color: Colors.textMuted,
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
    width: 52,
    height: 52,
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
  portfolioCardsList: {
    gap: Spacing.sm,
  },
  portfolioEditCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    padding: Spacing.sm,
  },
  portfolioEditTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  portfolioEditFields: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  portfolioMiniInput: {
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.background,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  portfolioMiniDesc: {
    minHeight: 52,
    textAlignVertical: 'top',
  },
  portfolioInputError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
  },
  removePhotoInlineBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addMorePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: Radii.pill,
    borderWidth: 1.25,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
  },
  addMorePhotoText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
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
  readyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: 16,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  readyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  readySub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    marginTop: 2,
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
  reviewHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  reviewEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: Colors.textMuted,
  },
  editJumpText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.primaryBright,
  },
  reviewCatsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  reviewCatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 5,
    paddingRight: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  reviewCatText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.primary,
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
    maxWidth: '46%',
  },
  sumValWrap: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  importantCard: {
    padding: Spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    backgroundColor: Colors.surfaceTint,
    gap: 6,
  },
  importantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  importantTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  importantBullet: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  termsCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  termsCheckRowError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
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
  termsText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12.5,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  termsErrorInline: {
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
  termsErrorText: {
    flex: 1,
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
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
    height: 50,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backPillText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  nextPillBtn: {
    flex: 2,
    height: 50,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextPillText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
  },
  bottomReviewBar: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  darkPublishBtn: {
    minHeight: 52,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: Spacing.lg,
  },
  darkPublishText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textInverse,
  },
  reviewBackBtn: {
    height: 44,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  infoSheetTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginRight: Spacing.sm,
  },
  infoIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.surfaceTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    flex: 1,
    marginRight: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    flexShrink: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xs,
    gap: Spacing.md,
  },
  infoCard: {
    padding: Spacing.lg,
    borderRadius: 16,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    gap: Spacing.sm,
  },
  infoBullet: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  searchBarBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    height: 46,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
  },
  searchBarInput: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  dropdownListScroll: {
    maxHeight: 300,
  },
  dropdownListContent: {
    paddingBottom: Spacing.sm,
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    paddingHorizontal: Spacing.md,
    borderRadius: 12,
    marginBottom: 4,
  },
  dropdownOptionActive: {
    backgroundColor: Colors.surfaceTint,
  },
  dropdownOptionText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  dropdownOptionTextActive: {
    fontFamily: Typography.fonts.headingSemiBold,
    color: Colors.primary,
  },
  dropdownOptionSub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 1,
  },
});
