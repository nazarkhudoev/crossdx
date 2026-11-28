import { wadouri } from "@cornerstonejs/dicom-image-loader";
import type { ImportFailure, ImportProgress, ParsedDicomFile } from "../types/dicom";
import type { ParseRequest, ParseResponse } from "./parse.worker";
import { registerHeader } from "./metadata-provider";
import type { SourceFile } from "./file-sources";

/*
 * Imports files through a pool of parser workers. Each file is registered with
 * the image loader's file manager (which keeps only a File reference, not its
 * bytes) and its header with the metadata provider. Results arrive in batches
 * so the interface updates a few times a second rather than once per file.
 */

const POOL_SIZE = () => Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1));
const IN_FLIGHT_PER_WORKER = 4;

export interface ImportCallbacks {
  onBatch(files: ParsedDicomFile[], failures: ImportFailure[], progress: ImportProgress): void;
  signal?: AbortSignal;
}

export async function importFiles(sources: SourceFile[], { onBatch, signal }: ImportCallbacks): Promise<ImportProgress> {
  const progress: ImportProgress = { total: sources.length, processed: 0, imported: 0, failed: 0, bytes: 0, done: false, startedAt: Date.now() };
  if (!sources.length) {
    progress.done = true;
    onBatch([], [], progress);
    return progress;
  }
  const workers = Array.from({ length: Math.min(POOL_SIZE(), sources.length) }, () => new Worker(new URL("./parse.worker.ts", import.meta.url), { type: "module" }));
  let pendingFiles: ParsedDicomFile[] = [];
  let pendingFailures: ImportFailure[] = [];
  let lastFlush = 0;
  const flush = (force = false) => {
    const now = performance.now();
    if (!force && now - lastFlush < 250) return;
    lastFlush = now;
    const files = pendingFiles;
    const failures = pendingFailures;
    pendingFiles = [];
    pendingFailures = [];
    onBatch(files, failures, { ...progress });
  };

  let next = 0;
  let nextId = 0;
  const waiting = new Map<number, (r: ParseResponse) => void>();
  for (const w of workers) w.onmessage = (e: MessageEvent<ParseResponse>) => waiting.get(e.data.id)?.(e.data);

  const runOne = (worker: Worker, source: SourceFile) =>
    new Promise<void>((resolve) => {
      const id = nextId++;
      waiting.set(id, (response) => {
        waiting.delete(id);
        progress.processed++;
        progress.bytes += source.file.size;
        if (response.ok) {
          const imageId = wadouri.fileManager.add(source.file);
          const fileIndex = Number(imageId.slice("dicomfile:".length));
          registerHeader(fileIndex, response.header);
          pendingFiles.push({ fileIndex, fileName: source.file.name, path: source.path, sizeBytes: source.file.size, summary: response.summary });
          progress.imported++;
        } else {
          pendingFailures.push({ fileName: source.file.name, path: source.path, reason: response.reason, message: response.message });
          progress.failed++;
        }
        flush();
        resolve();
      });
      worker.postMessage({ id, file: source.file } satisfies ParseRequest);
    });

  const lane = async (worker: Worker) => {
    while (next < sources.length && !signal?.aborted) {
      const source = sources[next++]!;
      await runOne(worker, source);
    }
  };
  try {
    await Promise.all(workers.flatMap((w) => Array.from({ length: IN_FLIGHT_PER_WORKER }, () => lane(w))));
  } finally {
    for (const w of workers) w.terminate();
  }
  progress.done = true;
  flush(true);
  return progress;
}
