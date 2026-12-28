#!/usr/bin/env node
// 备份知径数据库：用 VACUUM INTO 生成一致性快照到 data/backups/app-YYYYMMDD-HHmmss.db，
// 然后只保留最近 N 份（默认 14，可用 --keep N 或环境变量 BACKUP_KEEP 调整）。
//
// 用法：
//   node scripts/backup-db.mjs            # 本机：DATA_DIR 默认 ./data
//   docker compose exec -T app node scripts/backup-db.mjs   # Docker 部署（容器内 DATA_DIR=/app/data）
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const args = process.argv.slice(2);
let keep = Number(process.env.BACKUP_KEEP || 14);
const keepIdx = args.indexOf("--keep");
if (keepIdx !== -1) keep = Number(args[keepIdx + 1]);
if (!Number.isInteger(keep) || keep < 1) {
  console.error("[backup] 保留份数需为不小于 1 的整数，例如 --keep 14");
  process.exit(1);
}

const dataDir = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data"));
const dbFile = path.join(dataDir, "app.db");
const backupDir = path.join(dataDir, "backups");

if (!fs.existsSync(dbFile)) {
  console.error(`[backup] 找不到数据库文件：${dbFile}`);
  process.exit(1);
}
fs.mkdirSync(backupDir, { recursive: true });

const pad = (n) => String(n).padStart(2, "0");
const d = new Date();
const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
let target = path.join(backupDir, `app-${stamp}.db`);
for (let i = 2; fs.existsSync(target); i++) target = path.join(backupDir, `app-${stamp}-${i}.db`);

const db = new DatabaseSync(dbFile);
try {
  db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
} finally {
  db.close();
}

const sizeKb = (fs.statSync(target).size / 1024).toFixed(1);
console.log(`[backup] 已备份：${target}（${sizeKb} KB）`);

const backups = fs
  .readdirSync(backupDir)
  .filter((f) => /^app-.*\.db$/.test(f))
  .sort()
  .reverse();
for (const f of backups.slice(keep)) {
  fs.unlinkSync(path.join(backupDir, f));
  console.log(`[backup] 已清理旧备份：${f}`);
}
console.log(`[backup] 当前保留 ${Math.min(backups.length, keep)} 份备份（上限 ${keep} 份）`);
