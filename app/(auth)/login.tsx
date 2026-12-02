import React, { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Link, useFocusEffect, useRouter } from 'expo-router';
import { useSignIn } from '@clerk/expo';
import { Lock, Mail } from 'lucide-react-native';
import { AuthScaffold } from '@/components/auth/AuthScaffold';
import { BaasLogo } from '@/components/ui/BaasLogo';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { TermsModal } from '@/components/ui/TermsModal';
import { Colors, Spacing, Typography } from '@/constants/theme';
import { classifyClerkError } from '@/utils/clerkErrors';
import { validateEmail, validatePassword } from '@/utils/validation';

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, fetchStatus } = useSignIn();
  const passwordRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [legalTab, setLegalTab] = useState<'terms' | 'privacy' | null>(null);

  useFocusEffect(
    useCallback(() => {
      setEmailError(null);
      setPasswordError(null);
      setFormError(null);
    }, [])
  );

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

  const handleSignIn = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const nextEmailErr = validateEmail(cleanEmail);
    const nextPasswordErr = validatePassword(password, false);

    setEmailError(nextEmailErr);
    setPasswordError(nextPasswordErr);
    setFormError(null);

    if (nextEmailErr || nextPasswordErr) return;

    setSubmitting(true);
    try {
      await signIn.reset();
      const { error } = await signIn.password({
        emailAddress: cleanEmail,
        password,
      });

      if (error) {
        applyClerkError(error);
        return;
      }

      if (signIn.status === 'complete') {
        const { error: finalizeError } = await signIn.finalize({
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
        signIn.status === 'needs_second_factor' ||
        signIn.status === 'needs_client_trust'
      ) {
        setFormError(
          'Extra verification is needed for this account. Try resetting your password to verify this device.'
        );
        return;
      }

      setFormError('Unable to complete sign-in. Please check your credentials and try again.');
    } catch (err) {
      applyClerkError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <AuthScaffold
        showHeaderPattern
        header={
          <View style={styles.header}>
            <BaasLogo size={68} />
            <Text style={styles.brandWord}>බාස්</Text>
            <Text style={styles.heading}>Welcome back</Text>
            <Text style={styles.subtitle}>Trusted pros across Sri Lanka</Text>
          </View>
        }>
        <View style={styles.fields}>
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

          <View>
            <Input
              ref={passwordRef}
              label="Password"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (passwordError) setPasswordError(null);
                if (formError) setFormError(null);
              }}
              error={passwordError}
              placeholder="Enter your password"
              isPassword
              autoCapitalize="none"
              autoComplete="password"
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
                <Text style={styles.forgotLink}>Forgot password?</Text>
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.actionsBlock}>
          {formError ? <StatusBanner message={formError} tone="error" /> : null}

          <Button label="Sign In" onPress={handleSignIn} loading={isBusy} />

          <View style={styles.signupRow}>
            <Text style={styles.footerText}>New to බාස්? </Text>
            <Link href="/(auth)/signup" asChild>
              <Pressable hitSlop={8}>
                <Text style={styles.footerLink}>Create account</Text>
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
        </View>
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
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  brandWord: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 15,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
    marginTop: Spacing.sm,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 28,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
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
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: Spacing.sm,
  },
  forgotLink: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  actionsBlock: {
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  signupRow: {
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
