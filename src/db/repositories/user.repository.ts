import { getPool } from "../connection";
import type { AppUser } from "../../types/domain";

const mapRow = (row: Record<string, unknown>): AppUser => ({
  id: String(row.id),
  phone: String(row.phone),
  role: row.role as AppUser["role"],
  name: row.name ? String(row.name) : undefined,
  created_at: (row.created_at as Date).toISOString(),
});

export const userRepository = {
  async findById(id: string): Promise<AppUser | null> {
    const r = await getPool().query(
      "SELECT id, phone, role, name, created_at FROM app_users WHERE id = $1",
      [id],
    );
    return r.rows[0] ? mapRow(r.rows[0]) : null;
  },

  async findByPhone(phone: string): Promise<AppUser | null> {
    const r = await getPool().query(
      "SELECT id, phone, role, name, created_at FROM app_users WHERE phone = $1",
      [phone],
    );
    return r.rows[0] ? mapRow(r.rows[0]) : null;
  },

  async insert(user: AppUser): Promise<void> {
    await getPool().query(
      `INSERT INTO app_users (id, phone, role, name, created_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [user.id, user.phone, user.role, user.name ?? null, user.created_at],
    );
  },

  async updateRole(id: string, role: AppUser["role"]): Promise<void> {
    await getPool().query("UPDATE app_users SET role = $2 WHERE id = $1", [
      id,
      role,
    ]);
  },
};
