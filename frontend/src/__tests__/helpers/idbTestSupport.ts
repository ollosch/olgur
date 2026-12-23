import { idbPutMany, type IdbStore } from '@/lib/idb'

/** Wipe the offline database so each test starts with a clean device copy. */
export async function resetIndexedDb(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('olgur-offline')
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('Failed to reset IndexedDB'))
    // Do not settle on `onblocked`: deletion waits for open connections to close
    // via `onversionchange`, and resolving early would race the next open.
  })
}

/** Write one test fixture record through the production batch writer. */
export function idbPut<T>(store: IdbStore, key: IDBValidKey, value: T): Promise<void> {
  return idbPutMany([{ store, key, value }])
}
