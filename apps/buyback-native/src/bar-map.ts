import type { BarMap } from '@almash/kit/native-app/bar-map';

// Which buttons stand in the bar at the top of every tab and page (kit native-app/bar-map, REQ-112). What a button does is in
// src/bar.tsx. A button the person does not have (nobody signed in, no phone line) is left out. Pure: tested in bar-map.test.ts.
const staffTab = { lead: ['portals'], main: ['primary', 'todo', 'alerts', 'search'], more: ['page', 'help', 'bug'] };
const staffPage = { main: ['primary', 'callthem', 'alerts'], more: ['page', 'todo', 'search', 'help', 'bug'] };
const publicTab = { lead: ['portals'], main: ['call', 'search', 'alerts'], more: ['page', 'chat'] };
const publicPage = { main: ['call', 'search'], more: ['page', 'chat'] };
const accountPage = { main: ['call', 'alerts'], more: ['page', 'chat'] };
const bare = { main: [], more: ['page'] };

export const BAR_MAP: BarMap = {
  'public:sell': publicTab, 'public:devices': publicTab, 'public:shop': publicTab, 'public:account': publicTab, 'public:more': publicTab,
  'admin:overview': staffTab, 'admin:reports': staffTab, 'admin:people': staffTab, 'admin:settings': staffTab, 'admin:more': staffTab,
  'sales:today': staffTab, 'sales:leads': staffTab, 'sales:inbox': staffTab, 'sales:sales': staffTab, 'sales:more': staffTab,
  // a tab does not have a button for itself
  'intake:intake': staffTab, 'intake:sales': staffTab, 'intake:todo': { ...staffTab, main: ['alerts', 'search'] }, 'intake:alerts': { ...staffTab, main: ['todo', 'search'] }, 'intake:more': staffTab,
  'finance:payouts': staffTab, 'finance:ids': staffTab, 'finance:money': staffTab, 'finance:disputes': staffTab, 'finance:more': staffTab,
  'investor:overview': { lead: ['portals'], main: [], more: ['page'] }, 'investor:updates': { lead: ['portals'], main: [], more: ['page'] }, 'investor:documents': { lead: ['portals'], main: [], more: ['page'] },

  '/staff': staffPage, '/staff/*': staffPage, '/admin': staffPage, '/admin/*': staffPage,
  // the person this page is about comes first
  '/staff/leads/[id]': { main: ['callthem', 'alerts'], more: ['page', 'todo', 'search', 'help', 'bug'] },
  '/staff/alerts': { ...staffPage, main: ['primary', 'todo'], more: ['page', 'search', 'help', 'bug'] }, '/staff/todos': { ...staffPage, more: ['page', 'search', 'help', 'bug'] },
  '/staff/search': { main: ['alerts', 'todo'], more: ['page', 'help', 'bug'] }, '/staff/guide': { main: ['alerts', 'todo'], more: ['page', 'search', 'bug'] },
  '/account': accountPage, '/account/*': accountPage, '/account/updates': { main: ['call'], more: ['page', 'chat'] }, '/account/sign-in': { main: ['call'], more: ['chat'] },
  '/sale/*': accountPage, '/my-request/*': accountPage, '/call/*': accountPage, '/book-a-call': publicPage, '/certificate/*': publicPage, '/partner/*': accountPage,
  // the device test fills the screen: only the way back
  '/test/*': bare, '/sign-in': bare, '/investor': bare, '/investor/*': bare,
  '/app/settings': bare, '/app/report-bug': bare, '/app/chat': { main: ['call'], more: [] }, '/app/pdf': bare,
  '/': publicPage, '/search': { main: ['call'], more: ['page', 'chat'] }, '/contact': { main: ['call', 'search'], more: ['chat'] },
  '/about': publicPage, '/how-it-works': publicPage, '/faq': publicPage, '/careers': publicPage, '/privacy': publicPage, '/terms': publicPage, '/cancellation': publicPage, '/p/*': publicPage,
  '/devices': publicPage, '/shop': publicPage, '/shop/*': publicPage, '/buy': publicPage, '/buy/*': publicPage, '/compare': publicPage, '/sell-broken': publicPage, '/compare/*': publicPage, '/business': publicPage, '/business/*': publicPage,
  '/sell/*': publicPage, '/worth/*': publicPage, '/offer/*': publicPage, '/trade-in/*': publicPage, '/cash-for/*': publicPage, '/in': publicPage, '/in/*': publicPage, '/fr': publicPage, '/fr/*': publicPage,
  '/sell-iphone': publicPage, '/sell-iphone/*': publicPage, '/sell-ipad': publicPage, '/sell-ipad/*': publicPage, '/sell-macbook': publicPage, '/sell-macbook/*': publicPage,
  '/sell-samsung-galaxy': publicPage, '/sell-samsung-galaxy/*': publicPage, '/sell-google-pixel': publicPage, '/sell-google-pixel/*': publicPage, '/sell-other-android': publicPage, '/sell-other-android/*': publicPage,
  '/guides': publicPage, '/guides/*': publicPage, '/blog': publicPage, '/blog/*': publicPage, '/notes': publicPage, '/notes/*': publicPage, '/events': publicPage, '/events/*': publicPage,
  // any other page of the site
  tab: staffTab, page: publicPage
};
