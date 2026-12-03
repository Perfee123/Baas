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

function resolveTextContentType(
  props: TextInputProps,
  isPassword: boolean
): TextInputProps['textContentType'] {
  if (props.textContentType) return props.textContentType;
  if (isPassword) {
    return props.autoComplete === 'new-password' ? 'newPassword' : 'password';
  }
  switch (props.autoComplete) {
    case 'email':
      return 'emailAddress';
    case 'name':
      return 'name';
    case 'tel':
      return 'telephoneNumber';
    case 'street-address':
      return 'fullStreetAddress';
    case 'username':
      return 'username';
    default:
      return undefined;
  }
}

/**
 * Global Baas Input:
 * - Static crisp label placed ABOVE the input box (never floating inside or hiding on focus)
 * - Rounded 14px corners with #CBD5E1 input border
 * - Realistic example placeholder text always shown inside when empty
 * - Red (#DC2626) border + #FEF2F2 surface tint + inline error box when invalid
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
    value,
    defaultValue,
    placeholder,
    autoComplete,
    textContentType,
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
  const resolvedTextContentType = resolveTextContentType(
    { autoComplete, textContentType },
    isPassword
  );

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? <Text style={styles.staticLabel}>{label}</Text> : null}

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
          value={value}
          defaultValue={defaultValue}
          multiline={multiline}
          autoComplete={autoComplete}
          textContentType={resolvedTextContentType}
          importantForAutofill="yes"
          autoCorrect={rest.autoCorrect ?? false}
          secureTextEntry={isPassword && !passwordVisible}
          placeholder={placeholder}
          placeholderTextColor={Colors.textMuted}
          cursorColor={Colors.primaryBright}
          selectionColor="rgba(37, 99, 235, 0.22)"
          onFocus={(e) => {
            setFocused(true);
            keyboardScroll?.scrollToInput(inputRef.current);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, multiline && styles.multilineInput, style]}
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
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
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
  staticLabel: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    marginBottom: 7,
    marginLeft: 2,
  },
  fieldContainer: {
    minHeight: 52,
    borderRadius: Radii.input,
    borderWidth: 1.25,
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
  },
  multilineContainer: {
    minHeight: 118,
    alignItems: 'flex-start',
    paddingVertical: Spacing.md,
  },
  fieldFocused: {
    borderColor: Colors.borderFocused,
    backgroundColor: Colors.background,
  },
  fieldError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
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
    minHeight: 92,
  },
  eyeButton: {
    paddingLeft: Spacing.sm,
    paddingVertical: 4,
  },
  errorBox: {
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: Colors.dangerBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  errorText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.caption,
    color: Colors.danger,
  },
  helperText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 6,
    marginLeft: 2,
  },
});
