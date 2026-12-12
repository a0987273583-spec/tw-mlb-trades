import os
import json
import requests
from datetime import datetime, timedelta
from typing import List, Literal
from pydantic import BaseModel, Field
from google import genai

class TeamAcquisition(BaseModel):
    team_zh: str = Field(
        description="獲得籌碼的球隊台灣習慣簡稱（不加『隊』字，例如：道奇、洋基、響尾蛇）"
    )
    assets_zh: List[str] = Field(
        description="該球隊獲得的球員或籌碼清單，球員附英文原名（如：大谷翔平 (Shohei Ohtani)），非球員籌碼使用台灣慣用術語（如：日後指定球員 (PTBNL)、現金交易、國際簽約金配額）"
    )

class TradeItem(BaseModel):
    transaction_id: int = Field(description="MLB 官方交易紀錄 ID（若為多筆合併，取第一筆 ID）")
    date: str = Field(description="交易日期 YYYY-MM-DD")
    tier: Literal["重磅交易", "40人名單異動", "小聯盟/現金交易"] = Field(
        description="根據球員知名度、全明星資歷、百大新秀順位評估重要程度"
    )
    headline_zh: str = Field(
        description="台灣體育新聞風格的繁體中文短標題（25字以內）"
    )
    summary_zh: str = Field(
        description="用台灣棒球術語白話解析交易內容與雙方戰力意圖（60字以內）"
    )
    teams_involved_zh: List[str] = Field(
        description="涉及的所有球隊台灣習慣簡稱，例如：['道奇', '洋基']"
    )
    team_acquired: List[TeamAcquisition] = Field(
        description="結構化拆解各隊分別獲得的籌碼。若為單方異動（如 DFA 或讓渡撿走），則僅列出獲得球員或執行異動的球隊。"
    )
    players_zh: List[str] = Field(
        description="所有涉及的球員台灣習慣譯名（附英文原名），方便搜尋與標籤顯示"
    )
    is_taiwanese_player: bool = Field(
        description="是否包含台灣旅美球員（如鄭宗哲、鄧愷威、李灝宇、林昱珉、張育成等）"
    )
    raw_description: str = Field(description="原始英文交易描述（多筆合併時可用換行符號串接）")

class DailyTradeReport(BaseModel):
    updated_at: str
    total_count: int
    transactions: List[TradeItem]

def fetch_mlb_transactions(days_back: int = 3) -> list:
    end_date = datetime.utcnow().strftime("%Y-%m-%d")
    start_date = (datetime.utcnow() - timedelta(days=days_back)).strftime("%Y-%m-%d")
    
    url = "https://statsapi.mlb.com/api/v1/transactions"
    params = {"startDate": start_date, "endDate": end_date}
    
    response = requests.get(url, params=params, timeout=15)
    response.raise_for_status()
    data = response.json()
    
    raw_list = data.get("transactions", [])
    target_codes = {"TR", "DFA", "CLW"}
    
    filtered = []
    for item in raw_list:
        if item.get("typeCode") in target_codes and item.get("description"):
            filtered.append({
                "id": item.get("id"),
                "date": item.get("date"),
                "type": item.get("typeDesc"),
                "description": item.get("description")
            })
            
    unique_tx = {tx["description"]: tx for tx in filtered}.values()
    return list(unique_tx)

def translate_and_structure(raw_transactions: list) -> DailyTradeReport:
    if not raw_transactions:
        return DailyTradeReport(
            updated_at=datetime.now().isoformat(),
            total_count=0,
            transactions=[]
        )

    client = genai.Client()
    
    prompt = f"""
    你是一位資深的台灣 MLB 棒球專欄作家。請將以下 MLB 官方原始交易紀錄，整理並翻譯成台灣球迷習慣閱讀的繁體中文結構化資料。
    
    【台灣譯名與術語強制規範】
    1. 球隊名稱一律使用台灣媒體簡稱且「不加隊字」：
       - Yankees -> 洋基（禁寫揚基）、Dodgers -> 道奇、Red Sox -> 紅襪、White Sox -> 白襪
       - Diamondbacks -> 響尾蛇、Guardians -> 守護者、Athletics -> 運動家（不加奧克蘭）
       - Braves -> 勇士、Mets -> 大都會、Phillies -> 費城人、Nationals -> 國民、Marlins -> 馬林魚
       - Cubs -> 小熊、Reds -> 紅人、Brewers -> 釀酒人、Pirates -> 海盜、Cardinals -> 紅雀
       - Rockies -> 落磯、Padres -> 教士、Giants -> 巨人、Orioles -> 金鶯、Rays -> 光芒
       - Blue Jays -> 藍鳥、Tigers -> 老虎、Royals -> 皇家、Twins -> 雙城、Astros -> 太空人
       - Angels -> 天使、Mariners -> 水手、Rangers -> 遊騎兵
    2. 交易籌碼術語轉換：
       - player to be named later -> 日後指定球員 (PTBNL)
       - cash considerations -> 現金交易
       - international bonus pool money -> 國際簽約金配額
       - designated for assignment -> 指定讓渡 (DFA)
       - claimed off waivers -> 從讓渡名單承接
    3. 球員譯名請使用台灣媒體常見譯名，並在後方括號附上英文原名，例如：貝茲 (Mookie Betts)。
    4. 【合併與籌碼拆解規則】：
       - MLB API 常將同一樁多方交易拆成多條球員異動紀錄，請務必將同一天、互相關聯的交易合併為單一物件。
       - 在 `team_acquired` 欄位中，精準列出「每支球隊各自獲得哪些球員或籌碼」。若為單方異動（如 DFA 異動），則 `team_acquired` 填寫該執行異動的球隊，並在 `assets_zh` 註明「將 [球員名] 指定讓渡 (DFA)」。
    
    原始資料：
    {json.dumps(raw_transactions, ensure_ascii=False, indent=2)}
    """

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=prompt,
        config={
            "response_mime_type": "application/json",
            "response_json_schema": DailyTradeReport.model_json_schema(),
            "temperature": 0.1,
        },
    )
    
    return DailyTradeReport.model_validate_json(response.text)

if __name__ == "__main__":
    print("正在從 MLB Stats API 抓取最新交易...")
    raw_data = fetch_mlb_transactions(days_back=3)
    print(f"共抓到 {len(raw_data)} 筆不重複交易/異動紀錄，正在呼叫 AI 進行籌碼拆解與翻譯...")
    
    report = translate_and_structure(raw_data)
    report.updated_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    report.total_count = len(report.transactions)
    
    output_path = "data/mlb_trades.json"
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(report.model_dump_json(indent=2))
        
    print(f"完成！已儲存至 {output_path}")
