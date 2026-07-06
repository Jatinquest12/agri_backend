"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sessionRepository = void 0;
const connection_1 = require("../connection");
exports.sessionRepository = {
    async insert(session) {
        await (0, connection_1.getPool)().query(`INSERT INTO refresh_sessions (id, user_id, expires_at, created_at)
       VALUES ($1, $2, $3, $4)`, [session.id, session.user_id, session.expires_at, session.created_at]);
    },
    async findValid(id) {
        const r = await (0, connection_1.getPool)().query(`SELECT id, user_id, expires_at, created_at FROM refresh_sessions
       WHERE id = $1 AND revoked_at IS NULL AND expires_at > now()`, [id]);
        if (!r.rows[0]) {
            return null;
        }
        const row = r.rows[0];
        return {
            id: String(row.id),
            user_id: String(row.user_id),
            expires_at: row.expires_at.toISOString(),
            created_at: row.created_at.toISOString(),
        };
    },
    async revoke(id) {
        await (0, connection_1.getPool)().query(`UPDATE refresh_sessions SET revoked_at = now()
       WHERE id = $1 AND revoked_at IS NULL`, [id]);
    },
};
