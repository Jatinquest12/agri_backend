import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { isDatabaseEnabled } from "../../db/connection";
import { auditRepository } from "../../db/repositories/audit.repository";
import { store } from "../../data/store";
import { sha256 } from "../../utils/crypto";
import type {
  AuditEventType,
  AuditLogEntry,
  UserRole,
} from "../../types/domain";

type AppendParams = {
  type: AuditEventType;
  action: string;
  resource?: string;
  actor_user_id?: string;
  actor_role?: UserRole;
  metadata?: Record<string, string | number | boolean>;
};

const persistEntry = async (entry: AuditLogEntry): Promise<void> => {
  if (isDatabaseEnabled()) {
    await auditRepository.insert(entry);
  }
};

export const auditService = {
  append(params: AppendParams): AuditLogEntry {
    const id = isDatabaseEnabled()
      ? `audit-${randomUUID()}`
      : store.nextId("audit");
    const timestamp = new Date().toISOString();
    const metadata = params.metadata ?? {};
    const prev = store.lastAuditEntryHash;
    const canonical = JSON.stringify({
      id,
      type: params.type,
      timestamp,
      action: params.action,
      resource: params.resource,
      actor_user_id: params.actor_user_id,
      actor_role: params.actor_role,
      metadata,
      prev,
    });
    const entry_hash = sha256(canonical);
    const entry: AuditLogEntry = {
      id,
      type: params.type,
      timestamp,
      action: params.action,
      resource: params.resource,
      actor_user_id: params.actor_user_id,
      actor_role: params.actor_role,
      metadata,
      entry_hash,
      prev_entry_hash: prev,
    };
    store.auditLogs.push(entry);
    store.lastAuditEntryHash = entry_hash;
    void persistEntry(entry);
    return entry;
  },

  appendCompliance(
    action: string,
    metadata: Record<string, string | number | boolean>,
    actor?: { user_id?: string; role?: UserRole },
  ): AuditLogEntry {
    return this.append({
      type: "compliance",
      action,
      metadata,
      actor_user_id: actor?.user_id,
      actor_role: actor?.role,
      resource: "compliance",
    });
  },

  async list(params?: {
    type?: AuditEventType;
    limit?: number;
  }): Promise<AuditLogEntry[]> {
    const limit = Math.min(params?.limit ?? 200, 1000);
    if (isDatabaseEnabled()) {
      return auditRepository.list({ type: params?.type, limit });
    }
    let rows = [...store.auditLogs];
    if (params?.type) {
      rows = rows.filter((r) => r.type === params.type);
    }
    return rows.slice(-limit).reverse();
  },

  async hydrateFromDatabase(): Promise<void> {
    if (!isDatabaseEnabled()) return;
    const { entries, lastHash } = await auditRepository.hydrateTail(2000);
    store.auditLogs.length = 0;
    store.auditLogs.push(...entries);
    store.lastAuditEntryHash = lastHash;
  },
};

export function signDownloadUrl(path: string, expiresAtSec: number): string {
  const secret = process.env.JWT_SECRET ?? "dev-only-change-me-in-production";
  const payload = `${path}|${expiresAtSec}`;
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return sig;
}

export function verifyDownloadUrl(
  path: string,
  expiresAtSec: number,
  sig: string,
): boolean {
  const expected = signDownloadUrl(path, expiresAtSec);
  try {
    return (
      expected.length === sig.length &&
      timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
    );
  } catch {
    return false;
  }
}
