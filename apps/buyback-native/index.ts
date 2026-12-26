import { registerRootComponent } from 'expo';
import Constants from 'expo-constants';
import { startErrorReports } from '@almash/kit/native-app/problem';
import { getMessaging, setBackgroundMessageHandler } from '@react-native-firebase/messaging';
import { startVoice } from '@almash/kit/native-app/Speak';
import App from './App';
import { apiBase, apiBuild, voiceToken } from './src/session';
import { glance } from './src/glance';

// before anything draws: an error never closes the app and is sent to the site's error list
startErrorReports({ url: 'https://buybackprogram.ca/api/client-error', version: Constants.expoConfig?.version ?? 'dev' });

// "Speak instead of typing" for a seller or staff member who is signed in (REQ-112)
startVoice({ base: apiBase, name: 'BuyBack', getToken: voiceToken, headers: () => ({ 'x-buyback-build': String(apiBuild) }) });

// an alert that arrives while the app is closed also renews the widget and the card (REQ-120)
setBackgroundMessageHandler(getMessaging(), () => glance.run(true));

registerRootComponent(App);
