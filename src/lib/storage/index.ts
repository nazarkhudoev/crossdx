import { LocalFileStorage } from "./local";

/** Private file storage. Keys are opaque; files are only served through an authorized route. */
export interface FileStorage {
  save(key: string, bytes: Uint8Array): Promise<void>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

let storage: FileStorage | undefined;

/** Local disk today; swap the implementation here to move to object storage. */
export function getStorage(): FileStorage {
  storage ??= new LocalFileStorage(process.env.UPLOAD_DIR ?? "./.data/uploads");
  return storage;
}
