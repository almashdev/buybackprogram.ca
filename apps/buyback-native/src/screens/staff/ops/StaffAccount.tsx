import { Linking } from 'react-native';
import { api, SITE } from '../../../session';
import { Button } from '../../../ui';
import { EmailChoices, type ChoicesVM } from '../../EmailChoices';
import type { ScreenProps } from '../../types';
import { OpsPage } from './OpsPage';

const load = () => api.get<ChoicesVM>('staff', '/staff/ops/emails');
/** /staff/account: your phone keys, your money codes and the emails you get. A new key and the codes are made on the website, after a fresh second step there. */
export const StaffAccount = ({ query }: ScreenProps) => <OpsPage name="account" query={query} footer={<><EmailChoices load={load} save={(choices) => api.post<ChoicesVM>('staff', '/staff/ops/emails', { choices })} /><Button kind="quiet" title="Open My account on the website" onPress={() => { Linking.openURL(`${SITE}/staff/account`).catch(() => {}); }} /></>} />;
