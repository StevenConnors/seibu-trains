const slice = 24;
let resumed = performance.now();
const channel = new MessageChannel();
const waiting = [];

channel.port1.onmessage = () => {
  resumed = performance.now();
  waiting.shift()?.();
};

export function breathe() {
  if (performance.now() - resumed < slice) return;
  return new Promise(resolve => {
    waiting.push(resolve);
    channel.port2.postMessage(0);
  });
}
