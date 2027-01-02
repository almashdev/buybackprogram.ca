import type { ScreenComponent } from '../types';
import { Board } from '../Board';
import { Sale } from '../Sale';
import { Checklist } from '../Checklist';
import { Connect } from '../Connect';
import { Settings } from '../Settings';
import { Alerts } from './ops/Alerts';
import { Identity } from './ops/Identity';
import { Money } from './ops/Money';
import { Payouts } from './ops/Payouts';
import { Commissions } from './ops/Commissions';
import { Accounting } from './ops/Accounting';
import { Disputes } from './ops/Disputes';
import { Dispute } from './ops/Dispute';
import { Documents } from './ops/Documents';
import { DocumentToSign } from './ops/DocumentToSign';
import { Invoices } from './ops/Invoices';
import { Invoice } from './ops/Invoice';
import { Outreach } from './ops/Outreach';
import { OutreachCompany } from './ops/OutreachCompany';
import { Risk } from './ops/Risk';
import { Reviews } from './ops/Reviews';
import { StaffShop } from './ops/StaffShop';
import { DataChecks } from './ops/DataChecks';
import { Agents } from './ops/Agents';
import { StaffAccount } from './ops/StaffAccount';

/** The staff operations screens by the names parity/staff-ops.json uses. */
export const opsScreens: Record<string, ScreenComponent> = { Board, Sale, Checklist, Connect, Settings, Alerts, Identity, Money, Payouts, Commissions, Accounting, Disputes, Dispute, Documents, DocumentToSign, Invoices, Invoice, Outreach, OutreachCompany, Risk, Reviews, StaffShop, DataChecks, Agents, StaffAccount };
