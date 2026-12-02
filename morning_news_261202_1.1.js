/*
  Morning_News 描画スクリプト
  - data/latest.json (形は data/schema.json) を読み込み、ホーム / 時事ニュース / 知識アップ / プログラミングの4ページを描画する
  - ?date=YYYY-MM-DD を付けると data/archive/YYYY-MM-DD.json (過去の号) を表示する
  - 天気アイコンが雨・雪・嵐なら body に weather_rain を付け、背景写真とヘッダー色を雨天用にする (Figma: backPhoto / header の rain)
  - ライブラリは使っていない (素の JavaScript)
*/

// --- 変更しやすい値 ---
const DATA_LATEST_PATH = "data/latest.json";      // 最新号のJSON
const DATA_ARCHIVE_DIR = "data/archive/";         // 過去号のJSONを置くフォルダ
const PAGE_ORDER = ["home", "news", "knowledge", "programming"]; // タブとスワイプの順番
const SWIPE_THRESHOLD_PX = 70;                    // ページ送りと判定する横スワイプ量
const RAIN_WEATHER_ICONS = ["rainy", "snowy", "storm"]; // 雨天用の見た目にする天気
const WEATHER_ICONS = { sunny: "☀️", partly_cloudy: "⛅", cloudy: "☁️", rainy: "☔", snowy: "❄️", storm: "⛈" }; // 天気アイコン

let current_page = "home"; // 表示中のページ名


/* --- HTMLエスケープ ----
　　JSON内の文字列をそのまま innerHTML に入れないよう、特殊文字を実体参照に置き換える。
*/
function escape_html(text) {
  return String(text ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}


/* --- 本文の整形 ----
　　エスケープした後、`コード` を <code> に、空行区切りを段落 <p> に変換する。
*/
function format_text(text) {
  const paragraphs = String(text ?? "").split(/\n{2,}/); // 段落ごとの配列
  return paragraphs
    .map((para) => "<p>" + escape_html(para).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\n/g, "<br>") + "</p>")
    .join("");
}


/* --- 安全なURL判定 ----
　　http(s) で始まるURLだけをリンクにする (javascript: などを弾く)。
*/
function safe_url(url) {
  return /^https?:\/\//.test(url || "") ? escape_html(url) : "";
}


/* --- 日付表示の作成 ----
　　"2026-12-02" と曜日から "12月2日 (水)" を作る。
*/
function format_date(date_text, weekday) {
  const [, month, day] = date_text.split("-").map(Number); // 月と日
  return `${month}月${day}日 (${weekday})`;
}


/* --- 日付見出しHTML ----
　　"12月2日 (水)" の数字と「月」「日」を別の大きさで表示するため span で分ける (Figma: 数字36px / 単位24px)。
*/
function date_title_html(date_text, weekday) {
  const [, month, day] = date_text.split("-").map(Number); // 月と日
  return `<span class="num">${month}</span><span class="unit">月</span><span class="num">${day}</span><span class="unit">日</span><span class="num"> (${escape_html(weekday)})</span>`;
}


/* --- ヘッダーHTML ----
　　各ページ共通のグラデーションヘッダー。title_html は組み立て済みHTML、sub が空なら補足行を出さない。サンプルデータなら印を付ける。
*/
function header_html(sub, title_html, is_sample) {
  return `<header class="page_header">${sub ? `<p class="sub">${escape_html(sub)}</p>` : ""}<h1>${title_html}</h1>${is_sample ? '<span class="sample_badge">サンプルデータ</span>' : ""}</header>`;
}


/* --- 天気による見た目の切り替え ----
　　天気アイコンが雨天系なら body を weather_rain、それ以外は weather_sunny にする。
*/
function apply_weather_theme(weather) {
  const is_rain = RAIN_WEATHER_ICONS.includes(weather && weather.icon); // 雨天用にするか
  document.body.classList.toggle("weather_rain", is_rain);
  document.body.classList.toggle("weather_sunny", !is_rain);
  document.querySelector('meta[name="theme-color"]').setAttribute("content", is_rain ? "#328BFF" : "#FFA232");
}


