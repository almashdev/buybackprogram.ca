import { redirect } from 'next/navigation';
import { requireStaff } from '@/server/staff';

// Leads, quotes, the price table and visitors are for Sales and Admin (the database enforces the same rule).
export default async function SalesOnly({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  if (me.role !== 'admin' && me.role !== 'sales') redirect('/staff');
  return <>{children}</>;
}
