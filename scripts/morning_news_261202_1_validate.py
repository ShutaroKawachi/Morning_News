"""
Morning_News データ検証スクリプト
毎朝のタスクが data/latest.json を push する前に実行し、schema.json に合っているかと
件数・文字数の目安を確認する。問題があれば終了コード1。
ライブラリ: jsonschema (スキーマ検証に使用。pip install jsonschema)
使い方: python scripts/morning_news_261202_1_validate.py data/latest.json
"""
import json
import sys
from pathlib import Path

from jsonschema import Draft202012Validator

# --- 変更しやすい値 ---
SCHEMA_PATH = Path(__file__).resolve().parent.parent / "data" / "schema.json"  # スキーマの場所
NEWS_BODY_RANGE = (150, 900)      # ニュース本文の許容文字数 (目安300〜500字に余裕を持たせる)
ALEXA_SPEECH_RANGE = (150, 1200)  # 読み上げ原稿の許容文字数


"""--- 件数・文字数の追加チェック ----
　　スキーマでは表せない目安 (本文の長さ、読み上げ原稿にURLが無いこと) を確認し、警告文の配列を返す。
"""
def extra_checks(data):
    problems = []  # 見つかった問題
    for i, item in enumerate(data["news"], 1):
        length = len(item["body"])  # 本文の文字数
        if not NEWS_BODY_RANGE[0] <= length <= NEWS_BODY_RANGE[1]:
            problems.append(f"news[{i}] 本文が {length} 字です")
    speech = data["alexa"]["speech"]  # 読み上げ原稿
    if not ALEXA_SPEECH_RANGE[0] <= len(speech) <= ALEXA_SPEECH_RANGE[1]:
        problems.append(f"alexa.speech が {len(speech)} 字です")
    if "http" in speech or "<" in speech:
        problems.append("alexa.speech にURLや記号が含まれています")
    return problems


"""--- メイン ----
　　スキーマ検証と追加チェックを行い、結果を表示する。サンプルデータは本文長チェックを省く。
"""
def main():
    target = Path(sys.argv[1] if len(sys.argv) > 1 else "data/latest.json")  # 検証するファイル
    data = json.loads(target.read_text(encoding="utf-8"))  # 検証対象のデータ
    schema = json.loads(SCHEMA_PATH.read_text(encoding="utf-8"))  # スキーマ
    errors = [f"{'/'.join(map(str, e.path)) or '(root)'}: {e.message}" for e in Draft202012Validator(schema).iter_errors(data)]  # スキーマ違反
    if not data.get("is_sample"):
        errors += extra_checks(data)
    if errors:
        print("NG")
        print("\n".join(errors))
        sys.exit(1)
    print(f"OK: {target} ({data['date']}, ニュース{len(data['news'])}件, 知識{len(data['knowledge'])}件)")


if __name__ == "__main__":
    main()
