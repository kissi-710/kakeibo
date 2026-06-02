# 家計簿 & 在庫管理システム

日々の収支記録と、備蓄品・日用品の在庫管理を一元化するローカル Web アプリです。

## 技術スタック

| 役割 | 技術 |
|------|------|
| フロントエンド | HTML + CSS + TypeScript → Vue.js (CDN) |
| バックエンド | Node.js (Express) |
| データベース | SQLite (`data/database.sqlite`) |
| DB ドライバ | sqlite3 + sqlite (Promise ラッパー) |
| データ分析連携 | CSV 出力 → Microsoft Excel |

## フォルダ構成

```
/
├── dist/               # ビルド済みフロントエンド
│   ├── index.html
│   ├── style.css
│   └── main.js
├── src/
│   └── main.ts         # TypeScript ソース
├── server/
│   └── server.js       # Express サーバー・API 定義
├── scripts/
│   └── init-db.js      # DB 初期化スクリプト（Node.js 版）
├── data/
│   ├── init.sql            # DB 初期化 SQL
│   └── database.sqlite     # SQLite データベース（要作成）
├── output/             # CSV 出力先（自動生成）
├── package.json
└── tsconfig.json
```

## セットアップ手順

### 1. 依存パッケージのインストール

```bash
npm install --nodedir=/usr
```

> **`--nodedir=/usr` について**
> ネイティブモジュール（sqlite3）のビルドにシステムの Node.js ヘッダーを使用します。
> ヘッダーが別の場所にある場合は `node -e "console.log(process.execPath)"` で確認し、
> 適宜パスを調整してください。

### 2. データベースの作成 ⚠️ 必須

**方法 A: sqlite3 コマンドがある場合**

```bash
sqlite3 data/database.sqlite < data/init.sql
```

**方法 B: sqlite3 コマンドがない場合（npm スクリプト）**

```bash
npm run init-db
```

### 3. サーバーの起動

```bash
npm start
```

ブラウザで `http://localhost:3000` を開いてください。

### 4. TypeScript の再ビルド（src/main.ts を編集した場合）

```bash
npm run build
```

---

## 使い方

### 通常入力（収支の記録）

1. **通常入力** タブを選択
2. 日付・区分（支出/収入）・大分類・小分類・支払い方法・金額を入力
3. 「在庫を同時追加する」をONにすると在庫追加欄が表示される
4. **保存する** ボタンで送信

### 在庫消費の記録

1. **在庫消費** タブを選択
2. 日付・品名（セレクト）・消費数量を入力
3. **消費を記録** ボタンで送信

### 在庫品目の新規追加

品名セレクト横の **＋** ボタン → 品名・単位を入力して追加

### CSV 出力

右上の **CSV 出力** ボタン → `output/YYYY-MM-DD.csv` が生成されます。
Excel で開くと文字化けせずに読み込めます（BOM 付き UTF-8）。

---

## API 一覧

| メソッド | パス | 内容 |
|----------|------|------|
| GET  | `/api/inventory-items`  | 在庫マスター一覧取得 |
| POST | `/api/ledger`           | 収支登録（在庫追加オプション付き） |
| POST | `/api/consume`          | 在庫消費登録 |
| POST | `/api/inventory-items`  | 在庫品目新規追加 |
| POST | `/api/export-csv`       | CSV 出力 |

### POST /api/ledger リクエスト例

```json
{
  "ledger": {
    "date": "2025-06-01",
    "kubun": "支出",
    "category_major": "日用品",
    "category_minor": "洗剤・消耗品",
    "payment": "現金",
    "amount": 498,
    "memo": "スーパーで購入"
  },
  "inventory": {
    "item_id": 1,
    "quantity": 2,
    "memo": "洗濯用洗剤 2 袋補充"
  }
}
```

### POST /api/consume リクエスト例

```json
{
  "date": "2025-06-01",
  "item_id": 3,
  "quantity": 1,
  "memo": "使い切り"
}
```

---

## Raspberry Pi への移行

Node.js のみの構成なので移行はシンプルです。

```bash
# Pi 上で
git clone <this-repo>
cd kakeibo
npm install --nodedir=/usr
npm run init-db   # または既存 database.sqlite をコピー
npm start
```

LAN 内からアクセスするには、nginx でリバースプロキシするか、
`app.listen(PORT, '0.0.0.0', ...)` でバインドアドレスを開放してください。
