import { useId, useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { font, radius, useTheme } from '@/theme';
import { Text } from './Text';

interface Props extends TextInputProps {
  label: string;
  hint?: string;
  error?: string | null;
}

export function Field({ label, hint, error, style, multiline, ...rest }: Props) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  const id = useId();
  return (
    <View style={{ gap: 7 }}>
      <Text v="smallStrong" nativeID={id}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={id}
        placeholderTextColor={c.faint}
        selectionColor={c.accentInk}
        cursorColor={c.accentInk}
        multiline={multiline}
        autoCorrect={rest.keyboardType === 'email-address' ? false : undefined}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          rest.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          rest.onBlur?.(e);
        }}
        style={[
          styles.input,
          multiline && { minHeight: 88, paddingTop: 14, textAlignVertical: 'top' },
          { backgroundColor: c.surface, color: c.text, borderColor: error ? c.danger : focused ? c.accentInk : 'transparent' },
          style,
        ]}
      />
      {(error || hint) && <Text v="small" tone={error ? 'danger' : 'dim'} accessibilityLiveRegion={error ? 'polite' : 'none'}>{error ?? hint}</Text>}
    </View>
  );
}

/** Etichetta sopra un controllo che non e' un campo di testo. */
export function Labeled({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 9 }}>
      <Text v="smallStrong">{label}</Text>
      {children}
      {hint && <Text v="small" tone="dim">{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 52, borderRadius: radius.control, borderWidth: 1.5, paddingHorizontal: 15, fontFamily: font.regular, fontSize: 16 },
});
