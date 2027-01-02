---
title: BuyBack Program admin guide
blurb: Settings, payout approvals, search pages, site health and the academy.
audience: admin
sort: 2
---
## Getting started {#getting-started}
> kind: start
> blurb: What the Admin section adds to the staff portal.

As an Admin you see every staff page plus the Admin pages. They sit in the same menu groups as the staff pages: most are under Reports, Growth and Setup. Everything in the staff guide applies to you too.

1. Open **Overview** for leads by source over 30 days, the newest leads and the staff list.
2. Open **Settings** to change wording, limits and switches without a deploy.
3. Open **Site health** when an alert says a check is failing.
4. Open **Academy setup** to see who has passed their training.

| Admin page | What it is for |
| --- | --- |
| **Overview** | The day at a glance and who is on staff |
| **Settings** | Every setting by group, and the legal texts |
| **Search** | Search Console, shipping days by province, redirects |
| **Agent settings** | Switch each agent on or off, see what it did, and keep the list of what we tell sellers |
| **Reply channels** | Who waits too long for an answer |
| **Lens** | How visitors use the pages, and where they get stuck |
| **Site health** | Checks, data health, scheduled jobs, browser errors and bug reports |
| **Academy setup** | Pass mark, the gate, lessons, questions and progress |
| **Investor deck** | The deck and the investor updates |

## Change a setting {#settings}
> blurb: Limits, promises and switches.

1. Open **Settings**. Settings are listed by group (email, payout, search, bulk and more).
2. Change the value and press **Save** on that row. The change is in the audit log with the old and the new value.
3. A setting keeps its kind: a number stays a number, a switch stays on or off.

| Setting you will use most | What it changes |
| --- | --- |
| Largest payout Finance may send without an Admin approval | Payouts above it wait for your **Approve** |
| Pay by Interac e-Transfer | The main payout method, on by default |
| Pay in cash, crypto or by cheque | Methods the old site offered, off by default |
| Offer direct deposit to a bank account | On by default; shown only while Airwallex payouts are on |
| Payout-time promise shown in copy | The promise sellers read on every page |
| Marketing quiet hours | When marketing email waits; sale emails always go |
| Text the seller as well as emailing, for urgent notices only | Sends a short text for an offer about to end, a final offer, an ID or payout problem and a security change; every other update is email and in-app only |
| Texts and phone alerts to sellers stop, and start again, at this hour | No text or phone alert to a seller in the night: 10 pm to 8 am. Set both to the same hour for no quiet time |
| Minutes until Sales are told again about a chat | How often Sales get the alert again while a chat waits, between 8 am and 9 pm |
| Minutes a new lead is offered to the Sales person whose turn it is | 5 by default. 0 offers each lead to everybody in Sales at once |
| Minutes that a Sales person still counts as working after their last step | 30 by default. Only people at work get a turn; call hours count too |
| Times that we try to reach a lead who left only a phone number | The first call included, 4 at most. 1 stops after the first call |
| The text to a lead who left only a phone number | What the text says. Empty: Sales call each time |
| Most automatic texts one seller gets in a day | A cap on automatic texts per number, so nobody gets more than this in a day |
| Days a seller's in-app updates are kept | Older updates are deleted in the nightly purge |
| Mailing address (shown in email footers once set) | The law asks for it in marketing email. While it is empty, no marketing email leaves and the shop does not offer **Tell me about new devices** |
| New shop devices by email: the hour, and most devices in one email | From 11 am, 12 devices. The rest goes the next day |
| Minutes a booked drop-off takes in the calendar | 30 minutes |

> Watch out: payout methods you switch on appear on the public pages and in emails at once.

## Hours for booked calls {#call-hours}
> blurb: When leads can book a call, and how long it takes.

1. Open **Calls** under Customers. An Admin sees the calls and the hours of everybody in Sales.
2. Choose the person, the day and the times, then press **Add hours**. For a holiday, choose **Everybody** under **Days off**.
3. In **Settings**, group calls, change the length of a call, the notice, how many days ahead a lead can book, or switch booking off.

