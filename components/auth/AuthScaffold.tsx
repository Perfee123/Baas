import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  UIManager,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import { ArrowLeft } from 'lucide-react-native';
import { Colors, Radii, Spacing } from '@/constants/theme';

export interface KeyboardScrollContextValue {
  scrollToInput: (inputNode: unknown) => void;
  scrollViewRef: React.RefObject<ScrollView | null>;
}

export const KeyboardScrollContext = createContext<KeyboardScrollContextValue | null>(null);

export function useKeyboardScroll(): KeyboardScrollContextValue | null {
  return useContext(KeyboardScrollContext);
}

interface MeasurableNode {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void
  ) => void;
}

interface AuthScaffoldProps {
  children: React.ReactNode;
  header?: React.ReactNode;
  showHeaderPattern?: boolean;
  showBack?: boolean;
  onBack?: () => void;
  topRight?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
}

/**
 * PickMe/Uber-inspired clean light auth container:
 * - Natural in-flow buttons (never jump to the top when keyboard opens)
 * - keyboardShouldPersistTaps="always" so Show Password / Forgot Password work while typing
 * - Optional patterned architectural top card
 */
export function AuthScaffold({
  children,
  header,
  showHeaderPattern = false,
  showBack = false,
  onBack,
  topRight,
  contentStyle,
}: AuthScaffoldProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollViewRef = useRef<ScrollView | null>(null);
  const scrollYRef = useRef(0);
  const rootHeightRef = useRef(0);
  const baseHeightRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const focusedInputRef = useRef<unknown>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [androidNeedsManualLift, setAndroidNeedsManualLift] = useState(false);

  const measureAndScroll = useCallback((inputNode: unknown) => {
    const kbHeight = keyboardHeightRef.current;
    const scrollView = scrollViewRef.current;
    if (!inputNode || !scrollView || kbHeight <= 0) return;

    const handleMeasurement = (_x: number, y: number, _width: number, height: number) => {
      const activeKbHeight = keyboardHeightRef.current;
      if (activeKbHeight <= 0 || !scrollViewRef.current) return;

      const visibleHeight =
        baseHeightRef.current > 0
          ? baseHeightRef.current - activeKbHeight
          : rootHeightRef.current - activeKbHeight;

      const safeFloor = visibleHeight - 72;
      const inputBottom = y + height;

      if (inputBottom > safeFloor) {
        const delta = inputBottom - safeFloor;
        scrollViewRef.current.scrollTo({
          y: Math.max(0, scrollYRef.current + delta),
          animated: true,
        });
      }
    };

    const measurable = inputNode as MeasurableNode;
    if (typeof measurable.measureInWindow === 'function') {
      measurable.measureInWindow(handleMeasurement);
    } else if (typeof inputNode === 'number' && Platform.OS !== 'web') {
      UIManager.measureInWindow(inputNode, handleMeasurement);
    }
  }, []);

  const scheduleMeasureAndScroll = useCallback(
    (inputNode: unknown) => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = setTimeout(() => {
        scrollTimerRef.current = null;
        measureAndScroll(inputNode);
      }, 90);
    },
    [measureAndScroll]
  );

  const scrollToInput = useCallback(
    (inputNode: unknown) => {
      focusedInputRef.current = inputNode;
      if (!inputNode) return;
      scheduleMeasureAndScroll(inputNode);
    },
    [scheduleMeasureAndScroll]
  );

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const nextHeight = e.endCoordinates?.height ?? 0;
      keyboardHeightRef.current = nextHeight;
      setKeyboardHeight(nextHeight);

      if (Platform.OS === 'android') {
        setTimeout(() => {
          const shrunkBy = baseHeightRef.current - rootHeightRef.current;
          setAndroidNeedsManualLift(shrunkBy < nextHeight * 0.45);
          if (focusedInputRef.current) {
            measureAndScroll(focusedInputRef.current);
          }
        }, 50);
      } else if (nextHeight > 0 && focusedInputRef.current) {
        scheduleMeasureAndScroll(focusedInputRef.current);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardHeightRef.current = 0;
      setKeyboardHeight(0);
      setAndroidNeedsManualLift(false);
      focusedInputRef.current = null;
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, [measureAndScroll, scheduleMeasureAndScroll]);

  const handleRootLayout = useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    rootHeightRef.current = height;
    if (keyboardHeightRef.current === 0) {
      baseHeightRef.current = height;
    }
  }, []);

  const handleScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollYRef.current = event.nativeEvent.contentOffset.y;
  }, []);

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  const contextValue = useMemo<KeyboardScrollContextValue>(
    () => ({
      scrollToInput,
      scrollViewRef,
    }),
    [scrollToInput]
  );

  const manualBottomInset =
    Platform.OS === 'android' && androidNeedsManualLift && keyboardHeight > 0
      ? keyboardHeight
      : 0;

  return (
    <KeyboardScrollContext.Provider value={contextValue}>
      <View
        onLayout={handleRootLayout}
        style={[
          styles.root,
          {
            paddingBottom: manualBottomInset > 0 ? manualBottomInset : insets.bottom,
          },
        ]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={0}>
          <ScrollView
            ref={scrollViewRef}
            style={styles.flex}
            onScroll={handleScroll}
            scrollEventThrottle={16}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
            bounces={false}>
            {showHeaderPattern && header ? (
              <View
                style={[
                  styles.patternHeader,
                  {
                    paddingTop: insets.top + Spacing.md,
                    paddingLeft: Math.max(Spacing.xxl, insets.left),
                    paddingRight: Math.max(Spacing.xxl, insets.right),
                  },
                ]}>
                <Svg
                  width="100%"
                  height="100%"
                  viewBox="0 0 400 220"
                  preserveAspectRatio="none"
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none">
                  <Circle
                    cx="350"
                    cy="35"
                    r="86"
                    stroke="rgba(17, 24, 39, 0.045)"
                    strokeWidth="1.5"
                    fill="none"
                  />
                  <Circle
                    cx="350"
                    cy="35"
                    r="56"
                    stroke="rgba(17, 24, 39, 0.04)"
                    strokeWidth="1.5"
                    fill="none"
                  />
                  <Path
                    d="M-20 165 C 70 120, 175 205, 290 155 C 345 132, 385 145, 420 160"
                    stroke="rgba(17, 24, 39, 0.055)"
                    strokeWidth="2"
                    fill="none"
                  />
                  <Path
                    d="M-20 190 C 90 150, 210 220, 325 178 C 365 162, 395 170, 420 182"
                    stroke="rgba(17, 24, 39, 0.035)"
                    strokeWidth="1.5"
                    fill="none"
                  />
                </Svg>

                <View style={styles.inner}>
                  {(showBack || topRight) ? (
                    <View style={styles.topBar}>
                      {showBack ? (
                        <Pressable
                          onPress={handleBack}
                          hitSlop={10}
                          accessibilityRole="button"
                          accessibilityLabel="Go back"
                          style={({ pressed }) => [
                            styles.backButton,
                            pressed && styles.backButtonPressed,
                          ]}>
                          <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
                        </Pressable>
                      ) : (
                        <View />
                      )}
                      {topRight ? <View>{topRight}</View> : null}
                    </View>
                  ) : null}

                  <View style={styles.headerSlot}>{header}</View>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.plainTop,
                  {
                    paddingTop: insets.top + Spacing.md,
                    paddingLeft: Math.max(Spacing.xxl, insets.left),
                    paddingRight: Math.max(Spacing.xxl, insets.right),
                  },
                ]}>
                <View style={styles.inner}>
                  {(showBack || topRight) ? (
                    <View style={styles.topBar}>
                      {showBack ? (
                        <Pressable
                          onPress={handleBack}
                          hitSlop={10}
                          accessibilityRole="button"
                          accessibilityLabel="Go back"
                          style={({ pressed }) => [
                            styles.backButton,
                            pressed && styles.backButtonPressed,
                          ]}>
                          <ArrowLeft size={20} color={Colors.textPrimary} strokeWidth={2} />
                        </Pressable>
                      ) : (
                        <View />
                      )}
                      {topRight ? <View>{topRight}</View> : null}
                    </View>
                  ) : null}

                  {header ? <View style={styles.headerSlot}>{header}</View> : null}
                </View>
              </View>
            )}

            <Animated.View
              entering={FadeIn.duration(140)}
              style={[
                styles.bodyWrap,
                {
                  paddingLeft: Math.max(Spacing.xxl, insets.left),
                  paddingRight: Math.max(Spacing.xxl, insets.right),
                },
                contentStyle,
              ]}>
              <View style={styles.inner}>{children}</View>
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </KeyboardScrollContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: Spacing.xxxl,
  },
  patternHeader: {
    backgroundColor: Colors.surfaceSecondary,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    paddingBottom: Spacing.xxl,
    marginBottom: Spacing.xxl,
    overflow: 'hidden',
  },
  plainTop: {
    paddingBottom: Spacing.sm,
  },
  bodyWrap: {
    flex: 1,
  },
  inner: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
    minHeight: 40,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonPressed: {
    backgroundColor: Colors.surfaceSecondary,
  },
  headerSlot: {
    alignItems: 'center',
  },
});
