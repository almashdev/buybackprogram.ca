// This site's brand for emails and the Admin portal (colours and tagline as
// in the almash build's BRAND_EMAIL_CONFIG.buybackprogram). Addresses can be
// changed per environment without a code change (see .env.example).
export const BRAND = {
  name: "BuyBack Program",
  website: "https://buybackprogram.ca",
  tagline: "Fast, fair offers on used devices. Same-day payment.",
  headerBg: "#1A2035",
  headerTextColor: "#FFFFFF",
  accentColor: "#F5A623",
  ctaTextColor: "#1A2035",
  from: process.env.EMAIL_FROM ?? "BuyBack Program <info@buybackprogram.ca>",
  replyTo: process.env.EMAIL_REPLY_TO ?? "sales@buybackprogram.ca",
  notifyTo: process.env.LEAD_NOTIFY_TO ?? "sales@buybackprogram.ca",
}

export type Brand = typeof BRAND
