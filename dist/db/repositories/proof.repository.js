"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.proofRepository = void 0;
const connection_1 = require("../connection");
function rowToProof(r) {
    const doc = r.document;
    return {
        id: String(r.id),
        farm_id: String(r.farm_id),
        content_hash: String(r.content_hash),
        document: doc,
        created_at: r.created_at instanceof Date
            ? r.created_at.toISOString()
            : String(r.created_at),
        blockchain_tx_id: r.blockchain_tx_id
            ? String(r.blockchain_tx_id)
            : undefined,
        anchored_at: r.anchored_at
            ? r.anchored_at instanceof Date
                ? r.anchored_at.toISOString()
                : String(r.anchored_at)
            : undefined,
    };
}
exports.proofRepository = {
    async insert(record) {
        const pool = (0, connection_1.getPool)();
        await pool.query(`INSERT INTO unified_proofs (
        id, farm_id, content_hash, document, blockchain_tx_id, anchored_at, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (id) DO NOTHING`, [
            record.id,
            record.farm_id,
            record.content_hash,
            JSON.stringify(record.document),
            record.blockchain_tx_id ?? null,
            record.anchored_at ?? null,
            record.created_at,
        ]);
    },
    async updateAnchor(id, blockchain_tx_id, anchored_at) {
        const pool = (0, connection_1.getPool)();
        await pool.query(`UPDATE unified_proofs SET blockchain_tx_id = $2, anchored_at = $3 WHERE id = $1`, [id, blockchain_tx_id, anchored_at]);
    },
    async findById(id) {
        const pool = (0, connection_1.getPool)();
        const { rows } = await pool.query(`SELECT * FROM unified_proofs WHERE id = $1`, [
            id,
        ]);
        return rows[0] ? rowToProof(rows[0]) : null;
    },
    async findByHash(hash) {
        const pool = (0, connection_1.getPool)();
        const { rows } = await pool.query(`SELECT * FROM unified_proofs WHERE content_hash = $1`, [hash]);
        return rows[0] ? rowToProof(rows[0]) : null;
    },
    async hydrateToStore(byId, byHash) {
        const pool = (0, connection_1.getPool)();
        const { rows } = await pool.query(`SELECT * FROM unified_proofs ORDER BY created_at`);
        for (const row of rows) {
            const rec = rowToProof(row);
            byId.set(rec.id, rec);
            byHash.set(rec.content_hash, rec.document);
        }
    },
};
