import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';

// Native photo and file choosers (REQ-094): the library, the camera and a PDF picker. One place, so every screen asks the same way.
export type Picked = { uri: string; name: string; type: string; size: number | null; base64: string | null };
const fromAsset = (a: ImagePicker.ImagePickerAsset): Picked => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? 'image/jpeg', size: a.fileSize ?? null, base64: a.base64 ?? null });

/** Choose an existing photo from the library (null when cancelled or refused). */
export async function choosePhoto(): Promise<Picked | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, base64: true, allowsEditing: false });
  return r.canceled || !r.assets[0] ? null : fromAsset(r.assets[0]);
}
/** Take a new photo with the camera. */
export async function takePhoto(): Promise<Picked | null> {
  const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) return null;
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, base64: true });
  return r.canceled || !r.assets[0] ? null : fromAsset(r.assets[0]);
}
/** Choose a PDF file (for example an investor document). */
export async function choosePdf(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  const a = r.canceled ? null : r.assets[0];
  return a ? { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/pdf', size: a.size ?? null, base64: null } : null;
}
