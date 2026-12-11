import { File } from 'expo-file-system';
import { choosePdf, type Picked } from '../../pickers';

// A PDF chosen on the phone, read as base64 for the upload route (the server checks the size and reads the type from the bytes).
export type PickedPdf = { name: string; data: string };
export async function pickPdf(): Promise<PickedPdf | null | 'unreadable'> {
  const p: Picked | null = await choosePdf();
  if (!p) return null;
  try { return { name: p.name, data: await new File(p.uri).base64() }; } catch { return 'unreadable'; }
}
