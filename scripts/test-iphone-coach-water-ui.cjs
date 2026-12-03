// Read-only screen and control checks; no water entries or coach requests are submitted.
const WebSocket = require('ws');
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
(async () => {
  const pages = await (await fetch('http://127.0.0.1:8081/json/list')).json();
  const device = pages.find((page) => page.appId === 'host.exp.Exponent' && /iphone/i.test(page.deviceName || ''));
  if (!device) throw new Error('iPhone Expo Go is not connected.');
  const socket = new WebSocket(device.webSocketDebuggerUrl.replace('localhost', '127.0.0.1'), { origin: 'http://127.0.0.1:8081' });
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
  let id = 0;
  let runtimeErrors = 0;
  socket.on('message', (raw) => { const message = JSON.parse(String(raw)); if (message.method === 'Runtime.exceptionThrown' || (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error')) runtimeErrors += 1; });
  const evaluate = (expression) => new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => reject(new Error('Inspector timed out.')), 15000);
    const handler = (raw) => { const msg = JSON.parse(String(raw)); if (msg.id !== requestId) return; socket.off('message', handler); clearTimeout(timer); if (msg.error || msg.result?.exceptionDetails) reject(new Error('UI evaluation failed.')); else resolve(msg.result?.result?.value); };
    socket.on('message', handler);
    socket.send(JSON.stringify({ id: requestId, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
  });
  const helpers = `
    const hook=globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__, fibers=[];
    for(const renderer of hook.renderers.keys())for(const root of hook.getFiberRoots(renderer)){const q=[root.current];while(q.length){const f=q.shift();fibers.push(f);if(f.child)q.push(f.child);if(f.sibling)q.push(f.sibling)}}
    const module=Array.from(__r.getModules()).find(([,m])=>m.verboseName==='node_modules/expo-router/build/exports.js');const router=__r(module[0]).router;
  `;
  try {
    socket.send(JSON.stringify({ id: ++id, method: 'Runtime.enable', params: {} }));
    await evaluate(`(()=>{${helpers} router.replace('/(tabs)/diet');return true})()`);
    await pause(2200);
    const water = await evaluate(`(()=>{${helpers} const labels=['Daily water goal','Log 250 milliliters of water','Log 500 milliliters of water','Log a custom amount of water','Undo last water entry'];return labels.every(label=>fibers.some(f=>f.memoizedProps?.accessibilityLabel===label))})()`);
    const coachDietPortal = !water && await evaluate(`(()=>{${helpers} return fibers.some(f=>f.memoizedProps?.children==='Athletes') && fibers.some(f=>f.memoizedProps?.children==='COACH ROSTER')})()`);
    if (!water && !coachDietPortal) throw new Error('Neither the hydration tracker nor the coach roster was observed on the Diet tab.');
    await evaluate(`(()=>{${helpers} router.replace('/(tabs)/coach');return true})()`);
    await pause(2200);
    const coach = await evaluate(`(()=>{${helpers} const tabs=fibers.filter(f=>f.memoizedProps?.accessibilityRole==='tab');return tabs.length>=3 && fibers.some(f=>f.memoizedProps?.accessibilityLabel==='Search coaches or specialties') || fibers.some(f=>f.memoizedProps?.children==='Consultations')})()`);
    if (!coach) throw new Error('Coach navigation or search was not observed.');
    if (!coachDietPortal) {
      const typed = await evaluate(`(()=>{${helpers} const input=fibers.find(f=>f.memoizedProps?.accessibilityLabel==='Search coaches or specialties' && typeof f.memoizedProps?.onChangeText==='function');if(!input)return false;input.memoizedProps.onChangeText('no-match-test-726');return true})()`);
      if (!typed) throw new Error('Coach search input was not available.');
      await pause(500);
      const empty = await evaluate(`(()=>{${helpers} return fibers.some(f=>typeof f.memoizedProps?.children==='string' && f.memoizedProps.children.includes('No coaches found.'))})()`);
      await evaluate(`(()=>{${helpers} const input=fibers.find(f=>f.memoizedProps?.accessibilityLabel==='Search coaches or specialties' && typeof f.memoizedProps?.onChangeText==='function');if(input)input.memoizedProps.onChangeText('');return true})()`);
      if (!empty) throw new Error('Coach search empty state was not observed.');
    }
    if (runtimeErrors) throw new Error(`Observed ${runtimeErrors} runtime errors during screen checks.`);
    process.stdout.write(coachDietPortal
      ? 'Coach roster and consultation screens mounted on iPhone; hydration is correctly hidden on the coach-only Diet tab. No data was changed.\n'
      : 'Coach directory and hydration controls mounted on iPhone. No data was changed.\n');
  } finally { socket.close(); }
})().catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
