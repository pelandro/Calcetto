import { useId, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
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
  // una password si puo' rileggere prima di confermarla
  const secret = !!rest.secureTextEntry;
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <View style={{ gap: 7 }}>
      <Text v="smallStrong" nativeID={id}>{label}</Text>
      <View>
      <TextInput
        accessibilityLabel={label}
        accessibilityLabelledBy={id}
        placeholderTextColor={c.faint}
        selectionColor={c.accentInk}
        cursorColor={c.accentInk}
        multiline={multiline}
        autoCorrect={rest.keyboardType === 'email-address' ? false : undefined}
        {...rest}
        secureTextEntry={secret && !shown}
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
          secret && { paddingRight: 96 },
          style,
        ]}
      />
      {secret && (
        <Pressable testID="show-password" accessibilityRole="button" accessibilityLabel={shown ? 'Nascondi la password' : 'Mostra la password'} onPress={() => setShown(!shown)} style={({ pressed }) => [styles.reveal, pressed && { opacity: 0.6 }]}>
          <Text v="smallStrong" tone="accentInk">{shown ? 'Nascondi' : 'Mostra'}</Text>
        </Pressable>
      )}
      </View>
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
  reveal: { position: 'absolute', right: 4, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 12, minWidth: 44 },
  input: { minHeight: 52, borderRadius: radius.control, borderWidth: 1.5, paddingHorizontal: 15, fontFamily: font.regular, fontSize: 16 },
});
