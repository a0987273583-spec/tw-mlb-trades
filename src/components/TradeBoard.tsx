"use client";

import { useState, useMemo } from "react";

export interface TradeItem {
  date: string;
  teams: string[];
  headline: string;
  summary: string;
  players_moved: string[];
}

export interface TradeReport {
  updated_at: string;
  trades: TradeItem[];
}

export default function TradeBoard({ report }: { report: TradeReport }) {
  const [selectedTeam, setSelectedTeam] = useState<string>("全部球隊");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // 自動從現有資料中提取所有出現過的球隊（不重複並排序）
  const availableTeams = useMemo(() => {
    const teamSet = new Set<string>();
    report.trades.forEach((trade) => {
      trade.teams?.forEach((team) => {
        if (team.trim()) teamSet.add(team.trim());
      });
    });
    return ["全部球隊", ...Array.from(teamSet).sort()];
  }, [report.trades]);

  // 依據「所選球隊」與「搜尋關鍵字」即時過濾資料
  const filteredTrades = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return report.trades.filter((trade) => {
      const matchTeam =
        selectedTeam === "全部球隊" ||
        (trade.teams && trade.teams.includes(selectedTeam));

      const matchQuery =
        !query ||
        trade.headline.toLowerCase().includes(query) ||
        trade.summary.toLowerCase().includes(query) ||
        trade.teams?.some((t) => t.toLowerCase().includes(query)) ||
        trade.players_moved?.some((p) => p.toLowerCase().includes(query));

      return matchTeam && matchQuery;
    });
  }, [report.trades, selectedTeam, searchQuery]);

  return (
    <main className="min-h-screen bg-[#070D19] text-slate-100 py-10 px-4 selection:bg-red-600 selection:text-white">
      {/* 頂部 MLB 經典紅藍裝飾條 */}
      <div className="fixed top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#002D72] via-[#E31937] to-[#002D72] z-50" />

      <div className="max-w-4xl mx-auto">
        {/* 頁首區塊 */}
        <header className="mb-8 border-b border-slate-800/80 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="inline-block px-3 py-1 text-xs font-bold tracking-wider text-white uppercase bg-[#002D72] border border-blue-500/40 rounded-full shadow-sm">
                  MLB 台灣球迷交易快報
                </span>
                <span className="inline-block px-2.5 py-1 text-xs font-semibold text-red-400 bg-red-950/50 border border-red-800/40 rounded-full">
                  每日自動更新
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                大聯盟最新交易與簽約總覽
              </h1>
            </div>
            <div className="text-sm text-slate-300 bg-[#0F172A] px-4 py-2.5 rounded-xl border border-slate-800 shadow-inner">
              最後更新：<span className="text-amber-400 font-semibold">{report.updated_at}</span>
            </div>
          </div>
        </header>

        {/* 搜尋與篩選控制區 */}
        <section className="mb-8 bg-[#0D1526] border border-slate-800/90 rounded-2xl p-5 shadow-xl space-y-4">
          {/* 球員／關鍵字搜尋框 */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋球員姓名（中/英文）、球隊或交易關鍵字..."
              className="w-full bg-[#070D19] text-slate-100 placeholder-slate-500 border border-slate-700/80 focus:border-red-500 focus:ring-2 focus:ring-red-500/20 rounded-xl py-3 pl-4 pr-10 text-sm sm:text-base outline-none transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs bg-slate-800 px-2 py-1 rounded-md"
              >
                清除
              </button>
            )}
          </div>

          {/* 球隊快速篩選按鈕列 */}
          {availableTeams.length > 1 && (
            <div>
              <div className="text-xs text-slate-400 mb-2 font-medium">
                依涉及球隊篩選：
              </div>
              <div className="flex flex-wrap gap-2">
                {availableTeams.map((team) => {
                  const isActive = selectedTeam === team;
                  return (
                    <button
                      key={team}
                      onClick={() => setSelectedTeam(team)}
                      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition cursor-pointer ${
                        isActive
                          ? "bg-[#E31937] text-white shadow-md shadow-red-900/40 border border-red-400/50"
                          : "bg-[#131E36] text-slate-300 hover:bg-[#1C2B4D] hover:text-white border border-slate-700/60"
                      }`}
                    >
                      {team}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 篩選結果筆數提示 */}
        <div className="flex items-center justify-between mb-4 px-1 text-xs sm:text-sm text-slate-400">
          <span>
            目前顯示 <strong className="text-white">{filteredTrades.length}</strong> 筆異動紀錄
            {selectedTeam !== "全部球隊" && `（篩選：${selectedTeam}）`}
          </span>
          {(selectedTeam !== "全部球隊" || searchQuery) && (
            <button
              onClick={() => {
                setSelectedTeam("全部球隊");
                setSearchQuery("");
              }}
              className="text-red-400 hover:text-red-300 underline cursor-pointer"
            >
              重設所有篩選條件
            </button>
          )}
        </div>

        {/* 交易卡片列表 */}
        {filteredTrades.length === 0 ? (
          <div className="text-center py-16 bg-[#0D1526] rounded-2xl border border-slate-800">
            <p className="text-slate-300 text-lg font-medium mb-2">
              找不到符合條件的交易或簽約紀錄
            </p>
            <p className="text-slate-500 text-sm">
              請嘗試清除搜尋關鍵字或切換回「全部球隊」
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {filteredTrades.map((trade, index) => (
              <article
                key={index}
                className="bg-[#0D1526] border border-slate-800/90 rounded-2xl p-6 shadow-lg hover:border-blue-500/40 hover:bg-[#101A2E] transition duration-200"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex flex-wrap gap-2">
                    {trade.teams.map((team, idx) => (
                      <button
                        key={idx}
                        onClick={() => setSelectedTeam(team)}
                        title={`點擊篩選「${team}」的所有異動`}
                        className="px-2.5 py-1 text-xs font-bold bg-[#002D72]/70 hover:bg-[#002D72] text-blue-200 border border-blue-500/40 rounded-md transition cursor-pointer"
                      >
                        {team}
                      </button>
                    ))}
                  </div>
                  <time className="text-xs text-slate-400 font-mono bg-slate-900/90 px-2.5 py-1 rounded border border-slate-800">
                    {trade.date}
                  </time>
                </div>

                <h2 className="text-xl font-bold text-white mb-3 leading-snug">
                  {trade.headline}
                </h2>

                <p className="text-slate-300 leading-relaxed mb-4 text-sm sm:text-base">
                  {trade.summary}
                </p>

                {trade.players_moved && trade.players_moved.length > 0 && (
                  <div className="pt-3.5 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-amber-400/90 font-semibold">
                      異動球員／籌碼：
                    </span>
                    {trade.players_moved.map((player, pIdx) => (
                      <button
                        key={pIdx}
                        onClick={() => setSearchQuery(player.split("(")[0].trim())}
                        title="點擊搜尋此球員"
                        className="text-xs bg-[#16223B] hover:bg-[#1F3052] text-slate-200 border border-slate-700/70 px-2.5 py-1 rounded-md transition cursor-pointer"
                      >
                        {player}
                      </button>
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
