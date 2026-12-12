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

  const availableTeams = useMemo(() => {
    const teamSet = new Set<string>();
    report.trades.forEach((trade) => {
      trade.teams?.forEach((team) => {
        if (team.trim()) teamSet.add(team.trim());
      });
    });
    return ["全部球隊", ...Array.from(teamSet).sort()];
  }, [report.trades]);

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
    <>
      <div className="top-bar" />
      <main className="container">
        <header className="hero-header">
          <div>
            <div className="badge-row">
              <span className="badge-mlb">MLB 台灣球迷交易快報</span>
              <span className="badge-live">● 每日自動同步</span>
            </div>
            <h1 className="main-title">大聯盟最新交易與簽約總覽</h1>
          </div>
          <div className="update-box">
            最後更新：<span>{report.updated_at}</span>
          </div>
        </header>

        <section className="filter-panel">
          <div className="search-wrap">
            <input
              type="text"
              className="search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜尋球員姓名（中/英文）、球隊或交易關鍵字..."
            />
            {searchQuery && (
              <button className="clear-btn" onClick={() => setSearchQuery("")}>
                清除
              </button>
            )}
          </div>

          {availableTeams.length > 1 && (
            <div>
              <div className="filter-label">依涉及球隊快速篩選：</div>
              <div className="team-list">
                {availableTeams.map((team) => (
                  <button
                    key={team}
                    onClick={() => setSelectedTeam(team)}
                    className={`team-btn ${selectedTeam === team ? "active" : ""}`}
                  >
                    {team}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <div className="status-bar">
          <span>
            目前顯示 <strong>{filteredTrades.length}</strong> 筆異動紀錄
            {selectedTeam !== "全部球隊" && `（篩選：${selectedTeam}）`}
          </span>
          {(selectedTeam !== "全部球隊" || searchQuery) && (
            <button
              className="reset-link"
              onClick={() => {
                setSelectedTeam("全部球隊");
                setSearchQuery("");
              }}
            >
              重設所有篩選
            </button>
          )}
        </div>

        <div className="card-list">
          {filteredTrades.map((trade, index) => (
            <article key={index} className="trade-card">
              <div className="card-top">
                <div className="card-teams">
                  {trade.teams.map((team, idx) => (
                    <button
                      key={idx}
                      onClick={() => setSelectedTeam(team)}
                      className="card-team-tag"
                    >
                      {team}
                    </button>
                  ))}
                </div>
                <time className="card-date">{trade.date}</time>
              </div>

              <h2 className="card-headline">{trade.headline}</h2>
              <p className="card-summary">{trade.summary}</p>

              {trade.players_moved && trade.players_moved.length > 0 && (
                <div className="card-players">
                  <span className="player-label">異動球員／籌碼：</span>
                  {trade.players_moved.map((player, pIdx) => (
                    <button
                      key={pIdx}
                      onClick={() => setSearchQuery(player.split("(")[0].trim())}
                      className="player-chip"
                    >
                      {player}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      </main>
    </>
  );
}
