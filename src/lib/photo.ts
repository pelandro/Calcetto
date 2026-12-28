import { randomUUID } from 'expo-crypto';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { AppError, unwrap } from './errors';
import { supabase } from './supabase';

export interface PickedPhoto { uri: string; mime: 'image/jpeg' | 'image/webp' }

/** Sceglie o scatta un'immagine, ritagliata quadrata come lo spazio della carta, e la riduce: in carta non serve piu' di 900 px. */
export async function pickPhoto(from: 'library' | 'camera'): Promise<PickedPhoto | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 };
  if (from === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) throw new AppError('camera', 'Per scattare una foto consenti l\'uso della fotocamera nelle impostazioni del telefono.');
  }
  const res = from === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return null;
  // un PNG puo' avere lo sfondo trasparente, e uno stemma o un ritratto scontornato si fonde con la maglia: il WebP lo conserva e pesa un decimo
  const cutout = asset.mimeType === 'image/png';
  const context = ImageManipulator.manipulate(asset.uri);
  if (asset.width > 900) context.resize({ width: 900 });
  const image = await (await context.renderAsync()).saveAsync({ format: cutout ? SaveFormat.WEBP : SaveFormat.JPEG, compress: 0.82 });
  return { uri: image.uri, mime: cutout ? 'image/webp' : 'image/jpeg' };
}

/** Carica la foto nella cartella dell'utente e restituisce il percorso da salvare nel profilo. */
export async function uploadPhoto(userId: string, photo: PickedPhoto): Promise<string> {
  const body = await (await fetch(photo.uri)).arrayBuffer();
  const path = `${userId}/${randomUUID()}.${photo.mime === 'image/webp' ? 'webp' : 'jpg'}`;
  // ogni foto ha un nome suo e non cambia mai: il telefono la tiene quanto dura il link, invece di riscaricarla ogni ora
  await unwrap(supabase.storage.from('avatars').upload(path, body, { contentType: photo.mime, cacheControl: String(7 * 86_400) }));
  return path;
}

export async function deletePhotos(userId: string, keep?: string | null) {
  const { data } = await supabase.storage.from('avatars').list(userId);
  const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await unwrap(supabase.storage.from('avatars').remove(old));
}
