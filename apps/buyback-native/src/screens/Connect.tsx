import { useMe } from '../auth';
import { isStaff } from '../portals/menu';
import type { ScreenProps } from './types';
import { OpsPage } from './staff/ops/OpsPage';
import { SignIn } from './public/SignIn';

/** /staff/connect. Signed in: the website's page, Connect an assistant, with the keys you made. Signed out: the staff sign-in. */
export function Connect(p: ScreenProps) { return isStaff(useMe().roles) ? <OpsPage name="connect" query={p.query} /> : <SignIn />; }
