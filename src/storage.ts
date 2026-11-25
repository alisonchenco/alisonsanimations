import { isProject, type Project } from './model';
import type { ImageCache } from './renderer';

const KEY = 'looplab-projects-v1';
const ACTIVE = 'looplab-active-v1';
let dbPromise: Promise<IDBDatabase> | undefined;

function database() {
  if (!dbPromise) dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('looplab-assets', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('images');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { dbPromise = undefined; reject(new Error('Could not open local image storage.')); };
  });
  return dbPromise;
}

export async function saveAsset(id: string, blob: Blob) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('images', 'readwrite');
    tx.objectStore('images').put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(new Error('Your image could not be saved. Local storage may be full.'));
  });
}

export async function readAsset(id: string): Promise<Blob> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction('images').objectStore('images').get(id);
    request.onsuccess = () => request.result instanceof Blob ? resolve(request.result) : reject(new Error('A saved image is missing. Upload it again to restore the layer.'));
    request.onerror = () => reject(new Error('Could not read a saved image.'));
  });
}

export async function decodeImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('This image has no usable dimensions.');
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function loadImages(projects: Project[], cache: ImageCache) {
  const ids = new Set(projects.flatMap(p => p.layers.flatMap(l => l.assetId ? [l.assetId] : [])));
  const results = await Promise.allSettled([...ids].map(async id => {
    if (!cache.has(id)) cache.set(id, await decodeImage(await readAsset(id)));
  }));
  const failed = results.find(result => result.status === 'rejected');
  if (failed?.status === 'rejected') throw failed.reason;
}

export function loadProjects(): { projects: Project[]; active: string | null } {
  const raw = localStorage.getItem(KEY);
  if (!raw) return { projects: [], active: null };
  let data: unknown;
  try { data = JSON.parse(raw); }
  catch { throw new Error('Saved projects could not be read. Your data has not been overwritten.'); }
  if (!Array.isArray(data) || !data.every(isProject)) throw new Error('Saved projects use an unsupported format. Your data has not been overwritten.');
  return { projects: data, active: localStorage.getItem(ACTIVE) };
}

export function saveProjects(projects: Project[], active: string) {
  localStorage.setItem(KEY, JSON.stringify(projects));
  localStorage.setItem(ACTIVE, active);
}
