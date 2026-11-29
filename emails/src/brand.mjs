// BuyBack Program brand constants for email: navy and amber from the site tokens (src/app/globals.css), white and greys.
// Key names follow the layout this was ported from (C.red is the accent, C.black the dark surface).
export const BRAND = { name: 'BuyBack Program', site: 'https://buybackprogram.ca', mailDomain: 'buybackprogram.ca' };

// Receiving aliases on the brand domain. Replies go to the desk that handles the email.
export const ALIASES = { sales: 'sales@buybackprogram.ca', privacy: 'privacy@buybackprogram.ca' };
export function replyToFor(email) {
  if (email.replyTo) return ALIASES[email.replyTo];
  return ALIASES.sales;
}

export const C = {
  red: '#F59E0B',        // amber: buttons, top rule, key figures, "Program" in the wordmark
  redDark: '#D97706',    // amber, pressed (button border)
  redOnBlack: '#FCD34D', // light amber, small text on navy
  black: '#0F1B2D',      // navy: header, strong rules, step numbers
  ink: '#0F1B2D',        // body text
  mid: '#4B5563',        // secondary text on white
  soft: '#6B7280',       // labels
  rule: '#E5E7EB',       // hairlines
  wash: '#F3F4F6',       // quiet surface
  page: '#F3F4F6',
  white: '#FFFFFF',
  onBlack: '#D1D5DB',    // lead text on navy
  labelOnBlack: '#9CA3AF',
};

// No web fonts are loaded in email; the stack starts with the site's faces for readers who have them.
export const FONT = "Sora, 'Helvetica Neue', Helvetica, 'Segoe UI', Roboto, Arial, sans-serif";
export const FONT_WORDMARK = "'Plus Jakarta Sans', 'Helvetica Neue', Helvetica, 'Segoe UI', Roboto, Arial, sans-serif";

export const FROM = {
  sales: 'BuyBack Program <sales@buybackprogram.ca>',
  notices: 'BuyBack Program <notices@buybackprogram.ca>',
};

// Values every email receives. The application sets these from the settings table at send time.
export const GLOBALS = {
  contact_email: 'sales@buybackprogram.ca',
  reply_time: 'within 2 hours',
  company_address: '',
};
export const GLOBAL_NOTES = {
  contact_email: 'Public contact address (setting site_email).',
  reply_time: 'Reply-time promise, used after "We reply" (setting reply_time_text).',
  company_address: 'Mailing address. Required on marketing email by the anti-spam law (setting company_address).',
};
