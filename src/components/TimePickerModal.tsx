/**
 * KhataCircle — Cross-Platform Optional Time Picker Modal
 * Works uniformly on Android, iOS, and Web without external native pickers.
 */

import React, { useEffect, useRef, useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useApp } from '../context/AppContext';
import { BlurredModalBackdrop } from './BlurredModalBackdrop';

interface TimePickerModalProps {
  visible: boolean;
  value: Date;
  onConfirm: (updatedDate: Date) => void;
  onClose: () => void;
}

export const TimePickerModal: React.FC<TimePickerModalProps> = ({
  visible,
  value,
  onConfirm,
  onClose,
}) => {
  const { colors } = useApp();
  const [hourStr, setHourStr] = useState('12');
  const [minuteStr, setMinuteStr] = useState('00');
  const [isPm, setIsPm] = useState(false);
  const minuteInputRef = useRef<any>(null);

  useEffect(() => {
    if (!visible) return;
    const h24 = value.getHours();
    setIsPm(h24 >= 12);
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    setHourStr(String(h12).padStart(2, '0'));
    setMinuteStr(String(value.getMinutes()).padStart(2, '0'));
  }, [visible, value]);

  const parseHour = (raw: string): number => {
    const n = parseInt(raw, 10);
    if (isNaN(n) || n < 1) return 12;
    if (n > 12) return 12;
    return n;
  };

  const parseMinute = (raw: string): number => {
    const n = parseInt(raw, 10);
    if (isNaN(n) || n < 0) return 0;
    if (n > 59) return 59;
    return n;
  };

  const adjustHour = (delta: number) => {
    const curr = parseHour(hourStr);
    const next = ((curr - 1 + delta + 12) % 12) + 1;
    setHourStr(String(next).padStart(2, '0'));
  };

  const adjustMinute = (delta: number) => {
    const curr = parseMinute(minuteStr);
    const next = (curr + delta + 60) % 60;
    setMinuteStr(String(next).padStart(2, '0'));
  };

  const handleApply = () => {
    const next = new Date(value.getTime());
    let h24 = parseHour(hourStr) % 12;
    if (isPm) h24 += 12;
    next.setHours(h24, parseMinute(minuteStr), 0, 0);
    onConfirm(next);
    onClose();
  };

  const handleSetNow = () => {
    const now = new Date();
    const next = new Date(value.getTime());
    next.setHours(now.getHours(), now.getMinutes(), 0, 0);
    onConfirm(next);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <BlurredModalBackdrop />
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface1, borderColor: colors.borderSubtle },
          ]}
        >
          <View style={styles.headerRow}>
            <View>
              <Text style={[styles.title, { color: colors.inkPrimary }]}>Select Time</Text>
              <Text style={[styles.subtitle, { color: colors.inkSecondary }]}>
                Optional • Adjust entry time
              </Text>
            </View>
            <TouchableOpacity onPress={handleSetNow} style={[styles.nowBtn, { backgroundColor: colors.brandTint }]}>
              <Text style={[styles.nowBtnText, { color: colors.brandPrimary }]}>Now</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.pickerRow}>
            {/* Hour */}
            <View style={styles.stepperCol}>
              <TouchableOpacity
                style={[styles.stepBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
                onPress={() => adjustHour(1)}
              >
                <Text style={[styles.stepBtnText, { color: colors.inkPrimary }]}>▲</Text>
              </TouchableOpacity>
              <TextInput
                style={[
                  styles.valueInput,
                  {
                    color: colors.inkPrimary,
                    backgroundColor: colors.surface2,
                    borderColor: colors.borderSubtle,
                  },
                ]}
                value={hourStr}
                onChangeText={(txt) => {
                  const digits = txt.replace(/[^0-9]/g, '').slice(0, 2);
                  setHourStr(digits);
                  if (digits.length === 2) {
                    const n = parseInt(digits, 10);
                    if (n >= 1 && n <= 12) {
                      minuteInputRef.current?.focus();
                    }
                  }
                }}
                onBlur={() => setHourStr(String(parseHour(hourStr)).padStart(2, '0'))}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
              />
              <TouchableOpacity
                style={[styles.stepBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
                onPress={() => adjustHour(-1)}
              >
                <Text style={[styles.stepBtnText, { color: colors.inkPrimary }]}>▼</Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.colon, { color: colors.inkPrimary }]}>:</Text>

            {/* Minute */}
            <View style={styles.stepperCol}>
              <TouchableOpacity
                style={[styles.stepBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
                onPress={() => adjustMinute(1)}
              >
                <Text style={[styles.stepBtnText, { color: colors.inkPrimary }]}>▲</Text>
              </TouchableOpacity>
              <TextInput
                ref={minuteInputRef}
                style={[
                  styles.valueInput,
                  {
                    color: colors.inkPrimary,
                    backgroundColor: colors.surface2,
                    borderColor: colors.borderSubtle,
                  },
                ]}
                value={minuteStr}
                onChangeText={(txt) => {
                  const digits = txt.replace(/[^0-9]/g, '').slice(0, 2);
                  setMinuteStr(digits);
                }}
                onBlur={() => setMinuteStr(String(parseMinute(minuteStr)).padStart(2, '0'))}
                keyboardType="number-pad"
                maxLength={2}
                selectTextOnFocus
              />
              <TouchableOpacity
                style={[styles.stepBtn, { backgroundColor: colors.surface2, borderColor: colors.borderSubtle }]}
                onPress={() => adjustMinute(-1)}
              >
                <Text style={[styles.stepBtnText, { color: colors.inkPrimary }]}>▼</Text>
              </TouchableOpacity>
            </View>

            {/* AM / PM */}
            <View style={styles.ampmCol}>
              {(['AM', 'PM'] as const).map((period) => {
                const active = (period === 'PM') === isPm;
                return (
                  <TouchableOpacity
                    key={period}
                    onPress={() => setIsPm(period === 'PM')}
                    style={[
                      styles.ampmBtn,
                      {
                        backgroundColor: active ? colors.brandPrimary : colors.surface2,
                        borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.ampmText,
                        { color: active ? '#FFFFFF' : colors.inkSecondary },
                      ]}
                    >
                      {period}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[
                styles.footerBtn,
                styles.cancelBtn,
                {
                  backgroundColor: colors.surface1,
                  borderColor: colors.borderSubtle,
                },
              ]}
              onPress={onClose}
            >
              <Text style={[styles.cancelText, { color: colors.inkPrimary }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.footerBtn,
                styles.applyBtn,
                {
                  backgroundColor: colors.brandPrimary,
                  borderColor: colors.brandPrimary,
                },
              ]}
              onPress={handleApply}
            >
              <Text style={styles.applyText}>Apply Time</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  nowBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  nowBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 22,
  },
  stepperCol: {
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    width: 54,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  valueInput: {
    fontSize: 26,
    fontWeight: '800',
    width: 62,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    textAlign: 'center',
    paddingVertical: 4,
  },
  colon: {
    fontSize: 26,
    fontWeight: '800',
    marginBottom: 2,
  },
  ampmCol: {
    gap: 8,
    marginLeft: 4,
  },
  ampmBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  ampmText: {
    fontSize: 13,
    fontWeight: '800',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  footerBtn: {
    flex: 1,
    height: 48,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    borderTopLeftRadius: 0,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 0,
  },
  applyBtn: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 16,
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  applyText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
