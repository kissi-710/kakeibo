// server/server.js
"use strict";

const express  = require("express");
const path     = require("path");
const fs       = require("fs");
const { open } = require("sqlite");
const sqlite3  = require("sqlite3");

const app      = express();
const PORT     = 3000;
const DB_PATH  = path.join(__dirname, "../data/database.sqlite");
const OUT_DIR  = path.join(__dirname, "../output");
const DIST_DIR = path.join(__dirname, "../dist");

// ── 起動時チェック ─────────────────────────────────────────────
if (!fs.existsSync(DB_PATH)) {
  console.error(
    `[ERROR] データベースが見つかりません: ${DB_PATH}\n` +
    `先に以下を実行して database.sqlite を作成してください:\n` +
    `  npm run init-db`
  );
  process.exit(1);
}

if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

// ── DB 接続（シングルトン・初期化を Promise で直列化）────────
// BUG FIX #5: 同時リクエストによる二重初期化を防ぐため、
//             初期化中は同じ Promise を返す
let _db = null;
let _dbPromise = null;

async function getDb() {
  if (_db) return _db;
  if (_dbPromise) return _dbPromise;   // 初期化中は待機

  _dbPromise = open({ filename: DB_PATH, driver: sqlite3.Database }).then(async db => {
    await db.run("PRAGMA journal_mode = WAL");
    await db.run("PRAGMA foreign_keys = ON");
    _db = db;
    _dbPromise = null;
    return db;
  });
  return _dbPromise;
}

// ── ミドルウェア ───────────────────────────────────────────────
app.use(express.json());
app.use(express.static(DIST_DIR));

