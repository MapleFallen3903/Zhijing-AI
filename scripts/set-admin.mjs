#!/usr/bin/env node
// 将已有账号设为平台管理员（可重复执行）：
//   node scripts/set-admin.mjs <用户名>
// Docker 部署：docker compose exec -T app node scripts/set-admin.mjs <用户名>
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const username = process.argv[2];
if (!username) {
  console.error("用法：node scripts/set-admin.mjs <用户名>");
  process.exit(1);
}
const dataDir = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
const dbFile = path.join(dataDir, "app.db");
if (!fs.existsSync(dbFile)) {
  console.error(`找不到数据库文件：${dbFile}`);
  process.exit(1);
}
const db = new DatabaseSync(dbFile);
const row = db.prepare("SELECT id, username, display_name, is_admin FROM users WHERE username = ?").get(username);
if (!row) {
  console.error(`未找到用户：${username}`);
  db.close();
  process.exit(1);
}
if (row.is_admin !== 1) db.prepare("UPDATE users SET is_admin = 1 WHERE id = ?").run(row.id);
console.log(`已设为平台管理员：${row.username}（${row.display_name}），可用该账号登录网页端 /login 进入管理后台。`);
db.close();
