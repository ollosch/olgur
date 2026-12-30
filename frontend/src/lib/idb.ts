/**
 * Promise-wrapped native IndexedDB helpers for the offline cache layer.
 *
 * The single database `olgur-offline` holds five object stores, all keyed
 * out-of-line:
 *   - `systems`  — keyed by system id, value `{ system, modules }`
 *   - `manifests` — keyed by `${systemId}:${moduleId}`
 *   - `releasedContent` — keyed by `${systemId}:${moduleId}:${kind}`, value
 *     carries the `version_id` it was cached from
 *   - `draftContent` — keyed by `${systemId}:${moduleId}:${kind}`. Draft and
 *     Released copies are deliberately separate, so one can never be served
 *     as the other.
 *   - `meta`     — keyed by system id, value is the registry entry
 *
 * Device copies are expendable: a database with an incompatible schema is
 * discarded and recreated empty, and the next sync downloads it again.
 */

const DB_NAME = 'olgur-offline'
const DB_VERSION = 1

export type IdbStore = 'systems' | 'manifests' | 'releasedContent' | 'draftContent' | 'meta'

const STORES: IdbStore[] = ['systems', 'manifests', 'releasedContent', 'draftContent', 'meta']

let dbPromise: Promise<IDBDatabase> | null = null

function openCurrentDatabase(): Promise<IDBDatabase> {
  const request = indexedDB.open(DB_NAME, DB_VERSION)

  return new Promise<IDBDatabase>((resolve, reject) => {
    request.onupgradeneeded = () => {
      const db = request.result
      for (const store of STORES) {
        db.createObjectStore(store)
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'))
    request.onblocked = () =>
      reject(new Error('IndexedDB open was blocked by another connection'))
  })
}

function deleteDatabase(): Promise<void> {
  const request = indexedDB.deleteDatabase(DB_NAME)
  return new Promise<void>((resolve, reject) => {
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('Failed to delete IndexedDB'))
    request.onblocked = () =>
      reject(new Error('IndexedDB delete was blocked by another connection'))
  })
}

async function connectDatabase(): Promise<IDBDatabase> {
  let db: IDBDatabase
  try {
    db = await openCurrentDatabase()
  } catch (error) {
    if ((error as DOMException | undefined)?.name !== 'VersionError') throw error
    await deleteDatabase()
    db = await openCurrentDatabase()
  }

  // Another tab or a test deleting the database asks this connection to step
  // aside; close it and drop the cache so the next call opens fresh.
  db.onversionchange = () => {
    db.close()
    dbPromise = null
  }
  return db
}

function openDatabase(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = connectDatabase().catch((error: unknown) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

function runRequest<T>(
  store: IdbStore,
  mode: IDBTransactionMode,
  action: (objectStore: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode)
        const request = action(tx.objectStore(store))

        tx.oncomplete = () => resolve(request.result)
        tx.onerror = () =>
          reject(tx.error ?? request.error ?? new Error(`IndexedDB ${mode} failed`))
        tx.onabort = () => reject(tx.error ?? new Error(`IndexedDB ${mode} aborted`))
      }),
  )
}

export interface IdbWrite {
  store: IdbStore
  key: IDBValidKey
  value: unknown
}

/**
 * Write several records in one transaction. IndexedDB commits or aborts the
 * whole batch, so a failed offline-cache refresh cannot leave a mix of old and
 * new records behind.
 */
export function idbPutMany(records: IdbWrite[]): Promise<void> {
  if (records.length === 0) return Promise.resolve()

  const stores = [...new Set(records.map((record) => record.store))]

  return openDatabase().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction(stores, 'readwrite')
        for (const record of records) {
          tx.objectStore(record.store).put(record.value, record.key)
        }

        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error ?? new Error('IndexedDB batch write failed'))
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB batch write aborted'))
      }),
  )
}

export function idbGet<T>(store: IdbStore, key: IDBValidKey): Promise<T | undefined> {
  return runRequest<T>(store, 'readonly', (objectStore) => objectStore.get(key))
}

export function idbGetAllKeys(store: IdbStore): Promise<IDBValidKey[]> {
  return runRequest<IDBValidKey[]>(store, 'readonly', (objectStore) => objectStore.getAllKeys())
}

export async function idbDelete(store: IdbStore, key: IDBValidKey): Promise<void> {
  await runRequest<undefined>(store, 'readwrite', (objectStore) => objectStore.delete(key))
}