/* --- ホーム描画 ----
　　天気・祝日・今日の一冊・ピックアップ・各ページへのメニューを並べる。null や空配列の項目は表示しない。
*/
function render_home(data) {
  const home = data.home;           // ホームのデータ
  const weather = home.weather;     // 天気
  const parts = [];                 // 出力するHTML片

  parts.push(`<div class="card weather"><span class="icon">${WEATHER_ICONS[weather.icon] || "🌤"}</span><div>
    <p>${escape_html(weather.location)} · ${escape_html(weather.summary)}</p>
    <p class="temp">${escape_html(weather.temp_max)}° / ${escape_html(weather.temp_min)}°</p>
    <p>降水確率 ${escape_html(weather.precip_prob)}% · ${escape_html(weather.advice)}</p></div></div>`);

  if (home.holiday) {
    parts.push(`<div class="holiday">🎌 ${escape_html(home.holiday.name)}<small>${escape_html(home.holiday.description)}</small></div>`);
  }
  if (home.book) {
    const book = home.book; // 今日の一冊
    parts.push(`<h2 class="section_title">今日の一冊</h2><div class="card"><span class="label">📚 ブックリストより · ${escape_html(book.status)}</span>
      <h2>${escape_html(book.title)}</h2><p>${escape_html(book.author)}</p><p style="margin-top:6px">${escape_html(book.reason)}</p></div>`);
  }
  for (const item of home.pickup || []) {
    const url = safe_url(item.url); // 詳細リンク
    parts.push(`<div class="card pickup"><span class="label">⚠ ピックアップ</span><h2>${escape_html(item.title)}</h2>${format_text(item.summary)}${url ? `<a href="${url}" target="_blank" rel="noopener">詳しく ↗</a>` : ""}</div>`);
  }

  const topic_count = 2 + (data.programming.releases.length ? 1 : 0) + data.programming.tips.length; // プログラミングの項目数
  parts.push(`<h2 class="section_title">今日のメニュー</h2>
    <a class="menu_row" href="#news"><span class="icon">🗞</span><span class="name">時事ニュース</span><span class="count">${data.news.length}件 ›</span></a>
    <a class="menu_row" href="#knowledge"><span class="icon">💡</span><span class="name">知識アップ</span><span class="count">${data.knowledge.length}件 ›</span></a>
    <a class="menu_row" href="#programming"><span class="icon">⌨</span><span class="name">プログラミング</span><span class="count">${topic_count}トピック ›</span></a>`);

  return header_html("", date_title_html(data.date, home.weekday), data.is_sample) + `<div class="content">${parts.join("")}</div>`;
}


/* --- 時事ニュース描画 ----
　　1件ずつ <details> にし、タイトルと概要を見せ、タップで本文と出典を展開する。
*/
function render_news(data) {
  const cards = data.news.map((item) => {
    const sources = (item.sources || []).map((src) => (safe_url(src.url) ? `<a href="${safe_url(src.url)}" target="_blank" rel="noopener">出典: ${escape_html(src.name)} ↗</a>` : "")).join(""); // 出典リンク群
    return `<details class="card news_card"><summary><span class="chip">${escape_html(item.category)}</span>
      <h2>${escape_html(item.title)}</h2><p>${escape_html(item.summary_easy)}</p><span class="more">続きを読む ›</span></summary>
      <div class="body">${format_text(item.body)}<div class="sources">${sources}</div></div></details>`;
  });
  return header_html(`${format_date(data.date, data.home.weekday)} · ${data.news.length}件`, "時事ニュース", data.is_sample) + `<div class="content">${cards.join("")}</div>`;
}


/* --- 知識アップ描画 ----
　　読み (reading) がある項目は難読漢字カード、それ以外は通常カードで表示する。
*/
function render_knowledge(data) {
  const cards = data.knowledge.map((item) => item.reading
    ? `<div class="card kanji"><span class="label">${escape_html(item.field)}</span><p class="big">${escape_html(item.title)}</p><p class="reading">${escape_html(item.reading)}</p>${format_text(item.body)}</div>`
    : `<div class="card"><span class="label">${escape_html(item.field)}</span><h2>${escape_html(item.title)}</h2>${format_text(item.body)}</div>`);
  return header_html(`${format_date(data.date, data.home.weekday)} · ${data.knowledge.length}件`, "知識アップ", data.is_sample) + `<div class="content">${cards.join("")}</div>`;
}


/* --- コードブロックHTML ----
　　code オブジェクト {lang, snippet} を <pre> にする。無ければ空文字。
*/
function code_html(code) {
  return code ? `<pre class="code" aria-label="${escape_html(code.lang)} のコード例">${escape_html(code.snippet)}</pre>` : "";
}


