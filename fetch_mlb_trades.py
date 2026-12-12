import os
import json
import time
from datetime import datetime, timedelta
import requests
from pydantic import BaseModel, Field
from google import genai
from google.genai import types

# MLB 官方 Team ID 直接對應台灣標準 30 隊名稱（100% 精準，不靠 AI 猜測）
MLB_TEAM_ID_MAP = {
    147: "紐約洋基", 111: "波士頓紅襪", 141: "多倫多藍鳥", 139: "坦帕灣光芒", 110: "巴爾的摩金鶯",
    114: "克里夫蘭守護者", 118: "堪薩斯市皇家", 116: "底特律老虎", 142: "明尼蘇達雙城", 145: "芝加哥白襪",
    117: "休士頓太空人", 136: "西雅圖水手", 140: "德州遊騎兵", 108: "洛杉磯天使", 133: "運動家",
    144: "亞特蘭大勇士", 143: "費城費城人", 121: "紐約大都會", 146: "邁阿密馬林魚", 120: "華盛頓國民",
    158: "密爾瓦基釀酒人", 112: "芝加哥小熊", 138: "聖路易紅雀", 113: "辛辛那提紅人", 134: "匹茲堡海盜",
    119: "洛杉磯道奇", 135: "聖地牙哥教士", 109: "亞利桑那響尾蛇", 137: "舊金山巨人", 115: "科羅拉多落磯",
}

class TradeItem(BaseModel):
    id: int = Field(description="對應輸入資料的 id 編號")
    date: str = Field(description="交易或簽約日期 YYYY-MM-DD")
    teams: list[str] = Field(description="涉及球隊標準繁體中文名稱")
    headline: str = Field(description="台灣棒球媒體風格的吸睛繁體中文標題")
    summary: str = Field(description="台灣球迷習慣的繁體中文交易/簽約摘要與籌碼分析，約 80-120 字")
    players_moved: list[str] = Field(description="異動球員名單（英文原名與常見中文譯名）")

class BatchResponse(BaseModel):
    trades: list[TradeItem]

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
    print(f"正在從 MLB Stats API 抓取近 {days} 天重要交易與大聯盟簽約...")
    resp = requests.get(url, timeout=25)
    resp.raise_for_status()
    data = resp.json()

    seen = set()
    trades = []
    for tx in data.get("transactions", []):
        # 抓取交易(TR)、自由球員簽約(FA)、正式簽約(SGN)
        if tx.get("typeCode") in ("TR", "FA", "SGN"):
            desc = tx.get("description", "").strip()
            desc_lower = desc.lower()

            # 排除小聯盟合約與春訓邀請雜訊，保留大聯盟正式簽約與交易
            if "minor league contract" in desc_lower or "non-roster invitee" in desc_lower:
                continue

            if desc and desc not in seen:
                seen.add(desc)
                # 直接從官方 API 抓取涉及球隊 ID 並轉為標準中文名稱
                involved_teams = set()
                for key in ("team", "fromTeam", "toTeam"):
                    t_id = tx.get(key, {}).get("id")
                    if t_id in MLB_TEAM_ID_MAP:
                        involved_teams.add(MLB_TEAM_ID_MAP[t_id])

                trades.append({
                    "date": tx.get("date", end_date.strftime("%Y-%m-%d")),
                    "known_teams": list(involved_teams),
                    "description": desc,
                })

    # 由新到舊排序，取最新 120 筆大聯盟層級異動
    trades.reverse()
    selected = trades[:120]
    for idx, item in enumerate(selected):
        item["id"] = idx + 1
    return selected

def translate_batch(client: genai.Client, batch: list[dict]) -> list[TradeItem]:
    prompt = (
        "請將以下 MLB 官方英文交易與自由球員簽約紀錄，逐筆翻譯並整理成台灣職棒球迷習慣的繁體中文快報。\n"
        "【嚴格要求】：\n"
        "1. 輸入共有幾筆，就必須一對一輸出幾筆，絕對不可合併或遺漏任何一筆！\n"
        "2. teams 欄位必須保留輸入的 known_teams，若交易涉及多隊（description 中有提及另一支大聯盟球隊），請一併補齊該隊的標準台灣譯名（例如：紐約洋基、洛杉磯道奇、運動家等，運動家不可加奧克蘭）。\n"
        "3. 標題與內文一律稱「運動家」，不可出現「奧克蘭運動家」。\n\n"
        + json.dumps(batch, ensure_ascii=False)
    )

    for attempt in range(1, 5):
        try:
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=BatchResponse,
                    temperature=0.2,
                ),
            )
            parsed = json.loads(response.text)
            valid_names = set(MLB_TEAM_ID_MAP.values())
            results = []

            # 建立 id 對照表以確保官方 known_teams 絕對不會遺失
            known_map = {b["id"]: set(b["known_teams"]) for b in batch}

            for item in parsed.get("trades", []):
                merged_teams = set(known_map.get(item.get("id"), set()))
                for t in item.get("teams", []):
                    clean_t = "運動家" if "運動家" in t else t.strip()
                    if clean_t in valid_names:
                        merged_teams.add(clean_t)

                item["teams"] = sorted(list(merged_teams))
                item["headline"] = item.get("headline", "").replace("奧克蘭運動家", "運動家")
                item["summary"] = item.get("summary", "").replace("奧克蘭運動家", "運動家")
                results.append(TradeItem(**item))
            return results
        except Exception as e:
            if ("503" in str(e) or "429" in str(e)) and attempt < 4:
                print(f"AI 伺服器忙碌中，等待 15 秒後進行第 {attempt + 1} 次重試...")
                time.sleep(15)
            else:
                raise
    return []

def translate_and_structure(raw_trades: list[dict]) -> TradeReport:
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    if not raw_trades:
        return TradeReport(updated_at=today_str, trades=[])

    print(f"過濾小聯盟合約後，共抓到 {len(raw_trades)} 筆大聯盟層級交易與簽約，開始分批翻譯...")
    client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

    all_items: list[TradeItem] = []
    batch_size = 30
    for i in range(0, len(raw_trades), batch_size):
        batch = raw_trades[i : i + batch_size]
        print(f"正在處理第 {i + 1} ~ {i + len(batch)} 筆...")
        batch_results = translate_batch(client, batch)
        all_items.extend(batch_results)
        if i + batch_size < len(raw_trades):
            time.sleep(3)

    return TradeReport(updated_at=today_str, trades=all_items)

if __name__ == "__main__":
    raw_data = fetch_recent_mlb_trades(days=90)
    report = translate_and_structure(raw_data)
    os.makedirs("data", exist_ok=True)
    with open("data/mlb_trades.json", "w", encoding="utf-8") as f:
        json.dump(report.model_dump(), f, ensure_ascii=False, indent=2)
    print(f"完成！共寫入 {len(report.trades)} 筆大聯盟交易與簽約至 data/mlb_trades.json")
