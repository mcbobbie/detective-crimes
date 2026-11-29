const DATABASE = 'deductive-crimes';
const STORE = 'casebook';
const MAIN = 'active-snapshot';
/** @type {Promise<IDBDatabase>|null} */
let opened = null;
function connect() {
  if (opened) return opened;
  opened = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error('Close other copies of the casebook and reopen it.'));
    request.onsuccess = () => resolve(request.result);
  });
  return opened;
}
export async function readJournal(key = MAIN) {
  const database = await connect();
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE).objectStore(STORE).get(key);
    request.onsuccess = () =>
      resolve(typeof request.result === 'string' ? request.result : undefined);
    request.onerror = () => reject(request.error);
  });
}
/** @param {string} text */
export async function writeJournal(text, key = MAIN, durable = false) {
  const database = await connect();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, 'readwrite', {
      durability: durable ? 'strict' : 'default',
    });
    transaction.objectStore(STORE).put(text, key);
    transaction.oncomplete = () => resolve(undefined);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}
