const DB = 'pin-v3-open-courses';
let database;
function openDB() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('assets');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Course cache unavailable'));
  });
}

export async function storage(mode, key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('assets', mode);
    const store = tx.objectStore('assets');
    const request = mode === 'readonly' ? store.get(key) : store.put(value, key);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

export async function catalogAsset(path) {
  const key = 'data/' + path;
  try {
    const response = await fetch(key);
    if (!response.ok) throw new Error('Course data unavailable');
    const data = await response.json();
    await storage('readwrite', key, data).catch(() => {});
    return data;
  } catch (error) {
    return (await storage('readonly', key).catch(() => null)) ?? Promise.reject(error);
  }
}
