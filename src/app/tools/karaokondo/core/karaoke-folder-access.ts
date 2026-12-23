import { Injectable } from '@angular/core';

// Minimal File System Access API typings; these methods are not part of TypeScript's DOM lib.
interface FileEntry {
  readonly kind: 'file';
  getFile(): Promise<File>;
}
interface DirectoryHandle {
  readonly kind: 'directory';
  readonly name: string;
  values(): AsyncIterable<FileEntry | DirectoryHandle>;
  queryPermission?(options: { mode: 'read' }): Promise<PermissionState>;
  requestPermission?(options: { mode: 'read' }): Promise<PermissionState>;
}
type DirectoryPicker = (options: { id?: string; mode: 'read' }) => Promise<DirectoryHandle>;

/** A local folder read in the browser; its handle is kept only when the browser supports it. */
export interface LocalFolder {
  readonly name: string;
  readonly files: readonly File[];
  readonly handle?: DirectoryHandle;
}

const DATABASE = 'karaokondo';
const STORE = 'source-folders';

async function readFiles(directory: DirectoryHandle): Promise<File[]> {
  const files: File[] = [];
  for await (const entry of directory.values()) {
    if (entry.kind === 'file') files.push(await entry.getFile());
    else files.push(...(await readFiles(entry)));
  }
  return files;
}

function request<T>(action: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const pending = action(db.transaction(STORE, mode).objectStore(STORE));
      pending.onsuccess = () => {
        db.close();
        resolve(pending.result);
      };
      pending.onerror = () => {
        db.close();
        reject(pending.error);
      };
    };
  });
}

/**
 * Gives access to each event's local source folder. Browsers never expose absolute paths, so
 * only the folder name is shared; the read permission stays in this browser's IndexedDB.
 */
@Injectable({ providedIn: 'root' })
export class KaraokeFolderAccess {
  // Read on each call: the picker throws "Illegal invocation" unless called on `window`.
  private get picker(): DirectoryPicker | undefined {
    const picker = (globalThis as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;
    return picker?.bind(globalThis);
  }
  /** Whether this browser can reopen a folder later without asking the user to select it. */
  readonly canRemember = typeof this.picker === 'function' && typeof indexedDB !== 'undefined';

  /** Opens the directory picker; resolves to null if the user cancels. */
  async pick(): Promise<LocalFolder | null> {
    const picker = this.picker;
    if (!picker) return null;
    try {
      const handle = await picker({ id: 'karaokondo', mode: 'read' });
      return { name: handle.name, files: await readFiles(handle), handle };
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return null;
      throw error;
    }
  }

  /** Rereads the folder remembered for the event, or null if it is unknown or access is refused. */
  async reopen(id: string): Promise<LocalFolder | null> {
    if (!this.canRemember) return null;
    const handle = await request<DirectoryHandle | undefined>((store) => store.get(id), 'readonly');
    if (!handle) return null;
    let permission = (await handle.queryPermission?.({ mode: 'read' })) ?? 'granted';
    if (permission === 'prompt') {
      permission = (await handle.requestPermission?.({ mode: 'read' })) ?? 'denied';
    }
    if (permission !== 'granted') return null;
    return { name: handle.name, files: await readFiles(handle), handle };
  }

  async remember(id: string, folder: LocalFolder): Promise<void> {
    const { handle } = folder;
    if (!this.canRemember || !handle) return;
    try {
      await request((store) => store.put(handle, id), 'readwrite');
    } catch {
      // Without a stored handle, refreshing falls back to selecting the same folder again.
    }
  }

  async forget(id: string): Promise<void> {
    if (!this.canRemember) return;
    try {
      await request((store) => store.delete(id), 'readwrite');
    } catch {
      // A leftover handle is harmless: event IDs are never reused.
    }
  }
}
