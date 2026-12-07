import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useClerk, useSignIn } from '@clerk/expo';
import { authDiagnostic } from '@/utils/authDiagnostics';
import { Lock, Mail } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { BaasLogo } from '@/components/ui/BaasLogo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { isLikelyNetworkError, useNetworkStatus } from '@/components/ui/NetworkStatus';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { useLanguage } from '@/context/LanguageContext';
import { classifyClerkError } from '@/utils/clerkErrors';
import { sanitizeTextInput, validateEmail, validatePassword } from '@/utils/validation';

export default function LoginScreen() {
  const router = useRouter();
  const { t } = useLanguage();
  const { signIn, fetchStatus } = useSignIn();
  const clerk = useClerk();
  const { isOffline, checkNow, markOfflineSuspected } = useNetworkStatus();
  const passwordRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [completingSignIn, setCompletingSignIn] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setEmailError(null);
      setPasswordError(null);
      setFormError(null);
      setCompletingSignIn(false);
    }, [])
  );

  // Safety guard in case sign-in completes without immediately leaving the login screen
  useEffect(() => {
    if (!completingSignIn) return;
    const timer = setTimeout(() => {
      setCompletingSignIn(false);
    }, 8000);
    return () => clearTimeout(timer);
  }, [completingSignIn]);

  const isBusy = submitting || completingSignIn || fetchStatus === 'fetching';

  const applyClerkError = (err: unknown) => {
    if (isOffline || isLikelyNetworkError(err)) {
      markOfflineSuspected();
      setFormError(t('noInternetError'));
      return;
    }
    const classified = classifyClerkError(err);
    if (classified.target === 'email') {
      setEmailError(classified.message);
    } else if (classified.target === 'password') {
      setPasswordError(classified.message);
    } else {
      setFormError(classified.message);
    }
  };

  const handleSignIn = async () => {
    const cleanEmail = sanitizeTextInput(email).toLowerCase();
    const nextEmailErr = validateEmail(cleanEmail);
    const nextPasswordErr = validatePassword(password, false);

    setEmailError(nextEmailErr);
    setPasswordError(nextPasswordErr);
    setFormError(null);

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
      authDiagnostic(operation, Boolean(clerk.session), { error, source: 'clerk', outcome: error ? 'failed' : signIn.status ?? undefined });

      if (error) {
        applyClerkError(error);
        return;
      }

      if (signIn.status === 'complete') {
        operation = 'clerk.signIn.finalize';
        const { error: finalizeError } = await signIn.finalize({
          navigate: ({ session }) => {
            if (session?.currentTask) return;
          },
        });
        authDiagnostic(operation, Boolean(clerk.session), { error: finalizeError, source: 'clerk' });

        if (finalizeError) {
          applyClerkError(finalizeError);
          return;
        }
        // Keep spinner active smoothly until root navigator transitions out of login
        setCompletingSignIn(true);
        return;
      }

      if (
        signIn.status === 'needs_second_factor' ||
        signIn.status === 'needs_client_trust'
      ) {
        setFormError(t('authExtraVerification'));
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
});
