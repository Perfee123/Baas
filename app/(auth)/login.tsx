import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useClerk, useSignIn } from '@clerk/expo';
import { authDiagnostic } from '@/utils/authDiagnostics';
import { Lock, Mail, Phone, ShieldCheck } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { BaasLogo } from '@/components/ui/BaasLogo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { isLikelyNetworkError, useNetworkStatus } from '@/components/ui/NetworkStatus';
import { OtpInput } from '@/components/ui/OtpInput';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';
import { classifyClerkError, formatClerkError } from '@/utils/clerkErrors';
import { sanitizeTextInput, validateEmail, validatePassword } from '@/utils/validation';

type SignInStep = 'credentials' | 'verify';
type SecondFactorStrategy = 'email_code' | 'phone_code';

const RESEND_COOLDOWN_SECONDS = 60;

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const { signIn, fetchStatus } = useSignIn();
  const clerk = useClerk();
  const { isOffline, checkNow, markOfflineSuspected } = useNetworkStatus();
  const passwordRef = useRef<TextInput>(null);
  const lastSubmittedCodeRef = useRef<string>('');

  const [step, setStep] = useState<SignInStep>('credentials');
  const [secondFactorStrategy, setSecondFactorStrategy] =
    useState<SecondFactorStrategy>('email_code');
  const [verificationTarget, setVerificationTarget] = useState('');
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completingSignIn, setCompletingSignIn] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setStep('credentials');
      setCode('');
      lastSubmittedCodeRef.current = '';
      setEmailError(null);
      setPasswordError(null);
      setFormError(null);
      setInfoMessage(null);
      setCompletingSignIn(false);
    }, [])
  );

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Safety guard in case sign-in completes without immediately leaving the login screen
  useEffect(() => {
    if (!completingSignIn) return;
    const timer = setTimeout(() => {
      setCompletingSignIn(false);
    }, 8000);
    return () => clearTimeout(timer);
  }, [completingSignIn]);

  const isBusy = submitting || completingSignIn || fetchStatus === 'fetching';

  const applyClerkError = useCallback(
    (err: unknown) => {
      if (isOffline || isLikelyNetworkError(err)) {
        markOfflineSuspected();
        setFormError(t('noInternetError'));
        return;
      }
      const classified = classifyClerkError(err);
      if (classified.target === 'email' && step === 'credentials') {
        setEmailError(classified.message);
      } else if (classified.target === 'password' && step === 'credentials') {
        setPasswordError(classified.message);
      } else {
        setFormError(classified.message);
      }
    },
    [isOffline, markOfflineSuspected, step, t]
  );

  const finalizeSignIn = useCallback(async () => {
    const operation = 'clerk.signIn.finalize';
    const { error: finalizeError } = await signIn.finalize({
      navigate: ({ session }) => {
        if (session?.currentTask) return;
      },
    });
    authDiagnostic(operation, Boolean(clerk.session), {
      error: finalizeError,
      source: 'clerk',
    });

    if (finalizeError) {
      applyClerkError(finalizeError);
      return false;
    }

    // Keep spinner active smoothly until root navigator transitions out of login
    setCompletingSignIn(true);
    return true;
  }, [applyClerkError, clerk.session, signIn]);

  const startSecondFactorVerification = useCallback(
    async (cleanEmail: string) => {
      const factors = signIn.supportedSecondFactors ?? [];
      const emailFactor = factors.find((f) => f.strategy === 'email_code');
      const phoneFactor = factors.find((f) => f.strategy === 'phone_code');

      if (emailFactor) {
        const { error: sendError } = await signIn.mfa.sendEmailCode();
        authDiagnostic('clerk.signIn.mfa.sendEmailCode', Boolean(clerk.session), {
          error: sendError,
          source: 'clerk',
        });
        if (sendError) {
          applyClerkError(sendError);
          return false;
        }
        setSecondFactorStrategy('email_code');
        setVerificationTarget(emailFactor.safeIdentifier || cleanEmail);
      } else if (phoneFactor) {
        const { error: sendError } = await signIn.mfa.sendPhoneCode();
        authDiagnostic('clerk.signIn.mfa.sendPhoneCode', Boolean(clerk.session), {
          error: sendError,
          source: 'clerk',
        });
        if (sendError) {
          applyClerkError(sendError);
          return false;
        }
        setSecondFactorStrategy('phone_code');
        setVerificationTarget(phoneFactor.safeIdentifier || cleanEmail);
      } else {
        setFormError(t('authExtraVerification'));
        return false;
      }

      setCode('');
      lastSubmittedCodeRef.current = '';
      setFormError(null);
      setInfoMessage(null);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStep('verify');
      return true;
    },
    [applyClerkError, clerk.session, signIn, t]
  );

  const handleBackToCredentials = () => {
    setStep('credentials');
    setCode('');
    lastSubmittedCodeRef.current = '';
    setFormError(null);
    setInfoMessage(null);
    void signIn.reset();
  };

  const handleSignIn = async () => {
    const cleanEmail = sanitizeTextInput(email).toLowerCase();
    const nextEmailErr = validateEmail(cleanEmail);
    const nextPasswordErr = validatePassword(password, false);

    setEmailError(nextEmailErr);
    setPasswordError(nextPasswordErr);
    setFormError(null);
    setInfoMessage(null);

    if (nextEmailErr || nextPasswordErr) return;

    if (isOffline) {
      const reachable = await checkNow();
      if (!reachable) {
        setFormError(t('noInternetError'));
        return;
      }
    }

    setSubmitting(true);
    let operation = 'clerk.signIn.reset';
    try {
      await signIn.reset();
      operation = 'clerk.signIn.password';
      const { error } = await signIn.password({
        emailAddress: cleanEmail,
        password,
      });
      authDiagnostic(operation, Boolean(clerk.session), {
        error,
        source: 'clerk',
        outcome: error ? 'failed' : signIn.status ?? undefined,
      });

      if (error) {
        applyClerkError(error);
        return;
      }

      if (signIn.status === 'complete') {
        await finalizeSignIn();
        return;
      }

      if (
        signIn.status === 'needs_second_factor' ||
        signIn.status === 'needs_client_trust'
      ) {
        await startSecondFactorVerification(cleanEmail);
        return;
      }

      setFormError(t('authSignInFailed'));
    } catch (err) {
      authDiagnostic(operation, Boolean(clerk.session), { error: err, source: 'clerk' });
      applyClerkError(err);
    } finally {
      setSubmitting(false);
    }
  };

  const verifyCode = useCallback(
    async (tokenToVerify: string) => {
      if (tokenToVerify.length !== 6) {
        setFormError(t('verifySignInIncomplete'));
        return;
      }

      Keyboard.dismiss();
      setFormError(null);
      setInfoMessage(null);
      setSubmitting(true);

      try {
        const { error } =
          secondFactorStrategy === 'phone_code'
            ? await signIn.mfa.verifyPhoneCode({ code: tokenToVerify })
            : await signIn.mfa.verifyEmailCode({ code: tokenToVerify });

        authDiagnostic('clerk.signIn.mfa.verify', Boolean(clerk.session), {
          error,
          source: 'clerk',
          outcome: error ? 'failed' : signIn.status ?? undefined,
        });

        if (error) {
          setFormError(formatClerkError(error));
          return;
        }

        if (signIn.status === 'complete') {
          await finalizeSignIn();
          return;
        }

        setFormError(t('verifySignInIncomplete'));
      } catch (err) {
        authDiagnostic('clerk.signIn.mfa.verify', Boolean(clerk.session), {
          error: err,
          source: 'clerk',
        });
        applyClerkError(err);
      } finally {
        setSubmitting(false);
      }
    },
    [applyClerkError, clerk.session, finalizeSignIn, secondFactorStrategy, signIn, t]
  );

  useEffect(() => {
    if (
      step === 'verify' &&
      code.length === 6 &&
      !submitting &&
      lastSubmittedCodeRef.current !== code
    ) {
      lastSubmittedCodeRef.current = code;
      void verifyCode(code);
    }
    if (code.length < 6) {
      lastSubmittedCodeRef.current = '';
    }
  }, [code, step, submitting, verifyCode]);

  const handleResendCode = async () => {
    if (cooldown > 0 || resending) return;

    setResending(true);
    setFormError(null);
    setInfoMessage(null);

    try {
      const { error } =
        secondFactorStrategy === 'phone_code'
          ? await signIn.mfa.sendPhoneCode()
          : await signIn.mfa.sendEmailCode();

      if (error) {
        setFormError(formatClerkError(error));
        return;
      }

      setCooldown(RESEND_COOLDOWN_SECONDS);
      setInfoMessage(t('verifySignInCodeSent'));
    } catch (err) {
      applyClerkError(err);
    } finally {
      setResending(false);
    }
  };

  if (step === 'verify') {
    const TargetIcon = secondFactorStrategy === 'phone_code' ? Phone : Mail;
    return (
      <AuthScaffold
        showBack
        onBack={handleBackToCredentials}
        showHeaderPattern
        header={
          <View style={styles.verifyHeader}>
            <View style={styles.iconBox}>
              <ShieldCheck size={24} color={Colors.primaryBright} strokeWidth={2.1} />
            </View>
            <Text style={styles.heading}>{t('verifySignInTitle')}</Text>
            <Text style={styles.verifySubtitle}>
              {secondFactorStrategy === 'phone_code'
                ? t('verifySignInSmsSubtitle')
                : t('verifySignInSubtitle')}
            </Text>
          </View>
        }>
        <View style={styles.targetPillWrap}>
          <View style={styles.targetPill}>
            <TargetIcon size={14} color={Colors.primaryBright} strokeWidth={2} />
            <Text style={styles.targetPillText} numberOfLines={1} ellipsizeMode="middle">
              {verificationTarget || email.trim().toLowerCase()}
            </Text>
          </View>
        </View>

        <View style={styles.otpSection}>
          <OtpInput
            value={code}
            onChange={(next) => {
              setCode(next);
              if (formError) setFormError(null);
            }}
            hasError={Boolean(formError)}
            disabled={isBusy}
          />
        </View>

        {formError ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={formError} tone="error" />
          </View>
        ) : infoMessage ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={infoMessage} tone="info" />
          </View>
        ) : null}

        <View style={styles.resendBlock}>
          <Text style={styles.resendPrompt}>{t('didntReceiveCode')}</Text>
          <View style={styles.resendActions}>
            <Pressable
              onPress={handleResendCode}
              disabled={cooldown > 0 || resending}
              hitSlop={8}>
              <Text
                style={[
                  styles.resendLink,
                  (cooldown > 0 || resending) && styles.resendLinkDisabled,
                ]}>
                {resending
                  ? '...'
                  : cooldown > 0
                    ? `${t('resendCode')} (${cooldown}s)`
                    : t('resendCode')}
              </Text>
            </Pressable>

            <View style={styles.dot} />

            <Pressable onPress={handleBackToCredentials} hitSlop={8}>
              <Text style={styles.editLink}>{t('editEmail')}</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.verifyActionWrap}>
          <Button
            label={t('continue')}
            onPress={() => verifyCode(code)}
            loading={isBusy}
            disabled={code.length < 6}
          />
        </View>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold
      showHeaderPattern
      header={
        <View style={styles.header}>
          <BaasLogo size={84} />
          <Text style={styles.heading}>{t('welcomeBack')}</Text>
          <Text style={styles.subtitle}>{t('signInSubtitle')}</Text>
        </View>
      }>
      <View style={styles.fields}>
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

        <View>
          <Input
            ref={passwordRef}
            label={t('passwordLabel')}
            placeholder={t('passwordPlaceholder')}
            value={password}
            onChangeText={(text) => {
              setPassword(text);
              if (passwordError) setPasswordError(null);
              if (formError) setFormError(null);
            }}
            error={passwordError}
            isPassword
            autoCapitalize="none"
            autoComplete="password"
            textContentType="password"
            returnKeyType="done"
            onSubmitEditing={handleSignIn}
            leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          />

          <View style={styles.forgotRow}>
            <Pressable
              hitSlop={8}
              onPress={() =>
                router.push({
                  pathname: '/(auth)/forgot-password',
                  params: email.trim() ? { email: email.trim().toLowerCase() } : {},
                })
              }>
              <Text style={styles.forgotLink}>{t('forgotPassword')}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      <View style={styles.actionsBlock}>
        {formError ? <StatusBanner message={formError} tone="error" /> : null}

        <Button label={t('signIn')} onPress={handleSignIn} loading={isBusy} />

        <View style={styles.signupRow}>
          <Text style={styles.footerText}>{t('newToBaas')}</Text>
          <Link href="/(auth)/signup" asChild>
            <Pressable hitSlop={8}>
              <Text style={styles.footerLink}>{t('createAccount')}</Text>
            </Pressable>
          </Link>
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
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    paddingTop: 2,
  },
  brandWord: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 14,
    color: Colors.primary,
    letterSpacing: 0.4,
    marginTop: 6,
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
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: Spacing.sm,
  },
  forgotLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
  },
  actionsBlock: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  signupRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 2,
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
  verifyHeader: {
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
  verifySubtitle: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
  },
  targetPillWrap: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  targetPill: {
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
  targetPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primary,
    flexShrink: 1,
  },
  otpSection: {
    marginBottom: Spacing.xl,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  resendBlock: {
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xl,
  },
  resendPrompt: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  resendActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  resendLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.primaryBright,
  },
  resendLinkDisabled: {
    color: Colors.textMuted,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
  },
  editLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  verifyActionWrap: {
    marginTop: Spacing.xs,
  },
});
