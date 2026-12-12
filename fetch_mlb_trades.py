import os
import re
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

MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
]

class TradeItem(BaseModel):
    uid: str = Field(default="", description="系統識別指紋，請原樣保留")
    date: str = Field(description="交易或簽約日期 YYYY-MM-DD")
    category: str = Field(description="異動類型，僅能從 ['交易', '自由球員簽約', '續約／留人', '讓渡／其他'] 四選一")
    contract_info: str = Field(default="", description="合約年限與金額重點（例如 '3年 $90M'、'1年合約'、'多換一交易'），若無確切金額則寫年限或交易形式，不可編造數字")
    teams: list[str] = Field(description="涉及球隊標準繁體中文名稱")
    headline: str = Field(description="台灣專業棒球媒體風格的繁體中文標題，球員人名必須使用官方英文原文")
    summary: str = Field(description="台灣球迷習慣的繁體中文交易/簽約/續約摘要與籌碼分析，約 80-120 字，所有球員人名必須保留英文原文")
    players_moved: list[str] = Field(description="異動球員名單，僅填寫官方英文原名（例如 ['Jarren Duran']），不可加註中文譯名")

class BatchResponse(BaseModel):
    trades: list[TradeItem]

class TradeReport(BaseModel):
    updated_at: str
    trades: list[TradeItem]

def make_uid(date_str: str, text: str) -> str:
    return hashlib.md5(f"{date_str}:{text}".encode("utf-8")).hexdigest()[:12]

def clean_player_name(name: str) -> str:
    return re.sub(r"\s*[\(（][^\x00-\x7F]+[\)）]", "", name).strip()

def is_major_move(tx: dict) -> bool:
    type_code = tx.get("typeCode", "")
    desc = tx.get("description", "").strip()
    desc_lower = desc.lower()

    if not desc:
        return False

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

    if type_code in ("TR", "FA", "SGN", "EXT", "RES", "CL"):
        return True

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

    combined.sort(key=lambda x: x["date"], reverse=True)
    return combined

def translate_batch(client: genai.Client, batch: list[dict]) -> list[TradeItem]:
    prompt = (
        "請將以下 MLB 官方英文交易、自由球員簽約與續約自家球員紀錄，逐筆整理成台灣專業棒球媒體習慣的繁體中文快報。\n"
        "【嚴格格式與用語規範】：\n"
        "1. 輸入共有幾筆，就必須一對一輸出幾筆，每筆的 uid 必須原封不動保留！\n"
        "2. category 必須嚴格從 ['交易', '自由球員簽約', '續約／留人', '讓渡／其他'] 四選一。\n"
        "3. contract_info 填寫簡短重點標籤：若公告有提及合約年限或確切金額，請寫出（例如 '2年 $30M'、'1年大聯盟合約'）；若為交易請寫交換規模（例如 '3換1交易'、'球員換現金'）。嚴禁猜測或編造未確認的金額！\n"
        "4. 【極重要】所有球員姓名在 headline、summary 與 players_moved 中，**一律必須保留英文原文**，嚴禁寫成中文音譯。\n"
        "5. teams 欄位必須保留輸入的 known_teams，若描述中有提及另一支大聯盟球隊，請補齊該隊的標準台灣譯名（運動家不可加奧克蘭）。\n\n"
        + json.dumps(batch, ensure_ascii=False)
    )

    for attempt in range(1, 7):
        model_name = MODELS[(attempt - 1) % len(MODELS)]
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=BatchResponse,
                    temperature=0.2,
                ),
            )
            parsed = json.loads(response.text)
            valid_names = set(MLB_TEAM_ID_MAP.values())
            valid_cats = {"交易", "自由球員簽約", "續約／留人", "讓渡／其他"}
            known_map = {b["uid"]: set(b["known_teams"]) for b in batch}
            results = []

            for item in parsed.get("trades", []):
                uid = item.get("uid", "")
                merged_teams = set(known_map.get(uid, set()))
                for t in item.get("teams", []):
                    clean_t = "運動家" if "運動家" in t else t.strip()
                    if clean_t in valid_names:
                        merged_teams.add(clean_t)

                cat = item.get("category", "自由球員簽約")
                if cat not in valid_cats:
                    cat = "讓渡／其他"

                item["category"] = cat
                item["teams"] = sorted(list(merged_teams))
                item["headline"] = item.get("headline", "").replace("奧克蘭運動家", "運動家")
                item["summary"] = item.get("summary", "").replace("奧克蘭運動家", "運動家")
                item["players_moved"] = [clean_player_name(p) for p in item.get("players_moved", []) if p.strip()]
                results.append(TradeItem(**item))
            return results
        except Exception as e:
            err_msg = str(e)
            if ("503" in err_msg or "429" in err_msg or "UNAVAILABLE" in err_msg) and attempt < 6:
                wait_sec = attempt * 10
                next_model = MODELS[attempt % len(MODELS)]
                print(f"[{model_name}] 尖峰忙碌中，等待 {wait_sec} 秒後切換至 [{next_model}] 重試 (第 {attempt + 1} 次)...")
                time.sleep(wait_sec)
            else:
                raise
    return []

def save_progress(file_path: str, today_str: str, items: list[TradeItem]):
    os.makedirs(os.path.dirname(file_path), exist_ok=True)
    dedup: dict[str, TradeItem] = {}
    for item in items:
        item.players_moved = [clean_player_name(p) for p in item.players_moved if p.strip()]
        key = item.uid if item.uid else make_uid(item.date, item.headline)
        dedup[key] = item
    sorted_items = sorted(dedup.values(), key=lambda x: x.date, reverse=True)[:300]
    report = TradeReport(updated_at=today_str, trades=sorted_items)
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(report.model_dump(), f, ensure_ascii=False, indent=2)

def update_trades_database(days: int = 90):
    today_str = datetime.utcnow().strftime("%Y-%m-%d")
    file_path = "data/mlb_trades.json"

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
    new_raw = [item for item in all_raw if item["uid"] not in existing_uids][:180]
    print(f"共掃描到 {len(all_raw)} 筆重大異動，其中 {len(new_raw)} 筆為尚未收錄的新紀錄...")

    if new_raw:
        client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])
        batch_size = 15
        for i in range(0, len(new_raw), batch_size):
            batch = new_raw[i : i + batch_size]
            print(f"正在翻譯第 {i + 1} ~ {i + len(batch)} 筆新紀錄...")
            translated = translate_batch(client, batch)
            existing_items.extend(translated)
            save_progress(file_path, today_str, existing_items)
            if i + batch_size < len(new_raw):
                time.sleep(2)
    else:
        save_progress(file_path, today_str, existing_items)

    print(f"全部更新完成！資料庫目前共收錄 {min(len(existing_items), 300)} 筆完整交易、簽約與續約紀錄。")

if __name__ == "__main__":
    update_trades_database(days=90)
