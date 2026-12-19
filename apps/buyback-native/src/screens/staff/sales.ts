import type { ScreenComponent } from '../types';
import { StaffToday } from './sales/StaffToday';
import { StaffLeads } from './sales/StaffLeads';
import { StaffLead } from './sales/StaffLead';
import { StaffDashboard } from './sales/StaffDashboard';
import { StaffQuotes } from './sales/StaffQuotes';
import { StaffBusiness } from './sales/StaffBusiness';
import { StaffPrices } from './sales/StaffPrices';
import { StaffMarketPrices } from './sales/StaffMarketPrices';
import { StaffVisitors } from './sales/StaffVisitors';
import { StaffLiveMap } from './sales/StaffLiveMap';
import { StaffSales } from './sales/StaffSales';
import { StaffSale } from './sales/StaffSale';
import { StaffDeviceTest } from './sales/StaffDeviceTest';
import { StaffChats } from './sales/StaffChats';
import { StaffChat } from './sales/StaffChat';
import { StaffUnanswered } from './sales/StaffUnanswered';
import { StaffTodos } from './sales/StaffTodos';
import { StaffModel } from './sales/StaffModel';
import { StaffActivity } from './sales/StaffActivity';
import { StaffBugReports } from './sales/StaffBugReports';
import { StaffBugReport } from './sales/StaffBugReport';
import { StaffScorecard } from './sales/StaffScorecard';
import { StaffAcademy } from './sales/StaffAcademy';
import { StaffAcademySection } from './sales/StaffAcademySection';
import { StaffGuide } from './sales/StaffGuide';

export const salesScreens: Record<string, ScreenComponent> = { StaffToday, StaffLeads, StaffLead, StaffDashboard, StaffQuotes, StaffBusiness, StaffPrices, StaffMarketPrices, StaffVisitors, StaffLiveMap, StaffSales, StaffSale, StaffDeviceTest, StaffChats, StaffChat, StaffUnanswered, StaffTodos,
  StaffModel, StaffActivity, StaffBugReports, StaffBugReport, StaffScorecard, StaffAcademy, StaffAcademySection, StaffGuide };
