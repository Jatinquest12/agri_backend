"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.userRepository = void 0;
const connection_1 = require("../connection");
const mapRow = (row) => ({
    id: String(row.id),
    phone: String(row.phone),
    role: row.role,
    name: row.name ? String(row.name) : undefined,
    created_at: row.created_at.toISOString(),
});
exports.userRepository = {
    async findById(id) {
        const r = await (0, connection_1.getPool)().query("SELECT id, phone, role, name, created_at FROM app_users WHERE id = $1", [id]);
        return r.rows[0] ? mapRow(r.rows[0]) : null;
    },
    async findByPhone(phone) {
        const r = await (0, connection_1.getPool)().query("SELECT id, phone, role, name, created_at FROM app_users WHERE phone = $1", [phone]);
        return r.rows[0] ? mapRow(r.rows[0]) : null;
    },
    async insert(user) {
        await (0, connection_1.getPool)().query(`INSERT INTO app_users (id, phone, role, name, created_at)
       VALUES ($1, $2, $3, $4, $5)`, [user.id, user.phone, user.role, user.name ?? null, user.created_at]);
    },
};