> Good to know: the link to book a call shows on the business pages only while at least one time is open.

## Set up invoices {#invoice-settings}
> blurb: What an invoice needs before Finance sends the first one.

1. Open **Settings** and go to **Invoices**. Type our GST/HST number, like 123456789 RT0001. Without it, an invoice that charges HST is refused.
2. Type the e-Transfer email or the bank details. They show under **How to pay**. While both are empty, the invoice does not say how to pay.
3. Change the days until an invoice is due, and when reminders go out. 0 days sends no reminder. **Cash** is off until you turn it on.
4. The name on the invoice is the site name unless you type another. The address is the company address of Settings.

## Approve a payout {#approve}
> blurb: Payouts above the Finance limit.

1. Open **Payouts**. Payouts waiting for you are under To approve.
2. Check the sale, the amount and who will be paid.
3. Press **Approve**. Finance can then send it and press **Mark as sent**.

> Important: you cannot approve a payout you prepared yourself. Another Admin must do it.

## Direct deposit through Airwallex {#direct-deposit}
> blurb: Verify seller bank accounts; Airwallex sends the payout.

1. A seller who adds a bank account gives you a To-do. Open **Payouts**, then **Bank accounts**.
2. Call the seller, read back the institution, transit and last four digits, then press **Verified with the seller**.
3. Finance can then press **Send through Airwallex** on that seller's ready payout. It is recorded as sent when Airwallex pays it.
4. **Turn Airwallex payouts off** stops new sends and hides direct deposit from sellers. With no Airwallex key on the server the site turns it off by itself.
5. A payout stuck on Airwallex: check the Airwallex transfers for its request id, then press **Take it off Airwallex**.

> Watch out: a seller who changes their bank account needs a new call before Airwallex pays it.

## Approve the legal texts {#legal}
> blurb: Privacy and terms.

1. Open **Settings** and scroll to Legal texts.
2. Read the new version and press **Approve**. The public pages show the approved version only.

## Partner program terms {#partner-terms}
> blurb: Partners sign the terms before we pay them.

1. Open **Settings** and scroll to Partner program terms. The text is a draft that waits for the lawyer. Until you approve it nobody is asked to sign and no money waits.
2. Change the words and press **Save as a new draft**. The name, the commission and the days in double curly brackets fill in by themselves.
3. When the lawyer has read it, pick the last day to sign and press **Approve**. Every partner gets an email and signs on their own page. A new partner is asked as soon as you add them.
4. A partner who does not sign gets a reminder after 3 and after 7 days. After 10 days you get a To do: call them. A partner with no email address is a To do at once. The days are in Settings, partners.
5. Open **Growth** to see who signed and to open the signed copy. Their link keeps working without a signature, but what they earn after the last day waits. **Mark paid** pays only what does not wait.
6. To change the terms, save and approve a new version. Everybody signs again by its last day.
7. **End it** on the row ends a partnership with the notice in Settings (14 days). A partner can do the same on their page, and you get an alert. What was earned until the last day is still paid. **Keep it** or **Start again** undoes it.

> Important: approve only a text the lawyer has read. A signed copy cannot be changed or deleted.

## Search pages {#search}
> blurb: Shipping days, redirects and what is in the sitemap.

1. Open **Search**. The top shows how many pages are in the sitemaps and how many models have a current price.
2. Under Shipping days by province, set the days and tick confirmed once the carrier days are real, then press **Save**.
3. To move an address, fill Redirects and press **Add redirect**.

> Good to know: every page is offered to Google, also for a place where nobody has sold yet. The top shows how many pages that is.

## Site health {#health}
> blurb: When something fails.

1. Open **Site health**. Failing checks are at the top.
2. Press **Check now** to run the checks again after a fix.
3. Scheduled jobs shows the last run of each job, what it did, and when it last did something. **did nothing** means it ran and found no work, or that a part it needs is not set up: the line says which. A job that keeps failing raises an alert.
4. **See the emails that did not arrive** opens the list of the last 30 days, with the reason. An email about a moment (a drop-off, a sign-in link, an alarm) that waited until the moment was over is not sent, and stands there too.
5. Browser errors and Bug reports list what staff and visitors met. Each bug report has its notes and page.