/* --- プログラミング描画 ----
　　バージョン情報 → アルゴリズム → 機能紹介 (前提知識を先に) → 豆知識 の順に並べる。
*/
function render_programming(data) {
  const prog = data.programming; // プログラミングのデータ
  const parts = [];              // 出力するHTML片

  if (prog.releases.length) {
    parts.push('<h2 class="section_title">バージョン情報</h2>');
    for (const rel of prog.releases) {
      const url = safe_url(rel.url); // 公式ドキュメント
      parts.push(`<div class="card release"><h2>${escape_html(rel.target)} <span class="badge">${escape_html(rel.version)}</span></h2>
        <ul>${rel.changes.map((c) => `<li>${escape_html(c)}</li>`).join("")}</ul>${url ? `<a href="${url}" target="_blank" rel="noopener">公式ドキュメント ↗</a>` : ""}</div>`);
    }
  }

  const algo = prog.algorithm; // アルゴリズム
  parts.push(`<h2 class="section_title">アルゴリズム</h2><div class="card"><span class="label">${escape_html(algo.code ? algo.code.lang + " · " : "")}${escape_html(algo.complexity)}</span>
    <h2>${escape_html(algo.name)}</h2>${format_text(algo.summary)}${format_text(algo.how_it_works)}<p style="margin-top:6px"><strong>使いどころ:</strong> ${escape_html(algo.usage)}</p></div>${code_html(algo.code)}`);

  const feat = prog.feature; // 機能紹介
  parts.push('<h2 class="section_title">機能紹介</h2>');
  if (feat.prerequisite) {
    parts.push(`<div class="prereq"><strong>先に基礎: ${escape_html(feat.prerequisite.name)}</strong>${format_text(feat.prerequisite.body)}</div>`);
  }
  const feat_url = safe_url(feat.url); // 公式ドキュメント
  parts.push(`<div class="card"><span class="label">${escape_html(feat.lang)}</span><h2>${escape_html(feat.name)}</h2>${format_text(feat.body)}${feat_url ? `<a href="${feat_url}" target="_blank" rel="noopener">ドキュメント ↗</a>` : ""}</div>${code_html(feat.code)}`);

  parts.push('<h2 class="section_title">豆知識</h2>');
  for (const tip of prog.tips) {
    parts.push(`<div class="tip"><span class="badge peach">${escape_html(tip.lang)}</span><div><h3>${escape_html(tip.title)}</h3>${format_text(tip.body)}</div></div>`);
  }

  return header_html("メイン: Unity (C#) / TypeScript", "プログラミング", data.is_sample) + `<div class="content">${parts.join("")}</div>`;
}


/* --- ページ切り替え ----
　　URLの #ハッシュ に合わせて表示ページとタブの選択状態を変える。前後関係でスライド方向を変える。
*/
function show_page(name) {
  if (!PAGE_ORDER.includes(name)) name = "home";
  const from_left = PAGE_ORDER.indexOf(name) < PAGE_ORDER.indexOf(current_page); // 左から入るか
  document.querySelectorAll(".page").forEach((el) => {
    const active = el.dataset.page === name; // このページを表示するか
    el.classList.toggle("is_active", active);
    el.classList.toggle("from_left", active && from_left);
  });
  document.querySelectorAll(".tab_bar a").forEach((el) => el.classList.toggle("is_active", el.dataset.tab === name));
  current_page = name;
  window.scrollTo(0, 0);
}


/* --- 横スワイプでページ送り ----
　　タッチ開始と終了の横移動量が閾値を超え、縦移動より大きいときに隣のページへ移る。
*/
function setup_swipe() {
  let start_x = 0; // タッチ開始X
  let start_y = 0; // タッチ開始Y
  document.addEventListener("touchstart", (e) => { start_x = e.touches[0].clientX; start_y = e.touches[0].clientY; }, { passive: true });
  document.addEventListener("touchend", (e) => {
    if (e.target.closest("pre")) return; // コードは横スクロールを優先
    const dx = e.changedTouches[0].clientX - start_x; // 横移動量
    const dy = e.changedTouches[0].clientY - start_y; // 縦移動量
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const next_index = PAGE_ORDER.indexOf(current_page) + (dx < 0 ? 1 : -1); // 移動先の番号
    if (next_index >= 0 && next_index < PAGE_ORDER.length) location.hash = PAGE_ORDER[next_index];
  }, { passive: true });
}


/* --- データ読み込みと初期化 ----
　　?date= があれば過去号、無ければ最新号を取得して全ページを描画する。キャッシュを避けるため時刻を付ける。
*/
async function init() {
  const date_param = new URLSearchParams(location.search).get("date"); // 表示したい号の日付
  const path = /^\d{4}-\d{2}-\d{2}$/.test(date_param || "") ? `${DATA_ARCHIVE_DIR}${date_param}.json` : DATA_LATEST_PATH; // 読み込むJSON
  try {
    const res = await fetch(`${path}?t=${Date.now()}`); // JSON取得結果
    if (!res.ok) throw new Error(res.status);
    const data = await res.json(); // 1日分のデータ
    apply_weather_theme(data.home.weather);
    const renderers = { home: render_home, news: render_news, knowledge: render_knowledge, programming: render_programming }; // ページ名と描画関数
    for (const name of PAGE_ORDER) document.querySelector(`[data-page="${name}"]`).innerHTML = renderers[name](data);
    document.title = `Morning_News ${data.date}`;
  } catch (err) {
    document.querySelector('[data-page="home"]').innerHTML = header_html("読み込めませんでした", "Morning_News", false) + `<p class="empty">データ (${escape_html(path)}) を取得できませんでした。時間をおいて再読み込みしてください。</p>`;
  }
  show_page(location.hash.slice(1));
}

window.addEventListener("hashchange", () => show_page(location.hash.slice(1)));
setup_swipe();
init();
