-- ============================================================
--  家計簿 & 在庫管理システム  DB 初期化スクリプト
--
--  実行方法（sqlite3 コマンドがある場合）:
--    sqlite3 data/database.sqlite < data/init.sql
--
--  sqlite3 コマンドがない場合は npm run init-db を使用:
--    npm run init-db
-- ============================================================

PRAGMA foreign_keys = ON;

-- ── 収支（家計簿）テーブル ────────────────────────────────────
CREATE TABLE IF NOT EXISTS ledger (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    date           TEXT    NOT NULL,           -- YYYY-MM-DD
    kubun          TEXT    NOT NULL,           -- 支出 / 収入
    category_major TEXT    NOT NULL DEFAULT '',
    category_minor TEXT    NOT NULL DEFAULT '',
    payment        TEXT    NOT NULL DEFAULT '',
    amount         INTEGER NOT NULL,
    memo           TEXT    NOT NULL DEFAULT '',
    created_at     TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- ── 在庫マスターテーブル ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory_master (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT    NOT NULL UNIQUE,       -- 在庫品名（一意）
    current_qty REAL    NOT NULL DEFAULT 0,   -- 現在の残り数量
    unit        TEXT    NOT NULL DEFAULT '個'  -- 個 / g / 回分 など
);

-- ── 在庫履歴テーブル ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS inventory_history (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    date       TEXT    NOT NULL,               -- YYYY-MM-DD
    item_id    INTEGER NOT NULL REFERENCES inventory_master(id),
    action     TEXT    NOT NULL,               -- 追加 / 消費
    quantity   REAL    NOT NULL,
    memo       TEXT    NOT NULL DEFAULT '',
    created_at TEXT    NOT NULL DEFAULT (datetime('now', 'localtime'))
);

-- ── インデックス ──────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_ledger_date      ON ledger(date);
CREATE INDEX IF NOT EXISTS idx_inv_history_date ON inventory_history(date);
CREATE INDEX IF NOT EXISTS idx_inv_history_item ON inventory_history(item_id);

-- ── サンプルデータ（不要なら削除して OK）─────────────────────
INSERT OR IGNORE INTO inventory_master (name, current_qty, unit) VALUES
    ('洗濯用洗剤',        3, '袋'),
    ('トイレットペーパー', 12, '個'),
    ('シャンプー',         1, '本'),
    ('お米',               5, 'kg');
