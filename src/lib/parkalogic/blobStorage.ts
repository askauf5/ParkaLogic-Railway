// Local blob storage stand-in for production's private Vercel Blob storage.
// "Production PDFs use private Vercel Blob storage; local development uses
// .local-blob/ when Blob credentials are unavailable." — section 11.4
import fs from "fs";
import path from "path";
import { getDataDir } from "./dataDir";

const LOCAL_BLOB_DIR = path.join(getDataDir(), ".local-blob");

export function storeBlob(key: string, bytes: Uint8Array): string {
  if (!fs.existsSync(LOCAL_BLOB_DIR)) fs.mkdirSync(LOCAL_BLOB_DIR, { recursive: true });
  const filePath = path.join(LOCAL_BLOB_DIR, key);
  fs.writeFileSync(filePath, bytes);
  return `.local-blob/${key}`;
}

export function readBlob(pdfPath: string): Buffer | null {
  const filePath = path.join(getDataDir(), pdfPath);
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath);
}
