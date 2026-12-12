"use client";

import { useState, useMemo, useEffect } from "react";

export interface TeamAssetBreakdown {
  team: string;
  acquired: string[];
}

export interface TradeItem {
  uid?: string;
  date: string;
  category?: string;
  contract_info?: string;
  teams: string[];
  headline: string;
  summary: string;
  players_moved: string[];
  team_breakdown?: TeamAssetBreakdown[];
  official_status?: string;
  source_name?: string;
  source_url?: string;
  raw_description?: string;
}

export interface TradeReport {
  updated_at: string;
  trades: TradeItem[];
}

interface TeamMapNode {
  name: string;
  short: string;
  league: "AL" | "NL";
  x: number;
  y: number;
  color: string;
}

const MLB_MAP_TEAMS: TeamMapNode[] = [
  // 美聯 AL
  { name: "西雅圖水手", short: "SEA", league: "AL", x: 105, y: 55, color: "#005C5C" },
  { name: "運動家", short: "ATH", league: "AL", x: 78, y: 195, color: "#003831" },
  { name: "洛杉磯天使", short: "LAA", league: "AL", x: 118, y: 268, color: "#BA0021" },
  { name: "德州遊騎兵", short: "TEX", league: "AL", x: 405, y: 315, color: "#003278" },
  { name: "休士頓太空人", short: "HOU", league: "AL", x: 430, y: 358, color: "#EB6E1F" },
  { name: "明尼蘇達雙城", short: "MIN", league: "AL", x: 445, y: 115, color: "#002B5C" },
  { name: "堪薩斯市皇家", short: "KC", league: "AL", x: 435, y: 215, color: "#004687" },
  { name: "芝加哥白襪", short: "CWS", league: "AL", x: 525, y: 175, color: "#27251F" },
  { name: "底特律老虎", short: "DET", league: "AL", x: 580, y: 150, color: "#0C2340" },
  { name: "克里夫蘭守護者", short: "CLE", league: "AL", x: 605, y: 172, color: "#E31937" },
  { name: "多倫多藍鳥", short: "TOR", league: "AL", x: 632, y: 122, color: "#134A8E" },
  { name: "波士頓紅襪", short: "BOS", league: "AL", x: 735, y: 128, color: "#BD3039" },
  { name: "紐約洋基", short: "NYY", league: "AL", x: 702, y: 156, color: "#003087" },
  { name: "巴爾的摩金鶯", short: "BAL", league: "AL", x: 672, y: 196, color: "#DF4601" },
  { name: "坦帕灣光芒", short: "TB", league: "AL", x: 625, y: 382, color: "#092C5C" },

  // 國聯 NL
  { name: "舊金山巨人", short: "SF", league: "NL", x: 65, y: 182, color: "#FD5A1E" },
  { name: "洛杉磯道奇", short: "LAD", league: "NL", x: 102, y: 252, color: "#005A9C" },
  { name: "聖地牙哥教士", short: "SD", league: "NL", x: 122, y: 292, color: "#2F241D" },
  { name: "亞利桑那響尾蛇", short: "ARI", league: "NL", x: 195, y: 285, color: "#A71930" },
  { name: "科羅拉多落磯", short: "COL", league: "NL", x: 285, y: 210, color: "#33006F" },
  { name: "密爾瓦基釀酒人", short: "MIL", league: "NL", x: 515, y: 138, color: "#12284B" },
  { name: "芝加哥小熊", short: "CHC", league: "NL", x: 518, y: 158, color: "#0E3386" },
  { name: "聖路易紅雀", short: "STL", league: "NL", x: 492, y: 225, color: "#C41E3A" },
  { name: "辛辛那提紅人", short: "CIN", league: "NL", x: 572, y: 208, color: "#C6011F" },
  { name: "匹茲堡海盜", short: "PIT", league: "NL", x: 630, y: 182, color: "#FDB827" },
  { name: "亞特蘭大勇士", short: "ATL", league: "NL", x: 588, y: 292, color: "#CE1141" },
  { name: "邁阿密馬林魚", short: "MIA", league: "NL", x: 652, y: 405, color: "#00A3E0" },
  { name: "華盛頓國民", short: "WSH", league: "NL", x: 662, y: 212, color: "#AB0003" },
  { name: "費城費城人", short: "PHI", league: "NL", x: 686, y: 180, color: "#E81828" },
  { name: "紐約大都會", short: "NYM", league: "NL", x: 716, y: 166, color: "#002D72" },
];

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

