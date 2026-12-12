import os
import json
import time
from datetime import datetime, timedelta
import requests
from pydantic import BaseModel, Field
from google import genai
from google.genai import types

# 強制統一 MLB 30 支球隊台灣標準譯名（運動家已離開奧克蘭，統一稱「運動家」）
STANDARD_TEAMS = [
    "紐約洋基", "波士頓紅襪", "多倫多藍鳥", "坦帕灣光芒", "巴爾的摩金鶯",
    "克里夫蘭守護者", "堪薩斯市皇家", "底特律老虎", "明尼蘇達雙城", "芝加哥白襪",
    "休士頓太空人", "西雅圖水手", "德州遊騎兵", "洛杉磯天使", "運動家",
    "亞特蘭大勇士", "費城費城人", "紐約大都會", "邁阿密馬林魚", "華盛頓國民",
    "密爾瓦基釀酒人", "芝加哥小熊", "聖路易紅雀", "辛辛那提紅人", "匹茲堡海盜",
    "洛杉磯道奇", "聖地牙哥教士", "亞利桑那響尾蛇", "舊金山巨人", "科羅拉多落磯"
]

class TradeItem(BaseModel):
    date: str = Field(description="交易或簽約日期 YYYY-MM-DD")
    teams: list[str] = Field(description="涉及球隊標準繁體中文名稱，必須完全符合指定清單（運動家不可加奧克蘭）")
    headline: str = Field(description="台灣棒球媒體風格的吸睛繁體中文標題")
    summary: str = Field(description="台灣球迷習慣的繁體中文交易/簽約摘要與籌碼分析，約 80-120 字")
    players_moved: list[str] = Field(description="異動球員名單（英文原名與常見中文譯名）")

class TradeReport(BaseModel):
    updated_at: str
    trades: list[TradeItem]

def fetch_recent_mlb_trades(days: int = 90) -> list[dict]:
    end_date = datetime.utcnow()
    start_date = end_date - timedelta(days=days)
    url = (
        f"https://statsapi.mlb.com/api/v1/transactions"
        f"?startDate={start_date.strftime('%Y-%m-%d')}"
        f"&endDate={end_date.strftime('%Y-%m-%d')}"
    )
    print(f"正在從 MLB Stats API 抓取近 {days} 天最新交易與簽約...")
    resp = requests.get(url, timeout=20)
    resp.raise_for_status()
    data = resp.json()

    seen = set()
    trades = []
    for tx in data.get("transactions", []):
        if tx.get("typeCode") in ("TR", "FA"):
            desc = tx.get("description", "").strip()
            if desc and desc not in seen:
                seen.add(desc)
                trades.append({
                    "date": tx.get("date", end_date.strftime("%Y-%m-%d")),
                    "description": desc
                })
    trades.reverse()
    return trades[:60]

def translate_and_structure(raw_trades: list[dict]) -> TradeReport:
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    if not raw_trades:
        return TradeReport(updated_at=today_str, trades=[])

    print(f"共抓到 {len(raw_trades)} 筆不重複交易/異動紀錄，正在呼叫 AI 進行籌碼拆解與翻譯...")
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
    prompt = (
        "請將以下 MLB 官方英文交易與自由球員簽約紀錄翻譯並整理成台灣職棒球迷習慣的繁體中文快報格式。\n"
        "【重要規則】：\n"
        "1. teams 欄位必須嚴格從以下 30 支球隊標準名稱中選取，一字不差：\n"
        f"{json.dumps(STANDARD_TEAMS, ensure_ascii=False)}\n"
        "2. 運動家隊已經離開奧克蘭，在標題、內文與球隊標籤中一律只能稱為「運動家」，絕對不可寫成「奧克蘭運動家」。\n"
        "3. 請使用台灣習慣的棒球術語（如自由球員簽約、指名權、現金、小聯盟新秀、指定讓渡 DFA 等）。\n\n"
        + json.dumps(raw_trades, ensure_ascii=False)
    )

    for attempt in range(1, 5):
        try:
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=TradeReport,
                    temperature=0.2,
                ),
            )
            parsed = json.loads(response.text)
            parsed["updated_at"] = today_str
            # 二次防呆清洗：確保所有輸出不殘留「奧克蘭」
            for item in parsed.get("trades", []):
                item["teams"] = ["運動家" if "運動家" in t else t for t in item.get("teams", [])]
                item["headline"] = item.get("headline", "").replace("奧克蘭運動家", "運動家")
                item["summary"] = item.get("summary", "").replace("奧克蘭運動家", "運動家")
            return TradeReport(**parsed)
        except Exception as e:
            if "503" in str(e) and attempt < 4:
                print(f"AI 伺服器目前高負載 (503)，等待 15 秒後進行第 {attempt + 1} 次重試...")
                time.sleep(15)
            else:
                raise

if __name__ == "__main__":
    raw_data = fetch_recent_mlb_trades(days=90)
    report = translate_and_structure(raw_data)
    os.makedirs("data", exist_ok=True)
    with open("data/mlb_trades.json", "w", encoding="utf-8") as f:
        json.dump(report.model_dump(), f, ensure_ascii=False, indent=2)
    print("完成！已儲存至 data/mlb_trades.json")
