import { createRoot } from 'react-dom/client';
import { startVoice } from '@almash/kit/native-app/Speak';
import App from '../../App';

// as index.ts does, so the voice buttons are drawn too
startVoice({ base: `${location.origin}/api/m/v1`, name: 'BuyBack', getToken: async () => localStorage.getItem('ss:buyback.seller') });
createRoot(document.getElementById('root')).render(<App />);
// what the phone keeps free holds the clock, so a picture reads like a phone's
const i = window.__insets, bar = document.createElement('div'), ink = '#111';
const battery = `<span style="display:inline-block;width:22px;height:11px;border:1px solid ${ink};border-radius:3px;padding:1px;box-sizing:border-box"><span style="display:block;height:100%;width:100%;background:${ink};border-radius:1px"></span></span>`;
bar.style.cssText = `position:fixed;z-index:9;pointer-events:none;color:${ink};font:600 14px Inter,Arial,sans-serif;`;
if (i.top) { bar.style.cssText += `left:0;right:0;top:0;height:${i.top}px;display:flex;align-items:center;justify-content:space-between;padding:0 24px;box-sizing:border-box`; bar.innerHTML = `<span>9:41</span>${battery}`; }
else if (i.right) { bar.style.cssText += `right:0;top:22px;width:${i.right}px;display:flex;flex-direction:column;align-items:center;gap:8px`; bar.innerHTML = `<span>9:41</span>${battery}`; }
document.body.appendChild(bar);