function inferCategory(item: TradeItem): string {
  if (item.category) return item.category;
  const text = `${item.headline} ${item.summary}`;
  if (text.includes("交易") || text.includes("換取") || text.includes("轉戰")) return "交易";
  if (text.includes("續約") || text.includes("簽回") || text.includes("延長")) return "續約／留人";
  if (text.includes("讓渡")) return "讓渡／其他";
  return "自由球員簽約";
}

export default function TradeBoard({ report }: { report: TradeReport }) {
  const [selectedTeam, setSelectedTeam] = useState<string>("全部球隊");
  const [selectedCategory, setSelectedCategory] = useState<string>("全部類型");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [datePreset, setDatePreset] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [showMap, setShowMap] = useState<boolean>(true);
  const [hoveredTeam, setHoveredTeam] = useState<string | null>(null);

  // 詳細資訊彈出視窗狀態
  const [activeTrade, setActiveTrade] = useState<TradeItem | null>(null);

  // 監聽 Esc 鍵關閉彈出視窗，並鎖定背景捲動避免關閉後跳頁
  useEffect(() => {
    if (!activeTrade) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveTrade(null);
      }
    };

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [activeTrade]);

  const normalizedTrades = useMemo(() => {
    return report.trades.map((trade) => ({
      ...trade,
      category: inferCategory(trade),
      teams: trade.teams?.map(normalizeTeamName) || [],
      headline: trade.headline.replaceAll("奧克蘭運動家", "運動家"),
      summary: trade.summary.replaceAll("奧克蘭運動家", "運動家"),
      players_moved: (trade.players_moved || []).map(formatEnglishPlayer),
      team_breakdown: (trade.team_breakdown || []).map((bd) => ({
        team: normalizeTeamName(bd.team),
        acquired: (bd.acquired || []).map(formatEnglishPlayer),
      })),
    }));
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

      const matchCat =
        selectedCategory === "全部類型" || trade.category === selectedCategory;

      const matchStart = !startDate || trade.date >= startDate;
      const matchEnd = !endDate || trade.date <= endDate;

      const matchQuery =
        !query ||
        trade.headline.toLowerCase().includes(query) ||
        trade.summary.toLowerCase().includes(query) ||
        trade.teams.some((t) => t.toLowerCase().includes(query)) ||
        trade.players_moved.some((p) => p.toLowerCase().includes(query));

      return matchTeam && matchCat && matchStart && matchEnd && matchQuery;
    });
  }, [normalizedTrades, selectedTeam, selectedCategory, startDate, endDate, searchQuery]);

  const resetAllFilters = () => {
    setSelectedTeam("全部球隊");
    setSelectedCategory("全部類型");
    setSearchQuery("");
    setDatePreset("all");
    setStartDate("");
    setEndDate("");
  };

  const hasActiveFilters =
    selectedTeam !== "全部球隊" ||
    selectedCategory !== "全部類型" ||
    searchQuery !== "" ||
    startDate !== "" ||
    endDate !== "";

  const getCategoryClass = (cat: string) => {
    if (cat === "交易") return "cat-badge cat-trade";
    if (cat === "自由球員簽約") return "cat-badge cat-fa";
    if (cat === "續約／留人") return "cat-badge cat-ext";
    return "cat-badge cat-other";
  };

  return (
    <>
      <div className="top-bar" />
      <div className="page-wrapper">
        <header className="hero-header">
          <div>
            <div className="badge-row">
              <span className="badge-mlb">MLB 台灣球迷交易快報</span>
              <span className="badge-live">● 每日自動同步</span>
            </div>
            <h1 className="main-title">大聯盟交易、簽約與戰力異動儀表板</h1>
          </div>
          <div className="header-actions">
            <button
              className={`map-toggle-btn ${showMap ? "active" : ""}`}
              onClick={() => setShowMap(!showMap)}
            >
              {showMap ? "隱藏美國球隊地圖" : "顯示美國球隊地圖"}
            </button>
            <div className="update-box">
              最後更新：<span>{report.updated_at}</span>
            </div>
          </div>
        </header>

        {/* 互動式美國職棒 30 隊地圖 */}
        {showMap && (
          <section className="map-panel">
            <div className="map-header">
              <span className="map-title">
                🗺️ MLB 30 支球隊互動地圖
                {hoveredTeam && (
                  <span style={{ color: "#fbbf24", marginLeft: "10px" }}>
                    ▶ {hoveredTeam}（共 {teamCounts[hoveredTeam] || 0} 筆近期異動）
                  </span>
                )}
              </span>
              <span className="map-hint">
                點擊地圖上的球隊圓點，即可直接查看該隊近期交易與簽約動態（紅框代表目前選中）
              </span>
            </div>

            <div className="map-svg-wrap">
              <svg viewBox="0 0 800 440" style={{ width: "100%", height: "auto", display: "block" }}>
                <path
                  d="M 62,42 L 220,42 L 450,55 L 570,95 L 665,105 L 755,88 L 768,125 L 718,175 L 685,235 L 642,315 L 662,412 L 622,415 L 598,342 L 505,342 L 450,375 L 395,385 L 352,332 L 265,332 L 195,312 L 112,298 L 62,215 L 52,115 Z"
                  fill="#0b1528"
                  stroke="#1e3a5f"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <line x1="50" y1="150" x2="770" y2="150" stroke="#13223d" strokeDasharray="4 4" />
                <line x1="50" y1="280" x2="770" y2="280" stroke="#13223d" strokeDasharray="4 4" />
                <line x1="270" y1="35" x2="270" y2="410" stroke="#13223d" strokeDasharray="4 4" />
                <line x1="530" y1="35" x2="530" y2="410" stroke="#13223d" strokeDasharray="4 4" />

                {MLB_MAP_TEAMS.map((team) => {
                  const count = teamCounts[team.name] || 0;
                  const isSelected = selectedTeam === team.name;
                  return (
                    <g
                      key={team.name}
                      className="team-pin"
                      onClick={() =>
                        setSelectedTeam(isSelected ? "全部球隊" : team.name)
                      }
                      onMouseEnter={() => setHoveredTeam(team.name)}
                      onMouseLeave={() => setHoveredTeam(null)}
                    >
                      {isSelected && (
                        <circle
                          cx={team.x}
                          cy={team.y}
                          r="13"
                          fill="rgba(227, 25, 55, 0.35)"
                          stroke="#E31937"
                          strokeWidth="2"
                        />
                      )}
                      <circle
                        className="pin-dot"
                        cx={team.x}
                        cy={team.y}
                        r={isSelected ? "7.5" : count > 0 ? "6" : "4.5"}
                        fill={isSelected ? "#E31937" : count > 0 ? "#3b82f6" : "#475569"}
                        stroke="#060b14"
                        strokeWidth="1.5"
                      />
                      <text
                        x={team.x}
                        y={team.y - 9}
                        textAnchor="middle"
                        fill={isSelected ? "#ffffff" : count > 0 ? "#cbd5e1" : "#64748b"}
                        fontSize="10"
                        fontWeight={isSelected || count > 0 ? "700" : "500"}
                        style={{ pointerEvents: "none", userSelect: "none" }}
                      >
                        {team.short}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>
        )}

        {/* 雙欄儀表板主體 */}
        <div className="dashboard-layout">
          <aside className="sidebar">
            <div className="sidebar-group">
              <span className="sidebar-label">搜尋球員或關鍵字</span>
              <div className="search-wrap">
                <input
                  type="text"
                  className="search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="輸入英文人名（如 Duran）..."
                />
                {searchQuery && (
                  <button className="clear-btn" onClick={() => setSearchQuery("")}>
                    清除
                  </button>
                )}
              </div>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-label">異動類型篩選</span>
              <div className="pill-grid">
                {["全部類型", "交易", "自由球員簽約", "續約／留人", "讓渡／其他"].map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`filter-pill ${selectedCategory === cat ? "active-red" : ""}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="sidebar-group">
              <span className="sidebar-label">日期範圍</span>
              <div className="pill-grid">
                {[
                  { id: "all", label: "全部" },
                  { id: "7", label: "近7天" },
                  { id: "30", label: "近30天" },
                  { id: "90", label: "近90天" },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => handlePresetChange(item.id)}
                    className={`filter-pill ${datePreset === item.id ? "active" : ""}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="custom-date-col">
                <div className="date-row">
                  <span>起：</span>
                  <input
                    type="date"
                    className="date-input"
                    value={startDate}
                    onChange={(e) => {
                      setDatePreset("custom");
                      setStartDate(e.target.value);
                    }}
                  />
                </div>
                <div className="date-row">
                  <span>迄：</span>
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

            <div className="sidebar-group">
              <span className="sidebar-label">選擇球隊（30 隊）</span>
              <div style={{ marginBottom: "8px" }}>
                <button
                  onClick={() => setSelectedTeam("全部球隊")}
                  className={`team-btn ${selectedTeam === "全部球隊" ? "active" : ""}`}
                >
                  全部球隊 <span className="team-count">{normalizedTrades.length}</span>
                </button>
              </div>

              {MLB_LEAGUES.map((league) => (
                <div key={league.name}>
                  <div className="league-title">{league.name}</div>
                  <div className="pill-grid">
                    {league.teams.map((team) => {
                      const count = teamCounts[team] || 0;
                      return (
                        <button
                          key={team}
                          onClick={() => setSelectedTeam(team)}
                          className={`team-btn ${count === 0 ? "no-news" : ""} ${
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
          </aside>

          <main>
            <div className="status-bar">
              <span>
                共顯示 <strong>{filteredTrades.length}</strong> 筆紀錄
                {selectedTeam !== "全部球隊" && ` ｜ 球隊：${selectedTeam}`}
                {selectedCategory !== "全部類型" && ` ｜ 類型：${selectedCategory}`}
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
                <h3>此篩選條件下暫無異動紀錄</h3>
                <p>可嘗試切換其他異動類型、放寬日期範圍，或點選地圖上其他藍點球隊。</p>
              </div>
            ) : (
              <div className="card-list">
                {filteredTrades.map((trade, index) => (
                  <article
                    key={trade.uid || index}
                    className="trade-card clickable"
                    role="button"
                    tabIndex={0}
                    onClick={() => setActiveTrade(trade)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setActiveTrade(trade);
                      }
                    }}
                  >
                    <div className="card-top">
                      <div className="card-tags-left">
                        <span className={getCategoryClass(trade.category || "")}>
                          {trade.category}
                        </span>
                        {trade.contract_info && (
                          <span className="contract-badge">
                            💰 {trade.contract_info}
                          </span>
                        )}
                        {trade.teams.map((team, idx) => (
                          <button
                            key={idx}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTeam(team);
                            }}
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
                        <span className="player-label">異動球員：</span>
                        {trade.players_moved.map((player, pIdx) => (
                          <button
                            key={pIdx}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSearchQuery(player);
                            }}
                            className="player-chip"
                          >
                            {player}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="card-footer-hint">
                      點擊查看完整交易籌碼與官方公告詳情 →
                    </div>
                  </article>
                ))}
              </div>
            )}
          </main>
        </div>
      </div>

      {/* 交易詳細資訊彈出式視窗 (Modal) */}
      {activeTrade && (
        <div
          className="modal-backdrop"
          onClick={() => setActiveTrade(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-headline"
        >
          <div
            className="modal-dialog"
            onClick={(e) => e.stopPropagation()}
          >
            {/* 視窗頂部：分類標籤與關閉按鈕 */}
            <div className="modal-header">
              <div className="card-tags-left">
                <span className={getCategoryClass(activeTrade.category || "")}>
                  {activeTrade.category || "異動快報"}
                </span>
                {activeTrade.contract_info && (
                  <span className="contract-badge">
                    💰 {activeTrade.contract_info}
                  </span>
                )}
                {activeTrade.teams.map((team, idx) => (
                  <span key={idx} className="card-team-tag" style={{ cursor: "default" }}>
                    {team}
                  </span>
                ))}
              </div>
              <button
                className="modal-close-btn"
                onClick={() => setActiveTrade(null)}
                aria-label="關閉詳細資訊視窗"
                title="關閉 (Esc)"
              >
                ✕
              </button>
            </div>

            {/* 視窗內容捲動區 */}
            <div className="modal-body">
              <h2 id="modal-headline" className="modal-title">
                {activeTrade.headline}
              </h2>

              {/* 基本資料網格：公告日期、異動類型、涉及球隊、官方確認狀態 */}
              <div className="modal-meta-grid">
                <div className="meta-item">
                  <span className="meta-label">公告日期</span>
                  <span className="meta-value" style={{ fontFamily: "monospace" }}>
                    {activeTrade.date || "尚無資料"}
                  </span>
                </div>
                <div className="meta-item">
                  <span className="meta-label">異動類型</span>
                  <span className="meta-value">
                    {activeTrade.category || "尚無資料"}
                  </span>
                </div>
                <div className="meta-item">
                  <span className="meta-label">涉及球隊</span>
                  <span className="meta-value">
                    {activeTrade.teams && activeTrade.teams.length > 0
                      ? activeTrade.teams.join("、")
                      : "尚無資料"}
                  </span>
                </div>
                <div className="meta-item">
                  <span className="meta-label">確認狀態</span>
                  <span className="meta-value status-verified">
                    ● {activeTrade.official_status || "MLB 官方異動紀錄確認"}
                  </span>
                </div>
              </div>

              {/* 完整交易摘要 */}
              <div className="modal-section">
                <div className="modal-section-title">完整交易／簽約摘要</div>
                <p className="modal-summary-text">
                  {activeTrade.summary || "尚無資料"}
                </p>
              </div>

              {/* 交易雙方各自取得資產拆解（僅在原始資料有明確拆解時顯示） */}
              {activeTrade.team_breakdown && activeTrade.team_breakdown.length > 0 && (
                <div className="modal-section">
                  <div className="modal-section-title">交易雙方取得資產明細</div>
                  <div className="breakdown-grid">
                    {activeTrade.team_breakdown.map((bd, idx) => (
                      <div key={idx} className="breakdown-card">
                        <div className="breakdown-team">
                          <span>{bd.team}</span>
                          <span className="breakdown-tag">獲得資產</span>
                        </div>
                        <ul className="breakdown-list">
                          {bd.acquired.map((asset, aIdx) => (
                            <li key={aIdx}>{asset}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 異動球員及交易資產標籤 */}
              <div className="modal-section">
                <div className="modal-section-title">異動球員及交易資產</div>
                {activeTrade.players_moved && activeTrade.players_moved.length > 0 ? (
                  <div className="card-players" style={{ borderTop: "none", paddingTop: 0 }}>
                    {activeTrade.players_moved.map((player, pIdx) => (
                      <span key={pIdx} className="player-chip" style={{ cursor: "default" }}>
                        {player}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: "13.5px", color: "#64748b" }}>尚無資料</div>
                )}
              </div>

              {/* MLB 官方英文公告原文（有提供時顯示） */}
              {activeTrade.raw_description && (
                <div className="modal-section">
                  <div className="modal-section-title">MLB 官方英文公告原文</div>
                  <div className="raw-quote-box">
                    {activeTrade.raw_description}
                  </div>
                </div>
              )}
            </div>

            {/* 視窗底部：消息來源連結與最後更新時間 */}
            <div className="modal-footer">
              <div>
                來源：{activeTrade.source_name || "MLB Stats API 官方交易公告"} ｜ 資料庫更新：{report.updated_at}
              </div>
              {activeTrade.source_url && (
                <a
                  href={activeTrade.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="source-link-btn"
                >
                  查看官方公告頁面 ↗
                </a>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
