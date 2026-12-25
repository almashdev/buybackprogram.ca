import type { ScreenComponent } from '../types';
import AdminOverview from './AdminOverview';
import AdminSeller from './AdminSeller';
import AdminStaffAccess from './AdminStaffAccess';
import AdminSettings from './AdminSettings';
import AdminKpis from './AdminKpis';
import AdminGrowth from './AdminGrowth';
import AdminMarketing from './AdminMarketing';
import AdminSeo from './AdminSeo';
import AdminHealth from './AdminHealth';
import AdminUsage from './AdminUsage';
import AdminApi from './AdminApi';
import AdminDeck from './AdminDeck';
import AdminGuides from './AdminGuides';
import AdminAcademy from './AdminAcademy';
import AdminSelfHealing from './AdminSelfHealing';
import AdminAgents from './AdminAgents';
import AdminReplyChannels from './AdminReplyChannels';
import AdminLens from './AdminLens';
import AdminMarketPrices from './AdminMarketPrices';
import AdminStaffPages from './AdminStaffPages';
import AdminInvestors from './AdminInvestors';
import InvestorHome from './InvestorHome';
import InvestorUpdates from './InvestorUpdates';
import InvestorDocuments from './InvestorDocuments';
import InvestorSignIn from './InvestorSignIn';

/** Screen name (the file name in parity.json) to component, for the admin part of the site. */
export const adminScreens: Record<string, ScreenComponent> = { AdminOverview, AdminSeller, AdminStaffAccess, AdminSettings, AdminKpis, AdminGrowth, AdminMarketing, AdminSeo, AdminHealth, AdminUsage, AdminApi, AdminDeck, AdminGuides, AdminAcademy, AdminSelfHealing, AdminAgents, AdminReplyChannels, AdminLens, AdminMarketPrices, AdminStaffPages, AdminInvestors, InvestorHome, InvestorUpdates, InvestorDocuments, InvestorSignIn };
