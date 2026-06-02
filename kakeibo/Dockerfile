# ─────────────────────────────────────────────────────────────
#  家計簿 & 在庫管理システム
#  対応アーキテクチャ: linux/amd64, linux/arm64 (Raspberry Pi 4/5)
#                      linux/arm/v7 (Raspberry Pi 3)
#
#  Alpine は Python 3.12 で distutils が削除されており
#  node-gyp (sqlite3 ネイティブビルド) が失敗するため
#  Debian slim ベースを使用する
# ─────────────────────────────────────────────────────────────

FROM node:20-bookworm-slim

# sqlite3 のネイティブビルドに必要なツール（Debian 版）
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./

# sqlite3 をここでコンテナ内ネイティブビルド
RUN npm install --omit=dev

# アプリ本体をコピー
COPY dist/    ./dist/
COPY server/  ./server/
COPY scripts/ ./scripts/
COPY data/init.sql ./data/init.sql

RUN mkdir -p /app/data /app/output

EXPOSE 3000

# DB が未作成なら自動初期化してから起動
CMD ["sh", "-c", "if [ ! -f /app/data/database.sqlite ]; then echo '[init] DBを初期化します...' && node scripts/init-db.js; fi && node server/server.js"]
