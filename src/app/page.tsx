import fs from "fs";
import path from "path";

interface TradeItem {
  date: string;
  teams: string[];
  headline: string;
  summary: string;
  players_moved: string[];
}

interface TradeReport {
  updated_at: string;
  trades: TradeItem[];
}

function getTradesData(): TradeReport {
  try {
    const filePath = path.join(process.cwd(), "data", "mlb_trades.json");
    if (!fs.existsSync(filePath)) {
      return { updated_at: "尚無資料", trades: [] };
    }
    const fileContent = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(fileContent);
  } catch {
    return { updated_at: "讀取失敗", trades: [] };
  }
}

export default function Home() {
  const report = getTradesData();

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 py-10 px-4">
      <div className="max-w-4xl mx-auto">
        <header className="mb-10 border-b border-slate-800 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-block px-3 py-1 text-xs font-semibold tracking-wider text-blue-400 uppercase bg-blue-950/60 border border-blue-800/50 rounded-full mb-3">
                MLB 台灣球迷交易快報
              </span>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                大聯盟最新交易與異動總覽
              </h1>
            </div>
            <div className="text-sm text-slate-400 bg-slate-900 px-4 py-2 rounded-lg border border-slate-800">
              最後更新：<span className="text-slate-200 font-medium">{report.updated_at}</span>
            </div>
          </div>
        </header>

        {report.trades.length === 0 ? (
          <div className="text-center py-16 bg-slate-900/50 rounded-2xl border border-slate-800">
            <p className="text-slate-400 text-lg">近 7 日暫無重大球員交易紀錄，系統每日將自動更新。</p>
          </div>
        ) : (
          <div className="space-y-6">
            {report.trades.map((trade, index) => (
              <article
                key={index}
                className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-lg hover:border-slate-700 transition"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex flex-wrap gap-2">
                    {trade.teams.map((team, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-0.5 text-xs font-bold bg-indigo-950 text-indigo-300 border border-indigo-800/60 rounded-md"
                      >
                        {team}
                      </span>
                    ))}
                  </div>
                  <time className="text-xs text-slate-400 font-mono">{trade.date}</time>
                </div>

                <h2 className="text-xl font-bold text-white mb-3 leading-snug">
                  {trade.headline}
                </h2>

                <p className="text-slate-300 leading-relaxed mb-4 text-sm sm:text-base">
                  {trade.summary}
                </p>

                {trade.players_moved && trade.players_moved.length > 0 && (
                  <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-500 font-medium">異動籌碼：</span>
                    {trade.players_moved.map((player, pIdx) => (
                      <span
                        key={pIdx}
                        className="text-xs bg-slate-800 text-slate-200 px-2.5 py-1 rounded-md"
                      >
                        {player}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
