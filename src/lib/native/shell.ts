// The store app shell (apps/*/capacitor.config.ts adds the user agent token): this brand's values for the kit's one
// implementation (@almash/kit/native/shell, REQ-078). Keep the token and app id in step with the Capacitor config.
import { nativeShell } from '@almash/kit/native/shell';
export type { AppPlatform, AppShell } from '@almash/kit/native/shell';

// The two sign-ins that run in the browser stay there until they end; /app/account-callback then opens the app (REQ-114).
const shell = nativeShell({ uaName: 'BuyBackApp', appId: 'ca.buybackprogram.app', hosts: ['buybackprogram.ca', 'www.buybackprogram.ca'], excludePaths: ['/media/*', '/files/*', '/account/almash/*', '/account/sign-in/google/*', '/sign/*', '/invoice/*'] });
export const { APP_UA, APP_ID, appShellOf, isAppShell, SHELL_MARK_SCRIPT, appPathOf, appleAppSiteAssociation, androidAssetLinks } = shell;
