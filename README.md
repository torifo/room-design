# 部屋レイアウト [Beta]

<!-- tech-stack:start (auto-generated) -->
<p align="center">
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
</p>
<!-- tech-stack:end -->

ブラウザ上で部屋のレイアウトを直感的にシミュレートできる 2D Web アプリです。  
サーバー不要・バックエンドなし。LocalStorage に保存するため、インストール不要でそのまま使えます。

🔗 **[デモを開く](https://torifo.github.io/room-design/)**

---

## できること

- **部屋のベース設定** — 部屋名・縦横サイズ（cm単位）を入力すると、実寸比率で床が Canvas に描画される
- **部屋の追加と切り替え** — 部屋を増やして一覧から切り替え、選んだ部屋を並べて表示
- **家具の配置** — 本棚・つくえ・折りたたみ机・テレビ台・クッション・Yogibo を追加可能
- **家具・器具の新規追加** — 照明器具など一覧に無いものを、名前・形（四角 / 円 / 楕円）・大きさ・色を決めて追加
- **ドラッグ＆ドロップ移動** — 家具をそのまま引っ張って位置を調整
- **リサイズ・回転** — Transformer（バウンディングボックス）で直感的に操作。位置・大きさ・向きは数字でも入力できる
- **削除** — 選択した家具を削除ボタン or Delete キーで削除。部屋は「部屋一覧」から削除（最後の 1 つは残る）
- **元に戻す** — 削除した直後に出る「元に戻す」か、⌘Z（Windows は Ctrl+Z）で、消した家具・部屋が元の場所に戻る
- **自動保存** — 配置状態を LocalStorage に保存（リロードしても復元）
- **画像保存** — 表示中のレイアウトを PNG 画像として書き出し

### 追加予定（Coming Soon）

- 3D ビュー
- 複数部屋の結合
- 家具の素材・デザイン変更

---

## 技術スタック

| カテゴリ | ライブラリ / ツール |
|---|---|
| UI フレームワーク | React 18 |
| 言語 | TypeScript 5 |
| Canvas レンダリング | Konva / react-konva |
| スタイリング | Tailwind CSS 3 |
| アイコン | Lucide React |
| ビルドツール | Vite 6 |
| データ永続化 | LocalStorage（サーバーレス） |
| デプロイ | GitHub Pages（GitHub Actions 自動デプロイ） |

---

## ローカル開発

### 必要環境

- Node.js 18 以上
- npm

### セットアップ

```bash
git clone https://github.com/torifo/room-design.git
cd room-design
npm install
npm run dev
```

`http://localhost:5173` で起動します。

### スクリプト一覧

```bash
npm run dev      # 開発サーバー起動
npm run build    # 本番ビルド（dist/ に出力）
npm run preview  # ビルド結果のローカルプレビュー
npm test         # 削除と「元に戻す」の試験（Node.js 22.18 以上）
```

---

## デプロイ

`main` ブランチへのプッシュで **GitHub Actions が自動的に GitHub Pages へデプロイ**します。  
手動デプロイは不要です。

```
vite.config.ts の base 設定:
  GITHUB_ACTIONS 環境では "/room-design/" を使用
  ローカルでは "/" を使用
```

---

## ディレクトリ構成

```
room-design/
├── .github/
│   └── workflows/       # GitHub Actions（自動デプロイ）
├── docs/                # ドキュメント・仕様書
├── public/              # アイコンなど、そのまま配信するファイル
├── src/                 # ソースコード（React + TypeScript）
├── index.html           # エントリポイント
├── vite.config.ts       # Vite 設定（GitHub Pages base パス対応）
├── tailwind.config.js   # Tailwind CSS 設定
├── tsconfig.json        # TypeScript 設定
└── package.json
```

---

## 設計方針

- **操作性最優先** — PC / スマホ両対応、触っていて気持ちいい UX を重視
- **サーバーレス完結** — バックエンド・DB なし。LocalStorage のみで完結
- **MVP ファースト** — まず動くものを公開し、手応えを確認しながら段階的に拡張

## ライセンス

© 2026 torifo. All rights reserved.

無断での利用・改変・再配布はできません。
