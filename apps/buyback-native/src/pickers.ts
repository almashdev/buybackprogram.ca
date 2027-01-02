import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';

// The choosers of a single file (REQ-094): one screenshot from the library and one PDF. Photos that are kept go through the kit's
// MultiPhoto and the upload queue (./uploads).
export type Picked = { uri: string; name: string; type: string; size: number | null };
const fromAsset = (a: ImagePicker.ImagePickerAsset): Picked => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? 'image/jpeg', size: a.fileSize ?? null });

/** Choose an existing photo from the library (null when cancelled or refused). */
export async function choosePhoto(): Promise<Picked | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false });
  return r.canceled || !r.assets[0] ? null : fromAsset(r.assets[0]);
}
/** Choose a PDF file (for example an investor document). */
export async function choosePdf(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  const a = r.canceled ? null : r.assets[0];
  return a ? { uri: a.uri, name: a.name, type: a.mimeType ?? 'application/pdf', size: a.size ?? null } : null;
}
