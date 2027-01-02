#!/usr/bin/env node
// Stops a run that should submit to the App Store while eas.json still holds the placeholder for the app's number.
// The workflow apps-native calls it before the build, so a run that cannot end costs no build.
//   node scripts/check-submit.mjs ios|android|all
import { readFileSync } from 'node:fs';

const platform = process.argv[2] ?? 'all';
const id = JSON.parse(readFileSync(new URL('../eas.json', import.meta.url), 'utf8')).submit?.production?.ios?.ascAppId ?? '';
if (platform !== 'android' && !/^[0-9]{6,15}$/.test(id)) {
  console.error(`eas.json: ascAppId is "${id}", not the app's number. Make the app record in App Store Connect, then put its Apple ID (App Information, a number) in apps/buyback-native/eas.json (docs/apps/native-publish.md, step 2). To send only the Android app, choose platform android.`);
  process.exit(1);
}
console.log('The store numbers are in place.');
