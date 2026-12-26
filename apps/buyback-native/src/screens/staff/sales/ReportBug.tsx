import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { BugReport } from '@almash/kit/native-app/BugReport';
import { Button, H1, Note, P, Screen } from '../../../ui';
import { useMe } from '../../../auth';
import { useNav } from '../../../nav';
import { isStaff } from '../../../portals/menu';
import { sendBug, uploads } from '../../../uploads';
import type { ScreenProps } from '../../types';

/** /app/report-bug: the website's form for staff. Its pictures go out behind the person, so the report can be sent at once. */
export function ReportBug({ query }: ScreenProps) {
  const { roles } = useMe(); const { open } = useNav();
  const page = /^\/(staff|admin)(\/[\w./-]*)?$/.test(query.page ?? '') ? query.page! : '/app';
  if (!isStaff(roles)) return <Screen><H1>Report a bug</H1><Note kind="warn">Sign in as staff to report a bug.</Note><Button title="Staff sign-in" onPress={() => open('/sign-in')} /></Screen>;
  return (
    <Screen>
      <H1>Report a bug</H1>
      <P quiet>{page === '/app' ? 'Say what went wrong and add pictures of it.' : `About the page ${page}.`}</P>
      <BugReport portal={page.startsWith('/admin') ? 'admin' : 'staff'} page={page} send={sendBug} uploads={uploads} onMine={() => open('/staff/bug-reports')} mineHref="/staff/bug-reports"
        context={{ app: Constants.expoConfig?.version ?? '', system: `${Platform.OS} ${String(Platform.Version ?? '')}`.trim() }} />
    </Screen>
  );
}
