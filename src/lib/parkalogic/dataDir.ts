import path from "path";

/**
 * Where the SQLite database and local blob storage live. Defaults to
 * ./data (fine for local dev, where the project folder itself persists).
 *
 * On a host with an ephemeral filesystem (Railway, Render, etc.) set the
 * DATA_DIR environment variable to a mounted persistent volume — e.g.
 * DATA_DIR=/data — so the database survives restarts and redeploys.
 */
export function getDataDir(): string {
  return process.env.DATA_DIR || path.join(process.cwd(), "data");
}