## Show a lead's phone to a salesperson {#phone}
> blurb: One lead, one person, audited.

Sales see a seller's number in full only on a lead they hold. When a salesperson needs the number of a lead they do not hold, they press **Ask an Admin to show the number** and you get a to-do.

1. Open the lead. Under Who sees the phone, choose the person in **Show it to**.
2. Add a reason if you like, then press **Show the phone**. They get an alert, and their ask is done.
3. To take it back, press **Hide it again** beside their name.
4. When the lead goes to someone else, every other person's view is hidden by itself.

> Note: every show and hide is in the audit log.

## View a seller's account {#view-as}
> blurb: See what the seller sees, read only.

1. From a sale, open the seller.
2. The page shows the seller's portal as they see it. You cannot send anything from it, and the view is in the audit log.

## The academy and the gate {#academy}
> blurb: Training for every role.

1. Open **Academy setup**. Each person's progress is listed by path.
2. Change the pass mark (50% to 100%) or turn the gate on. With the gate on, staff who have not passed their path can open only the academy and the guide.
3. Edit a lesson or a question here if it is wrong. The section is then marked **Edited here** and keeps your edit.

## If something goes wrong {#problems}
> kind: reference
> blurb: Admin problems and fixes.

| Problem | What to do |
| --- | --- |
| Finance says a payout is stuck | It is above the limit. Open **Payouts** and press **Approve**, or raise the limit in **Settings**. |
| A wrong step on a sale from an earlier day | Open the sale, **Set a wrong step right**. Only an Admin can after the day of the step. To undo an inspection with a prepared payout, you take the payout back too: Finance gets a To do. |
| A seller sees a payout method you do not offer | Switch it off in **Settings**. |
| The sitemap has no sell pages | Expected until sellers from a place are paid and the province's shipping days are confirmed. |
| A check stays red on **Site health** | Fix the cause, then press **Check now**. If it is a bug, press **Report a bug** at the top of the page. |
| Emails stop going out | Look at Scheduled jobs on **Site health** and the email settings. Sale emails never wait for quiet hours. |
| A staff member is locked out | Their access comes from the hub. Restore it there, then ask them to sign in again. |
| Somebody lost their authenticator | The owner opens the hub, **Staff**, and presses Reset authenticator beside the person. They set up a new one at the next sign-in. |
| You are the owner and lost yours | Type a recovery code at the hub's code step. The other ways are in the go-live document, under Lost authenticator. |

## Growth {#growth}
> blurb: The prize game, partners, campaigns and the assistant.

1. Open **Growth**. The prize game draws each prize in the database by its weight; change the bonus, the smallest sale and the weight on each row and press **Save**. Switch the game off in Settings, games.
2. Add a referral partner with their name, link name and commission per paid device. Send them the page link from the list; they see their requests and earnings, never a seller's details. They are paid by a monthly statement that Finance checks and you approve on **Partner statements**, with the **Payout run**. The day it is drafted and the smallest payment are in Settings, partners. A higher commission starts at once. A lower one starts after the days in Settings, partners (7), and the partner gets an email now with both amounts and the day.
3. Write a campaign, choose who gets it and press **Save as a draft**, then **Send**. Only people who may get marketing email receive it, each with a one-click unsubscribe, at the daily pace in Settings.
4. Open the **Holiday greetings** tab. On each holiday everyone who agreed to our emails gets one greeting with a bonus code. Press **Change the gift** to set the percent, the most it adds and the days it works, or to switch greetings on or off. They are on. Press **Edit** beside a holiday to change its words or its day. Nothing is sent until the mailing address is in Settings, site. Greetings use at most half of the day's email limit and stay inside the marketing limit in Settings, email: who is not reached on the day is skipped.
5. Sixty days after a payout we ask the seller once to sell another device. Only people who agreed to our emails get it, and nothing goes until the mailing address is in Settings, site. Change the days in Settings, email, or set 0 to stop it. The come-back switch stops it too.
6. How long before a drop-off, and after an unused label, a seller is reminded is in Settings, sales. How long until Sales are told again about a lead that nobody took is in Settings, leads. 0 stops each one.
7. The assistant's daily allowance is in Settings, chat. At the allowance it pauses and every chat goes to Sales until the next day.


