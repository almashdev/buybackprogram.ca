// The app's entry in the check of its widgets (sim-site.mjs writes it into package.json, in the runner's copy only): the made-up
// seller and staff member are signed in before the app starts. Which of the two has the day is the saved site's to say.
import * as SecureStore from 'expo-secure-store';
const keep = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
SecureStore.setItem('buyback.seller', `bbs_${'a'.repeat(43)}`, keep);
SecureStore.setItem('buyback.key', `bbk_${'a'.repeat(64)}`, keep);
require('../../index');
