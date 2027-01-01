// Lets the browser paint and take input during a long build. Cheap enough to call in a loop:
// it only pauses when the page has been busy for a while.
const SLICE = 24;
let resumed = performance.now();
const channel = new MessageChannel(), waiting = [];
channel.port1.onmessage = () => { resumed = performance.now(); waiting.shift()?.(); };
export const breathe = () => performance.now() - resumed < SLICE ? undefined : new Promise(resolve => { waiting.push(resolve); channel.port2.postMessage(0); });
