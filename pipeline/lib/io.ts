import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export function readJson<T>(path: string): T | undefined {
  // Strip a UTF-8 BOM, which some Windows editors add.
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8").replace(/^﻿/, "")) as T) : undefined;
}

export function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n", "utf8");
}

export const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);
