import { Linking } from 'react-native';
import { SITE } from '../../../session';
import { Button } from '../../../ui';
import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

/** /staff/account: your phone keys and money codes. A new key and the codes are made on the website, after a fresh second step there. */
export const StaffAccount = ({ query }: ScreenProps) => <OpsPage name="account" query={query} footer={<Button kind="quiet" title="Open My account on the website" onPress={() => { Linking.openURL(`${SITE}/staff/account`).catch(() => {}); }} />} />;
