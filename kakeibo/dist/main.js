"use strict";
// ── 区分別 大分類 → 小分類マップ ─────────────────────────────
const EXPENSE_MAP = {
    食費: ["食料品（自炊）", "外食", "カフェ・軽食", "お弁当", "お菓子・飲料", "その他食費"],
    日用品: ["洗剤・消耗品", "衛生用品", "キッチン用品", "ペット用品", "その他日用品"],
    交通費: ["電車・バス", "タクシー", "駐車場・高速", "ガソリン", "その他交通費"],
    医療費: ["病院・クリニック", "薬局・OTC", "歯科", "その他医療費"],
    光熱費: ["電気", "ガス", "水道", "その他光熱費"],
    通信費: ["スマホ", "インターネット", "NHK受信料", "その他通信費"],
    保険料: ["生命保険", "医療保険", "火災保険", "自動車保険", "その他保険"],
    税金: ["所得税", "住民税", "固定資産税", "自動車税", "その他税金"],
    教育費: ["授業料", "塾・習い事", "書籍・教材", "その他教育費"],
    娯楽費: ["趣味・レジャー", "旅行", "外出・観光", "サブスク", "その他娯楽"],
    被服費: ["衣類", "靴・バッグ", "クリーニング", "その他被服"],
    住居費: ["家賃", "管理費", "修繕・リフォーム", "その他住居"],
    その他支出: ["使途不明", "交際費", "冠婚葬祭", "寄付", "その他"],
};
const INCOME_MAP = {
    給与収入: ["月給・賞与", "残業代", "その他給与"],
    事業収入: ["フリーランス", "副業", "その他事業収入"],
    資産収入: ["株式配当", "不動産収入", "利子", "その他資産収入"],
    一時収入: ["売却益", "保険金", "給付金・補助金", "その他一時収入"],
    その他収入: ["家族からの受取", "その他"],
};
// ── ユーティリティ ────────────────────────────────────────────
function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}
function emptyLedger() {
    return {
        date: todayStr(), kubun: "支出",
        category_major: "", category_minor: "",
        payment: "現金", amount: "", memo: "",
    };
}
function emptyInventoryAdd() {
    return { item_id: "", quantity: "", memo: "" };
}
// ── Vue アプリ ────────────────────────────────────────────────
Vue.createApp({
    data() {
        return {
            mode: "normal",
            ledger: emptyLedger(),
            addInventory: false,
            inventoryAdd: emptyInventoryAdd(),
            consume: {
                date: todayStr(), item_id: "",
                quantity: "", memo: "",
            },
            inventoryItems: [],
            showAddItemModal: false,
            showCsvModal: false,
            csvFiles: [],
            newItem: { name: "", unit: "個" },
            message: "",
            messageType: "success",
            loading: false,
        };
    },
    computed: {
        // 区分に応じた大分類マップを返す
        currentCategoryMap() {
            return this.ledger.kubun === "収入" ? INCOME_MAP : EXPENSE_MAP;
        },
        categoryMajorOptions() {
            return Object.keys(this.currentCategoryMap);
        },
        minorCategories() {
            var _a;
            return (_a = this.currentCategoryMap[this.ledger.category_major]) !== null && _a !== void 0 ? _a : [];
        },
    },
    watch: {
        // 区分が変わったら大分類・小分類をリセット
        "ledger.kubun"() {
            this.ledger.category_major = "";
            this.ledger.category_minor = "";
        },
        // 大分類が変わったら小分類をリセット
        "ledger.category_major"() {
            this.ledger.category_minor = "";
        },
    },
    mounted() {
        this.fetchInventoryItems();
    },
    methods: {
        async fetchInventoryItems() {
            const self = this;
            try {
                const res = await fetch("/api/inventory-items");
                if (!res.ok)
                    throw new Error(`サーバーエラー (${res.status})`);
                self.inventoryItems = (await res.json());
            }
            catch (e) {
                self.showMessage("在庫データの取得に失敗しました: " + e.message, "error");
            }
        },
        async submitLedger() {
            const self = this;
            if (!self.ledger.amount || Number(self.ledger.amount) <= 0) {
                return self.showMessage("金額を入力してください", "error");
            }
            if (self.addInventory) {
                if (!self.inventoryAdd.item_id) {
                    return self.showMessage("在庫品目を選択してください", "error");
                }
                if (!self.inventoryAdd.quantity || Number(self.inventoryAdd.quantity) <= 0) {
                    return self.showMessage("在庫の追加数量を入力してください", "error");
                }
            }
            const payload = {
                ledger: Object.assign({}, self.ledger),
            };
            if (self.addInventory) {
                payload.inventory = Object.assign({}, self.inventoryAdd);
            }
            self.loading = true;
            try {
                const res = await fetch("/api/ledger", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });
                const data = await res.json();
                if (res.ok) {
                    self.showMessage("保存しました ✓", "success");
                    self.ledger = emptyLedger();
                    self.addInventory = false;
                    self.inventoryAdd = emptyInventoryAdd();
                    await self.fetchInventoryItems();
                }
                else {
                    self.showMessage("エラー: " + data.error, "error");
                }
            }
            catch (e) {
                self.showMessage("通信エラー: " + e.message, "error");
            }
            finally {
                self.loading = false;
            }
        },
        async submitConsume() {
            const self = this;
            if (!self.consume.date) {
                return self.showMessage("日付を入力してください", "error");
            }
            if (!self.consume.item_id) {
                return self.showMessage("品目を選択してください", "error");
            }
            if (!self.consume.quantity || Number(self.consume.quantity) <= 0) {
                return self.showMessage("消費数量を入力してください", "error");
            }
            self.loading = true;
            try {
                const res = await fetch("/api/consume", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(Object.assign({}, self.consume)),
                });
                const data = await res.json();
                if (res.ok) {
                    self.showMessage("消費を記録しました ✓", "success");
                    self.consume.quantity = "";
                    self.consume.memo = "";
                    await self.fetchInventoryItems();
                }
                else {
                    self.showMessage("エラー: " + data.error, "error");
                }
            }
            catch (e) {
                self.showMessage("通信エラー: " + e.message, "error");
            }
            finally {
                self.loading = false;
            }
        },
        async addNewItem() {
            const self = this;
            if (!self.newItem.name || !self.newItem.name.trim()) {
                return self.showMessage("品名を入力してください", "error");
            }
            if (!self.newItem.unit) {
                return self.showMessage("単位を選択してください", "error");
            }
            try {
                const res = await fetch("/api/inventory-items", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(self.newItem),
                });
                const data = await res.json();
                if (res.ok) {
                    self.showMessage("品目を追加しました ✓", "success");
                    self.newItem = { name: "", unit: "個" };
                    self.showAddItemModal = false;
                    await self.fetchInventoryItems();
                }
                else {
                    self.showMessage("エラー: " + data.error, "error");
                }
            }
            catch (e) {
                self.showMessage("通信エラー: " + e.message, "error");
            }
        },
        // CSV を生成してダウンロードモーダルを開く
        async exportCSV() {
            const self = this;
            self.loading = true;
            try {
                const res = await fetch("/api/export-csv", { method: "POST" });
                const data = await res.json();
                if (res.ok) {
                    await self.fetchCsvFiles();
                    self.showCsvModal = true;
                }
                else {
                    self.showMessage("CSV 出力エラー: " + data.error, "error");
                }
            }
            catch (e) {
                self.showMessage("通信エラー: " + e.message, "error");
            }
            finally {
                self.loading = false;
            }
        },
        // output/ フォルダのCSVファイル一覧を取得
        async fetchCsvFiles() {
            const self = this;
            try {
                const res = await fetch("/api/csv-files");
                if (!res.ok)
                    throw new Error(`サーバーエラー (${res.status})`);
                self.csvFiles = (await res.json());
            }
            catch (e) {
                self.showMessage("ファイル一覧の取得に失敗しました: " + e.message, "error");
            }
        },
        // CSVダウンロードモーダルを開く（出力せず一覧のみ）
        async openCsvModal() {
            const self = this;
            await self.fetchCsvFiles();
            self.showCsvModal = true;
        },
        showMessage(msg, type) {
            const self = this;
            self.message = msg;
            self.messageType = type;
            setTimeout(() => { self.message = ""; }, 4000);
        },
        unitLabel(id) {
            const self = this;
            const item = self.inventoryItems.find(i => i.id === Number(id));
            return item ? item.unit : "";
        },
        formatFileSize(bytes) {
            if (bytes < 1024)
                return `${bytes} B`;
            return `${(bytes / 1024).toFixed(1)} KB`;
        },
    },
}).mount("#app");
//# sourceMappingURL=main.js.map