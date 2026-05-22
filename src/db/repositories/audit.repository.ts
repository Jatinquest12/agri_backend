import { getPool } from "../connection";
import type { AuditEventType, AuditLogEntry, UserRole } from "../../types/domain";

function rowToEntry(r: {
  id: string;
  type: string;
  timestamp: Date | string;
  actor_user_id: string | null;
  actor_role: string | null;
  action: string;
  resource: string | null;
  metadata: Record<string, string | number | boolean>;
  entry_hash: string;
  prev_entry_hash: string | null;
}): AuditLogEntry {
  return {
    id: r.id,
    type: r.type as AuditEventType,
    timestamp:
      r.timestamp instanceof Date
        ? r.timestamp.toISOString()
        : String(r.timestamp),
    actor_user_id: r.actor_user_id ?? undefined,
    actor_role: (r.actor_role as UserRole) ?? undefined,
    action: r.action,
    resource: r.resource ?? undefined,
    metadata: r.metadata ?? {},
    entry_hash: r.entry_hash,
    prev_entry_hash: r.prev_entry_hash ?? undefined,
  };
}

export const auditRepository = {
  async getLastHash(): Promise<string | undefined> {
    const pool = getPool();
    const { rows } = await pool.query<{ entry_hash: string }>(
      `SELECT entry_hash FROM audit_logs ORDER BY timestamp DESC, id DESC LIMIT 1`,
    );
    return rows[0]?.entry_hash;
  },

  async insert(entry: AuditLogEntry): Promise<void> {
    const pool = getPool();
    await pool.query(
      `INSERT INTO audit_logs (
        id, type, timestamp, actor_user_id, actor_role, action, resource,
        metadata, entry_hash, prev_entry_hash
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        entry.id,
        entry.type,
        entry.timestamp,
        entry.actor_user_id ?? null,
        entry.actor_role ?? null,
        entry.action,
        entry.resource ?? null,
        JSON.stringify(entry.metadata),
        entry.entry_hash,
        entry.prev_entry_hash ?? null,
      ],
    );
  },

  async list(params?: {
    type?: AuditEventType;
    limit?: number;
  }): Promise<AuditLogEntry[]> {
    const limit = Math.min(params?.limit ?? 200, 1000);
    const pool = getPool();
    if (params?.type) {
      const { rows } = await pool.query(
        `SELECT * FROM audit_logs WHERE type = $1 ORDER BY timestamp DESC LIMIT $2`,
        [params.type, limit],
      );
      return rows.map(rowToEntry);
    }
    const { rows } = await pool.query(
      `SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT $1`,
      [limit],
    );
    return rows.map(rowToEntry);
  },

  async hydrateTail(limit = 500): Promise<{
    entries: AuditLogEntry[];
    lastHash?: string;
  }> {
    const entries = await this.list({ limit });
    const chronological = [...entries].reverse();
    const lastHash =
      chronological.length > 0
        ? chronological[chronological.length - 1].entry_hash
        : undefined;
    return { entries: chronological, lastHash };
  },
};
