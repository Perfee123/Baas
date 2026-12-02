import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSignIn } from '@clerk/expo';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
} from 'react-native-reanimated';
import { Check, Circle, KeyRound, Lock, Mail, ShieldCheck } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { OtpInput } from '@/components/ui/OtpInput';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { formatClerkError } from '@/utils/clerkErrors';
import {
  getPasswordChecklist,
  validateEmail,
  validatePassword,
} from '@/utils/validation';

type ResetStep = 'email' | 'verify' | 'new_password';

const RESEND_COOLDOWN_SECONDS = 60;
const SMOOTH_LAYOUT = LinearTransition.duration(160).easing(Easing.out(Easing.cubic));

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

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const paramEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';

  const { signIn, fetchStatus } = useSignIn();

  const confirmRef = useRef<TextInput>(null);
  const lastSubmittedCodeRef = useRef<string>('');

  const [step, setStep] = useState<ResetStep>('email');
  const [email, setEmail] = useState(paramEmail);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFocused, setPasswordFocused] = useState(false);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setEmailError(null);
      setPasswordError(null);
      setConfirmError(null);
      setFormError(null);
      setInfoMessage(null);
      if (paramEmail) {
        setEmail(paramEmail);
      }
    }, [paramEmail])
  );

  const passwordRules = useMemo(() => getPasswordChecklist(newPassword), [newPassword]);
  const showRulesDropdown = passwordFocused || newPassword.length > 0;
  const isBusy = submitting || fetchStatus === 'fetching';

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSendCode = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const err = validateEmail(cleanEmail);
    setEmailError(err);
    setFormError(null);
    setInfoMessage(null);
    if (err) return;

    setSubmitting(true);
    try {
      await signIn.reset();
      const { error: createErr } = await signIn.create({ identifier: cleanEmail });
      if (createErr) {
        setFormError(formatClerkError(createErr));
        return;
      }

      const { error: sendErr } = await signIn.resetPasswordEmailCode.sendCode();
      if (sendErr) {
        setFormError(formatClerkError(sendErr));
        return;
      }

      setCode('');
      lastSubmittedCodeRef.current = '';
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setStep('verify');
    } catch (caught) {
      setFormError(formatClerkError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = useCallback(
    async (tokenToVerify: string) => {
      if (tokenToVerify.length !== 6) {
        setFormError('Please enter the complete 6-digit verification code.');
        return;
      }

      Keyboard.dismiss();
      setFormError(null);
      setInfoMessage(null);
      setSubmitting(true);

      try {
        const { error } = await signIn.resetPasswordEmailCode.verifyCode({
          code: tokenToVerify,
        });
        if (error) {
          setFormError(formatClerkError(error));
          return;
        }

        if (signIn.status === 'needs_new_password') {
          setStep('new_password');
          return;
        }

        if (signIn.status === 'complete') {
          const { error: finalizeError } = await signIn.finalize({
            navigate: ({ session }) => {
              if (session?.currentTask) return;
            },
          });
          if (finalizeError) {
            setFormError(formatClerkError(finalizeError));
          }
          return;
        }

        setFormError('Unable to verify reset code. Please request a new code.');
      } catch (caught) {
        setFormError(formatClerkError(caught));
      } finally {
        setSubmitting(false);
      }
    },
    [signIn]
  );

  // Auto-verify 6-digit reset code
  useEffect(() => {
    if (
      step === 'verify' &&
      code.length === 6 &&
      !submitting &&
      lastSubmittedCodeRef.current !== code
    ) {
      lastSubmittedCodeRef.current = code;
      void handleVerifyCode(code);
    }
    if (code.length < 6) {
      lastSubmittedCodeRef.current = '';
    }
  }, [code, handleVerifyCode, step, submitting]);

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setFormError(null);
    setInfoMessage(null);

    try {
      const { error } = await signIn.resetPasswordEmailCode.sendCode();
      if (error) {
        setFormError(formatClerkError(error));
        return;
      }
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setInfoMessage('A fresh 6-digit reset code has been sent.');
    } catch (caught) {
      setFormError(formatClerkError(caught));
    } finally {
      setResending(false);
    }
  };

  const handleSubmitNewPassword = async () => {
    const nextPasswordErr = validatePassword(newPassword, true);
    const nextConfirmErr = !confirmPassword
      ? 'Please confirm your new password.'
      : confirmPassword !== newPassword
        ? 'Passwords do not match.'
        : null;

    setPasswordError(nextPasswordErr);
    setConfirmError(nextConfirmErr);
    setFormError(null);
    if (nextPasswordErr || nextConfirmErr) return;

    setSubmitting(true);
    try {
      const { error } = await signIn.resetPasswordEmailCode.submitPassword({
        password: newPassword,
        signOutOfOtherSessions: true,
      });
      if (error) {
        setFormError(formatClerkError(error));
        return;
      }

      if (signIn.status === 'complete') {
        const { error: finalizeError } = await signIn.finalize({
          navigate: ({ session }) => {
            if (session?.currentTask) return;
          },
        });
        if (finalizeError) {
          setFormError(formatClerkError(finalizeError));
        }
        return;
      }

      router.replace('/(auth)/login');
    } catch (caught) {
      setFormError(formatClerkError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const handleBack = async () => {
    setFormError(null);
    setInfoMessage(null);
    if (step === 'verify' || step === 'new_password') {
      await signIn.reset();
      setStep('email');
      return;
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  if (step === 'verify') {
    const cleanEmail = email.trim().toLowerCase();
    return (
      <AuthScaffold
        showBack
        showHeaderPattern
        onBack={handleBack}
        header={
          <View style={styles.header}>
            <View style={styles.iconBox}>
              <ShieldCheck size={26} color={Colors.accent} strokeWidth={2.1} />
            </View>
            <Text style={styles.heading}>Check your email</Text>
            <Text style={styles.subheading}>
              Enter the 6-digit reset code sent to your inbox.
            </Text>
          </View>
        }>
        <View style={styles.emailPillWrap}>
          <View style={styles.emailPill}>
            <Mail size={14} color={Colors.accent} strokeWidth={2} />
            <Text style={styles.emailPillText} numberOfLines={1} ellipsizeMode="middle">
              {cleanEmail}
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
          <Text style={styles.resendPrompt}>Didn’t receive the code?</Text>
          <View style={styles.resendActions}>
            <Pressable
              onPress={handleResend}
              disabled={cooldown > 0 || resending}
              hitSlop={8}>
              <Text
                style={[
                  styles.resendLink,
                  (cooldown > 0 || resending) && styles.resendLinkDisabled,
                ]}>
                {resending
                  ? 'Sending...'
                  : cooldown > 0
                    ? `Resend Code (${cooldown}s)`
                    : 'Resend Code'}
              </Text>
            </Pressable>

            <View style={styles.dot} />

            <Pressable onPress={handleBack} hitSlop={8}>
              <Text style={styles.editLink}>Edit Email</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.actionWrap}>
          <Button
            label="Continue"
            onPress={() => handleVerifyCode(code)}
            loading={isBusy}
            disabled={code.length < 6}
          />
        </View>
      </AuthScaffold>
    );
  }

  if (step === 'new_password') {
    return (
      <AuthScaffold
        showBack
        showHeaderPattern
        onBack={handleBack}
        header={
          <View style={styles.header}>
            <View style={styles.iconBox}>
              <Lock size={24} color={Colors.accent} strokeWidth={2.1} />
            </View>
            <Text style={styles.heading}>Set new password</Text>
            <Text style={styles.subheading}>
              Choose a strong password for your බාස් account.
            </Text>
          </View>
        }>
        <Animated.View layout={SMOOTH_LAYOUT} style={styles.fields}>
          <Animated.View layout={SMOOTH_LAYOUT}>
            <Input
              label="New Password"
              value={newPassword}
              onFocus={() => setPasswordFocused(true)}
              onBlur={() => setPasswordFocused(false)}
              onChangeText={(text) => {
                setNewPassword(text);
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

          <Input
            ref={confirmRef}
            label="Confirm New Password"
            value={confirmPassword}
            onChangeText={(text) => {
              setConfirmPassword(text);
              if (confirmError) setConfirmError(null);
              if (formError) setFormError(null);
            }}
            error={confirmError}
            placeholder="Re-enter your new password"
            isPassword
            autoCapitalize="none"
            autoComplete="new-password"
            returnKeyType="done"
            onSubmitEditing={handleSubmitNewPassword}
            leftAdornment={<Lock size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
          />
        </Animated.View>

        <Animated.View layout={SMOOTH_LAYOUT} style={styles.actionWrap}>
          {formError ? (
            <View style={styles.bannerWrap}>
              <StatusBanner message={formError} tone="error" />
            </View>
          ) : null}
          <Button
            label="Reset Password"
            onPress={handleSubmitNewPassword}
            loading={isBusy}
          />
        </Animated.View>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold
      showBack
      showHeaderPattern
      onBack={handleBack}
      header={
        <View style={styles.header}>
          <View style={styles.iconBox}>
            <KeyRound size={24} color={Colors.accent} strokeWidth={2.1} />
          </View>
          <Text style={styles.heading}>Reset password</Text>
          <Text style={styles.subheading}>
            Enter your email and we’ll send a 6-digit verification code.
          </Text>
        </View>
      }>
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
        returnKeyType="done"
        onSubmitEditing={handleSendCode}
        leftAdornment={<Mail size={18} color={Colors.textSecondary} strokeWidth={1.9} />}
      />

      <View style={styles.actionWrap}>
        {formError ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={formError} tone="error" />
          </View>
        ) : null}
        <Button
          label="Send Reset Code"
          onPress={handleSendCode}
          loading={isBusy}
        />
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    paddingTop: Spacing.lg,
  },
  iconBox: {
    width: 58,
    height: 58,
    borderRadius: Radii.card,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h1,
    color: Colors.textPrimary,
    marginTop: Spacing.md,
    letterSpacing: -0.6,
  },
  subheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
    maxWidth: 300,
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
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    maxWidth: '100%',
  },
  emailPillText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  otpSection: {
    marginBottom: Spacing.xl,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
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
  resendBlock: {
    alignItems: 'center',
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  resendPrompt: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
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
    color: Colors.textPrimary,
  },
  resendLinkDisabled: {
    color: Colors.textTertiary,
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
  actionWrap: {
    marginTop: Spacing.xxl,
  },
});
