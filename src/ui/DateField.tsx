import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Platform, View } from 'react-native';
import { fmtDay, fmtTime } from '@/lib/format';
import { useTheme } from '@/theme';
import { PickerButton } from './PickerButton';

export interface DateFieldProps { value: Date; onChange: (d: Date) => void; minimum?: Date; maximum?: Date }

/** Giorno e ora con i selettori del sistema: a comparsa su Android, compatti su iOS. */
export function DateField({ value, onChange, minimum, maximum }: DateFieldProps) {
  const { c, isDark } = useTheme();
  if (Platform.OS === 'ios') {
    return (
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['date', 'time'] as const).map((mode) => (
          <DateTimePicker
            key={mode}
            mode={mode}
            value={value}
            display="compact"
            locale="it-IT"
            minuteInterval={5}
            minimumDate={mode === 'date' ? minimum : undefined}
            maximumDate={mode === 'date' ? maximum : undefined}
            accentColor={c.accentInk}
            themeVariant={isDark ? 'dark' : 'light'}
            onValueChange={(_e, d) => onChange(d)}
          />
        ))}
      </View>
    );
  }
  const open = (mode: 'date' | 'time') =>
    DateTimePickerAndroid.open({ mode, value, is24Hour: true, firstDayOfWeek: 1, minimumDate: mode === 'date' ? minimum : undefined, maximumDate: mode === 'date' ? maximum : undefined, onValueChange: (_e, d) => onChange(d) });
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <PickerButton flex={2} label="Giorno" value={fmtDay(value.toISOString())} onPress={() => open('date')} />
      <PickerButton flex={1} label="Ora" value={fmtTime(value.toISOString())} onPress={() => open('time')} />
    </View>
  );
}