// ── GET /api/inventory-items  在庫マスター一覧 ─────────────────
app.get("/api/inventory-items", async (req, res) => {
  try {
    const db   = await getDb();
    const rows = await db.all(
      "SELECT id, name, current_qty, unit FROM inventory_master ORDER BY name"
    );
    res.json(rows);
  } catch (e) {
    console.error("[GET /api/inventory-items]", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/ledger  収支登録（在庫追加オプション付き）─────────
app.post("/api/ledger", async (req, res) => {
  const { ledger, inventory } = req.body;

  // バリデーション
  if (!ledger || !ledger.date || !ledger.kubun || ledger.amount == null) {
    return res.status(400).json({ error: "収支データが不正です" });
  }
  if (Number(ledger.amount) <= 0) {
    return res.status(400).json({ error: "金額は1以上で入力してください" });
  }

  // BUG FIX #4: 在庫追加ONで品目・数量が未入力の場合は明示的にエラーにする
  if (inventory !== undefined) {
    if (!inventory.item_id) {
      return res.status(400).json({ error: "在庫追加：品目を選択してください" });
    }
    if (!inventory.quantity || Number(inventory.quantity) <= 0) {
      return res.status(400).json({ error: "在庫追加：数量を入力してください" });
    }
  }

  const db = await getDb();
  try {
    await db.run("BEGIN");

    await db.run(
      `INSERT INTO ledger
         (date, kubun, category_major, category_minor, payment, amount, memo)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        ledger.date,
        ledger.kubun,
        ledger.category_major || "",
        ledger.category_minor || "",
        ledger.payment        || "",
        ledger.amount,
        ledger.memo           || "",
      ]
    );

    if (inventory && inventory.item_id && inventory.quantity) {
      await db.run(
        `INSERT INTO inventory_history (date, item_id, action, quantity, memo)
         VALUES (?, ?, '追加', ?, ?)`,
        [ledger.date, inventory.item_id, inventory.quantity, inventory.memo || ""]
      );
      await db.run(
        "UPDATE inventory_master SET current_qty = current_qty + ? WHERE id = ?",
        [inventory.quantity, inventory.item_id]
      );
    }

    await db.run("COMMIT");
    res.json({ ok: true });
  } catch (e) {
    await db.run("ROLLBACK").catch(() => {});
    console.error("[POST /api/ledger]", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/consume  在庫消費登録 ───────────────────────────
app.post("/api/consume", async (req, res) => {
  const { date, item_id, quantity, memo } = req.body;

  // BUG FIX #6: date のバリデーション追加
  if (!date) {
    return res.status(400).json({ error: "日付を入力してください" });
  }
  if (!item_id) {
    return res.status(400).json({ error: "品目を選択してください" });
  }
  if (quantity == null || Number(quantity) <= 0) {
    return res.status(400).json({ error: "消費数量は1以上で入力してください" });
  }

  const db = await getDb();
  try {
    // BUG FIX #1: 在庫マイナス防止チェック
    const item = await db.get(
      "SELECT current_qty, name, unit FROM inventory_master WHERE id = ?",
      [item_id]
    );
    if (!item) {
      return res.status(404).json({ error: "指定された品目が見つかりません" });
    }
    if (item.current_qty < Number(quantity)) {
      return res.status(400).json({
        error: `在庫不足です（現在の残数: ${item.current_qty}${item.unit}）`
      });
    }

    await db.run("BEGIN");

    await db.run(
      `INSERT INTO inventory_history (date, item_id, action, quantity, memo)
       VALUES (?, ?, '消費', ?, ?)`,
      [date, item_id, quantity, memo || ""]
    );
    await db.run(
      "UPDATE inventory_master SET current_qty = current_qty - ? WHERE id = ?",
      [quantity, item_id]
    );

    await db.run("COMMIT");
    res.json({ ok: true });
  } catch (e) {
    await db.run("ROLLBACK").catch(() => {});
    console.error("[POST /api/consume]", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/inventory-items  在庫品目新規追加 ────────────────
app.post("/api/inventory-items", async (req, res) => {
  const { name, unit } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: "品名を入力してください" });
  }
  if (!unit) {
    return res.status(400).json({ error: "単位を選択してください" });
  }

  try {
    const db     = await getDb();
    const result = await db.run(
      "INSERT INTO inventory_master (name, current_qty, unit) VALUES (?, 0, ?)",
      [name.trim(), unit]
    );
    res.json({ ok: true, id: result.lastID });
  } catch (e) {
    console.error("[POST /api/inventory-items]", e.message);
    if (e.message.includes("UNIQUE")) {
      return res.status(409).json({ error: `「${name}」はすでに登録されています` });
    }
    res.status(500).json({ error: e.message });
  }
});

// ── POST /api/export-csv  CSV 出力 ────────────────────────────
app.post("/api/export-csv", async (req, res) => {
  // BUG FIX #8: セクション区切り行を廃止し、シート相当をファイル名で区別
  //             収支と在庫履歴を別ファイルに出力する
  const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD (ローカル時刻)

  try {
    const db = await getDb();

    const ledgerRows = await db.all(`
      SELECT
        date           AS 日付,
        kubun          AS 区分,
        category_major AS 大分類,
        category_minor AS 小分類,
        payment        AS 支払い方法,
        amount         AS 金額,
        memo           AS メモ
      FROM ledger
      ORDER BY date, id
    `);

    const historyRows = await db.all(`
      SELECT
        h.date        AS 日付,
        m.name        AS 在庫品名,
        h.action      AS アクション,
        h.quantity    AS 変動量,
        m.current_qty AS 現在残数,
        m.unit        AS 単位,
        h.memo        AS メモ
      FROM inventory_history h
      JOIN inventory_master m ON h.item_id = m.id
      ORDER BY h.date, h.id
    `);

    // 正規の CSV (RFC 4180 準拠)
    const toCSV = (rows) => {
      if (!rows.length) return Object.keys(rows[0] ?? {}).join(",") || "";
      const header = Object.keys(rows[0]).join(",");
      const body   = rows.map(r =>
        Object.values(r).map(v => {
          const s = (v === null || v === undefined) ? "" : String(v);
          return s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")
            ? `"${s.replace(/"/g, '""')}"`
            : s;
        }).join(",")
      ).join("\r\n");
      return header + "\r\n" + body;
    };

    const bom = Buffer.from([0xef, 0xbb, 0xbf]);

    // 収支CSV
    const ledgerFile = `${today}_収支.csv`;
    fs.writeFileSync(
      path.join(OUT_DIR, ledgerFile),
      Buffer.concat([bom, Buffer.from(toCSV(ledgerRows), "utf8")])
    );

    // 在庫履歴CSV
    const historyFile = `${today}_在庫履歴.csv`;
    fs.writeFileSync(
      path.join(OUT_DIR, historyFile),
      Buffer.concat([bom, Buffer.from(toCSV(historyRows), "utf8")])
    );

    res.json({ ok: true, files: [ledgerFile, historyFile] });
  } catch (e) {
    console.error("[POST /api/export-csv]", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── GET /api/csv-files  出力済みCSVファイル一覧 ────────────────
app.get("/api/csv-files", (req, res) => {
  try {
    if (!fs.existsSync(OUT_DIR)) {
      return res.json([]);
    }
    const files = fs.readdirSync(OUT_DIR)
      .filter(f => f.endsWith(".csv"))
      .map(f => {
        const stat = fs.statSync(path.join(OUT_DIR, f));
        return {
          filename: f,
          size: stat.size,
          mtime: stat.mtime.toLocaleDateString("ja-JP", {
            year: "numeric", month: "2-digit", day: "2-digit",
            hour: "2-digit", minute: "2-digit",
          }),
        };
      })
      .sort((a, b) => b.filename.localeCompare(a.filename)); // 新しい順
    res.json(files);
  } catch (e) {
    console.error("[GET /api/csv-files]", e.message);
    res.status(500).json({ error: e.message });
  }
});

// ── GET /api/csv-files/:filename  CSVファイルダウンロード ───────
app.get("/api/csv-files/:filename", (req, res) => {
  const filename = path.basename(req.params.filename); // パストラバーサル防止
  if (!filename.endsWith(".csv")) {
    return res.status(400).json({ error: "不正なファイル名です" });
  }
  const filePath = path.join(OUT_DIR, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "ファイルが見つかりません" });
  }
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.sendFile(filePath);
});

// ── SPA フォールバック ─────────────────────────────────────────
app.get("*", (req, res) => {
  res.sendFile(path.join(DIST_DIR, "index.html"));
});

// ── サーバー起動 ───────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`[家計簿サーバー] http://localhost:${PORT} で起動中`);
  console.log(`[DB] ${DB_PATH}`);
});
