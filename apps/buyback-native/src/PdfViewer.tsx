import { useState } from 'react';
import { View } from 'react-native';
import Pdf from 'react-native-pdf';
import { Button, Note, Skeleton, useTheme } from './ui';
import { space } from './theme';

/** A PDF drawn natively (react-native-pdf). `url` may be a signed link; `headers` carry a token when it is not. */
export function PdfViewer({ url, headers, onShare }: { url: string; headers?: Record<string, string>; onShare?: () => void }) {
  const { c } = useTheme();
  const [state, setState] = useState<'loading' | 'ok' | 'bad'>('loading');
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: space.s, gap: space.s }}>
      {state === 'loading' ? <Skeleton lines={3} /> : null}
      {state === 'bad' ? <Note kind="bad">This file did not open. Check your connection and try again.</Note> : null}
      <Pdf source={{ uri: url, headers, cache: true }} style={{ flex: 1, backgroundColor: c.surface }} trustAllCerts={false} onLoadComplete={() => setState('ok')} onError={() => setState('bad')} />
      {onShare ? <Button kind="quiet" title="Share" onPress={onShare} /> : null}
    </View>
  );
}
