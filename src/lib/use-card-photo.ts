import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '@/data/actions';
import { keys } from '@/data/keys';
import { useToast } from '@/ui/feedback';
import { toAppError } from './errors';
import { deletePhotos, pickPhoto, uploadPhoto } from './photo';

/** Cambia l'immagine direttamente dalla propria carta, senza passare dal modulo del profilo. */
export function useCardPhoto(userId: string) {
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const change = async () => {
    try {
      const photo = await pickPhoto('library');
      if (!photo) return;
      setBusy(true);
      const avatar_path = await uploadPhoto(userId, photo);
      await api.updateProfile(userId, { avatar_path });
      // la foto nuova e' gia' salvata: se quella vecchia resta li', non e' un errore da mostrare
      await deletePhotos(userId, avatar_path).catch(() => {});
      await Promise.all([qc.invalidateQueries({ queryKey: keys.profile }), qc.invalidateQueries({ queryKey: ['league'] })]);
      toast('Immagine aggiornata');
    } catch (e) {
      toast(toAppError(e).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return { change: () => void change(), busy };
}