## Guides and comparison pages {#search-pages}
> blurb: The search pages added in release 3.

1. Open **Search**. Under **Guides**, open a guide, change the words and press **Save the guide**. Check the steps on a current phone first: menu names change with software updates.
2. Comparison pages (selling to us against a trade-in or a private sale) are made for every model with a current price. They state our own prices and terms only. Switch the family off in Settings, search, if you ever need to.
3. Site search finds models by name and by what people call them; add a name people use to the model's other names in the price table.

## Usage and its limits {#usage}
> blurb: What each paid service used today, what it costs, and the alerts.

1. Open **Usage**. Each row is one service today: emails, texts, the assistant, address lookups, the database size, the server disk and the server load, with its daily limit and the cost so far.
2. You get an alert and an email when a service reaches its warning share, and once more at the limit. A yellow note at the top of every Admin page says the same thing, in money where it costs money.
3. At the limit, address lookups pause until midnight (forms then fill the city and province from the postal code). When the server load is past its limit, the search pages serve their saved copy until it drops. Everything else only alerts.
4. Change a warning share or a limit on the row and press **Save**. The email limit and the assistant's allowance are set in **Settings**.

## Join two accounts of one seller {#merge}
> blurb: When one person has two accounts.

1. Open a sale and press **See the portal as this seller (read only)**. Under **Join another account into this one**, type the other account's email address and why they are the same person, then press **Join the accounts**.
2. Their sales, ID check, payouts and updates move to this account. Both addresses get an email, and both sign in to this account from now on.
3. Only join when the person asked or you confirmed both addresses with them. It cannot be undone from the portal.

## API and connector {#api}
> blurb: Connect an assistant such as Claude, or give a script a key.

1. Open **API and connector**. The connector address is at the top; anyone on the team adds it to their assistant and approves it on our sign-in page.
2. To give a script or a report sheet a key, type a name, choose what it may do and press **Make the key**. Copy the key at once: it is shown only once.
3. Every connection acts as one person with their role. Changes are previewed first and done only when the person confirms, and payouts and holds are never offered. A message to a seller also asks for a reason why no agent can send it. Every Admin gets an email when something new connects.
4. Each staff member makes their own phone key on **My account**. Every key is in the list on this page. Suspending a person ends all their keys at once.
5. Press **Turn off** on a row to stop it at once. Switch all access off in **Settings**, sign-in and API access.

## Messaging apps, call backs and addresses {#apps-admin}
> blurb: Switches for the parts added in release 3, part 5.

1. Messenger, Instagram and WhatsApp messages arrive in **Inbox** once the app keys are on the server. Switch them off in **Settings**, chat.
2. The call-back box under a quote and its daily limit per connection are in **Settings**, leads.
3. Street suggestions in the address form need the address provider key on the server and stop at the daily cap on **Usage**; the province and town still fill from the postal code.
4. Sign-in emails always go out: other mail stops the set reserve short of the daily email limit (**Settings**, email).

## Social posts and outside reviews {#social}
> blurb: Scheduling posts, and reviews left somewhere other than our form.

1. On **Growth**, write a post, add a link to our site, choose where and when, and press **Schedule the post**. A post for Instagram needs a picture link. **Cancel** stops a scheduled post.
2. Reviews from the business profile arrive every morning, published as written, and are matched to the paid seller when the name and date fit. A 1 or 2 star review alerts Sales at once.
3. For a review left anywhere else, open **Reviews and bonus codes**, fill in **Add a review from elsewhere** exactly as written, with its link, and press **Add the review**.

## Page openings {#openings}
> blurb: The first paragraph of each model page.

