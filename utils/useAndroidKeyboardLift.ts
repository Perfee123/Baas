import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, type LayoutChangeEvent, Platform } from 'react-native';

/**
 * Lifts bottom-anchored composers above the soft keyboard on Android when
 * `edgeToEdgeEnabled` prevents `softwareKeyboardLayoutMode: "resize"` from
 * shrinking the root view.
 */
export function useAndroidKeyboardLift() {
  const [keyboardLift, setKeyboardLift] = useState(0);
  const rootHeightRef = useRef(0);
  const baseHeightRef = useRef(0);
  const keyboardHeightRef = useRef(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const showSub = Keyboard.addListener('keyboardDidShow', (event) => {
      const kbHeight = event.endCoordinates?.height ?? 0;
      keyboardHeightRef.current = kbHeight;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const shrunkBy = baseHeightRef.current - rootHeightRef.current;
        if (shrunkBy < kbHeight * 0.45) {
          setKeyboardLift(kbHeight);
        } else {
          setKeyboardLift(0);
        }
      }, 40);
    });

    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      if (timer) clearTimeout(timer);
      keyboardHeightRef.current = 0;
      setKeyboardLift(0);
    });

    return () => {
      if (timer) clearTimeout(timer);
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const onRootLayout = useCallback((event: LayoutChangeEvent) => {
    const height = event.nativeEvent.layout.height;
    rootHeightRef.current = height;
    if (keyboardHeightRef.current === 0) {
      baseHeightRef.current = height;
    }
  }, []);

  return { keyboardLift, onRootLayout };
}
