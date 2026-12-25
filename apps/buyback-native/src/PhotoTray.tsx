import { useContext, useEffect, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { UploadTray } from '@almash/kit/native-app/upload-parts';
import { sideTabs, tabsHeight } from './layout';
import { ME, uploads } from './uploads';

/** The one line over every screen about photos that are still on their way (REQ-112), clear of the tabs where they show. */
export function PhotoTray({ open }: { open: (to: string) => void }) {
  const nav = useContext(NavigationContainerRefContext); const { width, height, fontScale } = useWindowDimensions(); const [page, setPage] = useState(false);
  useEffect(() => nav?.addListener('state', () => { const s = nav.getRootState(); setPage((s?.index ?? 0) > 0); }), [nav]);
  return <UploadTray box={uploads} user={ME} open={open} bottom={page || sideTabs(width, height) ? 0 : tabsHeight(fontScale)} />;
}