1. On **Search**, press **Draft openings for model pages without one**. Within 15 minutes each draft waits under **Page openings**.
2. Read it against the price table, change any word, and press **Approve**; or press **Reject**. Only approved openings show on a page.

## KPIs, commissions and the statement {#kpis}
> blurb: Targets, locking commissions and finalising a month.

1. Open **KPIs** to see each person's scorecard this month. Change a target on its row and press **Save**.
2. On **Commissions**, set the amount per device for each tier, and after a month ends press **Lock the month and send statements**. What is locked is paid with the next payout run.
3. On **Money**, check the draft for last month (you get an email and a To do on the 1st), confirm the repeating costs that wait, add any missing expense, then press **Finalise this month**.
4. Approve the week's payments on **Payout run**: read the rows and the total, then press **Approve**. Another person has to prepare it. The day it is collected, and the switch for it, are in Settings, payout methods and limits.
5. The To do about receipts, and how many months back it looks, are in **Settings**, accounting.

## Stuck help and storage {#stuck-admin}
> blurb: Thresholds for the help panel, and the nightly trim.

1. The help panel's timing (minutes on a page, refused tries) is in **Settings**, staff.
2. Each night old rows nobody reads again are trimmed: the text of emails sent more than 13 months ago (who got what stays), used sign-in codes, assistant previews and old error reports. The run is in the audit log.

## Marketing {#marketing}
> blurb: Events, short videos, marketing photos, ads, directories and feeds.

1. **Events**: fill in the trade-in day and press **Save the event (as a draft)**, then **Publish**. It shows on /events until it ends.
2. **Short videos**: choose a model and a length and press **Make the video**. The script uses today's prices. Once it is rendered, press **Schedule**: it takes the next available slot (Settings, media) and posts with the social posts.
3. **Marketing photos**: choose a model and a scene and press **Make the photo**, or paste a shared Google Drive folder link and press **Import the folder**. Press **see it**, then **Approve** or **Reject**. Approved photos have a public link for posts.
4. **Advertising**: save a campaign, then press **Start**. Each ad links with its own tag, so its leads are counted. The daily job pauses a campaign that costs too much per lead and stops all of them at the daily cap; it drafts a campaign when a model's top price rises. Nothing is spent until the ad account keys are set.
5. **Directories and listings**: sign up on each with the answers shown, then set the state and our listing link and press **Save**. **Add a feed** gives a partner site a price feed link of its own; **Turn off** stops it.

## Approve outreach {#outreach}
> blurb: Read each first message to a shop or a company, and decide.

1. The To do that asks you to approve outreach emails opens **Outreach**, **To approve**. You see each company, its address, where the address was found, and the exact text of all three messages.
2. Press **Leave out** on a company you do not want. Press **Approve these messages** for the rest, or write what to change and press **Send the batch back**.
3. Change the texts in **Wording**. A change counts from the next batch: an approved message goes as you read it.
4. Nothing leaves until you do two things in **Settings**: fill in our mailing address, and turn on outreach. The number per day, the hours and the days between messages are in the same group.

> Watch out: turning the switch off also takes back the emails that wait to leave. Turn it on again and they continue.

## Guides and languages {#guide-upkeep}
> blurb: Guide rewrites, screenshots, French openings and the CRM sync.

1. **Guide rewrites**: choose a section and press **Ask for a rewrite**. Read the draft, then press **Approve** to put it live or **Reject**. The weekly upkeep also picks the two longest sections on Mondays.
2. **Guide screenshots**: after each release every page a guide shows is due again. A failure retries after an hour, six hours and a day, then waits with a To do. Press **Clear the queue and try them all again** once the page is fixed.
3. **French model openings**: the assistant translates each approved English opening. Correct it if needed and press **Approve** to show it on the French page.
4. **Partner CRM**: leads go to the CRM once its key is set on the server; the card shows how many are synced and failing.

## Finance model {#finance-model}
> blurb: The assumptions behind the forecast.

