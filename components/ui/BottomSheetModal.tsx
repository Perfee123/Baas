import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';

interface PortalEntry {
  id: string;
  node: React.ReactNode;
  onRequestClose: () => void;
}

interface ModalPortalContextValue {
  upsert: (id: string, node: React.ReactNode, onRequestClose: () => void) => void;
  remove: (id: string) => void;
}

const ModalPortalContext = createContext<ModalPortalContextValue | null>(null);

type PortalListener = (entries: PortalEntry[]) => void;

export function ModalPortalProvider({ children }: { children: React.ReactNode }) {
  const entriesRef = useRef<PortalEntry[]>([]);
  const listenersRef = useRef<Set<PortalListener>>(new Set());

  const notify = useCallback(() => {
    const snapshot = [...entriesRef.current];
    for (const listener of listenersRef.current) {
      listener(snapshot);
    }
  }, []);

  const upsert = useCallback(
    (id: string, node: React.ReactNode, onRequestClose: () => void) => {
      const idx = entriesRef.current.findIndex((entry) => entry.id === id);
      if (idx >= 0) {
        entriesRef.current[idx] = { id, node, onRequestClose };
      } else {
        entriesRef.current.push({ id, node, onRequestClose });
      }
      notify();
    },
    [notify]
  );

  const remove = useCallback(
    (id: string) => {
      const next = entriesRef.current.filter((entry) => entry.id !== id);
      if (next.length !== entriesRef.current.length) {
        entriesRef.current = next;
        notify();
      }
    },
    [notify]
  );

  const subscribe = useCallback((listener: PortalListener) => {
    listenersRef.current.add(listener);
    listener([...entriesRef.current]);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const contextValue = useMemo<ModalPortalContextValue>(
    () => ({ upsert, remove }),
    [remove, upsert]
  );

  return (
    <ModalPortalContext.Provider value={contextValue}>
      {children}
      <ModalPortalHost subscribe={subscribe} />
    </ModalPortalContext.Provider>
  );
}

function ModalPortalHost({
  subscribe,
}: {
  subscribe: (listener: PortalListener) => () => void;
}) {
  const [entries, setEntries] = useState<PortalEntry[]>([]);

  useEffect(() => subscribe(setEntries), [subscribe]);

  useEffect(() => {
    if (entries.length === 0 || Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      const top = entries[entries.length - 1];
      if (top) {
        top.onRequestClose();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [entries]);

  if (entries.length === 0) {
    return null;
  }

  return (
    <View style={styles.portalHost} pointerEvents="box-none" accessibilityViewIsModal>
      {entries.map((entry) => (
        <React.Fragment key={entry.id}>{entry.node}</React.Fragment>
      ))}
    </View>
  );
}

export interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** 'sheet' (default bottom dropup), 'center' (dialog card), or 'fullscreen' */
  variant?: 'sheet' | 'center' | 'fullscreen';
  /** Max height for sheet container (default '88%') */
  maxHeight?: DimensionValue;
  /** Optional custom style for the sheet/card container */
  sheetStyle?: StyleProp<ViewStyle>;
  /** Backdrop scrim color (default 'rgba(11, 19, 36, 0.42)') */
  backdropColor?: string;
  /** Whether tapping backdrop closes the modal (default true) */
  closeOnBackdropPress?: boolean;
  /** Wrap content with smart iOS/Android keyboard lift (default false) */
  avoidKeyboard?: boolean;
  /** Extra bottom padding added to safe area inset for sheets (default 16) */
  bottomInsetPadding?: number;
}

function BottomSheetOverlayContent({
  visible,
  onClose,
  onExited,
  children,
  variant = 'sheet',
  maxHeight = '88%',
  sheetStyle,
  backdropColor = 'rgba(11, 19, 36, 0.42)',
  closeOnBackdropPress = true,
  avoidKeyboard = false,
  bottomInsetPadding = 16,
}: BottomSheetModalProps & { onExited: () => void }) {
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(0);
  const rootHeightRef = useRef(0);
  const baseHeightRef = useRef(0);
  const keyboardHeightRef = useRef(0);
  const exitFiredRef = useRef(false);
  const [androidKeyboardLift, setAndroidKeyboardLift] = useState(0);

  // Freeze last visible content while animating out so parent state resets (e.g. setOffersGig(null))
  // don't collapse or flash empty-state layouts mid-dismissal.
  const frozenRef = useRef({
    children,
    variant,
    maxHeight,
    sheetStyle,
    backdropColor,
    avoidKeyboard,
    bottomInsetPadding,
  });
  if (visible) {
    frozenRef.current = {
      children,
      variant,
      maxHeight,
      sheetStyle,
      backdropColor,
      avoidKeyboard,
      bottomInsetPadding,
    };
  }
  const active = frozenRef.current;
  const activeVariant = useSharedValue<'sheet' | 'center' | 'fullscreen'>(active.variant);

  useEffect(() => {
    activeVariant.value = active.variant;
  }, [active.variant, activeVariant]);

  const fireExitedOnce = useCallback(() => {
    if (exitFiredRef.current) return;
    exitFiredRef.current = true;
    onExited();
  }, [onExited]);

  useEffect(() => {
    if (visible) {
      exitFiredRef.current = false;
      progress.value = withTiming(1, {
        duration: 140,
        easing: Easing.out(Easing.cubic),
      });
      return;
    }

    progress.value = withTiming(
      0,
      {
        duration: 85,
        easing: Easing.out(Easing.cubic),
      },
      (finished) => {
        if (finished) {
          runOnJS(fireExitedOnce)();
        }
      }
    );

    // Guarantee cleanup on Android Fabric even if animation completion skips JS callback
    const timer = setTimeout(fireExitedOnce, 105);
    return () => clearTimeout(timer);
  }, [fireExitedOnce, progress, visible]);

  useEffect(() => {
    if (!avoidKeyboard || Platform.OS !== 'android') {
      setAndroidKeyboardLift(0);
      return;
    }

    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      const kbHeight = e.endCoordinates?.height ?? 0;
      keyboardHeightRef.current = kbHeight;
      setTimeout(() => {
        const shrunkBy = baseHeightRef.current - rootHeightRef.current;
        if (shrunkBy < kbHeight * 0.45) {
          setAndroidKeyboardLift(kbHeight);
        } else {
          setAndroidKeyboardLift(0);
        }
      }, 40);
    });

    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      keyboardHeightRef.current = 0;
      setAndroidKeyboardLift(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [avoidKeyboard]);

  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const h = event.nativeEvent.layout.height;
    rootHeightRef.current = h;
    if (keyboardHeightRef.current === 0) {
      baseHeightRef.current = h;
    }
  }, []);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
  }));

  const sheetAnimStyle = useAnimatedStyle(() => {
    if (activeVariant.value === 'center') {
      return {
        opacity: progress.value,
        transform: [{ scale: interpolate(progress.value, [0, 1], [0.95, 1]) }],
      };
    }
    if (activeVariant.value === 'fullscreen') {
      return {
        opacity: progress.value,
      };
    }
    return {
      opacity: interpolate(progress.value, [0, 0.4, 1], [0, 0.9, 1]),
      transform: [{ translateY: interpolate(progress.value, [0, 1], [190, 0]) }],
    };
  });

  const body = (
    <View
      onLayout={handleLayout}
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        styles.overlayRoot,
        active.variant === 'center'
          ? styles.alignCenter
          : active.variant === 'fullscreen'
            ? styles.alignFullscreen
            : styles.alignBottom,
        androidKeyboardLift > 0 && { paddingBottom: androidKeyboardLift },
      ]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          { backgroundColor: active.backdropColor },
          backdropStyle,
        ]}>
        <Pressable
          style={StyleSheet.absoluteFillObject}
          onPress={closeOnBackdropPress && visible ? onClose : undefined}
        />
      </Animated.View>

      {active.variant === 'center' ? (
        <Animated.View
          style={[
            styles.centerWrapper,
            {
              paddingTop: Math.max(24, insets.top),
              paddingBottom: Math.max(24, insets.bottom),
            },
            sheetAnimStyle,
            active.sheetStyle,
          ]}>
          {active.children}
        </Animated.View>
      ) : active.variant === 'fullscreen' ? (
        <Animated.View style={[styles.fullscreenWrapper, sheetAnimStyle, active.sheetStyle]}>
          {active.children}
        </Animated.View>
      ) : (
        <Animated.View
          style={[
            styles.sheet,
            {
              maxHeight: active.maxHeight,
              paddingBottom: Math.max(24, insets.bottom + active.bottomInsetPadding),
            },
            sheetAnimStyle,
            active.sheetStyle,
          ]}>
          {active.children}
        </Animated.View>
      )}
    </View>
  );

  if (active.avoidKeyboard && Platform.OS === 'ios') {
    return (
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        {body}
      </KeyboardAvoidingView>
    );
  }

  return body;
}

