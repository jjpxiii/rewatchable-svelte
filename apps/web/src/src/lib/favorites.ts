import { writable } from "svelte/store";

const STORAGE_KEY = "rewatchable-games:favorites";
const store = writable<string[]>([]);
let initialized = false;

function save(ids: string[]) {
  if (typeof localStorage !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  }
}

export const favorites = {
  subscribe: store.subscribe,
  initialize() {
    if (initialized || typeof localStorage === "undefined") return;
    initialized = true;

    try {
      const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
      const ids = Array.isArray(stored)
        ? stored.filter((value): value is string => typeof value === "string")
        : [];
      store.set(ids);
    } catch {
      store.set([]);
    }
  },
  toggle(id: string) {
    let nextIds: string[] = [];
    store.update((ids) => {
      nextIds = ids.includes(id)
        ? ids.filter((value) => value !== id)
        : [...ids, id];
      return nextIds;
    });
    save(nextIds);
  },
  clear() {
    store.set([]);
    save([]);
  },
};