1. Open **Finance model** in the staff menu. Change an assumption and press **Save**; the forecast updates at once. Every change is in the audit log.

## Staff access, texts and evidence {#staff-access}
> blurb: For Admin: suspended staff, paused texts, academy reminders and evidence overrides.

1. Open **Staff access**. A staff account not used for 5 days in a row is suspended (Admins never are); the person sees only the restore page. When they ask, you get an alert: press **Restore access** and they are emailed. The days are in Settings (staff_inactive_days).
2. Academy reminders go by themselves on days 1, 2 and 4 without progress (Settings, academy_nudge_days). The Work chats step shows the WhatsApp invite links set in Settings (whatsapp_team_group_url, whatsapp_sales_group_url); until they are set, staff see that the link is on its way.
3. When the shared line is out of text credits, texts pause and sellers get emails instead; you get one alert a day. Nothing late is ever sent: a text waiting over 2 hours is dropped.
4. A price change needs its evidence before the inspection can finish. Only an Admin can go ahead without it, writing why in the field under **Finish the inspection**; the reason is kept in the audit log.
5. **Money codes** says who set up codes for sending money from the app. When somebody lost that phone, press **Confirm it is you**, then **Clear** beside their name. They set up new codes on **My account**. You cannot clear your own: ask another Admin. Until then, send payouts from the website.

## Self-healing {#self-healing}
> blurb: What the site fixed by itself, and what needs you.

1. Open **Self-healing**. **Needs you** lists each problem no fix cleared, with what was tried.
2. Fix the cause, then write one line on what fixed it and press **Resolve**. Or press **Save as fix** to add the fix to the library, so the site runs it next time.
3. A fix that fails 4 times in a row switches itself off and you get one alert. Switch it on again once the cause is fixed.
4. A website crash becomes one To do per error, however many pages it hits. It closes by itself after a day with no new report.
5. A scheduled job that failed stays in the list until it runs well again.
6. Staff pages that opened slowly in the last day come as one To do with their names. Two settings in **Settings**, Site, say what counts as slow: the seconds, and how many openings a page needs.

> Important: money is never fixed automatically. A failing payout, ledger or statement job always comes to you.

## Market prices {#market-prices}
> blurb: What used iPhones sell for, and the offer and listing price that gives.

**Market prices** shows one row for each iPhone model, storage and condition: the market median, how many samples sit behind it (from eBay, Kijiji, our own buys and Marketplace samples you add), when it was worked out, the offer and listing price it gives, and the price in the price table. The daily job reads eBay (when the key is set) and Kijiji at a slow pace, and never Facebook Marketplace. The offer and listing factors are in **Settings**, pricing.

1. To stop the daily job changing a table price, press **Pin** on its row. **Unpin** lets the market move it again. Setting a price by hand also pins it.
2. To add a price you saw on Marketplace, fill **Add a Marketplace sample** and press **Add the sample**. It counts at the next daily run.

> Note: a row with few samples is marked, and the job leaves its table price alone. Sales has the same page.

## Reply channels {#reply-channels}
> blurb: Each way customers write to us, and who waits too long.

**Reply channels** lists each way customers write to us (now the live chat). For each one it shows its state (answering, waiting too long, off or not connected), when the last message came in, when the last reply went out, who answered this week (code, the assistant or a person) and how many messages waited past the window. A message with no reply in 10 minutes also opens a To do for Admins. Answer the customer, and the row is good again.

## Emails to you {#emails-to-you}
> blurb: One daily email instead of many.

1. Staff emails to an Admin come in one daily email at 07:00, except the kinds set to come at once (at most 3 an hour).
2. Open **Settings**. Under **Emails to you**, choose for each kind: at once, daily email or off, and press **Save**.
3. Security codes, legal notices and payouts always come at once. Everything still shows under **Alerts**.

## What people may switch off, and the digests {#email-choices}
> blurb: Who can stop which email, and when the digests go out.

