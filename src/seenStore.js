import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export class SeenStore {
  constructor(stateFile) {
    this.stateFile = path.resolve(stateFile);
    this.seen = new Set();
    this.loaded = false;
    this.existed = false;
    this.startupBaselineComplete = false;
  }

  async load() {
    if (this.loaded) {
      return;
    }

    try {
      const raw = await readFile(this.stateFile, 'utf8');
      const parsed = JSON.parse(raw);
      this.seen = new Set(parsed.seenProductIds ?? []);
      this.existed = true;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
      this.seen = new Set();
      this.existed = false;
    }

    this.loaded = true;
  }

  has(productId) {
    return this.seen.has(productId);
  }

  add(productId) {
    this.seen.add(productId);
  }

  addMany(productIds) {
    for (const productId of productIds) {
      this.add(productId);
    }
  }

  async save() {
    await mkdir(path.dirname(this.stateFile), { recursive: true });
    const payload = {
      savedAt: new Date().toISOString(),
      seenProductIds: [...this.seen].sort()
    };
    await writeFile(this.stateFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    this.existed = true;
  }

  markStartupBaselineComplete() {
    this.startupBaselineComplete = true;
  }
}
