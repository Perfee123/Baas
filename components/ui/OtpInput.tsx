import React, { useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type NativeSyntheticEvent,
  type TextInputKeyPressEventData,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useKeyboardScroll } from '@/components/auth/AuthScaffold';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

interface OtpInputProps {
  length?: number;
  value: string;
  onChange: (code: string) => void;
  hasError?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
}

interface OtpBoxProps {
  digit: string;
  isFocused: boolean;
  hasError: boolean;
  disabled: boolean;
  inputRef: (el: TextInput | null) => void;
  onChangeText: (text: string) => void;
  onKeyPress: (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => void;
  onFocus: () => void;
  onBlur: () => void;
  onPressBox: () => void;
  autoFocus?: boolean;
}

function OtpBox({
  digit,
  isFocused,
  hasError,
  disabled,
  inputRef,
  onChangeText,
  onKeyPress,
  onFocus,
  onBlur,
  onPressBox,
  autoFocus,
}: OtpBoxProps) {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (digit) {
      scale.value = withSequence(
        withSpring(1.06, { damping: 14, stiffness: 360 }),
        withSpring(1, { damping: 16, stiffness: 300 })
      );
    }
  }, [digit, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.boxOuter, animatedStyle]}>
      <Pressable
        onPress={onPressBox}
        style={[
          styles.box,
          Boolean(digit) && !isFocused && styles.boxFilled,
          isFocused && styles.boxFocused,
          hasError && styles.boxError,
        ]}>
        <TextInput
          ref={inputRef}
          value={digit}
          onChangeText={onChangeText}
          onKeyPress={onKeyPress}
          onFocus={onFocus}
          onBlur={onBlur}
          editable={!disabled}
          autoFocus={autoFocus}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          selectTextOnFocus
          maxLength={6}
          caretHidden={false}
          selectionColor={Colors.accent}
          style={[
            styles.boxInput,
            isFocused && styles.boxInputFocused,
            hasError && styles.boxInputError,
          ]}
        />
      </Pressable>
    </Animated.View>
  );
}

/**
 * 6-digit OTP input with auto-advance, backspace, paste support, pulse, and error shake.
 */
export function OtpInput({
  length = 6,
  value,
  onChange,
  hasError = false,
  disabled = false,
  autoFocus = true,
}: OtpInputProps) {
  const keyboardScroll = useKeyboardScroll();
  const inputsRef = useRef<(TextInput | null)[]>([]);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(autoFocus ? 0 : null);
  const shakeX = useSharedValue(0);

  useEffect(() => {
    if (hasError) {
      shakeX.value = withSequence(
        withTiming(-6, { duration: 45 }),
        withTiming(6, { duration: 45 }),
        withTiming(-4, { duration: 45 }),
        withTiming(4, { duration: 45 }),
        withTiming(0, { duration: 45 })
      );
    }
  }, [hasError, shakeX]);

  const containerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(length - 1, index));
    inputsRef.current[clamped]?.focus();
  };

  const handleChangeText = (index: number, rawText: string) => {
    const cleaned = rawText.replace(/\D/g, '');

    // If user typed a replacement digit while a box already held one digit
    if (cleaned.length === 2 && digits[index] && cleaned.startsWith(digits[index])) {
      const replacement = cleaned[1];
      const next = [...digits];
      next[index] = replacement;
      onChange(next.join(''));
      if (Platform.OS !== 'web') {
        void Haptics.selectionAsync();
      }
      if (index < length - 1) {
        focusBox(index + 1);
      }
      return;
    }

    // Paste or SMS autofill of multiple digits
    if (cleaned.length > 1) {
      if (cleaned.length >= length) {
        const pasted = cleaned.slice(0, length);
        onChange(pasted);
        if (Platform.OS !== 'web') {
          void Haptics.selectionAsync();
        }
        focusBox(length - 1);
        return;
      }

      const next = [...digits];
      for (let offset = 0; offset < cleaned.length && index + offset < length; offset += 1) {
        next[index + offset] = cleaned[offset];
      }
      onChange(next.join('').slice(0, length));
      if (Platform.OS !== 'web') {
        void Haptics.selectionAsync();
      }
      focusBox(Math.min(length - 1, index + cleaned.length));
      return;
    }

    // Single digit typed or cleared
    const next = [...digits];
    next[index] = cleaned;
    onChange(next.join(''));

    if (cleaned) {
      if (Platform.OS !== 'web') {
        void Haptics.selectionAsync();
      }
      if (index < length - 1) {
        focusBox(index + 1);
      }
    }
  };

  const handleKeyPress = (
    index: number,
    event: NativeSyntheticEvent<TextInputKeyPressEventData>
  ) => {
    if (event.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      onChange(next.join(''));
      focusBox(index - 1);
    }
  };

  return (
    <Animated.View style={[styles.row, containerAnimatedStyle]}>
      {digits.map((digit, index) => (
        <OtpBox
          key={index}
          digit={digit}
          isFocused={focusedIndex === index}
          hasError={hasError}
          disabled={disabled}
          autoFocus={autoFocus && index === 0}
          inputRef={(el) => {
            inputsRef.current[index] = el;
          }}
          onChangeText={(txt) => handleChangeText(index, txt)}
          onKeyPress={(e) => handleKeyPress(index, e)}
          onFocus={() => {
            setFocusedIndex(index);
            keyboardScroll?.scrollToInput(inputsRef.current[index]);
          }}
          onBlur={() => setFocusedIndex((prev) => (prev === index ? null : prev))}
          onPressBox={() => focusBox(index)}
        />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    width: '100%',
  },
  boxOuter: {
    flex: 1,
  },
  box: {
    height: 58,
    borderRadius: Radii.input,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxFocused: {
    borderColor: Colors.borderFocused,
    backgroundColor: Colors.background,
  },
  boxFilled: {
    borderColor: Colors.textPrimary,
    backgroundColor: Colors.background,
  },
  boxError: {
    borderColor: Colors.borderError,
    backgroundColor: Colors.errorBg,
  },
  boxInput: {
    width: '100%',
    height: '100%',
    textAlign: 'center',
    fontFamily: Typography.fonts.headingBold,
    fontSize: 22,
    color: Colors.textPrimary,
    padding: 0,
  },
  boxInputFocused: {
    color: Colors.textPrimary,
  },
  boxInputError: {
    color: Colors.error,
  },
});
