import os
import json
import time
import hashlib
from datetime import datetime, timedelta
import requests
from pydantic import BaseModel, Field
from google import genai
from google.genai import types

MLB_TEAM_ID_MAP = {
    147: "紐約洋基", 111: "波士頓紅襪", 141: "多倫多藍鳥", 139: "坦帕灣光芒", 110: "巴爾的摩金鶯",
    114: "克里夫蘭守護者", 118: "堪薩斯市皇家", 116: "底特律老虎", 142: "明尼蘇達雙城", 145: "芝加哥白襪",
    117: "休士頓太空人", 136: "西雅圖水手", 140: "德州遊騎兵", 108: "洛杉磯天使", 133: "運動家",
    144: "亞特蘭大勇士", 143: "費城費城人", 121: "紐約大都會", 146: "邁阿密馬林魚", 120: "華盛頓國民",
    158: "密爾瓦基釀酒人", 112: "芝加哥小熊", 138: "聖路易紅雀", 113: "辛辛那提紅人", 134: "匹茲堡海盜",
    119: "洛杉磯道奇", 135: "聖地牙哥教士", 109: "亞利桑那響尾蛇", 137: "舊金山巨人", 115: "科羅拉多落磯",
}

class TradeItem(BaseModel):
    uid: str = Field(default="", description="系統識別指紋，請原樣保留")
    date: str = Field(description="交易或簽約日期 YYYY-MM-DD")
    teams: list[str] = Field(description="涉及球隊標準繁體中文名稱")
    headline: str = Field(description="台灣棒球媒體風格的吸睛繁體中文標題")
    summary: str = Field(description="台灣球迷習慣的繁體中文交易/簽約/續約摘要與籌碼分析，約 80-120 字")
    players_moved: list[str] = Field(description="異動球員名單（英文原名與常見中文譯名）")

class BatchResponse(BaseModel):
    trades: list[TradeItem]

class TradeReport(BaseModel):
    updated_at: str
    trades: list[TradeItem]

def make_uid(date_str: str, text: str) -> str:
    return hashlib.md5(f"{date_str}:{text}".encode("utf-8")).hexdigest()[:12]

def is_major_move(tx: dict) -> bool:
    """不死鎖 typeCode，改以官方公告實際動作判斷是否為交易、自由球員簽約或續約自家球員"""
    type_code = tx.get("typeCode", "")
    desc = tx.get("description", "").strip()
    desc_lower = desc.lower()

    if not desc:
        return False

    # 排除純小聯盟合約、春訓邀請與一般升降/傷兵名單異動
    exclude_keywords = [
        "minor league contract",
        "non-roster invitee",
        "optioned",
        "recalled",
        "assigned",
        "transferred",
        "placed on the",
        "activated from",
        "outrighted",
    ]
    if any(kw in desc_lower for kw in exclude_keywords):
        return False

    # 明確屬於交易、簽約、續約、讓渡撿走的代碼
    if type_code in ("TR", "FA", "SGN", "EXT", "RES", "CL"):
        return True

    # 即使代碼歸類在 SC（狀態變更）或其他，只要描述出現簽約、續約、交易關鍵字一律收錄
    include_keywords = [
        "traded",
        "signed",
        "re-signed",
        "agreed to terms",
        "contract extension",
        "claimed off waivers",
    ]
    return any(kw in desc_lower for kw in include_keywords)

