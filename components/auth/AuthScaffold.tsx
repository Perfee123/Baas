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
import Animated, { FadeIn, FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ArrowLeft } from 'lucide-react-native';
import { GeometricPattern } from '@/components/ui/GeometricPattern';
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
 * AuthScaffold with inward-curving white sheet rising into a compact ~28% patterned hero header
 * (matching the uploaded mockup geometry).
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
                    paddingTop: insets.top + Spacing.lg,
                    paddingLeft: Math.max(Spacing.xxl, insets.left),
                    paddingRight: Math.max(Spacing.xxl, insets.right),
                  },
                ]}>
                {/* Soft sky-cobalt wash + architectural pattern */}
                <Svg
                  width="100%"
                  height="100%"
                  viewBox="0 0 360 220"
                  preserveAspectRatio="none"
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none">
                  <Defs>
                    <LinearGradient id="heroGrad" x1="0" y1="0" x2="1" y2="1">
                      <Stop offset="0%" stopColor="#DBEAFE" />
                      <Stop offset="55%" stopColor="#EFF6FF" />
                      <Stop offset="100%" stopColor="#E0F2FE" />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="360" height="220" fill="url(#heroGrad)" />
                  <Circle cx="46" cy="44" r="70" fill="rgba(255,255,255,0.45)" />
                  <Circle cx="320" cy="140" r="85" fill="rgba(37,99,235,0.08)" />
                </Svg>
                <GeometricPattern tone="light" variant="editorial" />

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

                  <Animated.View entering={FadeIn.duration(180)} style={styles.headerSlot}>
                    {header}
                  </Animated.View>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.plainTop,
                  {
                    paddingTop: insets.top + Spacing.sm,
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

            {/* White bottom sheet curving UPWARD / INWARD into the hero header */}
            <Animated.View
              entering={FadeInUp.duration(200)}
              style={[
                styles.bodyWrap,
                showHeaderPattern && Boolean(header) && styles.inwardSheet,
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
    paddingBottom: Spacing.xxl,
  },
  patternHeader: {
    backgroundColor: Colors.surfaceTint,
    paddingBottom: 62,
    overflow: 'hidden',
  },
  inwardSheet: {
    marginTop: -24,
    backgroundColor: Colors.background,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingTop: Spacing.xxxl,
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
    marginBottom: Spacing.xs,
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
    backgroundColor: Colors.surface,
  },
  headerSlot: {
    alignItems: 'center',
  },
});
