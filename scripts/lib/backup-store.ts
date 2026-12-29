import { AwsClient } from "aws4fetch";

/**
 * The private backup bucket (R2 in production, RustFS locally), over the S3 API with the same
 * credentials as photo storage. Kept small: put, get, list and delete.
 */
export function backupStore() {
  const endpoint = process.env.S3_ENDPOINT;
  const bucket = process.env.BACKUP_BUCKET;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and BACKUP_BUCKET are needed",
    );
  }
  const aws = new AwsClient({
    accessKeyId,
    secretAccessKey,
    service: "s3",
    region: process.env.S3_REGION ?? "auto",
  });
  const base = `${endpoint.replace(/\/$/, "")}/${bucket}`;
  return {
    async put(key: string, body: Uint8Array): Promise<void> {
      const response = await aws.fetch(`${base}/${key}`, {
        method: "PUT",
        // A copy backed by a plain ArrayBuffer, which fetch accepts.
        body: new Uint8Array(body),
        headers: { "Content-Type": "application/octet-stream" },
      });
      if (!response.ok) throw new Error(`Backup upload failed: HTTP ${response.status}`);
    },
    async get(key: string): Promise<Uint8Array> {
      const response = await aws.fetch(`${base}/${key}`);
      if (!response.ok) throw new Error(`Backup download failed: HTTP ${response.status}`);
      return new Uint8Array(await response.arrayBuffer());
    },
    /** Keys under `prefix`, oldest first (keys are timestamps, so name order is time order). */
    async list(prefix: string): Promise<string[]> {
      const response = await aws.fetch(`${base}?list-type=2&prefix=${encodeURIComponent(prefix)}`);
      if (!response.ok) throw new Error(`Backup listing failed: HTTP ${response.status}`);
      const xml = await response.text();
      return [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]!).sort();
    },
    async remove(key: string): Promise<void> {
      await aws.fetch(`${base}/${key}`, { method: "DELETE" });
    },
  };
}

/** `db/2026-11-28T08-15-00Z.dump`: sortable by name. */
export function backupKey(now = new Date()): string {
  return `db/${now
    .toISOString()
    .replace(/\.\d+Z$/, "Z")
    .replace(/:/g, "-")}.dump`;
}

/** Keys to delete so only the newest `keep` remain. */
export function expiredBackups(keys: readonly string[], keep: number): string[] {
  const sorted = [...keys].sort();
  return sorted.slice(0, Math.max(0, sorted.length - keep));
}

/**
 * A restore script without the column setting (`pg_attver`) that hosted Supabase adds and other
 * Postgres servers, the local one included, reject.
 */
export function withoutHostedOnlySettings(sql: string): string {
  return sql.replace(/^ALTER TABLE ONLY .+ ALTER COLUMN .+ SET \(pg_attver=\d+\);\r?\n/gm, "");
}
