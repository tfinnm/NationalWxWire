import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export class PrintHistoryStore {
  constructor(stateFile) {
    this.stateFile = path.resolve(stateFile);
    this.entries = new Map();
    this.loaded = false;
  }

  async load() {
    if (this.loaded) {
      return;
    }

    try {
      const raw = await readFile(this.stateFile, 'utf8');
      const parsed = JSON.parse(raw);
      this.entries = new Map(
        Object.entries(parsed.printHistory ?? {}).map(([key, productIds]) => {
          return [key, new Set(Array.isArray(productIds) ? productIds : [])];
        })
      );
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
      this.entries = new Map();
    }

    this.loaded = true;
  }

  count(policyKey) {
    return this.entries.get(policyKey)?.size ?? 0;
  }

  record(policyKey, productId) {
    if (!policyKey || !productId) {
      return;
    }

    const productIds = this.entries.get(policyKey) ?? new Set();
    productIds.add(productId);
    this.entries.set(policyKey, productIds);
  }

  async save() {
    await mkdir(path.dirname(this.stateFile), { recursive: true });
    const printHistory = {};

    for (const [key, productIds] of [...this.entries.entries()].sort(([left], [right]) => left.localeCompare(right))) {
      printHistory[key] = [...productIds].sort();
    }

    const payload = {
      savedAt: new Date().toISOString(),
      printHistory
    };

    await writeFile(this.stateFile, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  }
}
