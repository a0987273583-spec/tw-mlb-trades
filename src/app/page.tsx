"use client";

import React, { useState, useMemo } from "react";
import tradeData from "../../data/mlb_trades.json";

interface TeamAcquisition {
  team_zh: string;
  assets_zh: string[];
}

interface TradeItem {
  transaction_id: number;
  date: string;
  tier: "重磅交易" | "40人名單異動" | "小聯盟/現金交易";
  headline_zh: string;
  summary_zh: string;
  teams_involved_zh: string[];
  team_acquired: TeamAcquisition[];
  players_zh: string[];
  is_taiwanese_player: boolean;
  raw_description: string;
}

const HOT_TEAMS = ["道奇", "洋基", "紅襪", "天使", "教士", "響尾蛇", "大都會"];

export default function MLBTradesPage() {
  const [tierFilter, setTierFilter] = useState<string>("IMPORTANT");
  const [selectedTeam, setSelectedTeam] = useState<string>("ALL");
  const [onlyTaiwan, setOnlyTaiwan] = useState<boolean>(false);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});

  const transactions: TradeItem[] = (tradeData.transactions as TradeItem[]) || [];

  const allAvailableTeams = useMemo(() => {
    const teamSet = new Set<string>();
    transactions.forEach((tx) =>
      tx.teams_involved_zh.forEach((team) => teamSet.add(team))
    );
    return Array.from(teamSet).sort();
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (onlyTaiwan && !tx.is_taiwanese_player) return false;

      if (tierFilter === "IMPORTANT" && tx.tier === "小聯盟/現金交易") {
        return false;
      }
      if (
        tierFilter !== "ALL" &&
        tierFilter !== "IMPORTANT" &&
        tx.tier !== tierFilter
      ) {
        return false;
      }

      if (
        selectedTeam !== "ALL" &&
        !tx.teams_involved_zh.includes(selectedTeam)
      ) {
        return false;
      }

      return true;
    });
  }, [transactions, tierFilter, selectedTeam, onlyTaiwan]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyShareText = (tx: TradeItem) => {
    const acquiredText = tx.team_acquired
      .map((acq) => `• ${acq.team_zh}獲得：${acq.assets_zh.join("、")}`)
      .join("\n");
    const text = `【MLB 交易快報】${tx.headline_zh}\n${acquiredText}\n💡 懶人包：${tx.summary_zh}`;
    navigator.clipboard.writeText(text);
    alert("已複製交易懶人包，可直接貼上 PTT 或 Threads！");
  };

  const getTierBadgeStyle = (tier: TradeItem["tier"]) => {
    switch (tier) {
      case "重磅交易":
        return "bg-red-600 text-white font-bold";
      case "40人名單異動":
        return "bg-blue-600 text-white font-medium";
      default:
        return "bg-gray-200 text-gray-700";
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-10 bg-slate-900 text-white shadow-md">
        <div className="max-w-3xl mx-auto px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl">⚾</span>
            <h1 className="text-xl font-bold tracking-tight">
              台灣 MLB 交易快報
            </h1>
          </div>
          <p className="text-xs text-slate-300">
            最後同步：{tradeData.updated_at}（每日自動更新）
          </p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6">
        <section className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 mb-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-2">
              異動層級篩選
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setTierFilter("IMPORTANT")}
                className={`px-3 py-1.5 rounded-lg text-sm transition ${
                  tierFilter === "IMPORTANT"
                    ? "bg-slate-900 text-white font-semibold"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                ★ 重要交易（隱藏小聯盟雜訊）
              </button>
              <button
                onClick={() => setTierFilter("重磅交易")}
                className={`px-3 py-1.5 rounded-lg text-sm transition ${
                  tierFilter === "重磅交易"
                    ? "bg-red-600 text-white font-semibold"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                🔥 僅看重磅
              </button>
              <button
                onClick={() => setTierFilter("ALL")}
                className={`px-3 py-1.5 rounded-lg text-sm transition ${
                  tierFilter === "ALL"
                    ? "bg-slate-900 text-white font-semibold"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                全部紀錄 ({transactions.length})
              </button>
              <button
                onClick={() => setOnlyTaiwan(!onlyTaiwan)}
                className={`px-3 py-1.5 rounded-lg text-sm border transition ${
                  onlyTaiwan
                    ? "bg-amber-400 border-amber-500 text-slate-950 font-bold"
                    : "bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100"
                }`}
              >
                🇹🇼 台灣旅美球員
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase mb-2">
              球隊篩選
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setSelectedTeam("ALL")}
                className={`px-3 py-1 rounded-full text-xs transition ${
                  selectedTeam === "ALL"
                    ? "bg-blue-600 text-white font-semibold"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                全部球隊
              </button>
              {HOT_TEAMS.map((team) => (
                <button
                  key={team}
                  onClick={() => setSelectedTeam(team)}
                  className={`px-3 py-1 rounded-full text-xs transition ${
                    selectedTeam === team
                      ? "bg-blue-600 text-white font-semibold"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {team}
                </button>
              ))}

              <select
                value={selectedTeam}
                onChange={(e) => setSelectedTeam(e.target.value)}
                className="ml-auto text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="ALL">其他球隊總覽...</option>
                {allAvailableTeams.map((team) => (
                  <option key={team} value={team}>
                    {team}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <section className="space-y-4">
          {filteredTransactions.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-slate-200 text-slate-500">
              目前篩選條件下沒有符合的交易紀錄，試著切換「全部紀錄」或「全部球隊」看看！
            </div>
          ) : (
            filteredTransactions.map((tx) => (
              <article
                key={tx.transaction_id}
                className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 hover:border-slate-300 transition"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-md ${getTierBadgeStyle(
                        tx.tier
                      )}`}
                    >
                      {tx.tier}
                    </span>
                    {tx.is_taiwanese_player && (
                      <span className="text-xs px-2.5 py-0.5 rounded-md bg-amber-300 text-slate-900 font-bold">
                        🇹🇼 旅美動態
                      </span>
                    )}
                    <span className="text-xs text-slate-400">{tx.date}</span>
                  </div>

                  <div className="text-sm font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-full">
                    {tx.teams_involved_zh.join(" ⇄ ")}
                  </div>
                </div>

                <h2 className="text-lg font-bold text-slate-900 mb-3 leading-snug">
                  {tx.headline_zh}
                </h2>

                {tx.team_acquired && tx.team_acquired.length > 0 && (
                  <div className="bg-slate-50 rounded-lg p-3 mb-3 border border-slate-200/80 space-y-2">
                    {tx.team_acquired.map((acq, idx) => (
                      <div
                        key={idx}
                        className="text-sm flex flex-col sm:flex-row sm:items-baseline gap-1"
                      >
                        <span className="font-bold text-slate-900 shrink-0">
                          {acq.team_zh}獲得：
                        </span>
                        <span className="text-slate-700">
                          {acq.assets_zh.join("、")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="bg-blue-50/70 border-l-4 border-blue-500 p-3 rounded-r-lg text-sm text-slate-700 mb-3">
                  <span className="font-semibold text-blue-900">
                    💡 一句話看懂：
                  </span>
                  {tx.summary_zh}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-500">
                  <button
                    onClick={() => toggleExpand(tx.transaction_id)}
                    className="hover:text-slate-800 flex items-center gap-1"
                  >
                    <span>
                      {expandedIds[tx.transaction_id] ? "▲ 收合" : "▼ 查看"}
                    </span>
                    <span>MLB 官方英文原文</span>
                  </button>

                  <button
                    onClick={() => copyShareText(tx)}
                    className="hover:text-blue-600 font-medium"
                  >
                    📋 複製 PTT/Threads 懶人包
                  </button>
                </div>

                {expandedIds[tx.transaction_id] && (
                  <div className="mt-3 p-3 bg-slate-100 rounded-lg text-xs font-mono text-slate-600 leading-relaxed">
                    {tx.raw_description}
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
