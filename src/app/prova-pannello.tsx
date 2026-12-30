// TEMPORANEO: prova sul simulatore iPhone, si toglie subito dopo.
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

export default function Prova() {
  const { righe } = useLocalSearchParams<{ righe?: string }>();
  const [text, setText] = useState('');
  const [done, setDone] = useState(false);
  return (
    <Sheet title="Pannello nuovo">
      <Field label="Nome" testID="prova-campo" value={text} onChangeText={setText} />
      {Array.from({ length: Number(righe ?? 30) }, (_, i) => <Text key={i}>Riga {i + 1}</Text>)}
      <Button testID="prova-tasto" title="Fondo del pannello" onPress={() => setDone(true)} />
      {done && <Text>Toccato</Text>}
    </Sheet>
  );
}
