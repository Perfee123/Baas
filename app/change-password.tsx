import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { Easing, FadeIn, LinearTransition } from 'react-native-reanimated';
import { Check, Circle, KeyRound, Lock, Mail } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { classifyClerkError } from '@/utils/clerkErrors';
import { getPasswordChecklist, validatePassword } from '@/utils/validation';

const SMOOTH_LAYOUT = LinearTransition.duration(160).easing(Easing.out(Easing.cubic));

function RuleRow({ passed, label }: { passed: boolean; label: string }) {
  return (
    <View style={styles.ruleRow}>
      {passed ? (
        <View style={styles.ruleIconPassed}>
          <Check size={11} color={Colors.textInverse} strokeWidth={3} />
        </View>
      ) : (
        <Circle size={15} color={Colors.textMuted} strokeWidth={1.8} />
      )}
      <Text style={[styles.ruleText, passed && styles.ruleTextPassed]}>{label}</Text>
    </View>
  );
}

export default function ChangePasswordScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const { user, profile } = useAuth();

  const newPassRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const requiresCurrent = user?.passwordEnabled !== false;
  const emailDisplay = profile?.email ?? user?.primaryEmailAddress?.emailAddress ?? '';

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordRulesUnlocked, setPasswordRulesUnlocked] = useState(false);

  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const passwordRules = useMemo(() => getPasswordChecklist(newPassword), [newPassword]);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) {
        clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(profile?.role === 'worker' ? '/(worker)/worker-profile' : '/account-security');
    }
  };

  const handleSubmit = async () => {
    const nextCurrentErr =
      requiresCurrent && !currentPassword ? t('errEnterCurrentPassword') : null;
    const nextNewErr = validatePassword(newPassword, true);
    const sameAsOldErr =
      !nextNewErr && requiresCurrent && currentPassword === newPassword
        ? t('errPasswordSameAsOld')
        : null;
    const nextConfirmErr = !confirmPassword
      ? t('errConfirmNewPassword')
      : confirmPassword !== newPassword
        ? t('errPasswordsMismatch')
        : null;

    setCurrentError(nextCurrentErr);
    setNewError(nextNewErr ?? sameAsOldErr);
    setConfirmError(nextConfirmErr);
    setFormError(null);
    setSuccessMessage(null);

    if (nextCurrentErr || nextNewErr || sameAsOldErr || nextConfirmErr) {
      return;
    }

    if (!user) {
      setFormError(t('errSessionExpired'));
      return;
    }

    Keyboard.dismiss();
    setSubmitting(true);
    try {
      await user.updatePassword({
        ...(requiresCurrent ? { currentPassword } : {}),
        newPassword,
        signOutOfOtherSessions: true,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordRulesUnlocked(false);
      setSuccessMessage(t('passwordUpdatedSuccess'));

      navTimerRef.current = setTimeout(() => {
        handleBack();
      }, 1100);
    } catch (caught) {
      const classified = classifyClerkError(caught);
      if (classified.target === 'password' && requiresCurrent && classified.message.toLowerCase().includes('incorrect')) {
        setCurrentError(classified.message);
      } else if (classified.target === 'password') {
        setNewError(classified.message);
      } else {
        setFormError(classified.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthScaffold
      showBack
      showHeaderPattern
      onBack={handleBack}
      header={
        <View style={styles.header}>
          <View style={styles.iconBox}>
            <KeyRound size={22} color={Colors.primaryBright} strokeWidth={2.1} />
          </View>
          <Text style={styles.heading}>{t('changePasswordTitle')}</Text>
          <Text style={styles.subheading}>
            {requiresCurrent
              ? t('changePasswordSubtitleCurrent')
              : t('changePasswordSubtitleSet')}
          </Text>
        </View>
      }>
      {emailDisplay ? (
        <View style={styles.emailPillWrap}>
          <View style={styles.emailPill}>
            <Mail size={14} color={Colors.primaryBright} strokeWidth={2} />
            <Text style={styles.emailPillText} numberOfLines={1} ellipsizeMode="middle">
              {emailDisplay}
            </Text>
          </View>
        </View>
      ) : null}

      <Animated.View layout={SMOOTH_LAYOUT} style={styles.fields}>
        {requiresCurrent ? (
          <Input
            label={t('currentPasswordLabel')}
            placeholder={t('passwordPlaceholder')}
            value={currentPassword}
            onChangeText={(text) => {
              setCurrentPassword(text);
              if (currentError) setCurrentError(null);
              if (formError) setFormError(null);
              if (successMessage) setSuccessMessage(null);
            }}
            error={currentError}
            isPassword
            autoCapitalize="none"
            autoComplete="password"
            textContentType="password"
            returnKeyType="next"
            onSubmitEditing={() => newPassRef.current?.focus()}
            leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          />
        ) : null}

        <Animated.View layout={SMOOTH_LAYOUT}>
          <Input
            ref={newPassRef}
            label={t('newPasswordLabel')}
            placeholder={t('passwordPlaceholder')}
            value={newPassword}
            onFocus={() => setPasswordRulesUnlocked(true)}
            textContentType="newPassword"
            onChangeText={(text) => {
              setNewPassword(text);
              if (!passwordRulesUnlocked) setPasswordRulesUnlocked(true);
              if (newError) setNewError(null);
              if (formError) setFormError(null);
              if (successMessage) setSuccessMessage(null);
            }}
            error={newError}
            isPassword
            autoCapitalize="none"
            autoComplete="new-password"
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
            leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          />

          {passwordRulesUnlocked ? (
            <Animated.View
              entering={FadeIn.duration(150)}
              layout={SMOOTH_LAYOUT}
              style={styles.rulesCard}>
              <RuleRow passed={passwordRules.minLength} label={t('pwRuleLength')} />
              <RuleRow passed={passwordRules.hasUppercase} label={t('pwRuleUpper')} />
              <RuleRow passed={passwordRules.hasNumberOrSymbol} label={t('pwRuleNumberSymbol')} />
            </Animated.View>
          ) : null}
        </Animated.View>

        <Input
          ref={confirmRef}
          label={t('confirmNewPasswordLabel')}
          placeholder={t('passwordPlaceholder')}
          value={confirmPassword}
          onChangeText={(text) => {
            setConfirmPassword(text);
            if (confirmError) setConfirmError(null);
            if (formError) setFormError(null);
            if (successMessage) setSuccessMessage(null);
          }}
          error={confirmError}
          isPassword
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={() => void handleSubmit()}
          leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
        />
      </Animated.View>

      <Animated.View layout={SMOOTH_LAYOUT} style={styles.actionWrap}>
        {formError ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={formError} tone="error" />
          </View>
        ) : successMessage ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={successMessage} tone="success" />
          </View>
        ) : null}

        <Button
          label={t('updatePasswordBtn')}
          onPress={() => void handleSubmit()}
          loading={submitting}
        />

        <Text style={styles.securityNote}>
          {t('otherSessionsSignedOutNote')}
        </Text>
      </Animated.View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    paddingTop: Spacing.xs,
  },
  iconBox: {
    width: 52,
    height: 52,
    borderRadius: Radii.card,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 24,
    color: Colors.textPrimary,
    marginTop: Spacing.md,
    letterSpacing: -0.6,
  },
  subheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 300,
    lineHeight: 20,
  },
  emailPillWrap: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  emailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceTint,
    borderWidth: 1,
    borderColor: Colors.accentBorder,
    maxWidth: '100%',
  },
  emailPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
    flexShrink: 1,
  },
  fields: {
    gap: Spacing.lg,
  },
  rulesCard: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    gap: 8,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  ruleIconPassed: {
    width: 15,
    height: 15,
    borderRadius: Radii.pill,
    backgroundColor: Colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleText: {
    flex: 1,
    flexShrink: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  ruleTextPassed: {
    fontFamily: Typography.fonts.bodyMedium,
    color: Colors.success,
  },
  bannerWrap: {
    marginBottom: Spacing.xs,
  },
  actionWrap: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  securityNote: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: Spacing.xs,
  },
});
