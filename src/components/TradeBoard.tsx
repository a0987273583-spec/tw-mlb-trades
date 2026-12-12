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

const MLB_LEAGUES = [
  {
    name: "美國聯盟 (AL)",
    teams: [
      "紐約洋基", "波士頓紅襪", "多倫多藍鳥", "坦帕灣光芒", "巴爾的摩金鶯",
      "克里夫蘭守護者", "堪薩斯市皇家", "底特律老虎", "明尼蘇達雙城", "芝加哥白襪",
      "休士頓太空人", "西雅圖水手", "德州遊騎兵", "洛杉磯天使", "運動家"
    ]
  },
  {
    name: "國家聯盟 (NL)",
    teams: [
      "亞特蘭大勇士", "費城費城人", "紐約大都會", "邁阿密馬林魚", "華盛頓國民",
      "密爾瓦基釀酒人", "芝加哥小熊", "聖路易紅雀", "辛辛那提紅人", "匹茲堡海盜",
      "洛杉磯道奇", "聖地牙哥教士", "亞利桑那響尾蛇", "舊金山巨人", "科羅拉多落磯"
    ]
  }
];

function normalizeTeamName(name: string): string {
  return name.includes("運動家") ? "運動家" : name.trim();
}

function formatEnglishPlayer(name: string): string {
  return name.replace(/\s*[\(（][^\x00-\x7F]+[\)）]/g, "").trim();
}

export default function TradeBoard({ report }: { report: TradeReport }) {
  const [selectedTeam, setSelectedTeam] = useState<string>("全部球隊");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [datePreset, setDatePreset] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [showAllTeams, setShowAllTeams] = useState<boolean>(true);

  const normalizedTrades = useMemo(() => {
    return report.trades.map((trade) => {
      const cleanPlayers = (trade.players_moved || []).map(formatEnglishPlayer);
      return {
        ...trade,
        teams: trade.teams?.map(normalizeTeamName) || [],
        headline: trade.headline.replaceAll("奧克蘭運動家", "運動家"),
        summary: trade.summary.replaceAll("奧克蘭運動家", "運動家"),
        players_moved: cleanPlayers,
      };
    });
  }, [report.trades]);

  const teamCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    normalizedTrades.forEach((t) => {
      t.teams.forEach((team) => {
        counts[team] = (counts[team] || 0) + 1;
      });
    });
    return counts;
  }, [normalizedTrades]);

  const handlePresetChange = (preset: string) => {
    setDatePreset(preset);
    if (preset === "all") {
      setStartDate("");
      setEndDate("");
      return;
    }
    const days = parseInt(preset, 10);
    const baseDate = report.updated_at && report.updated_at.includes("-")
      ? new Date(report.updated_at)
      : new Date();
    const pastDate = new Date(baseDate);
    pastDate.setDate(baseDate.getDate() - days);

    setStartDate(pastDate.toISOString().split("T")[0]);
    setEndDate(baseDate.toISOString().split("T")[0]);
  };

  const filteredTrades = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return normalizedTrades.filter((trade) => {
      const matchTeam =
        selectedTeam === "全部球隊" || trade.teams.includes(selectedTeam);

      const matchStart = !startDate || trade.date >= startDate;
      const matchEnd = !endDate || trade.date <= endDate;

      const matchQuery =
        !query ||
        trade.headline.toLowerCase().includes(query) ||
        trade.summary.toLowerCase().includes(query) ||
        trade.teams.some((t) => t.toLowerCase().includes(query)) ||
        trade.players_moved.some((p) => p.toLowerCase().includes(query));

      return matchTeam && matchStart && matchEnd && matchQuery;
    });
  }, [normalizedTrades, selectedTeam, startDate, endDate, searchQuery]);

  const resetAllFilters = () => {
    setSelectedTeam("全部球隊");
    setSearchQuery("");
    setDatePreset("all");
    setStartDate("");
    setEndDate("");
  };

  const hasActiveFilters =
    selectedTeam !== "全部球隊" || searchQuery !== "" || startDate !== "" || endDate !== "";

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
              placeholder="搜尋球員英文姓名（如 Jarren Duran）、球隊或關鍵字..."
            />
            {searchQuery && (
              <button className="clear-btn" onClick={() => setSearchQuery("")}>
                清除
              </button>
            )}
          </div>

          <div className="filter-section">
            <div className="filter-header-row">
              <span className="filter-label">篩選日期範圍：</span>
            </div>
            <div className="date-controls">
              <div className="preset-group">
                {[
                  { id: "all", label: "全部紀錄" },
                  { id: "7", label: "近 7 天" },
                  { id: "30", label: "近 30 天" },
                  { id: "90", label: "近 90 天" },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handlePresetChange(item.id)}
                    className={`preset-btn ${datePreset === item.id ? "active" : ""}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="custom-date-box">
                <span>自訂：</span>
                <input
                  type="date"
                  className="date-input"
                  value={startDate}
                  onChange={(e) => {
                    setDatePreset("custom");
                    setStartDate(e.target.value);
                  }}
                />
                <span>至</span>
                <input
                  type="date"
                  className="date-input"
                  value={endDate}
                  onChange={(e) => {
                    setDatePreset("custom");
                    setEndDate(e.target.value);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="filter-section">
            <div className="filter-header-row">
              <span className="filter-label">依球隊篩選（MLB 完整 30 隊）：</span>
              <button
                className="toggle-btn"
                onClick={() => setShowAllTeams(!showAllTeams)}
              >
                {showAllTeams ? "收合球隊列表 ▲" : "展開全部 30 隊 ▼"}
              </button>
            </div>

            {showAllTeams && (
              <div>
                <div style={{ marginBottom: "12px" }}>
                  <button
                    onClick={() => setSelectedTeam("全部球隊")}
                    className={`team-btn has-news ${selectedTeam === "全部球隊" ? "active" : ""}`}
                  >
                    全部球隊 <span className="team-count">{normalizedTrades.length}</span>
                  </button>
                </div>

                {MLB_LEAGUES.map((league) => (
                  <div key={league.name} className="league-group">
                    <div className="league-tag">{league.name}</div>
                    <div className="team-list">
                      {league.teams.map((team) => {
                        const count = teamCounts[team] || 0;
                        return (
                          <button
                            key={team}
                            onClick={() => setSelectedTeam(team)}
                            className={`team-btn ${count > 0 ? "has-news" : "no-news"} ${
                              selectedTeam === team ? "active" : ""
                            }`}
                          >
                            {team}
                            {count > 0 && <span className="team-count">{count}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <div className="status-bar">
          <span>
            目前顯示 <strong>{filteredTrades.length}</strong> 筆異動紀錄
            {selectedTeam !== "全部球隊" && ` ｜ 球隊：${selectedTeam}`}
            {(startDate || endDate) && ` ｜ 日期：${startDate || "最早"} ~ ${endDate || "最新"}`}
          </span>
          {hasActiveFilters && (
            <button className="reset-link" onClick={resetAllFilters}>
              重設所有篩選
            </button>
          )}
        </div>

        {filteredTrades.length === 0 ? (
          <div className="empty-box">
            <h3>此條件下暫無交易或簽約紀錄</h3>
            <p>「{selectedTeam}」在所選日期範圍內沒有官方重大異動，可切換其他球隊或放寬日期範圍。</p>
          </div>
        ) : (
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
                        onClick={() => setSearchQuery(player)}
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
        )}
      </main>
    </>
  );
}