1. Open **Settings** and find **What people may switch off**. It lists every kind of email, who gets it, and how many people switched it off.
2. Kinds marked as always on are about security, the law, a sale or money. Nobody can switch them off, and the database refuses it.
3. In the group **email**, set the evening digest and its hour, the weekly digest and its hour, and how many lines of one kind a digest shows.
4. Switch a digest off there to stop it for everybody. Each person can stop their own under **Your emails**.

## Agents {#agents}
> blurb: Switch each agent on or off, read what it did, and keep the list of what we tell sellers.

**Agent settings** in the Setup group has five agents, each with a name that only our team uses. Olivia is Customer Service, Felix Sales, Gordon Operations, Victoria Finance and Skye Growth. Gordon also works at the Admin desk. Every agent starts off, and it can be switched on only after it passes the academy of its role.

1. Each card says where that agent stands, what waits for it now and what it did in the last 7 days. Press **Switch on** or **Switch off**: it takes effect at once. Start with one agent and read what it does for a few days. While Olivia is off, Felix answers her sellers too, so nobody waits.
2. In the box for extra instructions, write what this agent must know that is not in its brief, such as a holiday, then press **Save**. Write no passwords or bank details there.
3. **What the agents did** lists each item with its result and every step. **Run again** starts a stopped item once more. **Cancel** stops one that waits.
4. **What the agents changed** lists each change with a link to the record and what it was before. **Undo** puts it back once. Without a button the line says why: a message is already sent, a note stays, or somebody changed the record since.
5. The Admin desk finishes plain tasks: a note, who works a lead, a bug report it read and sorted, a To do about a seller who has an answer now. What only an Admin settles, such as a data finding or a late payout, it looks into and leaves to you.
6. **What we tell customers** is one list of questions and answers for every agent and for the assistant on our website. The agents add what your team answers. Once a week at most a To do asks if the website may say the new lines too: press **Yes**, or **No, take it away**. When two answers differ, you pick one. Add your own line at the bottom. A price never goes on the list: the price table has it.
7. The rules are in the database. An agent previews each change before it makes it, reads our record before it states a fact or an amount, stays with one person in each item, never asks for an ID, never writes first to a person who asked us to stop, and has no tool for payouts, prices, access, settings or deletions.

> Important: an agent is not a person. It does not show in the staff list, it gets no email, and you cannot give it a lead, a sale or a To do.

## Change many prices at once {#many-prices}
> blurb: Move the prices of a model or a whole device type in one step.

1. Open **Price table** and find **Change many prices at once**.
2. Choose one model or every model of a type, then the change: up to 30 percent up or down, rounded to the nearest 5 dollars.
3. Press **Change the prices** and say yes. The new prices show at once, and people who watch a price that goes up get an email. Check a few rows in the list.
4. A price past its review date is left alone and stays "ask us", so an old price never comes back by itself. A cut never raises a price. A paused price stays paused.

> Note: only an Admin can price a line of an offer that has no table price, or go above the allowed difference. Sales then asks you to make that offer.

## Lens {#lens}
> blurb: See where visitors get stuck.

1. Open **Lens** in the Reports group. **Overview** shows the pages where people get stuck. **Recordings** replays single visits; the **Trouble** filter keeps the ones with a problem. **Heat maps** shows where people press.
2. Only visitors who accepted all cookies are recorded.

## Where the lead dashboard gets its numbers {#lead-dashboard}
> blurb: Sales started, phones bought and money paid, by source.

1. Open **Leads**, then **Lead dashboard**. Choose today, 7, 30 or 90 days, or all time.
2. An Admin sees every lead. A salesperson sees their own leads and the open pool, so their totals are smaller than yours.

## Staff pages {#staff-pages}
> blurb: The public pages of Sales, and Pro at no charge.

Open **Staff pages** in the Growth group. It lists every page, its visits and its leads.

1. **Take down** hides a page at once. Write a reason: the person reads it. **Allow it again** lets them publish again.
2. **Include Pro** gives an own domain, no "Powered by" line and no limit on devices. A last day is optional.
3. Suspend a person and their page is hidden at once.

Nobody pays for Pro. Only an Admin can give it.
