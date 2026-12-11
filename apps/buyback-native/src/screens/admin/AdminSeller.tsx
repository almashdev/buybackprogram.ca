import type { ScreenProps } from '../types';
import { AdminScreen } from './AdminScreen';

export default function AdminSeller({ params }: ScreenProps) { return <AdminScreen pageKey="seller" q={{ id: params.id ?? '' }} />; }
