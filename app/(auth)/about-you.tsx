import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Camera, LocateFixed, MapPin, User as UserIcon } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { WorkerRegistrationForm } from '@/components/auth/WorkerRegistrationForm';
import { Button } from '@/components/ui/Button';
import { HomeMap } from '@/components/ui/HomeMap';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { COLOMBO_REGION, Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { formatClerkError } from '@/utils/clerkErrors';
import { detectCurrentDeviceLocation, reverseLookupCoordinates } from '@/utils/locationHelper';
import {
  formatSriLankaLocalInput,
  sanitizeTextInput,
  toSriLankaE164,
  validateFullName,
  validateSriLankaPhone,
} from '@/utils/validation';

export default function AboutYouScreen() {
  const { profile, sessionId } = useAuth();
  const router = useRouter();
  if (profile?.role === 'worker') return <WorkerRegistrationForm key={sessionId}
    onBack={() => router.replace('/(auth)/choose-role')} />;
  return <CustomerAboutYou />;
}

function CustomerAboutYou() {
  const router = useRouter();
  const { t } = useLanguage();
  const { profile, saveOnboardingProfile } = useAuth();
  const { saveHomeAddress } = useAppState();

  const phoneRef = useRef<TextInput>(null);
  const addressRef = useRef<TextInput>(null);

  const isEditingExisting = Boolean(profile?.onboardingCompleted);

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phoneInput, setPhoneInput] = useState(
    profile?.phone ? formatSriLankaLocalInput(profile.phone) : ''
  );
  const [homeAddress, setHomeAddress] = useState(profile?.homeAddress ?? '');
  const [coords, setCoords] = useState({
    latitude: COLOMBO_REGION.latitude,
    longitude: COLOMBO_REGION.longitude,
  });
  const [avatarUri, setAvatarUri] = useState<string | null>(profile?.avatarUrl ?? null);

  const [detectingLocation, setDetectingLocation] = useState(false);
  const [locationHint, setLocationHint] = useState<string | null>(null);

  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const initials = useMemo(() => {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [fullName]);

  const handlePickPhoto = async () => {
    setFormError(null);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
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
        setAvatarUri(result.assets[0].uri);
      }
    } catch {
      setFormError(t('errOpenPhotoLib'));
    }
  };

  const handleDetectLocation = async () => {
    setDetectingLocation(true);
    setAddressError(null);
    setLocationHint(null);
    setFormError(null);

    try {
      const { result, error } = await detectCurrentDeviceLocation();
      if (error || !result) {
        setAddressError(error ?? t('errDetectLocationNow'));
        return;
      }
      setCoords({ latitude: result.latitude, longitude: result.longitude });
      setHomeAddress(result.address);
      setLocationHint(result.hint ?? null);
    } finally {
      setDetectingLocation(false);
    }
  };

  const handleSelectMapPin = async (lat: number, lng: number) => {
    setCoords({ latitude: lat, longitude: lng });
    setAddressError(null);
    const resolved = await reverseLookupCoordinates(lat, lng);
    setHomeAddress(resolved);
    setLocationHint(t('locationPinUpdated'));
  };

  const handleCompleteSetup = async () => {
    const cleanName = sanitizeTextInput(fullName);
    const cleanAddress = sanitizeTextInput(homeAddress);

    const nextNameErr = validateFullName(cleanName);
    const nextPhoneErr = validateSriLankaPhone(phoneInput);
    const nextAddressErr =
      cleanAddress.length < 5 ? t('errEnterHomeAddress') : null;

    setNameError(nextNameErr);
    setPhoneError(nextPhoneErr);
    setAddressError(nextAddressErr);
    setFormError(null);

    if (nextNameErr || nextPhoneErr || nextAddressErr) return;

    setSaving(true);
    try {
      await saveOnboardingProfile({
        fullName: cleanName,
        phone: toSriLankaE164(phoneInput),
        homeAddress: cleanAddress,
        avatarUri,
      });

      await saveHomeAddress({
        line: cleanAddress,
        latitude: coords.latitude,
        longitude: coords.longitude,
      });

      if (isEditingExisting && router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      setFormError(formatClerkError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleBack = () => {
    if (isEditingExisting && router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/(auth)/choose-role');
  };

  return (
    <AuthScaffold
      showBack
      onBack={handleBack}
      topRight={
        !isEditingExisting ? (
          <Text style={styles.stepLabel}>{t('step2Of2')}</Text>
        ) : undefined
      }>
      <View style={styles.headerBlock}>
        <Text style={styles.heading}>{t('aboutYouTitle')}</Text>
        <Text style={styles.subheading}>{t('aboutYouSubtitle')}</Text>
      </View>

      <View style={styles.avatarRow}>
        <Pressable onPress={handlePickPhoto} style={styles.avatarButton} accessibilityRole="button">
          <View style={styles.avatarCircle}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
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
          {avatarUri ? t('tapChangePhoto') : t('tapAddProfilePic')}
        </Text>
      </View>

      {formError ? (
        <View style={styles.bannerWrap}>
          <StatusBanner message={formError} tone="error" />
        </View>
      ) : null}

      <View style={styles.fields}>
        <Input
          label={t('fullNameLabel')}
          value={fullName}
          onChangeText={(text) => {
            setFullName(text);
            if (nameError) setNameError(null);
          }}
          error={nameError}
          placeholder={t('fullNamePlaceholder')}
          autoCapitalize="words"
          autoComplete="name"
          returnKeyType="next"
          onSubmitEditing={() => phoneRef.current?.focus()}
        />

        <Input
          ref={phoneRef}
          label={t('phoneNumberLabel')}
          value={phoneInput}
          onChangeText={(text) => {
            setPhoneInput(formatSriLankaLocalInput(text));
            if (phoneError) setPhoneError(null);
          }}
          error={phoneError}
          placeholder={t('phoneNumberPlaceholder')}
          keyboardType="phone-pad"
          autoComplete="tel"
          maxLength={12}
          returnKeyType="next"
          onSubmitEditing={() => addressRef.current?.focus()}
          leftAdornment={
            <View style={styles.prefixPill}>
              <Text style={styles.flag}>🇱🇰</Text>
              <Text style={styles.countryCode}>+94</Text>
            </View>
          }
        />

        {/* Home Address input + Detect Location button cleanly OUTSIDE the text field + Google Maps pin */}
        <View style={styles.addressGroup}>
          <Input
            ref={addressRef}
            label={t('homeAddressLabel')}
            value={homeAddress}
            onChangeText={(text) => {
              setHomeAddress(text);
              if (addressError) setAddressError(null);
              if (locationHint) setLocationHint(null);
            }}
            error={addressError}
            placeholder={t('homeAddressPlaceholder')}
            autoCapitalize="words"
            autoComplete="street-address"
            returnKeyType="done"
            onSubmitEditing={handleCompleteSetup}
            leftAdornment={<MapPin size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          />

          <Pressable
            onPress={handleDetectLocation}
            disabled={detectingLocation}
            style={({ pressed }) => [
              styles.detectBtnExternal,
              pressed && styles.detectBtnPressed,
            ]}>
            {detectingLocation ? (
              <ActivityIndicator size="small" color={Colors.primaryBright} />
            ) : (
              <LocateFixed size={16} color={Colors.primaryBright} strokeWidth={2.2} />
            )}
            <Text style={styles.detectBtnText}>
              {detectingLocation ? t('detecting') : t('detectLocation')}
            </Text>
          </Pressable>

          {locationHint ? <Text style={styles.mapHintText}>{locationHint}</Text> : null}

          <HomeMap
            address={homeAddress || t('homeAddressPlaceholder')}
            latitude={coords.latitude}
            longitude={coords.longitude}
            interactive
            height={145}
            onSelectCoordinate={(lat, lng) => void handleSelectMapPin(lat, lng)}
          />
        </View>
      </View>

      <View style={styles.actionWrap}>
        <Button
          label={isEditingExisting ? t('saveChanges') : t('saveAndContinue')}
          onPress={handleCompleteSetup}
          loading={saving}
        />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  stepLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 1,
    color: Colors.primary,
  },
  headerBlock: {
    marginBottom: Spacing.lg,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 28,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  subheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    lineHeight: 22,
    marginTop: Spacing.xs,
  },
  avatarRow: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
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
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  fields: {
    gap: Spacing.lg,
    paddingBottom: Spacing.md,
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
  addressGroup: {
    gap: Spacing.sm,
  },
  detectBtnExternal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: Radii.input,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  detectBtnPressed: {
    backgroundColor: Colors.accentBorder,
  },
  detectBtnText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  mapHintText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.micro,
    color: Colors.textSecondary,
    marginLeft: 2,
  },
  actionWrap: {
    marginTop: Spacing.xl,
  },
});
