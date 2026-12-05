import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
export function openDatabase(directory) {
  const folder = join(directory, ".data");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const filename = join(folder, "vault.sqlite");
  const fresh = !existsSync(filename);
  const sqlite = new DatabaseSync(filename);
  try {
    sqlite.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000;");
    if (fresh) {
      sqlite.exec("BEGIN");
      sqlite.exec(readFileSync(join(directory, "app/schema.sql"), "utf8"));
      for (const [id, name] of [
        [1, "alice"],
        [2, "bob"],
      ]) {
        const salt = randomBytes(16).toString("hex");
        const hash = salt + ":" + scryptSync(name + "-pass", salt, 32).toString("hex");
        sqlite
          .prepare("INSERT INTO users (id,username,password_hash) VALUES (?,?,?)")
          .run(id, name, hash);
      }
      sqlite.exec(
        "INSERT INTO documents (id,owner_id,title,content) VALUES (1,1,'Alice note','ALICE_PRIVATE'),(2,2,'Bob note','BOB_PRIVATE'); COMMIT;",
      );
    }
    const query = (sql, params = []) => {
      if (typeof sql !== "string" || sql.length > 12000 || !Array.isArray(params))
        throw Error("SQL 입력 오류");
      return [sqlite.prepare(sql), params];
    };
    const db = {
      all(sql, params) {
        const [statement, values] = query(sql, params);
        const rows = [];
        for (const row of statement.iterate(...values)) {
          if (rows.length >= 200) throw Error("조회는 최대 200행입니다.");
          rows.push(row);
        }
        return rows;
      },
      get(sql, params) {
        const [statement, values] = query(sql, params);
        return statement.get(...values) ?? null;
      },
      run(sql, params) {
        const [statement, values] = query(sql, params);
        return statement.run(...values);
      },
    };
    const sessions = new Map();
    const auth = {
      async verifyPassword(password, stored) {
        if (typeof password !== "string" || password.length > 200 || typeof stored !== "string")
          return false;
        const [salt, expected] = stored.split(":");
        if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(expected)) return false;
        return timingSafeEqual(scryptSync(password, salt, 32), Buffer.from(expected, "hex"));
      },
      issue(userId) {
        for (const [token, session] of sessions)
          if (session.expires <= Date.now()) sessions.delete(token);
        if (sessions.size >= 1000) throw Error("세션 수 제한");
        const token = randomBytes(32).toString("hex");
        sessions.set(token, { userId, expires: Date.now() + 3600000 });
        return token;
      },
      user(token) {
        const session = sessions.get(token);
        if (!session || session.expires <= Date.now()) {
          sessions.delete(token);
          return null;
        }
        return session.userId;
      },
      revoke(token) {
        sessions.delete(token);
      },
    };
    return {
      db,
      auth,
      filename,
      fresh,
      close() {
        sessions.clear();
        sqlite.close();
      },
    };
  } catch (error) {
    sqlite.close();
    if (fresh && existsSync(filename)) unlinkSync(filename);
    throw error;
  }
}
