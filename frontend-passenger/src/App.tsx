import { useState } from "react";
import QRScannerPage from "./QRcode";
import BoardPage from "./BoardPage";
import AlightPage from "./AlightPage";

type Page = "scan" | "board" | "alight";

interface BoardData {
  routeId: string;
  gb: number;
  stopId: number;
  routeName: string;
  stopList: string[];
  stopName: string;
}

interface AlightData {
  plate: string;
  routeId: string;
  gb: number;
  routeName: string;
  stopList: string[];
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<Page>("scan");
  const [boardData, setBoardData] = useState<BoardData | null>(null);
  const [alightData, setAlightData] = useState<AlightData | null>(null);

  const handleNavigate = (data: {
    type: 'board' | 'alight';
    routeId?: string;
    gb?: number;
    stopId?: number;
    plate?: string;
    routeName: string;
    stopList: string[];
    stopName?: string;
  }) => {
    if (data.type === 'board' && data.routeId && data.gb !== undefined && data.stopId && data.stopName) {
      setBoardData({
        routeId: data.routeId,
        gb: data.gb,
        stopId: data.stopId,
        routeName: data.routeName,
        stopList: data.stopList,
        stopName: data.stopName,
      });
      setCurrentPage("board");
    } else if (data.type === 'alight' && data.plate && data.routeId && data.gb !== undefined) {
      setAlightData({
        plate: data.plate,
        routeId: data.routeId,
        gb: data.gb,
        routeName: data.routeName,
        stopList: data.stopList,
      });
      setCurrentPage("alight");
    }
  };

  const handleBackToScan = () => {
    setCurrentPage("scan");
    setBoardData(null);
    setAlightData(null);
  };

  if (currentPage === "board" && boardData) {
    return <BoardPage {...boardData} onBack={handleBackToScan} />;
  }

  if (currentPage === "alight" && alightData) {
    return <AlightPage {...alightData} onBack={handleBackToScan} />;
  }

  return <QRScannerPage onNavigate={handleNavigate} />;
}
