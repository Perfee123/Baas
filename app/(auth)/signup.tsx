import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useSignUp } from '@clerk/expo';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated';
import { Check, Circle, Lock, Mail } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { BaasLogo } from '@/components/ui/BaasLogo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TermsModal } from '@/components/ui/TermsModal';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { classifyClerkError } from '@/utils/clerkErrors';
import {
  getPasswordChecklist,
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
        <Circle size={15} color={Colors.textTertiary} strokeWidth={1.8} />
      )}
      <Text style={[styles.ruleText, passed && styles.ruleTextPassed]}>{label}</Text>
    </View>
  );
}

const SMOOTH_LAYOUT = LinearTransition.duration(160).easing(Easing.out(Easing.cubic));

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp, fetchStatus } = useSignUp();

  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFocused, setPasswordFocused] = useState(false);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [legalTab, setLegalTab] = useState<'terms' | 'privacy' | null>(null);

  useFocusEffect(
    useCallback(() => {
      setEmailError(null);
      setPasswordError(null);
      setConfirmError(null);
      setFormError(null);
    }, [])
  );

  const passwordRules = useMemo(() => getPasswordChecklist(password), [password]);
  const showRulesDropdown = passwordFocused || password.length > 0;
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
    const cleanEmail = email.trim().toLowerCase();
    const nextEmailErr = validateEmail(cleanEmail);
    const nextPasswordErr = validatePassword(password, true);
    const nextConfirmErr = !confirmPassword
      ? 'Please confirm your password.'
      : confirmPassword !== password
        ? 'Passwords do not match.'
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
    <>
      <AuthScaffold
        showBack
        showHeaderPattern
        header={
          <View style={styles.header}>
            <BaasLogo size={60} />
            <Text style={styles.brandWord}>බාස්</Text>
            <Text style={styles.heading}>Create account</Text>
            <Text style={styles.subtitle}>Book skilled pros in minutes</Text>
          </View>
        }>
        <Animated.View layout={SMOOTH_LAYOUT} style={styles.fields}>
          <Input
            label="Email"
            value={email}
            onChangeText={(text) => {
              setEmail(text);
              if (emailError) setEmailError(null);
              if (formError) setFormError(null);
            }}
            error={emailError}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            leftAdornment={<Mail size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          />

          <Animated.View layout={SMOOTH_LAYOUT}>
            <Input
              ref={passwordRef}
              label="Password"
              value={password}
              onFocus={() => setPasswordFocused(true)}
              onBlur={() => setPasswordFocused(false)}
              onChangeText={(text) => {
                setPassword(text);
                if (passwordError) setPasswordError(null);
                if (formError) setFormError(null);
              }}
              error={passwordError}
              placeholder="Create a strong password"
              isPassword
              autoCapitalize="none"
              autoComplete="new-password"
              returnKeyType="next"
              onSubmitEditing={() => confirmRef.current?.focus()}
              leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
            />

            {showRulesDropdown ? (
              <Animated.View
                entering={FadeIn.duration(150)}
                exiting={FadeOut.duration(100)}
                layout={SMOOTH_LAYOUT}
                style={styles.rulesCard}>
                <RuleRow passed={passwordRules.minLength} label="At least 8 characters" />
                <RuleRow
                  passed={passwordRules.hasUppercase}
                  label="At least 1 uppercase letter (A–Z)"
                />
                <RuleRow
                  passed={passwordRules.hasNumberOrSymbol}
                  label="At least 1 number or symbol (!@#$...)"
                />
              </Animated.View>
            ) : null}
          </Animated.View>

          <Animated.View layout={SMOOTH_LAYOUT}>
            <Input
              ref={confirmRef}
              label="Confirm Password"
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (confirmError) setConfirmError(null);
                if (formError) setFormError(null);
              }}
              error={confirmError}
              placeholder="Re-enter your password"
              isPassword
              autoCapitalize="none"
              autoComplete="new-password"
              returnKeyType="done"
              onSubmitEditing={handleSignUp}
              leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
            />
          </Animated.View>
        </Animated.View>

        <Animated.View layout={SMOOTH_LAYOUT} style={styles.actionsBlock}>
          {formError ? <StatusBanner message={formError} tone="error" /> : null}

          <Button label="Continue" onPress={handleSignUp} loading={isBusy} />

          <View style={styles.loginRow}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/login" asChild>
              <Pressable hitSlop={8}>
                <Text style={styles.footerLink}>Sign In</Text>
              </Pressable>
            </Link>
          </View>

          <Text style={styles.legalText}>
            By continuing, you agree to our{' '}
            <Text style={styles.legalLink} onPress={() => setLegalTab('terms')}>
              Terms of Service
            </Text>{' '}
            and{' '}
            <Text style={styles.legalLink} onPress={() => setLegalTab('privacy')}>
              Privacy Policy
            </Text>
            .
          </Text>
        </Animated.View>

        <View nativeID="clerk-captcha" />
      </AuthScaffold>

      <TermsModal
        visible={legalTab !== null}
        initialTab={legalTab ?? 'terms'}
        onClose={() => setLegalTab(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    paddingTop: Spacing.xs,
  },
  brandWord: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 14,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
    marginTop: Spacing.xs,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 26,
    color: Colors.textPrimary,
    letterSpacing: -0.6,
    marginTop: Spacing.xs,
  },
  subtitle: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    marginTop: 4,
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
    backgroundColor: Colors.surfaceSecondary,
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
    color: Colors.textPrimary,
  },
  legalText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11.5,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 16,
  },
  legalLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.textPrimary,
  },
});
