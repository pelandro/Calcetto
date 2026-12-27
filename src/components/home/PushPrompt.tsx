import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { enablePush, pushState } from '@/lib/push';
import { AsyncStorage } from '@/lib/storage';
import { radius, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { useToast } from '@/ui/feedback';
import { Text } from '@/ui/Text';

const KEY = 'tt.push-asked';

/** Spiega a cosa servono le notifiche prima che il telefono chieda il permesso. Si chiude per sempre. */
export function PushPrompt() {
  const { c } = useTheme();
  const toast = useToast();
  const [show, setShow] = useState(false);
  useEffect(() => {
    void Promise.all([pushState(), AsyncStorage.getItem(KEY)]).then(([s, asked]) => setShow(s === 'undetermined' && !asked));
  }, []);
  if (!show) return null;
  const done = () => {
    setShow(false);
    void AsyncStorage.setItem(KEY, '1');
  };
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.surface, padding: 18, gap: 14 }}>
      <View style={{ gap: 4 }}>
        <Text v="label">Ti avviso io?</Text>
        <Text v="small" tone="dim">Nuove partite, posti che si liberano, pagelle da fare e risultati. Scegli quali nelle impostazioni.</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          small
          title="Attiva le notifiche"
          onPress={() => {
            done();
            void enablePush().then((s) => s === 'granted' && toast('Notifiche attive'));
          }}
        />
        <Button small kind="plain" title="Non ora" onPress={done} />
      </View>
    </View>
  );
}
