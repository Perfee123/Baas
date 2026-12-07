import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { X } from 'lucide-react-native';
import { BottomSheetModal } from '@/components/ui/BottomSheetModal';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { hapticSelect } from '@/utils/haptics';

interface ClockTimePickerModalProps {
  visible: boolean;
  title: string;
  initialTime: string; // e.g., "08:00 AM"
  cancelLabel: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (formattedTime: string) => void;
}

const DIAL_SIZE = 236;
const CENTER = DIAL_SIZE / 2;
const NUMBER_RADIUS = 88;

const HOUR_ITEMS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
const MINUTE_ITEMS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const;

function parseTimeString(value: string): { hour12: number; minute: number; period: 'AM' | 'PM' } {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value.trim());
  if (!match) return { hour12: 8, minute: 0, period: 'AM' };
  const h = Math.min(12, Math.max(1, Number(match[1]) || 8));
  const m = Math.min(55, Math.max(0, Math.round((Number(match[2]) || 0) / 5) * 5));
  const p = match[3].toUpperCase() === 'PM' ? 'PM' : 'AM';
  return { hour12: h, minute: m === 60 ? 55 : m, period: p };
}

export function ClockTimePickerModal({
  visible,
  title,
  initialTime,
  cancelLabel,
  confirmLabel,
  onClose,
  onConfirm,
}: ClockTimePickerModalProps) {
  const parsed = useMemo(() => parseTimeString(initialTime), [initialTime]);
  const [hour12, setHour12] = useState(parsed.hour12);
  const [minute, setMinute] = useState(parsed.minute);
  const [period, setPeriod] = useState<'AM' | 'PM'>(parsed.period);
  const [mode, setMode] = useState<'hour' | 'minute'>('hour');

  useEffect(() => {
    if (visible) {
      const next = parseTimeString(initialTime);
      setHour12(next.hour12);
      setMinute(next.minute);
      setPeriod(next.period);
      setMode('hour');
    }
  }, [initialTime, visible]);

  const activeIndex =
    mode === 'hour' ? (hour12 === 12 ? 0 : hour12) : Math.round(minute / 5) % 12;
  const activeAngleRad = ((activeIndex * 30 - 90) * Math.PI) / 180;
  const handEndX = CENTER + NUMBER_RADIUS * Math.cos(activeAngleRad);
  const handEndY = CENTER + NUMBER_RADIUS * Math.sin(activeAngleRad);

  const formattedResult = `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>{title}</Text>
        <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
          <X size={18} color={Colors.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.body}>
        {/* Digital Readout + AM/PM Switch */}
        <View style={styles.readoutRow}>
          <View style={styles.timeDigitsWrap}>
            <Pressable
              onPress={() => {
                hapticSelect();
                setMode('hour');
              }}
              style={[styles.digitBox, mode === 'hour' && styles.digitBoxActive]}>
              <Text style={[styles.digitText, mode === 'hour' && styles.digitTextActive]}>
                {String(hour12).padStart(2, '0')}
              </Text>
            </Pressable>
            <Text style={styles.colon}>:</Text>
            <Pressable
              onPress={() => {
                hapticSelect();
                setMode('minute');
              }}
              style={[styles.digitBox, mode === 'minute' && styles.digitBoxActive]}>
              <Text style={[styles.digitText, mode === 'minute' && styles.digitTextActive]}>
                {String(minute).padStart(2, '0')}
              </Text>
            </Pressable>
          </View>

          <View style={styles.periodCol}>
            {(['AM', 'PM'] as const).map((p) => {
              const active = period === p;
              return (
                <Pressable
                  key={p}
                  onPress={() => {
                    hapticSelect();
                    setPeriod(p);
                  }}
                  style={[styles.periodBtn, active && styles.periodBtnActive]}>
                  <Text style={[styles.periodText, active && styles.periodTextActive]}>{p}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Circular Analog Clock Dial */}
        <View style={styles.dialContainer}>
          <View style={styles.dialCircle}>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width={DIAL_SIZE} height={DIAL_SIZE}>
                <Circle
                  cx={CENTER}
                  cy={CENTER}
                  r={CENTER - 2}
                  fill={Colors.surface}
                  stroke={Colors.border}
                  strokeWidth={1.5}
                />
                <Line
                  x1={CENTER}
                  y1={CENTER}
                  x2={handEndX}
                  y2={handEndY}
                  stroke={Colors.primaryBright}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                />
                <Circle cx={CENTER} cy={CENTER} r={5} fill={Colors.primaryBright} />
                <Circle cx={handEndX} cy={handEndY} r={19} fill={Colors.primaryBright} />
              </Svg>
            </View>

            {(mode === 'hour' ? HOUR_ITEMS : MINUTE_ITEMS).map((val, idx) => {
              const angle = ((idx * 30 - 90) * Math.PI) / 180;
              const x = CENTER + NUMBER_RADIUS * Math.cos(angle) - 19;
              const y = CENTER + NUMBER_RADIUS * Math.sin(angle) - 19;
              const isSelected = mode === 'hour' ? hour12 === val : minute === val;
              return (
                <Pressable
                  key={`${mode}-${val}`}
                  onPress={() => {
                    hapticSelect();
                    if (mode === 'hour') {
                      setHour12(val);
                      setMode('minute');
                    } else {
                      setMinute(val);
                    }
                  }}
                  hitSlop={4}
                  style={[styles.dialNode, { left: x, top: y }]}>
                  <Text style={[styles.dialNodeText, isSelected && styles.dialNodeTextActive]}>
                    {mode === 'minute' ? String(val).padStart(2, '0') : String(val)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Pressable onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelBtnText}>{cancelLabel}</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              hapticSelect();
              onConfirm(formattedResult);
            }}
            style={styles.confirmBtn}>
            <Text style={styles.confirmBtnText}>{confirmLabel}</Text>
          </Pressable>
        </View>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    flex: 1,
    marginRight: Spacing.sm,
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.xs,
    gap: Spacing.lg,
  },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.lg,
  },
  timeDigitsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  digitBox: {
    minWidth: 66,
    height: 56,
    borderRadius: 14,
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digitBoxActive: {
    backgroundColor: Colors.surfaceTint,
    borderColor: Colors.primaryBright,
  },
  digitText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 26,
    color: Colors.textPrimary,
  },
  digitTextActive: {
    color: Colors.primaryBright,
  },
  colon: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 26,
    color: Colors.textSecondary,
    marginHorizontal: 2,
  },
  periodCol: {
    gap: 6,
  },
  periodBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
  },
  periodBtnActive: {
    borderColor: Colors.primaryBright,
    backgroundColor: Colors.primaryBright,
  },
  periodText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 12.5,
    color: Colors.textSecondary,
  },
  periodTextActive: {
    color: Colors.textInverse,
  },
  dialContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialCircle: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    alignSelf: 'center',
    position: 'relative',
  },
  dialNode: {
    position: 'absolute',
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  dialNodeText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  dialNodeTextActive: {
    color: Colors.textInverse,
    fontFamily: Typography.fonts.headingBold,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  cancelBtn: {
    flex: 1,
    height: 46,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  confirmBtn: {
    flex: 1.5,
    height: 46,
    borderRadius: Radii.pill,
    backgroundColor: Colors.primaryBright,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
  },
});
