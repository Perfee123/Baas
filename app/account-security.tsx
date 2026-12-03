import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ChevronRight,
  KeyRound,
  Lock,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { formatClerkError } from '@/utils/clerkErrors';
import {
  formatSriLankaLocalInput,
  sanitizeTextInput,
  toSriLankaE164,
  validateFullName,
  validateSriLankaPhone,
} from '@/utils/validation';

export default function AccountSecurityScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useLanguage();
  const { user, profile, saveOnboardingProfile } = useAuth();
  const { activeAddress } = useAppState();

  const phoneRef = useRef<TextInput>(null);
  const hasEditedRef = useRef(false);

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phoneInput, setPhoneInput] = useState(
    profile?.phone ? formatSriLankaLocalInput(profile.phone) : ''
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    text: string;
    tone: 'error' | 'success';
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profile?.avatarUrl]);

  useEffect(() => {
    if (hasEditedRef.current) return;
    if (profile?.fullName) {
      setFullName(profile.fullName);
    }
    if (profile?.phone) {
      setPhoneInput(formatSriLankaLocalInput(profile.phone));
    }
  }, [profile?.fullName, profile?.phone]);

  const initials = useMemo(() => {
    const parts = (fullName || profile?.fullName || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '';
    if (parts.length === 1) return parts[0][0].toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [fullName, profile?.fullName]);

  const emailDisplay =
    profile?.email ?? user?.primaryEmailAddress?.emailAddress ?? '—';
  const showAvatar = Boolean(profile?.avatarUrl) && !avatarFailed;
  const roleLabel = profile?.role === 'worker' ? t('rolePro') : t('roleCustomer');

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile');
    }
  };

  const handleSaveDetails = async () => {
    const cleanName = sanitizeTextInput(fullName);
    const nextNameErr = validateFullName(cleanName);
    const nextPhoneErr = validateSriLankaPhone(phoneInput);

    setNameError(nextNameErr);
    setPhoneError(nextPhoneErr);
    setStatusMsg(null);

    if (nextNameErr || nextPhoneErr) {
      return;
    }

    setSaving(true);
    try {
      await saveOnboardingProfile({
        fullName: cleanName,
        phone: toSriLankaE164(phoneInput),
        homeAddress: activeAddress.line || profile?.homeAddress || 'Colombo 07',
        avatarUri: profile?.avatarUrl ?? null,
        role: profile?.role ?? 'customer',
      });
      setStatusMsg({
        text: t('accountUpdatedSuccess'),
        tone: 'success',
      });
    } catch (err) {
      setStatusMsg({
        text: formatClerkError(err),
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      {/* Clean Header */}
      <View style={[styles.headerBar, { paddingTop: insets.top + Spacing.sm }]}>
        <Pressable
          onPress={handleBack}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}>
          <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
        </Pressable>
        <Text style={styles.headerTitle}>{t('accountSecurityTitle')}</Text>
        <View style={styles.headerBadge}>
          <ShieldCheck size={18} color={Colors.primaryBright} strokeWidth={2} />
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(32, insets.bottom + 24) },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {/* Identity & Locked Email Card */}
          <View style={styles.identityCard}>
            <View style={styles.identityTopRow}>
              <View style={styles.avatarCircle}>
                {showAvatar && profile?.avatarUrl ? (
                  <Image
                    source={{ uri: profile.avatarUrl }}
                    style={styles.avatarImg}
                    contentFit="cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : initials ? (
                  <Text style={styles.avatarInitials}>{initials}</Text>
                ) : (
                  <UserIcon size={24} color={Colors.primaryBright} strokeWidth={1.9} />
                )}
              </View>
              <View style={styles.identityInfo}>
                <View style={styles.nameLine}>
                  <Text numberOfLines={1} style={styles.identityName}>
                    {profile?.fullName ?? t('baasMember')}
                  </Text>
                  <BadgeCheck size={16} color={Colors.primaryBright} strokeWidth={2.2} />
                </View>
                <View style={styles.rolePill}>
                  <Text style={styles.rolePillText}>{roleLabel}</Text>
                </View>
              </View>
            </View>

            <View style={styles.lockedEmailCard}>
              <View style={styles.lockedEmailHeader}>
                <Text style={styles.lockedEyebrow}>{t('primaryEmailEyebrow')}</Text>
                <View style={styles.verifiedPill}>
                  <CheckCircle2 size={12} color={Colors.success} strokeWidth={2.4} />
                  <Text style={styles.verifiedPillText}>{t('verifiedLocked')}</Text>
                </View>
              </View>
              <View style={styles.lockedEmailRow}>
                <Lock size={15} color={Colors.primary} strokeWidth={2} />
                <Text numberOfLines={1} ellipsizeMode="middle" style={styles.lockedEmailValue}>
                  {emailDisplay}
                </Text>
              </View>
              <Text style={styles.lockedHelper}>{t('lockedEmailHelper')}</Text>
            </View>
          </View>

          {/* Editable Personal Details */}
          <Text style={styles.sectionEyebrow}>{t('personalDetailsEyebrow')}</Text>
          <Card surface="primary" radius="lg" padding="lg" style={styles.sectionCard}>
            {statusMsg ? (
              <View style={styles.bannerWrap}>
                <StatusBanner message={statusMsg.text} tone={statusMsg.tone} />
              </View>
            ) : null}

            <View style={styles.fieldsStack}>
              <Input
                label={t('fullNameLabel')}
                placeholder={t('fullNamePlaceholder')}
                value={fullName}
                onChangeText={(text) => {
                  hasEditedRef.current = true;
                  setFullName(text);
                  if (nameError) setNameError(null);
                  if (statusMsg) setStatusMsg(null);
                }}
                error={nameError}
                autoCapitalize="words"
                autoComplete="name"
                returnKeyType="next"
                onSubmitEditing={() => phoneRef.current?.focus()}
                leftAdornment={<UserIcon size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
              />

              <Input
                ref={phoneRef}
                label={t('phoneNumberLabel')}
                placeholder={t('phoneNumberPlaceholder')}
                value={phoneInput}
                onChangeText={(text) => {
                  hasEditedRef.current = true;
                  setPhoneInput(formatSriLankaLocalInput(text));
                  if (phoneError) setPhoneError(null);
                  if (statusMsg) setStatusMsg(null);
                }}
                error={phoneError}
                keyboardType="phone-pad"
                autoComplete="tel"
                maxLength={12}
                returnKeyType="done"
                onSubmitEditing={() => void handleSaveDetails()}
                leftAdornment={
                  <View style={styles.prefixPill}>
                    <Text style={styles.flag}>🇱🇰</Text>
                    <Text style={styles.countryCode}>+94</Text>
                  </View>
                }
              />

              <Button
                label={t('saveChanges')}
                loading={saving}
                onPress={() => void handleSaveDetails()}
                style={styles.saveBtn}
              />
            </View>
          </Card>

          {/* Security Section */}
          <Text style={styles.sectionEyebrow}>{t('securityEyebrow')}</Text>
          <Card surface="primary" radius="lg" padding="none" style={styles.sectionCard}>
            <Pressable
              onPress={() => router.push('/change-password')}
              style={({ pressed }) => [styles.securityRow, pressed && styles.securityRowPressed]}>
              <View style={styles.securityIconBox}>
                <KeyRound size={19} color={Colors.primaryBright} strokeWidth={2} />
              </View>
              <View style={styles.securityCopy}>
                <Text style={styles.securityTitle}>{t('changePasswordTitle')}</Text>
                <Text style={styles.securitySub}>{t('changePasswordSub')}</Text>
              </View>
              <ChevronRight size={18} color={Colors.textMuted} />
            </Pressable>

            <View style={styles.rowDivider} />

            <View style={styles.securityRow}>
              <View style={styles.securityIconBoxSuccess}>
                <ShieldCheck size={19} color={Colors.success} strokeWidth={2} />
              </View>
              <View style={styles.securityCopy}>
                <Text style={styles.securityTitle}>{t('accountProtectionTitle')}</Text>
                <Text style={styles.securitySub}>{t('accountProtectionSub')}</Text>
              </View>
              <View style={styles.activePill}>
                <Text style={styles.activePillText}>{t('activeBadge')}</Text>
              </View>
            </View>
          </Card>
        </ScrollView>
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
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPressed: {
    backgroundColor: Colors.surfaceMuted,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    paddingHorizontal: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  headerBadge: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
  },
  identityCard: {
    borderRadius: Radii.cardLg,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    padding: Spacing.lg,
    gap: Spacing.lg,
    marginBottom: Spacing.xxl,
  },
  identityTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  avatarCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  avatarInitials: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 19,
    color: Colors.primary,
  },
  identityInfo: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  identityName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 18,
    lineHeight: 22,
    color: Colors.textPrimary,
    flexShrink: 1,
    includeFontPadding: false,
  },
  rolePill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
  },
  rolePillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  lockedEmailCard: {
    backgroundColor: Colors.background,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: 6,
  },
  lockedEmailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  lockedEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    letterSpacing: 0.8,
    color: Colors.textMuted,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  verifiedPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10.5,
    color: Colors.success,
  },
  lockedEmailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: 2,
  },
  lockedEmailValue: {
    flex: 1,
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  lockedHelper: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.micro,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  sectionEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.9,
    color: Colors.textMuted,
    marginBottom: Spacing.sm,
    marginLeft: 2,
  },
  sectionCard: {
    marginBottom: Spacing.xxl,
    overflow: 'hidden',
  },
  bannerWrap: {
    marginBottom: Spacing.md,
  },
  fieldsStack: {
    gap: Spacing.lg,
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
  saveBtn: {
    marginTop: Spacing.xs,
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.lg,
    gap: Spacing.md,
  },
  securityRowPressed: {
    backgroundColor: Colors.surface,
  },
  securityIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityIconBoxSuccess: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  securityCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  securityTitle: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  securitySub: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    lineHeight: 18,
  },
  rowDivider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: Spacing.lg,
  },
  activePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
  },
  activePillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.success,
  },
});
