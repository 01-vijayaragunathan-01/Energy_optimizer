class SharedCache {
  constructor() {
    this.store = new Map();
  }

  set(key, value) {
    this.store.set(key, {
      value,
      storedAt: Date.now(),
    });
    return value;
  }

  get(key, ttlMs = Infinity) {
    const hit = this.store.get(key);
    if (!hit) return null;
    if ((Date.now() - hit.storedAt) > ttlMs) return null;
    return hit.value;
  }

  peek(key) {
    return this.store.get(key)?.value ?? null;
  }

  clear(key) {
    this.store.delete(key);
  }
}

const cache = new SharedCache();

export default cache;
