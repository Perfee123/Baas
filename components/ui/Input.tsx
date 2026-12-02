import React, { useCallback, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { useKeyboardScroll } from '@/components/auth/AuthScaffold';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string | null;
  helperText?: string;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  isPassword?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Minimal Obsidian text input with translucent selection highlight, crisp cursor,
 * automatic keyboard scroll-into-view, and password visibility toggle.
 */
export const Input = React.forwardRef<TextInput, InputProps>(function Input(
  {
    label,
    error,
    helperText,
    leftAdornment,
    rightAdornment,
    isPassword = false,
    containerStyle,
    style,
    multiline,
    onFocus,
    onBlur,
    ...rest
  },
  ref
) {
  const keyboardScroll = useKeyboardScroll();
  const inputRef = useRef<TextInput | null>(null);
  const [focused, setFocused] = useState(false);
  const [passwordVisible, setPasswordVisible] = useState(false);

  const setRefs = useCallback(
    (node: TextInput | null) => {
      inputRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );

  const hasError = Boolean(error);

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <View
        style={[
          styles.fieldContainer,
          multiline && styles.multilineContainer,
          focused && styles.fieldFocused,
          hasError && styles.fieldError,
        ]}>
        {leftAdornment ? <View style={styles.leftAdornment}>{leftAdornment}</View> : null}

        <TextInput
          ref={setRefs}
          {...rest}
          multiline={multiline}
          secureTextEntry={isPassword && !passwordVisible}
          placeholderTextColor={Colors.textTertiary}
          cursorColor={Colors.textPrimary}
          selectionColor="rgba(17, 24, 39, 0.22)"
          onFocus={(e) => {
            setFocused(true);
            keyboardScroll?.scrollToInput(inputRef.current);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            multiline && styles.multilineInput,
            style,
          ]}
        />

        {isPassword ? (
          <Pressable
            onPress={() => setPasswordVisible((prev) => !prev)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? 'Hide password' : 'Show password'}
            style={styles.eyeButton}>
            {passwordVisible ? (
              <EyeOff size={18} color={Colors.textSecondary} strokeWidth={1.9} />
            ) : (
              <Eye size={18} color={Colors.textSecondary} strokeWidth={1.9} />
            )}
          </Pressable>
        ) : rightAdornment ? (
          <View style={styles.rightAdornment}>{rightAdornment}</View>
        ) : null}
      </View>

      {hasError ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  label: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
    marginLeft: 2,
  },
  fieldContainer: {
    minHeight: 52,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  multilineContainer: {
    minHeight: 96,
    alignItems: 'flex-start',
    paddingVertical: Spacing.md,
  },
  fieldFocused: {
    borderColor: Colors.borderFocused,
    backgroundColor: Colors.background,
  },
  fieldError: {
    borderColor: Colors.borderError,
    backgroundColor: Colors.errorBg,
  },
  leftAdornment: {
    marginRight: Spacing.md,
  },
  rightAdornment: {
    marginLeft: Spacing.sm,
  },
  input: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
    paddingVertical: 12,
  },
  multilineInput: {
    paddingVertical: 2,
    textAlignVertical: 'top',
  },
  eyeButton: {
    paddingLeft: Spacing.sm,
    paddingVertical: 4,
  },
  errorText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.error,
    marginTop: 6,
    marginLeft: 2,
  },
  helperText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 6,
    marginLeft: 2,
  },
});
