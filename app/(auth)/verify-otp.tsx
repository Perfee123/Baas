import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSignUp } from '@clerk/expo';
import { Mail, ShieldCheck } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { Button } from '@/components/ui/Button';
import { OtpInput } from '@/components/ui/OtpInput';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { formatClerkError } from '@/utils/clerkErrors';

const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyOtpScreen() {
  const router = useRouter();
  const { signUp, fetchStatus } = useSignUp();
  const params = useLocalSearchParams<{ email?: string }>();

  const paramEmail = typeof params.email === 'string' ? params.email.trim().toLowerCase() : '';
  const email = paramEmail || signUp.emailAddress || '';

  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const lastSubmittedCodeRef = useRef<string>('');
  const isBusy = verifying || fetchStatus === 'fetching';

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const verifyCode = useCallback(
    async (tokenToVerify: string) => {
      if (tokenToVerify.length !== 6) {
        setErrorMessage('Please enter the complete 6-digit verification code.');
        return;
      }

      Keyboard.dismiss();
      setErrorMessage(null);
      setInfoMessage(null);
      setVerifying(true);

      try {
        const { error } = await signUp.verifications.verifyEmailCode({
          code: tokenToVerify,
        });

        if (error) {
          setErrorMessage(formatClerkError(error));
          return;
        }

        if (signUp.status === 'complete') {
          const { error: finalizeError } = await signUp.finalize({
            navigate: ({ session }) => {
              if (session?.currentTask) return;
              // RootNavigator handles the single authoritative redirect to /(auth)/choose-role
            },
          });

          if (finalizeError) {
            setErrorMessage(formatClerkError(finalizeError));
          }
          return;
        }

        setErrorMessage('Verification incomplete. Please request a new code and try again.');
      } catch (err) {
        setErrorMessage(formatClerkError(err));
      } finally {
        setVerifying(false);
      }
    },
    [signUp]
  );

  // Auto-verify immediately when the user enters the 6th digit
  useEffect(() => {
    if (code.length === 6 && !verifying && lastSubmittedCodeRef.current !== code) {
      lastSubmittedCodeRef.current = code;
      void verifyCode(code);
    }
    if (code.length < 6) {
      lastSubmittedCodeRef.current = '';
    }
  }, [code, verifyCode, verifying]);

  const handleResend = async () => {
    if (secondsLeft > 0 || resending) return;

    setResending(true);
    setErrorMessage(null);
    setInfoMessage(null);

    try {
      const { error } = await signUp.verifications.sendEmailCode();
      if (error) {
        setErrorMessage(formatClerkError(error));
        return;
      }

      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      setInfoMessage('A fresh 6-digit verification code has been sent.');
    } catch (err) {
      setErrorMessage(formatClerkError(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthScaffold
      showBack
      showHeaderPattern
      header={
        <View style={styles.header}>
          <View style={styles.iconBox}>
            <ShieldCheck size={26} color={Colors.accent} strokeWidth={2.1} />
          </View>
          <Text style={styles.heading}>Verification Code</Text>
          <Text style={styles.subheading}>
            Enter the 6-digit code sent to your email.
          </Text>
        </View>
      }>
      <View style={styles.emailPillWrap}>
        <View style={styles.emailPill}>
          <Mail size={14} color={Colors.accent} strokeWidth={2} />
          <Text style={styles.emailPillText} numberOfLines={1} ellipsizeMode="middle">
            {email || 'your@email.com'}
          </Text>
        </View>
      </View>

      <View style={styles.otpSection}>
        <OtpInput
          value={code}
          onChange={(next) => {
            setCode(next);
            if (errorMessage) setErrorMessage(null);
          }}
          hasError={Boolean(errorMessage)}
          disabled={isBusy}
        />
      </View>

      {errorMessage ? (
        <View style={styles.bannerWrap}>
          <StatusBanner message={errorMessage} tone="error" />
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
            disabled={secondsLeft > 0 || resending}
            hitSlop={8}>
            <Text
              style={[
                styles.resendLink,
                (secondsLeft > 0 || resending) && styles.resendLinkDisabled,
              ]}>
              {resending
                ? 'Sending...'
                : secondsLeft > 0
                  ? `Resend Code (${secondsLeft}s)`
                  : 'Resend Code'}
            </Text>
          </Pressable>

          <View style={styles.dot} />

          <Pressable onPress={() => router.back()} hitSlop={8}>
            <Text style={styles.editLink}>Edit Email</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.actionWrap}>
        <Button
          label="Continue"
          onPress={() => verifyCode(code)}
          loading={isBusy}
          disabled={code.length < 6}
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
    fontSize: 26,
    color: Colors.textPrimary,
    marginTop: Spacing.lg,
    letterSpacing: -0.6,
  },
  subheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  emailPillWrap: {
    alignItems: 'center',
    marginBottom: Spacing.xxl,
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
