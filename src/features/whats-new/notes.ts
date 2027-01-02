import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2027-01-02-five-agents', date: '2027-01-02', summary: 'Five agents with names, and one list of what we tell sellers.',
    items: [
      'Everybody: our agents are Olivia (customer service), Felix (sales), Gordon (operations and the Admin desk), Victoria (finance) and Skye (growth). The names are for us only.',
      'Sales: once Olivia is on, she takes the chats and messages of sellers from the accepted offer on. Felix keeps new people, requests and open offers, and answers shops that want to work with us.',
      'Sales: Skye, once on, writes social drafts again, suggests words for our pages and names sellers nobody asked for a review. A person posts and decides.',
      'Everybody: what you tell a seller, the agents may tell the next one from the day after. Answer in full.',
      'Everybody: when your own assistant wants to write to a seller, it first says why no agent can do it.',
      'Admins: Agent settings has What we tell customers. The website says a new line only after you press Yes.'
    ] },
  { release: 'p2027-01-02-today', date: '2027-01-02', summary: 'Today has a new look.',
    items: [
      'Today starts with what waits for you, buttons for the pages you use most, and one tile for each figure. Press a tile to open its list.',
      'A figure in red waits for a person.',
      'Your to-dos are rows. Press a row to open it, or press Done or Tomorrow beside it.'
    ] },
  { release: 'p2027-01-02-inbox-repairs', date: '2027-01-02', summary: 'The inbox shows who has what, and one answer is enough.',
    items: [
      'Sales: a lead you claimed, a chat you took and a sale you have are yours in Inbox too. Take it and Give back change them everywhere.',
      'Sales: answer somebody one way, and no agent writes them a second answer another way.',
      'Sales: search by name, words or sale code. An email address or a phone number is found when you type all of it.',
      'Intake and Finance: a To do about a message on your sale opens the sale.',
      'Finance: a payout that came back and is sent again is in the books each time, with its bank fee.'
    ] },
  { release: 'p2027-01-02-email-choices', date: '2027-01-02', summary: 'Choose the emails you get, with an evening and a weekly digest.',
    items: [
      'My account has Your emails: untick what you do not want. The foot of every email opens the same choices.',
      'A new digest at 6 pm says what happened today and what is still open. One on Monday at 8 am gives last week in numbers and what is stuck. Each line opens the thing it is about.',
      'Sellers and investors choose theirs too. Emails about security, agreements, a sale or money always come, so a seller cannot have switched those off.',
      'Admins: Settings shows what people may switch off and how many did. The hours of the digests are in the group email.'
    ] },
  { release: 'p2027-01-02-turns', date: '2027-01-02', summary: 'New leads go round Sales in turns, and one message reaches everybody who waits.',
    items: [
      'Sales: a new lead is offered to one person at work first. Your alert says Your turn and until when. Then everybody in Sales can take it, then an Admin hears of it.',
      'Sales: nobody can claim or answer a lead that a colleague has, is on a call with, or has the turn for.',
      'Sales: Inbox has Write to everybody who waits. Read who and what, take people out, then send once. They stay in the inbox until somebody answers.',
      'Admins: the minutes of a turn, who counts as working and the words of the message are in Settings, Leads and timers. 0 minutes switches the turns off.'
    ] },
  { release: 'p2027-01-02-payout-run', date: '2027-01-02', summary: 'One payout run a week, and a monthly statement for each partner.',
    items: [
      'Finance: Payout run is in the Money group. It collects what is due to sellers, partners and staff. Read each row, leave one out with a reason, and send it on.',
      'Admins: approve the whole run once. The person who prepared it cannot. A payment that changes after that drops out, and Finance is told.',
      'Finance: send each payment from the bank, then tick it off with its reference. Pay a seller on Payouts any day: the 24 hours stay the promise.',
      'Finance and Admins: Partner statements has a draft for each partner early in the month. One checks it, an Admin approves it, and the partner gets it by email with a PDF.',
      'Admins: a partner is paid only by an approved statement. The smallest payment and the day are in Settings, partners.',
      'Sales: Commissions shows when a locked month was paid.'
    ] },
  { release: 'p2027-01-02-partner-terms', date: '2027-01-02', summary: 'Partners sign the partner terms on their own page.',
    items: [
      'Admins: read and change the partner terms in Settings. The text waits for the lawyer; once you approve it, every partner gets an email to sign.',
      'Admins: Growth shows who signed, with the signed copy. Reminders go after 3 and 7 days, then you get a To do.',
      'Admins: end a partnership with notice on the partner\'s row. A partner can end it on their page too, and you get an alert.',
      'Finance: Payouts shows what is owed to partners, and what waits because the terms are not signed.'
    ] },
  { release: 'p2027-01-02-staff-tools', date: '2027-01-02', summary: 'The hottest leads on top, and amounts to the cent.',
    items: [
      'Sales and Admins: Leads shows the hottest first, also an old one that is still hot. Closed leads stay newest first.',
      'Sales and Admins: a To do for a waiting chat shows the last three messages, so you read the question and not only "hello?".',
      'Everyone: offers, payouts, tips and emails show the cents when there are any.',
      'Everyone: a To do that an agent hands back opens the lead, the sale or the chat it is about.'
    ] },
  { release: 'p2027-01-02-inbox', date: '2027-01-02', summary: 'One inbox for chats, emails, forms and messages on a sale.',
    items: [
      'Sales: Inbox takes the place of Chats and Unanswered. Who waits comes first, and one conversation has everything a person wrote.',
      'Sales: answer there and it goes back the way they wrote. An email to a seller also stands on their sale.',
      'Sales: Take it, Give back and No answer needed say who has a conversation and when it is done.',
      'Sales: Emails set aside moved from Leads to Inbox. Press This is a customer when one is.',
      'Sales: a sale shows everything with its seller: messages, updates and visits.',
      'Admins: once a day a To do names staff pages that open slowly. A scheduled job that failed stays on Self-healing until it runs well again.'
    ] },
  { release: 'p2027-01-02-shop-calendar', date: '2027-01-02', summary: 'Buyers hear about new shop devices by email, and drop-offs go in a calendar.',
    items: [
      'Sales: buyers can ask in the shop to hear about new devices. One email a day at most, from 11 am, with what was listed since the last one. The Shop page shows how many people wait.',
      'Sales and Intake: on Today, make your own calendar address and see every booked drop-off in your calendar. It shows no names, numbers or amounts.',
      'Sellers get a calendar invite with a booked drop-off. It moves with a new time and goes when the drop-off is cancelled.',
      'Admins: the emails about new devices start once our mailing address is in Settings, site. The hour and the number of devices are in Settings, shop.'
    ] },
  { release: 'p2027-01-02-phone-leads', date: '2027-01-02', summary: 'Leads with only a phone number are followed up too, and an agent sends what you ask it to send.',
    items: [
      'Sales: a lead who left only a phone number and does not answer is tried four times in all. You get a To do for each call, or the site sends a text when it may.',
      'Sales: a follow-up call that waits more than a day goes to the top of your To dos and says Late.',
      'Everyone: a message you ask an agent to send goes out, also to your own lead. It never goes to a person who asked us to stop.',
      'Admins: the number of tries and the words of the text are in Settings, leads.'
    ] },
  { release: 'p2027-01-02-receipts-steps', date: '2027-01-02', summary: 'Receipts on expenses, and a wrong step on a sale set right.',
    items: [
      'Intake, Sales and Admin: the sale page has Set a wrong step right. Undo the last step or correct its time on the same day; later an Admin does it. Nobody is told.',
      'Finance: an expense takes its receipt, a photo or a PDF, on the website and in the app.',
      'Finance: say who paid with their own money, and record the day they were paid back.',
      'Finance: a monthly cost comes back by itself and waits for you to confirm it. One To do on the first working day lists what is missing.'
    ] },
  { release: 'p2027-01-02-loose-ends', date: '2027-01-02', summary: 'Ask for a new signature, and make a second offer after a sale that ended.',
    items: [
      'Sales and Finance: the sale page has Ask for a new signature under Bill of sale. Say what is wrong: the seller signs again and the payout waits for it.',
      'A seller corrects their own name in their account. You get an alert while a sale is open, and the ID is checked again with the new name.',
      'Sales: a request whose sale was cancelled, ran out or went back takes a new offer. The lead shows every offer, newest first.',
      'Finance: the Payouts page in the app has the Late tab.'
    ] },
  { release: 'p2027-01-02-calls', date: '2027-01-02', summary: 'Leads can book a call with you at a time you set.',
    items: [
      'Sales: open Calls and add your weekly hours and days off. Leads can book only once hours are set.',
      'Sales: on a lead, send the link to pick a time, or book the call for them while you talk. They can move or cancel it with the same link.',
      'Sales: a booked call stands on Today, and you get an alert when it is booked, moved or cancelled. Save how it went on the lead.',
      'Admins: set the hours of anybody in Sales under Calls. The length, the notice and the days ahead are in Settings, calls.'
    ] },
  { release: 'p2027-01-02-invoices', date: '2027-01-02', summary: 'Write, send and collect invoices.',
    items: [
      'Finance: Invoices is in the Money group. Write one to any person or company, email it, and record each payment.',
      'Finance: a sent invoice changes as a new version. A payment is undone with a reason, and a void invoice keeps its number.',
      'Finance: reminders go out by themselves. You get a To do when they brought nothing.',
      'Sales: you see the invoices of your own leads, on the lead and under Invoices.',
      'Admins: add our GST/HST number and how to pay in Settings, Invoices. Without the number, an invoice with HST is not sent.'
    ] },
  { release: 'p2027-01-02-outreach', date: '2027-01-02', summary: 'Outreach: write first to shops and to companies with many devices.',
    items: [
      'Sales: Outreach keeps your list of shops and companies. Add one by hand or paste a list, then ask an Admin to approve.',
      'Sales: use only an address that the company published on its own website. Keep the page and the day.',
      'Sales: an answer or a filled form makes a lead and stops the messages.',
      'Admins: you read every message before it goes. Outreach is off until you turn it on in Settings and fill in our mailing address.'
    ] },
  { release: 'p2027-01-01-gaps', date: '2027-01-01', summary: 'Only the seller accepts an offer, and you see who drops off today.',
    items: [
      'Sales: Accepted by phone is gone. Press Send the offer link again, and the seller accepts and signs from the email.',
      'Intake: Today lists the drop-offs of today and tomorrow with their times.',
      'Sales: a signed-in seller shows with their name in Chats.',
      'Sales: a seller who emails about an open sale hears at once that it arrived. Your answer is still needed.',
      'Admins: a lower partner commission starts after 7 days, and the partner is told now. Change the days in Settings, partners.',
      'Admins: an email that waited until its moment was over is not sent. It stands in the list of emails that did not arrive.'
    ] },
  { release: 'p2027-01-01-emails-leads', date: '2027-01-01', summary: 'Answer a request by email, see what did not arrive, and sellers get reminders.',
    items: [
      'Sales: a lead has Answer by email. Ask for what is missing, or say that we cannot buy it: the seller gets the email and the lead closes.',
      'Sales: a new lead that nobody takes alerts you again after an hour, then less and less often, from 8 am to 9 pm.',
      'Sales: an email that came back opens a To do to call the person. Every one is in the Not delivered tab of Leads. The list of leads shows its source.',
      'Sellers get a reminder a day before a drop-off, and when a prepaid label is not used. They can cancel on their sale page while they still have the device.',
      'Sales, Intake and Finance: an accepted sale that is cancelled sends you an alert.',
      'Everyone: a message to a seller is refused when it holds an address or a number that is not ours or theirs.',
      'Admins: the times are in Settings. Sixty days after a payout we ask once to sell again, only people who agreed to our emails, and only once our mailing address is in Settings.'
    ] },
  { release: 'p2027-01-01-kinds', date: '2027-01-01', summary: 'Buyers pick a kind of device and we pick the cheapest one.',
    items: [
      'Sales: a request that says "or any iPhone at that price" may get another iPhone at the same price or less.',
      'Sales: one To do names the kinds with nothing for sale. It closes by itself.',
      'Intake: when you add a device by hand, write its full name in Model (Galaxy S22). The kind comes from it.'
    ] },
  { release: 'p2026-12-27-greetings-on', date: '2026-12-27', summary: 'Holiday greetings are on, with a bonus code.',
    items: [
      'Everyone who agreed to our emails gets one greeting on the day of each holiday. The bonus code works once for each person.',
      'Admins: stop or change them in the Holiday greetings tab of the Growth page.',
      'Nothing goes out while our mailing address in Settings is empty.'
    ] },
  { release: 'p2026-12-26-ended', date: '2026-12-26', summary: 'A cancelled sale leaves nothing open, and a phone request can get its email address.',
    items: [
      'Sales: a sale from a phone call has Save contact details. Add the email address there, then send the offer.',
      'Everyone: when a sale is cancelled, its To dos close, its lead is marked lost and the seller reads your reason, also when the offer was not sent yet.',
      'Sales: the sale page says why a text or an email cannot go, instead of a button that is refused.',
      'Intake: data checks are for reading. Sales and Finance answer them with the seller.',
      'Admins: an email that is stuck is one alert on Site health, not one for each try.'
    ] },
  { release: 'p2026-12-26-answered', date: '2026-12-26', summary: 'Fewer false leads, no chat forgotten, and no text to a seller at night.',
    items: [
      'Sales: receipts, newsletters and sales pitches no longer become leads. Find them on Leads under Emails set aside; one press makes one a lead.',
      'Sales: a chat that waits for a person alerts you again every hour in the day, and the visitor is told that we still have the question.',
      'Everyone: no text or phone alert goes to a seller between 10 pm and 8 am. It goes in the morning.',
      'Sales: Only a person writes to this seller, on the sale page, stops the automatic messages to that person.',
      'Admins: Site health says what each scheduled job did, and which ones did nothing.',
      'Sellers who sign in find their name, address and way to be paid filled in on their next offer.'
    ] },
  { release: 'p2026-12-26-offers-app', date: '2026-12-26', summary: 'Make an offer from the app on every request, and type what you found once.',
    items: [
      'Sales: Make the offer in the app now works on a request that came with a price or a list of devices.',
      'Intake: the reason of a lower final offer starts with what you wrote about the device. Change it before you press Finish the inspection.',
      'In the app, a form shows what you just saved. This needs the next version from the store.'
    ] },
  { release: 'p2026-12-26-find-choice', date: '2026-12-26', summary: 'Type to find a choice in every long drop-down list.',
    items: [
      'Open a list with more than a few choices and type part of the name. It works on the website and in the app, on a phone and on a computer.'
    ] },
  { release: 'p2026-12-26-follow-up', date: '2026-12-26', summary: 'Say how a call went in one tap, and sellers get chat answers by email.',
    items: [
      'Sales: after a call, press what came of it. The lead moves on, and a To do opens when it is time to call again.',
      'Sales: the lead says why now, for example that they looked at the price three times today.',
      'Sales: a form a visitor started and did not send is now a lead, Unfinished form. Reach out once and offer to finish it with them. It starts when an Admin approves the new privacy policy.',
      'Everyone: a seller who left the chat gets your answer by email, with a link back to the chat.',
      'Admins: Agent settings lists what each agent changed, with Undo.'
    ] },
  { release: 'p2026-12-26-lists', date: '2026-12-26', summary: 'Find, filter and sort every list, and see what is late on Today.',
    items: [
      'A list with 8 rows or more has a box to find a row, filters such as Status, and the order. The site remembers your order on every device.',
      'A long list opens with 50 rows. Press Show more for the rest.',
      'Sales and Intake: Late to arrive on Today counts labels sent more than 10 days ago and drop-offs whose day is over. Press it for the list.',
      'Finance: Payouts late on Today counts the sellers who wait longer than we promised.',
      'What\'s new no longer opens over an offer, a payout or an ID check. The Guide me card is one line when you leave its page.'
    ] },
  { release: 'p2026-12-26-app-voice', date: '2026-12-26', summary: 'Say it instead of typing it, and sellers see their sales with no signal in the app.',
    items: [
      'In the app, press Speak instead of typing under a long box and read the words before you save. This needs the next version from the store.',
      'A seller opens their sales again with no signal. A line says when they were loaded. Signing, prices, documents and payout details wait for a signal.'
    ] },
  { release: 'p2026-12-26-sign-docs', date: '2026-12-26', summary: 'Send any PDF to be signed, and get it back with its certificate.',
    items: [
      'Everyone: open Documents to sign, add a PDF and up to 10 people. Type a name to find a seller, a business or a partner. The page finds the places to fill in and to sign.',
      'Each person gets an email with a private link and signs on a phone or a computer. Send a reminder from its page, once a day at most. When all have signed, everyone gets the signed PDF with its certificate.',
      'Write what your desk does next: it becomes a To do once the last person has signed.',
      'A bill of sale is still signed on the page of the sale.'
    ] },
  { release: 'p2026-12-25-greetings', date: '2026-12-25', summary: 'A greeting on every holiday, with a bonus code.',
    items: [
      'Ready, and switched off for now: on each holiday everyone who agreed to our emails gets one greeting with a bonus code for their next sale.',
      'The code adds a percent of the devices\' price to one offer, once for each person, and never with another code. If the inspection lowers the price, the bonus goes down with it.',
      'Sales: see the holidays under Reviews and bonus codes. Admins: change them under Growth, Holiday greetings.'
    ] },
  { release: 'p2026-12-25-bar', date: '2026-12-25', summary: 'A clearer top of the app, a faster live map, pictures with a bug report.',
    items: [
      'App: each page shows its name and its buttons at the top. Search a list in the field at the top, and find the rest in the menu at the right.',
      'Live map: a new visitor shows within about 5 seconds, on the website and in the app.',
      'Report a bug: add up to six pictures at once and press Send report. They go by themselves. Now in the app too.'
    ] },
  { release: 'p2026-12-25-ready', date: '2026-12-25', summary: 'Good to go, or Not yet, on every sale.',
    items: [
      'Intake and the sale page say Good to go or Not yet, and what is missing.',
      'Finance: when an ID picture is not good, pick what is wrong. The seller reads the exact fix and the check carries on by itself once the new picture is in.',
      'A missing device test or photo is chased: first the person who did the intake, then the Admins.'
    ] },
  { release: 'p2026-12-25-id-photos', date: '2026-12-25', summary: 'An ID photo nobody can read is asked for again at once.',
    items: [
      'The site looks at each ID photo as it arrives. One that is too dark, blurred or small is asked for again at once, and the seller reads why.',
      'It asks once a day for each side. The next photo comes to you as it is, so nobody is stuck.',
      'Nothing is approved or refused by the site: a person still decides on ID checks.'
    ] },
  { release: 'p2026-12-25-todos', date: '2026-12-25', summary: 'One To do for each person, and To dos that close by themselves.',
    items: [
      'Two reasons to contact the same person now make one To do. The other reason shows after "Also:". Do them all in one contact.',
      'Work an agent handed back closes by itself once somebody answered the person.',
      'A To do goes to the role that can do it. An Admin only gets what no other role may do.',
      'Admins: a bug report opens again if the fault comes back after the fix.'
    ] },
  { release: 'p2026-12-25-photos', date: '2026-12-25', summary: 'Add many photos at once and carry on.',
    items: [
      'Intake: pick as many inspection or device test photos as you like from the camera roll. They send by themselves while you go on, on the website and in the app.',
      'Finish the inspection with photos still on their way: it saves by itself when they arrive.',
      'Shop photos and the label file go the same way. A line at the foot of the page says what is still sending.'
    ] },
  { release: 'p2026-12-25-seen', date: '2026-12-25', summary: 'Alerts go away once opened.',
    items: [
      'Open an alert, or the page it is about, and it counts as read on your phone and your computer.',
      'When a colleague opens a chat, its alerts go away for everybody. They come back when the visitor writes again.'
    ] },
  { release: 'p2026-12-25-widget-choice', date: '2026-12-25', summary: 'Choose what your widget shows.',
    items: [
      'On an iPhone, press and hold the widget, tap Edit Widget, then Show, and pick one list, such as Leads and chats, Devices to handle or Drop-offs.',
      'A mark in the corner says how many leads, chats or returns are late.'
    ] },
  { release: 'p2026-12-25-page', date: '2026-12-25', summary: 'Sales: a public page of your own.',
    items: [
      'Open My page in the Customers group. Add your name, a photo and the devices you buy, then publish and share the address.',
      'People who write to you there, or ask for a quote after a visit, become your leads.',
      'Admin: Staff pages in the Growth group shows every page. Take one down with a reason, or include Pro.'
    ] },
  { release: 'p2026-12-25-account', date: '2026-12-25', summary: 'Make your own sign-in for the phone app.',
    items: [
      'My account (in the Help group) makes a key for your phone. Paste it in the app under More, Staff sign-in.',
      'Lost a phone? Turn its key off on the same page. The app and its alerts stop at once.',
      'Finance and Admin set up their money codes there, to send money from the app.'
    ] },
  { release: 'p2026-12-25-glance', date: '2026-12-25', summary: 'A widget for your work, and alerts that open the right page.',
    items: [
      'Add the BuyBack Program widget to your Home Screen or Lock Screen. It shows the next drop-offs and what waits for your role.',
      'Tap an alert on your phone and the app opens the sale, lead or page it is about.',
      'Press and hold the app icon to go straight to your main pages.',
      'On drop-off day a seller sees the appointment and then the device check on the Lock Screen. It never shows a name or an amount.'
    ] },
  { release: 'p2026-12-25-menu', date: '2026-12-25', summary: 'The menu is in groups, and Find anything opens a record.',
    items: [
      'Today and To do are at the top. The rest is in groups; press a group to open it.',
      'Type a sale code, a name, an IMEI or a page in Find anything at the top of the menu.',
      'Each To do names the person and the device. Press its title to open the record.'
    ] },
  { release: 'p2026-12-25-devices', date: '2026-12-25', summary: 'One request can hold several devices.',
    items: [
      'The Devices card on a lead lists every device. Set a price for each line, or leave a line out, then make one offer.',
      'A line with no table price needs an Admin.',
      'A bulk deal opens with the seller\'s list filled in.'
    ] },
  { release: 'p2026-12-25-prices', date: '2026-12-25', summary: 'New ways to keep the price table full.',
    items: [
      'Models with no price lists every model that still shows "ask us". Type a price for each size and condition and save.',
      'Admin: Change many prices at once moves a model or a whole type. A price that is too old stays "ask us", and a cut never raises a price.',
      'Watching shows how many people wait for a higher price. They press a button in our email to start the alert.'
    ] },
  { release: 'p2026-12-25-erase', date: '2026-12-25', summary: 'Say how each device was erased.',
    items: [
      'Choose how a device was erased when you grade it. The device test fills it in when the erased check passes.',
      'After the payout the seller gets a data-wipe certificate once every device has an answer.',
      'Destroyed is refused while the device is in the shop. Take it off the shop first.'
    ] },
  { release: 'p2026-12-25-app', date: '2026-12-25', summary: 'The phone app does more of your work.',
    items: [
      'Intake: open the sale, tap Test this device, then Start the checklist. The app asks for each photo and shows what is left.',
      'Sales: answer live chats and open the files of a sale.',
      'Sellers can test their phone and chat with us in the app.',
      'On an iPad, an open iPhone Duo or a phone on its side, the list and the page show side by side.'
    ] },
  { release: 'p2026-12-24-data-checks', date: '2026-12-24', summary: 'Data checks finds missing details before a payout stops.',
    items: [
      'Open Data checks in the Reports group. Must fix stops the payout; Check is a warning.',
      'Sales, Finance and Admin can email the seller what to fix, be reminded later, or say it is correct and why.'
    ] },
  { release: 'p2026-12-24-lead-dashboard', date: '2026-12-24', summary: 'Lead dashboard, and one alert card for each person.',
    items: [
      'On Leads, Lead dashboard shows how sellers reached us, sales started, phones bought and what we paid.',
      'Alerts about the same person sit on one card, with the reasons they look ready to sell.'
    ] },
  { release: 'p2026-12-24-dictation', date: '2026-12-24', summary: 'Speak a note instead of typing it.',
    items: ['Press Speak instead of typing under a long text box. Read the words before you save. The recording is not kept.'] },
  { release: 'p2026-12-24-lens', date: '2026-12-24', summary: 'Lens shows where visitors get stuck.',
    items: ['Sales finds it at the foot of Live visitors, Admin in the Reports group. It holds only visitors who accepted all cookies.'] },
  { release: 'p2026-12-24-cookie-jar', date: '2026-12-24', summary: 'A new prize game: guess the cookies in the jar.',
    items: ['A seller may say they won a bonus in it. The bonus works like any other game bonus.'] },
  { release: 'p2026-12-24-live-map', date: '2026-12-24', summary: 'The Live map is a real street map.',
    items: [
      'Live map (Sales and Admin) shows visitors now and in the last 7 days, with leads and sales, on a street map. Press a dot for the place, the page and the lead.',
      'The list under it still shows what each visitor looked at, and takes the lead in one tap.',
      'Visitors now counts a person until two minutes after they close the site. Your own visits to the site are not counted.'
    ] },
  { release: 'p2026-12-25-locked', date: '2026-12-25', summary: 'A carrier-locked phone has one price everywhere.',
    items: [
      'An offer for a carrier-locked phone with no valid quote now takes the locked price, the same as on our site. A quote that still holds is paid as shown.',
      'The agents follow stricter rules. The Sales agent sends an offer only when our quote or price table gives that exact amount.'
    ] },
  { release: 'p2026-12-24-agents', date: '2026-12-24', summary: 'Each staff role has its own assistant, once an Admin switches it on.',
    items: [
      'Agents (in the Help group) says if the agent of your role is on. Ask it for help there and read what it did.',
      'An agent answers from our records and never sends a payout. It opens a To do when a person must act.',
      'When you answer a seller on a sale, its To do closes by itself.'
    ] },
  { release: 'p2026-12-19-ports', date: '2026-12-19', summary: 'The chat answers a payment or legal question at once.',
    items: [
      'A chat question about a payment or a legal matter gets a fixed answer at once, and a person still takes over.',
      'A form that takes an email warns when it is an Apple Hide My Email address, which may not get our messages.'
    ] },
  { release: 'p2026-12-19-market', date: '2026-12-19', summary: 'Market prices shows what used iPhones sell for.',
    items: [
      'Market prices (Devices group) shows the market median, the offer and listing price and the price in the table for each iPhone.',
      'Pin a table price to stop the daily job changing it, or unpin it to follow the market.',
      'Add a price you saw on Marketplace with Add a Marketplace sample. The daily job also reads Kijiji.',
      'The same page is in the phone app.'
    ] },
  { release: 'p2026-12-05', date: '2026-12-05', summary: 'The staff portal has new desks and a faster way around.',
    items: [
      'Press / or Ctrl+K to search any page, from the site or the portal.',
      'Unanswered shows every lead and chat still waiting for a reply, oldest first, late ones marked.',
      'Reviews: ratings after a payout, with an alert for a low one.',
      'The chat answers from our price table and our FAQ. A person answers the rest.',
      'Report a bug is at the top of every page; your reports are under My bug reports.'
    ] }
];
