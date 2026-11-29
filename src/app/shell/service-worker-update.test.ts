import { describe, expect, it, vi } from "vitest";
import { requestServiceWorkerUpdate } from "./service-worker-update";

class Worker extends EventTarget {
  state: ServiceWorkerState = "installed";
  postMessage = vi.fn();

  transition(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

function fixture(previous: Worker | null, waiting: Worker | null = new Worker()) {
  const serviceWorkers = Object.assign(new EventTarget(), {
    controller: previous,
    getRegistration: vi.fn(async () => ({ waiting }))
  });
  const reload = vi.fn();
  return {
    waiting, reload,
    update: () => requestServiceWorkerUpdate(serviceWorkers as unknown as ServiceWorkerContainer, reload),
    claim: (worker: Worker | null) => {
      serviceWorkers.controller = worker;
      serviceWorkers.dispatchEvent(new Event("controllerchange"));
    }
  };
}

describe("requestServiceWorkerUpdate", () => {
  it("waits for the requested controller to activate even without a previous controller", async () => {
    const { waiting, reload, update, claim } = fixture(null);
    const result = update();
    await Promise.resolve();
    expect(waiting?.postMessage).toHaveBeenCalledWith({ type: "SKIP_WAITING" });
    claim(new Worker());
    waiting?.transition("activating");
    claim(waiting);
    expect(reload).not.toHaveBeenCalled();
    waiting?.transition("activated");
    await expect(result).resolves.toBe(true);
    claim(waiting);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("waits for control if the worker activates before claiming the page", async () => {
    const { waiting, reload, update, claim } = fixture(new Worker());
    const result = update();
    await Promise.resolve();
    waiting?.transition("activated");
    expect(reload).not.toHaveBeenCalled();
    claim(waiting);
    await expect(result).resolves.toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does not reload when no update is waiting", async () => {
    const { reload, update } = fixture(new Worker(), null);
    await expect(update()).resolves.toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("stops waiting if the requested worker becomes redundant", async () => {
    const { waiting, reload, update } = fixture(new Worker());
    const result = update();
    await Promise.resolve();
    waiting?.transition("redundant");
    await expect(result).resolves.toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("cleans up if the update message cannot be delivered", async () => {
    const { waiting, reload, update, claim } = fixture(new Worker());
    waiting?.postMessage.mockImplementation(() => { throw new Error("Unavailable"); });
    await expect(update()).rejects.toThrow("Unavailable");
    waiting?.transition("activated");
    claim(waiting);
    expect(reload).not.toHaveBeenCalled();
  });
});
