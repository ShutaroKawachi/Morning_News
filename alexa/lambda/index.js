/*
  Morning_News Alexa スキル (Alexa-hosted / Node.js)
  ※ Alexa-hosted スキルはハンドラーが lambda/index.js 固定のため、命名規則の例外としてこのファイル名を使う。
  - 起動時、または「今日のニュースを読んで」で、GitHub Pages 上の data/latest.json を取得し alexa.speech を読み上げる
  - 深掘りはせず概要のみ (原稿は毎朝のタスクが作成済み)
  - ライブラリ: ask-sdk-core (Alexa-hosted テンプレートに同梱。スキル応答の組み立てに使用)
*/
const Alexa = require("ask-sdk-core");
const https = require("https");

// --- 変更しやすい値 ---
const DATA_URL = "https://shutarokawachi.github.io/Morning_News/data/latest.json"; // 最新号のJSON (Pages のURLに合わせて変更)
const FETCH_TIMEOUT_MS = 4000;      // 取得のタイムアウト (Alexa の応答期限は約8秒)
const SKILL_TITLE = "Morning_News"; // Alexa アプリのカードに出る名前


/* --- JSON取得 ----
　　https で DATA_URL を取得してパースする。キャッシュ回避の時刻クエリを付け、タイムアウトで打ち切る。
*/
function fetch_json(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(`${url}?t=${Date.now()}`, (res) => {
      if (res.statusCode !== 200) { reject(new Error(`HTTP ${res.statusCode}`)); res.resume(); return; }
      let body = ""; // 受信したテキスト
      res.setEncoding("utf8");
      res.on("data", (chunk) => { body += chunk; });
      res.on("end", () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    });
    req.setTimeout(FETCH_TIMEOUT_MS, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}


/* --- 今日の日付 (JST) ----
　　Lambda は UTC で動くため 9時間ずらして YYYY-MM-DD を作る。
*/
function today_jst() {
  return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}


/* --- 読み上げ原稿の作成 ----
　　今日の号ならそのまま、古い号なら「まだ準備中」と断ってから読む。SSMLで問題になる記号を除く。
*/
async function build_speech() {
  try {
    const data = await fetch_json(DATA_URL); // 最新号
    const speech = String(data.alexa?.speech || "").replace(/[<>&]/g, " "); // 読み上げ原稿
    if (data.date !== today_jst()) {
      return "今日のニュースはまだ準備中です。前回の内容をお伝えします。" + speech;
    }
    return speech || "今日の原稿が見つかりませんでした。";
  } catch (err) {
    console.log("fetch error", err.message);
    return "ごめんなさい、今日のニュースを取得できませんでした。少し時間をおいてもう一度お試しください。";
  }
}


/* --- 起動・読み上げ依頼の処理 ----
　　スキル起動 (ルーティンから開いた場合も含む) と ReadNewsIntent で原稿を読み、セッションを終える。
*/
const ReadNewsHandler = {
  canHandle(handlerInput) {
    const type = Alexa.getRequestType(handlerInput.requestEnvelope); // リクエスト種別
    return type === "LaunchRequest"
      || (type === "IntentRequest" && Alexa.getIntentName(handlerInput.requestEnvelope) === "ReadNewsIntent");
  },
  async handle(handlerInput) {
    const speech = await build_speech(); // 読み上げる文
    return handlerInput.responseBuilder.speak(speech).withSimpleCard(SKILL_TITLE, speech).withShouldEndSession(true).getResponse();
  },
};


/* --- ヘルプ ----
　　使い方を案内し、続けて読み上げ依頼を受け付ける。
*/
const HelpHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest"
      && Alexa.getIntentName(handlerInput.requestEnvelope) === "AMAZON.HelpIntent";
  },
  handle(handlerInput) {
    const text = "今日のニュースを読んで、と言うと、その日の概要をお伝えします。"; // 案内文
    return handlerInput.responseBuilder.speak(text).reprompt(text).getResponse();
  },
};


/* --- 終了・停止 ----
　　ストップ・キャンセルで静かに終了する。
*/
const StopHandler = {
  canHandle(handlerInput) {
    const name = Alexa.getRequestType(handlerInput.requestEnvelope) === "IntentRequest" && Alexa.getIntentName(handlerInput.requestEnvelope); // インテント名
    return name === "AMAZON.StopIntent" || name === "AMAZON.CancelIntent" || name === "AMAZON.NavigateHomeIntent";
  },
  handle(handlerInput) {
    return handlerInput.responseBuilder.speak("いってらっしゃい。").withShouldEndSession(true).getResponse();
  },
};


/* --- その他のリクエスト ----
　　セッション終了通知や想定外の発話を受け流す。
*/
const FallbackHandler = {
  canHandle() { return true; },
  handle(handlerInput) {
    if (Alexa.getRequestType(handlerInput.requestEnvelope) === "SessionEndedRequest") return handlerInput.responseBuilder.getResponse();
    return handlerInput.responseBuilder.speak("今日のニュースを読んで、と話しかけてください。").reprompt("今日のニュースを読んで、と話しかけてください。").getResponse();
  },
};


/* --- エラー処理 ----
　　想定外の例外をログに残し、ユーザーには短く謝る。
*/
const ErrorHandler = {
  canHandle() { return true; },
  handle(handlerInput, error) {
    console.log("error", error.message);
    return handlerInput.responseBuilder.speak("ごめんなさい、うまく処理できませんでした。").getResponse();
  },
};

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(ReadNewsHandler, HelpHandler, StopHandler, FallbackHandler)
  .addErrorHandlers(ErrorHandler)
  .lambda();
