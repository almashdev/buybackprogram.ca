import { requireSales } from '@/server/staff';

// Leads, quotes, the price table and visitors are for Sales and Admin (the database enforces the same rule).
export default async function SalesOnly({ children }: { children: React.ReactNode }) {
  await requireSales();
  return <>{children}</>;
}