def fetch_all_mlb_moves(days: int = 90) -> list[dict]:
    end_date = datetime.utcnow()
    start_date = end_date - timedelta(days=days)
    url = (
        f"https://statsapi.mlb.com/api/v1/transactions"
        f"?startDate={start_date.strftime('%Y-%m-%d')}"
        f"&endDate={end_date.strftime('%Y-%m-%d')}"
    )
    print(f"正在從 MLB Stats API 全面掃描近 {days} 天所有交易、FA 簽約與續約紀錄...")
    resp = requests.get(url, timeout=30)
    resp.raise_for_status()
    data = resp.json()

    # 將同一天、同一筆交易（同兩隊互換）的分散紀錄先合併，避免重複佔用額度
    grouped_trades: dict[str, dict] = {}
    individual_moves: list[dict] = []
    seen_desc = set()

    for tx in data.get("transactions", []):
        if not is_major_move(tx):
            continue

        desc = tx.get("description", "").strip()
        if desc in seen_desc:
            continue
        seen_desc.add(desc)

        tx_date = tx.get("date", end_date.strftime("%Y-%m-%d"))
        type_code = tx.get("typeCode", "")

        involved_teams = set()
        for key in ("team", "fromTeam", "toTeam"):
            t_id = tx.get(key, {}).get("id")
            if t_id in MLB_TEAM_ID_MAP:
                involved_teams.add(MLB_TEAM_ID_MAP[t_id])
        team_list = sorted(list(involved_teams))

        # 若為同一天且涉及兩支球隊的交易，合併成同一筆事件
        if type_code == "TR" and len(team_list) == 2:
            group_key = f"{tx_date}:{'_'.join(team_list)}"
            if group_key not in grouped_trades:
                grouped_trades[group_key] = {
                    "date": tx_date,
                    "known_teams": team_list,
                    "descriptions": [desc],
                }
            else:
                grouped_trades[group_key]["descriptions"].append(desc)
        else:
            individual_moves.append({
                "date": tx_date,
                "known_teams": team_list,
                "description": desc,
            })

    combined: list[dict] = []
    for g in grouped_trades.values():
        merged_desc = " / ".join(g["descriptions"])
        combined.append({
            "uid": make_uid(g["date"], merged_desc),
            "date": g["date"],
            "known_teams": g["known_teams"],
            "description": merged_desc,
        })

    for m in individual_moves:
        combined.append({
            "uid": make_uid(m["date"], m["description"]),
            "date": m["date"],
            "known_teams": m["known_teams"],
            "description": m["description"],
        })

    # 依日期由新到舊排序
    combined.sort(key=lambda x: x["date"], reverse=True)
    return combined

def translate_batch(client: genai.Client, batch: list[dict]) -> list[TradeItem]:
    prompt = (
        "請將以下 MLB 官方英文交易、自由球員簽約與續約自家球員紀錄，逐筆翻譯並整理成台灣職棒球迷習慣的繁體中文快報。\n"
        "【嚴格要求】：\n"
        "1. 輸入共有幾筆，就必須一對一輸出幾筆，每筆的 uid 必須原封不動保留，絕對不可合併或遺漏！\n"
        "2. 若為續約自家球員（如 re-signed / extension / agreed to terms），請在標題清楚寫出「續約」或「簽回自家球員」。\n"
        "3. teams 欄位必須保留輸入的 known_teams，若描述中有提及另一支大聯盟球隊，請補齊該隊的標準台灣譯名（例如：紐約洋基、洛杉磯道奇、運動家等）。\n"
        "4. 標題與內文一律稱「運動家」，不可出現「奧克蘭運動家」。\n\n"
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
            known_map = {b["uid"]: set(b["known_teams"]) for b in batch}
            results = []

            for item in parsed.get("trades", []):
                uid = item.get("uid", "")
                merged_teams = set(known_map.get(uid, set()))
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

def update_trades_database(days: int = 90) -> TradeReport:
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    file_path = "data/mlb_trades.json"

    # 讀取現有已翻譯的歷史資料，避免每次重跑都覆蓋遺失
    existing_items: list[TradeItem] = []
    existing_uids = set()
    if os.path.exists(file_path):
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                old_data = json.load(f)
                for t in old_data.get("trades", []):
                    if t.get("uid"):
                        existing_uids.add(t["uid"])
                        existing_items.append(TradeItem(**t))
        except Exception:
            pass

    all_raw = fetch_all_mlb_moves(days=days)
    # 找出尚未翻譯的新增紀錄（上限一次最多處理 180 筆新紀錄）
    new_raw = [item for item in all_raw if item["uid"] not in existing_uids][:180]
    print(f"共掃描到 {len(all_raw)} 筆重大異動，其中 {len(new_raw)} 筆為尚未收錄的新紀錄...")

    new_translated: list[TradeItem] = []
    if new_raw:
        client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
        batch_size = 30
        for i in range(0, len(new_raw), batch_size):
            batch = new_raw[i : i + batch_size]
            print(f"正在翻譯第 {i + 1} ~ {i + len(batch)} 筆新紀錄...")
            new_translated.extend(translate_batch(client, batch))
            if i + batch_size < len(new_raw):
                time.sleep(3)

    # 合併新舊資料並依日期由新到舊排序（保留最新 300 筆）
    merged_all = new_translated + existing_items
    merged_all.sort(key=lambda x: x.date, reverse=True)
    return TradeReport(updated_at=today_str, trades=merged_all[:300])

if __name__ == "__main__":
    report = update_trades_database(days=90)
    os.makedirs("data", exist_ok=True)
    with open("data/mlb_trades.json", "w", encoding="utf-8") as f:
        json.dump(report.model_dump(), f, ensure_ascii=False, indent=2)
    print(f"全部更新完成！資料庫目前共收錄 {len(report.trades)} 筆完整交易、簽約與續約紀錄。")
