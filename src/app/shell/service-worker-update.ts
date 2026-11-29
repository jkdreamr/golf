export async function requestServiceWorkerUpdate(serviceWorkers: ServiceWorkerContainer, reload: () => void): Promise<boolean> {
  const waiting = (await serviceWorkers.getRegistration())?.waiting;
  if (!waiting) return false;

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      serviceWorkers.removeEventListener("controllerchange", check);
      waiting.removeEventListener("statechange", check);
    };

    const check = () => {
      if (waiting.state === "redundant") {
        cleanup();
        resolve(false);
      } else if (serviceWorkers.controller === waiting && waiting.state === "activated") {
        cleanup();
        resolve(true);
        reload();
      }
    };

    serviceWorkers.addEventListener("controllerchange", check);
    waiting.addEventListener("statechange", check);
    try {
      if (waiting.state === "installed") waiting.postMessage({ type: "SKIP_WAITING" });
      check();
    } catch (error) {
      cleanup();
      reject(error);
    }
  });
}
