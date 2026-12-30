// Mobile screenshot via CDP device-metrics emulation. Opens a throwaway tab,
// emulates a real phone viewport, navigates, full-page captures, closes the tab.
// Run: node --experimental-websocket /tmp/mshot.mjs <url> <out.png> [w] [h] [settleMs]
import fs from 'fs';

const PORT = process.env.WEBVIEW_PORT || 9222;
const url = process.argv[2];
const out = process.argv[3];
const W = +(process.argv[4] || 390);
const H = +(process.argv[5] || 844);
const settle = +(process.argv[6] || 2400);

async function httpJSON(path, method = 'GET') {
  const r = await fetch(`http://localhost:${PORT}${path}`, { method });
  return r.json();
}

let tab;
try { tab = await httpJSON(`/json/new?${encodeURIComponent('about:blank')}`, 'PUT'); }
catch { tab = await httpJSON(`/json/new?${encodeURIComponent('about:blank')}`, 'GET'); }
if (!tab?.webSocketDebuggerUrl) { console.error('no tab', JSON.stringify(tab)); process.exit(1); }

const ws = new WebSocket(tab.webSocketDebuggerUrl);
let id = 0, status; const cbs = new Map();
const failed = (why) => { console.error(`failed: ${url}\n${why}`); process.exit(1); };
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.method === 'Inspector.targetCrashed') failed('the page crashed');
  if (m.method === 'Network.responseReceived' && m.params.type === 'Document') status = m.params.response.status;
  if (m.id && cbs.has(m.id)) { cbs.get(m.id)(m.result); cbs.delete(m.id); }
});
const send = (method, params = {}) => new Promise((res) => { const i = ++id; cbs.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
await new Promise((r) => ws.addEventListener('open', r));

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
const vp = process.argv[7] === 'vp';
const scrollY = +(process.argv[8] || 0);
if (/\/games\/[^/]+\/dev\.html$/.test(new URL(url).pathname)) {
  // a core game's dev page, waited on as webview.mjs waits on it: until it says it has loaded or failed
  ws.addEventListener('close', () => failed('its tab or Chrome went away'));
  await send('Inspector.enable');
  await send('Network.enable');
  const { errorText } = await send('Page.navigate', { url });
  if (errorText) failed(status ? `it was answered with ${status}` : `nothing served it: ${errorText}`);
  const ask = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true }))?.result?.value;
  if (status >= 400) failed(`it was answered with ${status}:\n${await ask('document.body.innerText')}`);
  for (;;) {
    if (await ask('document.readyState === "complete" && !window.__loading')) { await new Promise((r) => setTimeout(r, settle)); break; }
    const now = await ask('window.__loading && { state: __loading.state, error: __loading.error }');
    if (now?.state === 'failed') failed(now.error);
    if (now?.state === 'loaded') break;
    await new Promise((r) => setTimeout(r, 250));
  }
} else {
  await send('Page.navigate', { url });
  await new Promise((r) => setTimeout(r, settle));
}
if (scrollY) { await send('Runtime.evaluate', { expression: `window.scrollTo(0, ${scrollY})` }); await new Promise((r) => setTimeout(r, 250)); }
const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: !vp });
fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
await fetch(`http://localhost:${PORT}/json/close/${tab.id}`).catch(() => {});
console.log('wrote', out, `${W}x${H}`);
process.exit(0);
