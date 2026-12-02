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
import * as Location from 'expo-location';
import { Camera, LocateFixed, MapPin, User as UserIcon } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { formatClerkError } from '@/utils/clerkErrors';
import {
  formatSriLankaLocalInput,
  toSriLankaE164,
  validateFullName,
  validateSriLankaPhone,
} from '@/utils/validation';

export default function AboutYouScreen() {
  const router = useRouter();
  const { profile, saveOnboardingProfile } = useAuth();

  const phoneRef = useRef<TextInput>(null);
  const addressRef = useRef<TextInput>(null);

  const isEditingExisting = Boolean(profile?.onboardingCompleted);

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phoneInput, setPhoneInput] = useState(
    profile?.phone ? formatSriLankaLocalInput(profile.phone) : ''
  );
  const [homeAddress, setHomeAddress] = useState(profile?.homeAddress ?? '');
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
        setFormError('Please allow photo library access in Settings to choose a profile picture.');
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
      setFormError('Could not open your photo library right now.');
    }
  };

  const handleDetectLocation = async () => {
    setDetectingLocation(true);
    setAddressError(null);
    setLocationHint(null);
    setFormError(null);

    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        setAddressError('Turn on device location services to auto-detect, or enter your address.');
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setAddressError('Location permission denied. Enter your address manually.');
        return;
      }

      let pos = await Location.getLastKnownPositionAsync();
      if (!pos) {
        pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      }

      const geocoded = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });

      const place = geocoded[0];
      if (place) {
        const parts = [
          place.streetNumber,
          place.street || place.name,
          place.district || place.subregion || place.city,
          place.country || 'Sri Lanka',
        ].filter((part, idx, arr) => Boolean(part) && arr.indexOf(part) === idx);

        const formatted = parts.join(', ');
        if (formatted) {
          setHomeAddress(formatted);
          setLocationHint('Location detected from your device.');
          return;
        }
      }

      setHomeAddress(
        `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}, Sri Lanka`
      );
      setLocationHint('Coordinates detected — add your street name if needed.');
    } catch {
      setAddressError('Unable to detect device location. Please enter your address manually.');
    } finally {
      setDetectingLocation(false);
    }
  };

  const handleCompleteSetup = async () => {
    const cleanName = fullName.trim();
    const cleanAddress = homeAddress.trim();

    const nextNameErr = validateFullName(cleanName);
    const nextPhoneErr = validateSriLankaPhone(phoneInput);
    const nextAddressErr =
      cleanAddress.length < 5 ? 'Please detect or enter your home address.' : null;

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
        role: profile?.role ?? 'customer',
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
          <Text style={styles.stepLabel}>STEP 2 OF 2</Text>
        ) : undefined
      }>
      <View style={styles.headerBlock}>
        <Text style={styles.heading}>About You</Text>
        <Text style={styles.subheading}>
          Add your photo, phone number, and location so pros can reach you.
        </Text>
      </View>

      <View style={styles.avatarRow}>
        <Pressable onPress={handlePickPhoto} style={styles.avatarButton} accessibilityRole="button">
          <View style={styles.avatarCircle}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
            ) : initials ? (
              <Text style={styles.avatarInitials}>{initials}</Text>
            ) : (
              <UserIcon size={34} color={Colors.accent} strokeWidth={1.8} />
            )}
          </View>
          <View style={styles.cameraBadge}>
            <Camera size={15} color={Colors.textInverse} strokeWidth={2.2} />
          </View>
        </Pressable>
        <Text style={styles.photoHint}>
          {avatarUri ? 'Tap to change photo' : 'Tap to add profile picture'}
        </Text>
      </View>

      {formError ? (
        <View style={styles.bannerWrap}>
          <StatusBanner message={formError} tone="error" />
        </View>
      ) : null}

      <View style={styles.fields}>
        <Input
          label="Full Name"
          value={fullName}
          onChangeText={(text) => {
            setFullName(text);
            if (nameError) setNameError(null);
          }}
          error={nameError}
          placeholder="e.g. Kavinda Perera"
          autoCapitalize="words"
          autoComplete="name"
          returnKeyType="next"
          onSubmitEditing={() => phoneRef.current?.focus()}
        />

        <Input
          ref={phoneRef}
          label="Phone Number"
          value={phoneInput}
          onChangeText={(text) => {
            setPhoneInput(formatSriLankaLocalInput(text));
            if (phoneError) setPhoneError(null);
          }}
          error={phoneError}
          helperText="Shared only with your assigned worker on job day."
          placeholder="77 123 4567"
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

        <Input
          ref={addressRef}
          label="Home Address"
          value={homeAddress}
          onChangeText={(text) => {
            setHomeAddress(text);
            if (addressError) setAddressError(null);
            if (locationHint) setLocationHint(null);
          }}
          error={addressError}
          helperText={locationHint ?? undefined}
          placeholder="42 Dharmapala Mawatha, Colombo 07"
          autoCapitalize="words"
          autoComplete="street-address"
          returnKeyType="done"
          onSubmitEditing={handleCompleteSetup}
          leftAdornment={<MapPin size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          rightAdornment={
            <Pressable
              onPress={handleDetectLocation}
              disabled={detectingLocation}
              style={styles.detectButton}
              hitSlop={6}>
              {detectingLocation ? (
                <ActivityIndicator size="small" color={Colors.textInverse} />
              ) : (
                <>
                  <LocateFixed size={13} color={Colors.textInverse} strokeWidth={2.2} />
                  <Text style={styles.detectButtonText}>Detect</Text>
                </>
              )}
            </Pressable>
          }
        />
      </View>

      <View style={styles.actionWrap}>
        <Button
          label={isEditingExisting ? 'Save Changes' : 'Save & Continue'}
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
    color: Colors.textSecondary,
  },
  headerBlock: {
    marginBottom: Spacing.xl,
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
    width: 100,
    height: 100,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1.5,
    borderColor: Colors.border,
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
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: Radii.pill,
    backgroundColor: Colors.accent,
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
  detectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.accent,
  },
  detectButtonText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12,
    color: Colors.textInverse,
  },
  actionWrap: {
    marginTop: Spacing.xxl,
  },
});
