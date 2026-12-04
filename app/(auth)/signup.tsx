import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSignUp } from '@clerk/expo';
import Animated, {
  Easing,
  FadeIn,
  LinearTransition,
} from 'react-native-reanimated';
import { Check, Circle, Lock, Mail } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { BaasLogo } from '@/components/ui/BaasLogo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';
import { classifyClerkError } from '@/utils/clerkErrors';
import {
  getPasswordChecklist,
  sanitizeTextInput,
  validateEmail,
  validatePassword,
} from '@/utils/validation';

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

const SMOOTH_LAYOUT = LinearTransition.duration(160).easing(Easing.out(Easing.cubic));

export default function SignUpScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const { signUp, fetchStatus } = useSignUp();

  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordRulesUnlocked, setPasswordRulesUnlocked] = useState(false);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setEmailError(null);
      setPasswordError(null);
      setConfirmError(null);
      setFormError(null);
    }, [])
  );

  const passwordRules = useMemo(() => getPasswordChecklist(password), [password]);
  const isBusy = submitting || fetchStatus === 'fetching';

  const applyClerkError = (err: unknown) => {
    const classified = classifyClerkError(err);
    if (classified.target === 'email') {
      setEmailError(classified.message);
    } else if (classified.target === 'password') {
      setPasswordError(classified.message);
    } else {
      setFormError(classified.message);
    }
  };

  const handleSignUp = async () => {
    const cleanEmail = sanitizeTextInput(email).toLowerCase();
    const nextEmailErr = validateEmail(cleanEmail);
    const nextPasswordErr = validatePassword(password, true);
    const nextConfirmErr = !confirmPassword
      ? t('errConfirmNewPassword')
      : confirmPassword !== password
        ? t('errPasswordsMismatch')
        : null;

    setEmailError(nextEmailErr);
    setPasswordError(nextPasswordErr);
    setConfirmError(nextConfirmErr);
    setFormError(null);

    if (nextEmailErr || nextPasswordErr || nextConfirmErr) return;

    setSubmitting(true);
    try {
      await signUp.reset();
      const { error } = await signUp.password({
        emailAddress: cleanEmail,
        password,
      });

      if (error) {
        applyClerkError(error);
        return;
      }

      if (signUp.status === 'complete') {
        const { error: finalizeError } = await signUp.finalize({
          navigate: ({ session }) => {
            if (session?.currentTask) return;
          },
        });
        if (finalizeError) {
          applyClerkError(finalizeError);
        }
        return;
      }

      if (
        signUp.status === 'missing_requirements' &&
        signUp.unverifiedFields?.includes('email_address')
      ) {
        const { error: sendError } = await signUp.verifications.sendEmailCode();
        if (sendError) {
          applyClerkError(sendError);
          return;
        }

        router.push({
          pathname: '/(auth)/verify-otp',
          params: { email: cleanEmail },
        });
        return;
      }

      setFormError('Unable to proceed with registration. Please verify your details.');
    } catch (err) {
      applyClerkError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthScaffold
      showBack
      showHeaderPattern
      header={
        <View style={styles.header}>
          <BaasLogo size={84} />
          <Text style={styles.heading}>{t('createAccountHeading')}</Text>
          <Text style={styles.subtitle}>{t('createAccountSubtitle')}</Text>
        </View>
      }>
      <Animated.View layout={SMOOTH_LAYOUT} style={styles.fields}>
        <Input
          label={t('emailLabel')}
          placeholder={t('emailPlaceholder')}
          value={email}
          onChangeText={(text) => {
            setEmail(text);
            if (emailError) setEmailError(null);
            if (formError) setFormError(null);
          }}
          error={emailError}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          leftAdornment={<Mail size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
        />

        <Animated.View layout={SMOOTH_LAYOUT}>
          <Input
            ref={passwordRef}
            label={t('passwordLabel')}
            placeholder={t('passwordPlaceholder')}
            value={password}
            onFocus={() => setPasswordRulesUnlocked(true)}
            textContentType="newPassword"
            onChangeText={(text) => {
              setPassword(text);
              if (!passwordRulesUnlocked) setPasswordRulesUnlocked(true);
              if (passwordError) setPasswordError(null);
              if (formError) setFormError(null);
            }}
            error={passwordError}
            isPassword
            autoCapitalize="none"
            autoComplete="new-password"
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
            leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          />

          {passwordRulesUnlocked ? (
            <Animated.View
              entering={FadeIn.duration(160)}
              layout={SMOOTH_LAYOUT}
              style={styles.rulesCard}>
              <RuleRow passed={passwordRules.minLength} label={t('pwRuleLength')} />
              <RuleRow passed={passwordRules.hasUppercase} label={t('pwRuleUpper')} />
              <RuleRow passed={passwordRules.hasNumberOrSymbol} label={t('pwRuleNumberSymbol')} />
            </Animated.View>
          ) : null}
        </Animated.View>

        <Animated.View layout={SMOOTH_LAYOUT}>
          <Input
            ref={confirmRef}
            label={t('confirmPasswordLabel')}
            placeholder={t('passwordPlaceholder')}
            value={confirmPassword}
            onChangeText={(text) => {
              setConfirmPassword(text);
              if (confirmError) setConfirmError(null);
              if (formError) setFormError(null);
            }}
            error={confirmError}
            isPassword
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={handleSignUp}
            leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          />
        </Animated.View>
      </Animated.View>

      <Animated.View layout={SMOOTH_LAYOUT} style={styles.actionsBlock}>
        {formError ? <StatusBanner message={formError} tone="error" /> : null}

        <Button label={t('continue')} onPress={handleSignUp} loading={isBusy} />

        <View style={styles.loginRow}>
          <Text style={styles.footerText}>{t('alreadyHaveAccount')}</Text>
          <Pressable
            hitSlop={8}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/(auth)/login');
              }
            }}>
            <Text style={styles.footerLink}>{t('signIn')}</Text>
          </Pressable>
        </View>

        <Text style={styles.legalText}>
          {t('byContinuing')}
          <Text
            style={styles.legalLink}
            onPress={() => router.push({ pathname: '/legal', params: { tab: 'terms' } })}>
            {t('termsOfService')}
          </Text>
          {t('andWord')}
          <Text
            style={styles.legalLink}
            onPress={() => router.push({ pathname: '/legal', params: { tab: 'privacy' } })}>
            {t('privacyPolicy')}
          </Text>
          .
        </Text>
      </Animated.View>

      <View nativeID="clerk-captcha" />
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    paddingTop: 2,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 25,
    color: Colors.textPrimary,
    letterSpacing: -0.6,
    marginTop: 6,
  },
  subtitle: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    marginTop: 2,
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
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  ruleTextPassed: {
    fontFamily: Typography.fonts.bodyMedium,
    color: Colors.success,
  },
  actionsBlock: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  footerLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  legalText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: Spacing.xs,
  },
  legalLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.primary,
    textDecorationLine: 'underline',
  },
});
