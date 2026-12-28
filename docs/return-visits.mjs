// Registration runs after the form and model have started. The service
// worker receives a fixed version request, never the current question.
export function prepareReturnVisits() {
  const card = document.querySelector('#edition');
  const label = card.querySelector('span');
  const reload = card.querySelector('button');
  let service, reconnect;
  const version = document.querySelector('meta[name="guide-version"]')?.content;
  const base = new URL('./', location.href).href;
  const script = base + 'guide-sw.js';
  let newer = false,
    failed = false;
  function checkConnection() {
    if (!navigator.onLine) {
      reconnect = setTimeout(checkConnection, 2500);
      return;
    }
    announce();
    if (service) refresh();
  }
  function announce() {
    clearTimeout(reconnect);
    const offline = !navigator.onLine;
    // Some restored tabs report connectivity before emitting an online event.
    // Check the browser flag locally while offline. Never send a network probe.
    if (offline) reconnect = setTimeout(checkConnection, 2500);
    card.hidden = !offline && !failed && !newer;
    reload.hidden = !newer || offline;
    label.textContent = offline
      ? 'You’re offline. These notes may be out of date. Check current terms with your provider.'
      : newer
        ? 'A newer guide is available.'
        : failed
          ? 'Couldn’t check for updates. These notes may be out of date.'
          : '';
  }
  reload.onclick = () => location.reload();
  window.addEventListener('offline', announce);
  window.addEventListener('online', announce);
  announce();
  try {
    service = navigator.serviceWorker;
  } catch {
    return;
  }
  if (!service || !version) return;
  const inspect = () => {
    const worker = service.controller;
    if (worker?.scriptURL === script) worker.postMessage('guide-version');
  };
  service.addEventListener('message', (event) => {
    if (event.source !== service.controller || event.source?.scriptURL !== script) return;
    if (!/^[a-f0-9]{12}$/.test(event.data?.guideVersion)) return;
    newer = event.data.guideVersion !== version;
    if (newer) failed = false;
    announce();
  });
  service.addEventListener('controllerchange', inspect);
  function track(registration) {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant' && service.controller?.scriptURL === script && !newer) {
        failed = true;
        announce();
      }
    });
  }
  async function refresh() {
    if (!navigator.onLine) return;
    try {
      let registration = await service.getRegistration(base);
      if (registration?.scope === base && registration.active?.scriptURL === script)
        await registration.update();
      else registration = await service.register(script, { scope: base, updateViaCache: 'none' });
      track(registration);
      failed = false;
      inspect();
    } catch {
      // An unsupported or blocked worker does not affect the open page.
      failed = service.controller?.scriptURL === script;
    }
    announce();
  }
  window.addEventListener('online', refresh);
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) refresh();
  });
  return () => {
    if (document.readyState === 'complete') refresh();
    else window.addEventListener('load', refresh, { once: true });
  };
}
