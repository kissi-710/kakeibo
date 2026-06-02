// scripts/init-db.js
// sqlite3 コマンドが使えない環境向けの DB 初期化スクリプト
// 使い方: npm run init-db
"use strict";

const { open } = require("sqlite");
const sqlite3  = require("sqlite3");
const fs       = require("fs");
const path     = require("path");

const DB_PATH = path.join(__dirname, "../data/database.sqlite");

async function main() {
  if (fs.existsSync(DB_PATH)) {
    console.log(`既存の DB が見つかりました: ${DB_PATH}`);
    console.log("上書きする場合は先に data/database.sqlite を削除してください。");
    process.exit(0);
  }

  console.log(`DB を作成します: ${DB_PATH}`);
  const db = await open({ filename: DB_PATH, driver: sqlite3.Database });

  await db.run("PRAGMA foreign_keys = ON");

  await db.exec(`
    CREATE TABLE IF NOT EXISTS ledger (
        id             INTEGER PRIMARY KEY AUTOINCREMENT,
        date           TEXT    NOT NULL,
        kubun          TEXT    NOT NULL,
        category_major TEXT    NOT NULL DEFAULT '',
        category_minor TEXT    NOT NULL DEFAULT '',
        payment        TEXT    NOT NULL DEFAULT '',
        amount         INTEGER NOT NULL,
        memo           TEXT    NOT NULL DEFAULT '',
        created_at     TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS inventory_master (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        name        TEXT    NOT NULL UNIQUE,
        current_qty REAL    NOT NULL DEFAULT 0,
        unit        TEXT    NOT NULL DEFAULT '個'
    );

    CREATE TABLE IF NOT EXISTS inventory_history (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        date       TEXT    NOT NULL,
        item_id    INTEGER NOT NULL REFERENCES inventory_master(id),
        action     TEXT    NOT NULL,
        quantity   REAL    NOT NULL,
        memo       TEXT    NOT NULL DEFAULT '',
        created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_ledger_date      ON ledger(date);
    CREATE INDEX IF NOT EXISTS idx_inv_history_date ON inventory_history(date);
    CREATE INDEX IF NOT EXISTS idx_inv_history_item ON inventory_history(item_id);

    INSERT OR IGNORE INTO inventory_master (name, current_qty, unit) VALUES
        ('洗濯用洗剤',         3, '袋'),
        ('トイレットペーパー', 12, '個'),
        ('シャンプー',          1, '本'),
        ('お米',                5, 'kg');
  `);

  await db.close();
  console.log("DB の初期化が完了しました。");
  console.log("npm start でサーバーを起動できます。");
}

main().catch(e => {
  console.error("初期化に失敗しました:", e.message);
  process.exit(1);
});
