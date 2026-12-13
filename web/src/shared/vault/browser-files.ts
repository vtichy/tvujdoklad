/** Keep metadata and SQLite-block transactions atomic and close each browser connection. */
export async function browserFiles<T>(
  name: string,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore, abort: (cause: Error) => void) => () => T,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('files', mode);
      let failure: Error | null = null;
      const abort = (cause: Error) => {
        failure = cause;
        transaction.abort();
      };
      let result!: () => T;
      transaction.oncomplete = () => {
        try {
          resolve(result());
        } catch (cause) {
          reject(cause);
        }
      };
      transaction.onabort = transaction.onerror = () =>
        reject(failure ?? new Error('LOCAL_STORAGE_FAILED'));
      try {
        result = action(transaction.objectStore('files'), abort);
      } catch (cause) {
        transaction.abort();
        reject(cause);
      }
    });
  } finally {
    db.close();
  }
}
