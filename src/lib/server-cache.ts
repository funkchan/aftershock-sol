import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";

function cachePaths(name: string): string[] {
  const namespace = createHash("sha256").update(process.cwd()).digest("hex").slice(0, 16);
  return [
    path.join(process.cwd(), ".cache", name),
    path.join(os.tmpdir(), "aftershock-cache", namespace, name),
  ];
}

export async function readServerCache<T>(name: string): Promise<T | null> {
  for (const filePath of cachePaths(name)) {
    try {
      return JSON.parse(await readFile(filePath, "utf8")) as T;
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") continue;
      console.warn(`Unable to read Aftershock cache ${name}:`, error instanceof Error ? error.message : "unknown error");
    }
  }
  return null;
}

export async function writeServerCache(name: string, value: unknown): Promise<void> {
  let lastError: unknown;
  for (const filePath of cachePaths(name)) {
    const directory = path.dirname(filePath);
    const temporaryPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    try {
      await mkdir(directory, { recursive: true });
      await writeFile(temporaryPath, JSON.stringify(value), { mode: 0o600 });
      await rename(temporaryPath, filePath);
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Unable to persist Aftershock cache ${name}`);
}
