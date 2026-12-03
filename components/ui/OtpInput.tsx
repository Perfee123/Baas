import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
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
          selectionColor={Colors.primaryBright}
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
 * 6-digit OTP input:
 * - Pasting a full 6-digit code into ANY box splits 1 digit per box across all 6 boxes
 * - Handles replacement when a box already contains a digit before paste
 * - Auto-advance, backspace, pulse, and error shake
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
    let cleaned = rawText.replace(/\D/g, '');

    // If user pasted 6 digits into a box that already contained 1 digit, strip the pre-existing digit
    const currentDigit = digits[index];
    if (currentDigit && cleaned.length === length + 1) {
      if (cleaned.startsWith(currentDigit)) {
        cleaned = cleaned.slice(1);
      } else if (cleaned.endsWith(currentDigit)) {
        cleaned = cleaned.slice(0, length);
      }
    }

    // Full paste or SMS autofill (split one digit per box)
    if (cleaned.length >= length) {
      const pasted = cleaned.slice(0, length);
      onChange(pasted);
      if (Platform.OS !== 'web') {
        void Haptics.selectionAsync();
      }
      focusBox(length - 1);
      Keyboard.dismiss();
      return;
    }

    // Multi-digit partial paste (2..5 digits)
    if (cleaned.length > 1) {
      // If user typed 1 digit into an occupied box, take the newly typed digit
      if (cleaned.length === 2 && currentDigit && (cleaned[0] === currentDigit || cleaned[1] === currentDigit)) {
        const replacement = cleaned[0] === currentDigit ? cleaned[1] : cleaned[0];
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

      const next = [...digits];
      for (let offset = 0; offset < cleaned.length && index + offset < length; offset += 1) {
        next[index + offset] = cleaned[offset];
      }
      const joined = next.join('').slice(0, length);
      onChange(joined);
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
      } else {
        Keyboard.dismiss();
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
    borderColor: Colors.borderInput,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxFocused: {
    borderColor: Colors.borderFocused,
    backgroundColor: Colors.background,
  },
  boxFilled: {
    borderColor: Colors.primary,
    backgroundColor: Colors.surfaceTint,
  },
  boxError: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerBg,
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
    color: Colors.primary,
  },
  boxInputError: {
    color: Colors.danger,
  },
});
