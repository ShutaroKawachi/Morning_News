# Morning_News

毎朝 06:30 (JST) に Claude のスケジュールタスクが情報を集めて `data/latest.json` を作り、このリポジトリへ push する。
push をきっかけに GitHub Actions が GitHub Pages を更新し、07:00 目安で Discord に今日の号のURLを送る。
Alexa スキルは同じ JSON の読み上げ原稿 (`alexa.speech`) を読む。

```
06:30 スケジュールタスク (Claude)
  ├─ Notion「Morning_News コンテンツ管理」を読む
  ├─ ニュース・天気・ブックリストなどを収集 → data/latest.json + data/archive/日付.json
  ├─ scripts/morning_news_261202_1_validate.py で検証 → git push
  └─ Notion「AIニュース・バックナンバー」に1ページ保存
push → GitHub Actions (morning_news_deploy)
  ├─ GitHub Pages に公開
  └─ 07:00 まで待って Discord に通知
Alexa (起床アラーム停止のルーティン / 「今日のニュースを読んで」)
  └─ Pages の data/latest.json から alexa.speech を読み上げ
```

## ファイル

| パス | 内容 |
|---|---|
| `index.html` | エントリー (Pages の仕様で名前固定) |
| `morning_news_261202_1.1.css` / `.js` | 画面の見た目と描画。Figma「Morning_News」の 01_ホーム に準拠 |
| `assets/morning_news_261202_2.jpg` / `_3.jpg` | 背景写真 (晴れ / 雨天)。天気アイコンが rainy・snowy・storm なら雨天用 |
| `data/schema.json` | 1日分のデータのテンプレート (JSON Schema) |
| `data/latest.json` | 最新号 (初期状態はサンプル) |
| `data/archive/YYYY-MM-DD.json` | 過去号。`?date=YYYY-MM-DD` で表示 |
| `scripts/morning_news_261202_1_notify.mjs` | Discord 通知 (Actions から実行) |
| `scripts/morning_news_261202_1_validate.py` | データ検証 (push 前に実行) |
| `.github/workflows/morning_news_deploy.yml` | Pages 公開 + 通知 |
| `alexa/` | Alexa-hosted スキル (`lambda/index.js` は Alexa の仕様で名前固定) |

## 初回セットアップ (手作業が必要なもの)

1. **GitHub Pages**: Settings → Pages → Source を「GitHub Actions」にする。
2. **Discord Webhook**: Settings → Secrets and variables → Actions → New repository secret
   名前 `DISCORD_WEBHOOK_URL`、値に Webhook URL。
3. **動作確認**: Actions → morning_news_deploy → Run workflow (すぐ通知される)。
4. **Alexa スキル** (Alexa 開発者コンソール https://developer.amazon.com/alexa/console/ask):
   1. スキルの作成 → 名前「Morning_News」、ロケール「日本語」、モデル「カスタム」、ホスト「Alexa-hosted (Node.js)」、テンプレート「スクラッチで作成」。
   2. ビルド → JSONエディター に `alexa/skill-package/interactionModels/custom/ja-JP.json` を貼り付け → モデルを保存 → ビルド。
   3. コードエディタ → `lambda/index.js` を `alexa/lambda/index.js` の内容で置き換え → 保存 → デプロイ。
      (`DATA_URL` が Pages のURLと一致しているか確認)
   4. テスト → 「開発中」にして「モーニングニュースを開いて」で確認。
   5. Alexa アプリ → その他 → 定型アクション → ＋ → 実行条件「アラーム」(アラームを止めたとき) → アクション「カスタム」に「モーニングニュースを開いて」。
      手動では「アレクサ、モーニングニュースで今日のニュースを読んで」。

## コンテンツの変え方

選出基準・件数・言語は Notion の「Morning_News コンテンツ管理」ページで管理している。見た目を変える場合は Figma のモックを修正し、CSS/JS に反映する。
