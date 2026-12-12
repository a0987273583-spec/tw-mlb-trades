import fs from "fs";
import path from "path";
import TradeBoard, { TradeReport } from "@/components/TradeBoard";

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
  return <TradeBoard report={report} />;
}
