/** Profile photo for the home screen: picked once, copied into the app's private storage. */
import { File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';

export function avatarUri(fileName: string | null): string | null {
  return fileName ? new File(Paths.document, fileName).uri : null;
}

export function deleteAvatar(fileName: string | null) {
  if (!fileName) return;
  const f = new File(Paths.document, fileName);
  if (f.exists) f.delete();
}

/** Returns the new file name, or null if the user cancelled. */
export async function pickAvatar(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.length) return null;
  // A fresh name each time, so the image cache never shows the previous photo.
  const name = `avatar-${Date.now()}.img`;
  await new File(res.assets[0].uri).copy(new File(Paths.document, name));
  return name;
}
