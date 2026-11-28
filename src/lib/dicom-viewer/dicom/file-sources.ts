/*
 * Collects files from an <input> (files or a folder) or a drag and drop of
 * files and folders, walking folders recursively. Paths are kept so files
 * with the same name in different folders stay distinct.
 */

export interface SourceFile {
  file: File;
  path: string;
}

export function fromFileList(list: FileList | File[]): SourceFile[] {
  return Array.from(list).map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }));
}

function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  // readEntries returns at most ~100 entries per call, so call until it returns none.
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = [];
    const next = () =>
      reader.readEntries((batch) => {
        if (!batch.length) resolve(all);
        else {
          all.push(...batch);
          next();
        }
      }, reject);
    next();
  });
}

async function walk(entry: FileSystemEntry, out: SourceFile[]) {
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject)).catch(() => null);
    if (file) out.push({ file, path: entry.fullPath.replace(/^\//, "") });
  } else if (entry.isDirectory) {
    const children = await readAllEntries((entry as FileSystemDirectoryEntry).createReader()).catch(() => []);
    for (const child of children) await walk(child, out);
  }
}

export async function fromDataTransfer(transfer: DataTransfer): Promise<SourceFile[]> {
  const entries = Array.from(transfer.items)
    .filter((item) => item.kind === "file")
    .map((item) => item.webkitGetAsEntry?.() ?? null);
  if (entries.length && entries.every((e) => e !== null)) {
    const out: SourceFile[] = [];
    for (const entry of entries) await walk(entry!, out);
    return out;
  }
  return fromFileList(transfer.files);
}

/** Skips files that are clearly not images (index files, OS metadata). Everything else is checked by the parser. */
export function isCandidate({ file, path }: SourceFile) {
  const name = path.split("/").pop() ?? file.name;
  if (name.startsWith(".") || name === "Thumbs.db" || name === "desktop.ini") return false;
  return !/\.(txt|xml|json|html?|pdf|jpe?g|png|gif|zip|exe|ini|md)$/i.test(name) || /\.dcm$/i.test(name);
}
