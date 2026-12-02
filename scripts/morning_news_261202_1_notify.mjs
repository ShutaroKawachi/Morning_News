/*
  Morning_News Discord 通知スクリプト (GitHub Actions の notify ジョブで実行)
  data/latest.json を読み、今日の号のURLと見出しを Discord Webhook に送る。
  Node.js 20 の組み込み fetch を使用 (追加ライブラリなし)。
*/
import { readFile } from "node:fs/promises";

// --- 変更しやすい値 ---
const NOTIFY_HOUR_JST = 7;                    // この時刻 (JST) まで待ってから送る
const MAX_WAIT_MINUTES = 40;                  // 待ち時間の上限 (Actions の無駄な占有を防ぐ)
const EMBED_COLOR = 0x7ec8e3;                 // Discord 埋め込みの色 (sky_base)
const WEBHOOK_URL = process.env.DISCORD_WEBHOOK_URL; // Secrets から渡される Webhook URL
const PAGE_URL = (process.env.PAGE_URL || "").replace(/\/?$/, "/"); // GitHub Pages のURL (末尾 / 付き)
const SKIP_WAIT = process.env.SKIP_WAIT === "true";  // 手動実行時に待機を飛ばすか


/* --- 07:00 まで待機 ----
　　現在の JST 時刻を求め、05:00〜07:00 の間なら 07:00 までの残りミリ秒だけ待つ (上限あり)。
*/
async function wait_until_notify_time() {
  if (SKIP_WAIT) return;
  const now_jst = new Date(Date.now() + 9 * 3600 * 1000); // UTC を JST にずらした日時
  const minutes_now = now_jst.getUTCHours() * 60 + now_jst.getUTCMinutes(); // 0時からの経過分
  const minutes_target = NOTIFY_HOUR_JST * 60; // 通知時刻 (分)
  const wait_minutes = minutes_target - minutes_now; // 残り分
  if (wait_minutes <= 0 || wait_minutes > MAX_WAIT_MINUTES) return;
  console.log(`07:00 まで ${wait_minutes} 分待機します`);
  await new Promise((resolve) => setTimeout(resolve, wait_minutes * 60 * 1000));
}


/* --- 通知メッセージ作成 ----
　　日付・天気・ニュース見出し・知識/プログラミングの題名を埋め込みにまとめる。
*/
function build_payload(data) {
  const url = `${PAGE_URL}?date=${data.date}`; // 今日の号のURL (過去号としても残る)
  const w = data.home.weather; // 天気
  const [, month, day] = data.date.split("-").map(Number); // 月・日
  const lines = [
    `**${w.location}** ${w.summary}  ${w.temp_max}° / ${w.temp_min}°  ☂${w.precip_prob}%`,
    data.home.holiday ? `🎌 ${data.home.holiday.name}` : null,
    ...(data.home.pickup || []).map((p) => `⚠ **${p.title}**`),
    "",
    "**🗞 時事ニュース**",
    ...data.news.map((n) => `・${n.title}`),
    "",
    `**💡 知識アップ** ${data.knowledge.map((k) => k.title).join(" / ")}`,
    `**⌨ プログラミング** ${data.programming.algorithm.name} / ${data.programming.feature.name}`,
  ].filter((line) => line !== null); // 本文の行
  return {
    username: "Morning_News",
    content: `おはようございます ☀ 今日の Morning_News です\n${url}`,
    embeds: [{
      title: `${month}月${day}日 (${data.home.weekday}) の Morning_News${data.is_sample ? " [サンプル]" : ""}`,
      url,
      description: lines.join("\n").slice(0, 4000),
      color: EMBED_COLOR,
    }],
  };
}


/* --- メイン ----
　　JSON読み込み → 待機 → Webhook へ POST。失敗時は終了コード1で Actions を失敗にする。
*/
async function main() {
  if (!WEBHOOK_URL) throw new Error("Secrets に DISCORD_WEBHOOK_URL がありません");
  const data = JSON.parse(await readFile("data/latest.json", "utf8")); // 今日の号
  await wait_until_notify_time();
  const res = await fetch(WEBHOOK_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(build_payload(data)),
  }); // Discord の応答
  if (!res.ok) throw new Error(`Discord 送信失敗: ${res.status} ${await res.text()}`);
  console.log("Discord に通知しました");
}

main().catch((err) => { console.error(err.message); process.exit(1); });
