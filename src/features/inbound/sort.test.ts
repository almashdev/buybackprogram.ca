import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { HEADERS, WHY, sortMail, type Aside } from './sort.ts';

const at = (from: string, subject: string, text = '', headers?: Record<string, string>) => sortMail({ from, subject, text, headers });

test('mail nobody selling a device writes is set aside with its reason', () => {
  const rows: Array<[Aside, string, string, string, Record<string, string>?]> = [
    ['automatic', 'info@shop.example', 'Weekend deals', 'All cases half price', { 'list-unsubscribe': '<https://shop.example/u>' }],
    ['automatic', 'ana@people.example', 'Out of office', 'I am back on Monday', { 'auto-submitted': 'auto-replied' }],
    ['automatic', 'no-reply@service.example', 'New sign-in to your account', 'If this was you, do nothing.'],
    ['automatic', 'billing-noreply@service.example', 'Your plan changed', ''],
    ['automatic', 'MAILER-DAEMON@mail.example', 'Undelivered mail', ''],
    ['code', 'account@service.example', '482913 is your verification code', 'Do not share this code. 482913'],
    ['code', 'no-reply@service.example', 'Sign in', 'Enter this security code: 482 913'],
    ['code', 'team@service.example', 'Sign in', 'Your login code is: 482913'],
    ['receipt', 'receipts@service.example', 'Your receipt from Example Hosting #1001', 'Amount paid $20.00'],
    ['receipt', 'no-reply@service.example', 'Invoice for December', 'Attached'],
    ['bank', 'notify@payments.interac.ca', 'Interac e-Transfer: a deposit was made', ''],
    ['job', 'sam@people.example', 'Job application: technician', 'My resume is attached.'],
    ['pitch', 'kim@agency.example', 'Quick question', 'We offer SEO services that help you rank higher on Google. Book a quick demo.'],
    ['pitch', 'kim@agency.example', 'Guest post on your blog', 'I write articles about technology.']
  ];
  for (const [why, from, subject, text, h] of rows) assert.equal(at(from, subject, text, h), why, `${from}: ${subject}`);
});

test('a seller, or anything unclear, stays a lead', () => {
  const rows: Array<[string, string, string, Record<string, string>?]> = [
    ['ana@people.example', 'iPhone 13', 'How much do you pay for an iPhone 13 with a cracked screen?'],
    ['ana@people.example', 'Question', 'Are you open on Sunday?'],
    ['ana@people.example', '', 'hi'],
    ['it@company.example', 'Partnership', 'We have 40 used laptops to sell and want to grow your business relationship with ours.'],
    ['ana@people.example', 'Re: Your receipt from BuyBack Program', 'Thanks, when is it paid?'],
    ['ana@people.example', 'Invoice for my old phone', 'I still have the invoice for my old iPhone, do you need it?'],
    ['ana@people.example', 'Buzzer', 'The buzzer code is 1234 for the pickup of my MacBook'],
    ['replymaker@people.example', 'Hello', 'Do you take Android?'],
    ['ana@people.example', 'The Samsung', 'The security passcode is 482913, I forgot to turn it off'],
    ['ana@people.example', 'Account', 'I never get the login code. Call 416-555-0134'],
    ['ana@people.example', 'Question', 'What is your postal code? We are at 1250 King Street'],
    ['it@company.example', 'Question', 'Can you book a quick call with our team? We have 60 ThinkPads'],
    ['it@company.example', 'Old laptops', 'We have 30 to sell', { 'list-id': '<it.company.example>', precedence: 'list' }],
    ['ana@people.example', 'e-Transfer', 'I did not get my e-Transfer. Was it sent?']
  ];
  for (const [from, subject, text, h] of rows) assert.equal(at(from, subject, text, h), null, `${subject}: ${text}`);
});

test('the email worker passes every header the sorting reads, and each reason has its words', () => {
  const worker = readFileSync(new URL('../../../infra/cloudflare/email-forwarder/worker.js', import.meta.url), 'utf8').toLowerCase();
  for (const h of HEADERS) assert.ok(worker.includes(`'${h}'`), h);
  for (const w of ['automatic', 'code', 'receipt', 'bank', 'job', 'pitch', 'spam']) assert.ok(WHY[w]);
});
