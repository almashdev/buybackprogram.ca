// REQ-085: the starting posts of the quiet blog, written by hand. Added to the database by the notes job (kit syncSeedTexts); a post an
// Admin unpublished stays unpublished. Checked by notes.test.ts.
export const NOTE_SEEDS: Record<string, string> = {
  'how-selling-a-phone-to-buyback-program-works': `---
title: "How selling a phone to BuyBack Program works"
description: "Every step between asking for a quote and getting paid: the estimate, the offer, the inspection, the final price and what happens if you say no."
topic: sell-steps
persona: intake
tags: selling
date: 2026-12-06T15:00:00Z
---
Selling a used phone to a company you've never dealt with feels risky. You're posting something valuable to a stranger, and the price is a promise until the device arrives. So here's the whole route, in order, with the reasons for each stop.

## The estimate comes first

You start with an instant estimate. Pick the model, the storage and the condition, and you see a number straight away. That number comes from one price table, which is reviewed every week against current resale values. The estimator, the offers and the pages on the site all read from that same table, so you won't see one price on a page and another in your account.

If the estimate looks good, you make a sell request. We turn it into an offer. Accept it, and you're on your way. Nothing has been sent yet and nothing is owed.

You send the device with a prepaid label, or drop it off where that's offered. The label costs you nothing, which matters, because a "free quote" that charges for postage isn't free.

When the device arrives, it's received and then inspected by a person. They check it against the condition you chose. This is the step most people worry about, and the honest way to avoid surprises is to describe the phone as it really is. A scratch you mention is a scratch we expect.

## The inspection and the final offer

If the device matches what you said, the final offer is the one you accepted. If it doesn't, we send a new offer before anything changes. You can accept it, or you can have the device back at no cost. That choice is yours, and it's the safeguard that makes the rest of the process safe to try.

Once you've accepted the final offer, you're paid. You also get a bill of sale for every device you sell, which is worth keeping.

## Before you post it

Back up what you want to keep, sign out of your accounts, and take a few photos of the phone as it is. If there's ever a disagreement about condition, those photos settle it quickly for everyone.
`,
  'mailing-your-device-in-or-dropping-it-off': `---
title: "Mailing your device in or dropping it off"
description: "How the prepaid label works, how to pack a phone or laptop, what gets wiped and why you get a bill of sale for every device you sell."
topic: mail-in
persona: intake
tags: logistics
date: 2026-12-06T15:20:00Z
---
Most people who sell to us never see our building. They mail the device in, which is easy as long as you pack it well and prepare it properly. Here's what to do on your side.

## The prepaid label

After you accept an offer, you get a prepaid label and you follow every step online. It works anywhere in Canada. People near our local service area can drop a device off where that's offered, but the mail-in route is the same for everyone else.

## Before you pack

- Back up your photos, messages and anything else you want.
- Sign out of your accounts and turn off any lock that ties the device to you.
- Remove SIM cards and memory cards.
- Restore the device to its factory settings if you can.

The last point is a safety net, not a substitute. Every device we receive is wiped, but a phone that arrives already reset moves through inspection faster.

Packing matters too. Use a small box with something soft around the device, so it can't slide or press against the sides. Wrap it in a few layers of paper or a padded sleeve, and put the charger and any accessories you listed in the same box. If you mentioned a cracked screen, a strip of tape across the glass keeps the cracks from spreading in transit.

## What happens at our end

The parcel is received, and then a person inspects the device. They compare it with the condition you gave when you asked for the quote. If it matches, the offer you accepted stands. If it doesn't, you get a new offer before anything else happens, and you can always have the device back at no cost.

You get a bill of sale for every device you sell. It's a simple record that the device left your hands on a certain date, for a certain price. Keep it with your other receipts.

Keep the tracking number until the payment arrives. If the parcel is late, it's the fastest way to know where it is, and it spares you a week of wondering.
`,
  'sell-keep-or-rent-what-to-do-with-a-spare-device': `---
title: "Sell, keep or rent: what to do with a spare device"
description: "A plain way to decide whether a spare phone, tablet or laptop should be sold, kept as a backup or replaced by renting when you need one."
topic: sell-keep-rent
persona: bench
tags: renting
date: 2026-12-06T15:40:00Z
---
There's a drawer in most homes with one or two old devices in it. Nobody planned to put them there. They were just waiting for a decision that never came, and while they wait they lose value every month.

## The simple test

Ask yourself one question: will I use this in the next three months? If the answer is a clear no, it's a candidate to sell. If the answer is "maybe, in an emergency," that's a reason to keep it, but only if you'll actually charge it and keep it up to date.

## Why waiting costs money

Prices for used devices are set from a price table that's reviewed every week against current resale values. That means a device's value follows the market, not your good intentions. A phone worth a decent amount last spring may be worth noticeably less a year later. If you were going to sell it anyway, sooner is almost always better.

## The condition matters too

A device that sits in a drawer doesn't get scratched, but it also doesn't get better. If it's in Good or Like new condition, you'll be offered more than if it's cracked, so don't put off the sale until something happens to it. Pick the honest grade, get a quote, and see what the number looks like. It takes a couple of minutes and commits you to nothing.

## When renting is smarter than owning

Some devices are needed once. A tablet for a three-week trip, a laptop for a short project, a second phone for an event. Buying and keeping something like that is the expensive way to do it. Renting from someone nearby costs less and leaves nothing in the drawer afterwards. [Ajar](https://ajar.rent/) is a marketplace where people rent things to each other, and it's one place to look when you only need something briefly.

## Putting it together

- Don't need it in the next three months: get a quote and sell it.
- Need it only rarely: sell it, and rent the next time the need comes up.
- Need it regularly: keep it, and keep it charged.

None of this is complicated. The point is to make the decision once, on purpose, rather than letting the drawer decide for you.
`,
  'selling-a-batch-of-old-office-devices': `---
title: "Selling a batch of old office devices"
description: "How the bulk desk handles a cupboard of old laptops, phones and tablets: a single offer for the lot, with one payment at the end."
topic: bulk-desk
persona: bench
tags: business
date: 2026-12-06T15:30:00Z
---
Every office has a cupboard of old devices. Laptops from three upgrades ago and phones people stopped using, plus a stack of tablets from a project that ended. Individually they're not worth a trip. Together they're worth more than most people think. Getting rid of them properly also matters for privacy.

## Why a bulk desk exists

Organizations such as offices, schools, clinics and retailers can sell devices to us in bulk. The reason is simple: doing it device by device through the usual online route would mean dozens of requests, labels and payments. A bulk sale replaces all that with one process.

## How it goes

You send an enquiry and a list of devices. We make one offer for the lot. If you accept, we arrange collection, and above a certain quantity that's a courier pickup. The devices are counted and inspected when they arrive, and after that you get one payment and one payout statement.

That's the whole shape of it: a single offer, a single collection, a single payment and a single statement. It's built so that whoever handles finance at your organization has something clean to file.

A useful list gives the model, the storage size and your honest guess at the condition of each device. If you're not sure, group them: ten laptops that look identical can be one line. Mention anything unusual, like cracked screens or missing chargers, so the offer isn't revised later.

Before the devices leave, someone in your organization should wipe them or at least sign them out of company accounts. Every device we receive is wiped as well, but a device that leaves your building with company email still signed in is a risk you'd prefer not to take. Your IT person will know the right steps for each type.

## When it's worth doing

If you've got a handful, the standard online route is fine. If you've got dozens of them, or a mix of types that would take an afternoon to enter one at a time, the bulk desk fits better. And if you're clearing a whole site, say a closing clinic or a school upgrading its lab, ask early, because collection takes some scheduling.

Record the serial numbers before the pickup if your organization tracks its assets. It's much easier than trying to reconstruct the list afterwards.
`,
  'what-the-four-condition-grades-mean-when-you-sell': `---
title: "What the four condition grades mean when you sell"
description: "Like new, Good, Fair and Broken: how to pick the honest grade for your device and what happens if the inspection disagrees with you."
topic: grades
persona: bench
tags: grades
date: 2026-12-06T15:10:00Z
---
When you ask for a quote, the biggest decision is the condition grade. It changes the price, and it's the one place where the person selling and the person buying can disagree. A few minutes of care here saves a lot of awkwardness later.

## The four grades

There are four: Like new, Good, Fair and Broken. The price table has a row for each combination of model, storage and condition, so the same phone has four different prices. Nothing is hidden in that. It's simply a list.

## How to choose honestly

- Like new means it looks as if it's just come out of the box. Hold it under a lamp and look for hairline scratches before you pick it.
- Good is for a phone that's been used and cared for. Light wear is normal.
- Fair is for visible wear: scuffs, dents or marks you notice without looking for them.
- Broken is for a device that doesn't work properly or is physically damaged. A cracked screen belongs here even if everything else works.

If you're torn between two grades, pick the lower one. A quote that goes up is a pleasant surprise. A quote that goes down feels like a letdown, even when it's fair.

## What if the inspection disagrees

Every device is checked by a person after it arrives. If the condition differs from what you chose, the final offer is repriced and we send you the new one before anything changes. You aren't locked in. You can accept it, or you can ask for the device back, and it's returned at no cost.

## Why it works this way

A grade is a judgment, and two honest people can read the same scratch differently. The system doesn't pretend otherwise. It gives you a number up front, lets a person check the device, and puts the decision back in your hands whenever the two don't match.

## One small habit

Photograph the phone from every side before you send it. It takes a minute, and it means you and the person at the bench are looking at the same thing.
`
};