/**
 * Root-portal bottom sheet / modal overlay that spans 100% of the physical viewport
 * (including behind Android edge-to-edge navigation bars and iOS home indicators)
 * with smooth Reanimated enter/exit transitions and hardware back support.
 */
export function BottomSheetModal(props: BottomSheetModalProps) {
  const portal = useContext(ModalPortalContext);
  const id = useId();
  const [rendered, setRendered] = useState(props.visible);

  useEffect(() => {
    if (props.visible) {
      setRendered(true);
    }
  }, [props.visible]);

  const handleExited = useCallback(() => {
    setRendered(false);
  }, []);

  const onCloseRef = useRef(props.onClose);
  onCloseRef.current = props.onClose;
  const stableOnClose = useCallback(() => {
    onCloseRef.current();
  }, []);

  useEffect(() => {
    if (!portal) return;
    if (rendered) {
      portal.upsert(
        id,
        <BottomSheetOverlayContent {...props} onExited={handleExited} />,
        stableOnClose
      );
    } else {
      portal.remove(id);
    }
  }, [handleExited, id, portal, props, rendered, stableOnClose]);

  useEffect(() => {
    if (!portal) return;
    return () => {
      portal.remove(id);
    };
  }, [id, portal]);

  if (portal) {
    return null;
  }

  // Fallback when rendered outside ModalPortalProvider
  if (!rendered) {
    return null;
  }

  return (
    <Modal
      visible={rendered}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      presentationStyle="overFullScreen"
      animationType="none"
      onRequestClose={props.onClose}>
      <BottomSheetOverlayContent {...props} onExited={handleExited} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  portalHost: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
  },
  fill: {
    flex: 1,
    width: '100%',
  },
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
  },
  alignBottom: {
    justifyContent: 'flex-end',
  },
  alignCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  alignFullscreen: {
    flex: 1,
  },
  centerWrapper: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullscreenWrapper: {
    flex: 1,
    width: '100%',
  },
  sheet: {
    width: '100%',
    backgroundColor: Colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    marginBottom: 0,
    borderTopWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
});
