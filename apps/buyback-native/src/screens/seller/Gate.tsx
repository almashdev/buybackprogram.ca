import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useMe } from '../../auth';
import { Skeleton } from '../../ui';
import { space } from '../../theme';
import { SignIn } from './SignIn';

/** A seller page: the sign-in when nobody is signed in, else the page. */
export function Gate({ path, children }: { path: string; children: ReactNode }) {
  const { roles, ready } = useMe();
  if (!ready) return <View style={{ padding: space.l }}><Skeleton lines={4} /></View>;
  return roles.includes('seller') ? <>{children}</> : <SignIn next={path} />;
}
