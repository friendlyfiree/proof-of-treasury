import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export function readJson<T>(path: string): T | undefined {
  // Strip a UTF-8 BOM, which some Windows editors add.
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8").replace(/^﻿/, "")) as T) : undefined;
}

/** Refuses NaN and Infinity, which JSON would silently turn into null. */
export function writeJson(path: string, value: unknown): void {
  const text = JSON.stringify(value, (key, v) => {
    if (typeof v === "number" && !Number.isFinite(v)) throw new Error(`${path}: "${key}" is ${v}`);
    return v;
  }, 2);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text + "\n", "utf8");
}

export const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
