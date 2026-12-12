import os
import json
import requests
from datetime import datetime, timedelta
from typing import List, Literal
from pydantic import BaseModel, Field
from google import genai

class TeamAcquisition(BaseModel):
    team_zh: str = Field(
        description="?脣?蝐Ⅳ????????陛蝔梧?銝?????嚗?憒??????箝撠曇?嚗?
    )
    assets_zh: List[str] = Field(
        description="閰脩??敺????蝣潭??殷???????憒?憭扯健蝧像 (Shohei Ohtani)嚗????∠?蝣潔蝙?典???刻?隤?憒??亙???? (PTBNL)??漱???偷蝝???嚗?
    )

class TradeItem(BaseModel):
    transaction_id: int = Field(description="MLB 摰鈭斗?蝝??ID嚗?箏?蝑?雿蛛??洵銝蝑?ID嚗?)
    date: str = Field(description="鈭斗??交? YYYY-MM-DD")
    tier: Literal["??鈭斗?", "40鈭箏??桃??, "撠???暸?鈭斗?"] = Field(
        description="?寞???亙?摨艾??鞈風?憭扳蝘??閰摯??蝔漲"
    )
    headline_zh: str = Field(
        description="?啁擃?啗?憸冽??擃葉?璅?嚗?5摮誑?改?"
    )
    summary_zh: str = Field(
        description="?典?????隤閰梯圾?漱?摰寡???啣???嚗?0摮誑?改?"
    )
    teams_involved_zh: List[str] = Field(
        description="瘨???????????陛蝔梧?靘?嚗'??', '瘣']"
    )
    team_acquired: List[TeamAcquisition] = Field(
        description="蝯???閫?????亦敺?蝐Ⅳ??箏?寧??憒?DFA ??皜⊥韏堆?嚗????箇敺??⊥??瑁??啣?????
    )
    players_zh: List[str] = Field(
        description="???????啁蝧霅臬?嚗??望???嚗??嫣噶????蝐日＊蝷?
    )
    is_taiwanese_player: bool = Field(
        description="?臬??啁???嚗??剖??脯?瑕????????梁??撐?脫?蝑?"
    )
    raw_description: str = Field(description="???望?鈭斗??膩嚗?蝑?雿菜??舐??蝚西?銝脫嚗?)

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
    雿銝雿?瘛梁??啁 MLB 璉?撠?雿振??撠誑銝?MLB 摰??鈭斗?蝝???渡?銝衣蕃霅舀??啁?蕙蝧?梯???擃葉??瑽?鞈???    
    ???陌??銵?撘瑕閬???    1. ???迂銝敺蝙?典???擃陛蝔曹?????摮?
       - Yankees -> 瘣嚗?撖急??綽??odgers -> ???ed Sox -> 蝝左?hite Sox -> ?質左
       - Diamondbacks -> ?踹偏?uardians -> 摰風?thletics -> ??摰塚?銝?憟批??哨?
       - Braves -> ?ㄚ?ets -> 憭折?hillies -> 鞎餃?鈭箝ationals -> ???arlins -> 擐祆?擳?       - Cubs -> 撠??eds -> 蝝犖?rewers -> ??犖?irates -> 瘚瑞??ardinals -> 蝝?
       - Rockies -> ?賜ㄞ?adres -> ?ㄚ?iants -> 撌其犖?rioles -> ?雄?ays -> ??
       - Blue Jays -> ?野?igers -> ???oyals -> ?振?wins -> ???stros -> 憭芰征鈭?       - Angels -> 憭拐蝙?ariners -> 瘞湔??angers -> ????    2. 鈭斗?蝐Ⅳ銵?頧?嚗?       - player to be named later -> ?亙???? (PTBNL)
       - cash considerations -> ?暸?鈭斗?
       - international bonus pool money -> ??蝪賜???憿?       - designated for assignment -> ??霈腹 (DFA)
       - claimed off waivers -> 敺?皜∪??格??    3. ?霅臬?隢蝙?典???擃虜閬陌??銝血敺?祈????望???嚗?憒?鞎 (Mookie Betts)??    4. ??雿菔?蝐Ⅳ?圾閬???
       - MLB API 撣詨???璅??嫣漱????璇??∠????隢?敹???憭押??賊??舐?鈭斗??蔥?箏銝?拐辣??       - ??`team_acquired` 甈?銝哨?蝎暹?????舐????芰敺鈭??⊥?蝐Ⅳ??箏?寧??憒?DFA ?啣?嚗???`team_acquired` 憛怠神閰脣銵????嚗蒂??`assets_zh` 閮餅??? [?? ??霈腹 (DFA)??    
    ??鞈?嚗?    {json.dumps(raw_transactions, ensure_ascii=False, indent=2)}
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
        config={
            "response_mime_type": "application/json",
            "response_json_schema": DailyTradeReport.model_json_schema(),
            "temperature": 0.1,
        },
    )
    
    return DailyTradeReport.model_validate_json(response.text)

if __name__ == "__main__":
    print("甇?敺?MLB Stats API ????唬漱??..")
    raw_data = fetch_mlb_transactions(days_back=3)
    print(f"?望???{len(raw_data)} 蝑???鈭斗?/?啣?蝝??甇??澆 AI ?脰?蝐Ⅳ?圾?蕃霅?..")
    
    report = translate_and_structure(raw_data)
    report.updated_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    report.total_count = len(report.transactions)
    
    output_path = "data/mlb_trades.json"
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(report.model_dump_json(indent=2))
        
    print(f"摰?嚗歇?脣???{output_path}")
