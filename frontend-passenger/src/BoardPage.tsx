import { useState, useEffect } from "react";
import { boardBus, getRouteETA } from "./api";

interface BoardPageProps {
  routeId: string;
  gb: number;
  stopId: number;
  routeName: string;
  stopList: string[];
  stopName: string;
  onBack?: () => void;
}

export default function BoardPage({
  routeId,
  gb,
  stopId,
  routeName,
  stopList,
  stopName,
  onBack,
}: BoardPageProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState(false);
  const [eta, setEta] = useState<number[] | null>(null);
  const [etaLoading, setEtaLoading] = useState(true);

  // 獲取 ETA 數據
  useEffect(() => {
    const fetchETA = async () => {
      try {
        setEtaLoading(true);
        const etaData = await getRouteETA(routeId, gb);
        setEta(etaData.eta);
      } catch (err: any) {
        // ETA 失敗不影響主要功能，靜默處理
        // 如果 API 不存在（404），就顯示 "-" 即可
        console.log('ETA API not available, showing default values');
        setEta(null);
      } finally {
        setEtaLoading(false);
      }
    };
    fetchETA();
  }, [routeId, gb]);

  const handleBoard = async () => {
    setLoading(true);
    setError("");
    
    try {
      await boardBus(routeId, gb, stopId);
      setSuccess(true);
    } catch (err: any) {
      setError(err?.message || "上車請求失敗");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen flex flex-col bg-white">
        <header className="bg-[#5AB4C5] text-white" style={{ backgroundColor: '#5AB4C5' }}>
          <div className="max-w-md mx-auto px-5 py-6" style={{ color: 'white' }}>
            <p className="text-2xl font-bold" style={{ color: 'white' }}>上車成功！</p>
            <p className="mt-2" style={{ color: 'white' }}>已成功發送上車請求</p>
          </div>
        </header>
        <main className="flex-1 max-w-md w-full mx-auto px-4 py-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm text-center border border-gray-200">
            <p className="text-lg text-black mb-4">路線：{routeName}</p>
            <p className="text-lg text-black">站牌：{stopName}</p>
          </div>
        </main>
        {onBack && (
          <footer className="bg-white border-t border-gray-100">
            <div className="max-w-md mx-auto px-4 py-5">
              <button
                onClick={onBack}
                className="w-full rounded-xl bg-[#5AB4C5] text-white px-6 py-4 text-lg font-medium shadow-sm hover:opacity-90 transition-all"
              >
                返回掃描
              </button>
            </div>
          </footer>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* Header */}
      <header className="bg-[#5AB4C5] text-white" style={{ backgroundColor: '#5AB4C5' }}>
        <div className="max-w-md mx-auto px-5 py-6" style={{ color: 'white' }}>
          <p className="text-lg leading-tight" style={{ color: 'white' }}>
            您現在位於<span className="font-semibold" style={{ color: 'white' }}> [{stopName}]</span>站
          </p>
          <p className="text-lg leading-tight mt-1" style={{ color: 'white' }}>
            即將搭乘<span className="font-semibold" style={{ color: 'white' }}> [{routeName}]</span>路
          </p>
        </div>
      </header>

      {/* Divider */}
      <div className="border-t border-gray-200"></div>

      {/* Main Content Area - Route stops list with time */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 py-4 overflow-y-auto">
        <div className="space-y-2">
          {stopList.map((stop, index) => {
            const isCurrentStop = index + 1 === stopId;
            const etaValue = eta && eta[index] !== undefined ? eta[index] : null;
            
            // 格式化時間顯示
            const formatTime = (etaVal: number | null): string => {
              if (etaVal === null || etaLoading) return "-";
              if (etaVal === -1) return "未發生";
              if (etaVal === -3) return "交管不停靠";
              return `${etaVal} 分鐘`;
            };

            return (
              <div key={index} className="flex gap-2">
                {/* Left column - Station Name (wider) */}
                <div
                  className={`flex-1 rounded-xl px-4 py-3 min-h-[60px] flex items-center transition-all ${
                    isCurrentStop
                      ? "bg-[#5AB4C5] text-white font-semibold shadow-sm"
                      : "bg-[#E3E7E9] text-black"
                  }`}
                >
                  <span>{stop}</span>
                  {isCurrentStop && (
                    <span className="ml-2 text-sm opacity-90">📍</span>
                  )}
                </div>
                {/* Right column - Time (narrower) */}
                <div
                  className={`w-24 rounded-xl px-4 py-3 min-h-[60px] flex items-center justify-center transition-all ${
                    isCurrentStop
                      ? "bg-[#5AB4C5] text-white font-semibold shadow-sm"
                      : "bg-[#E3E7E9] text-black"
                  }`}
                >
                  <span className="text-sm">{formatTime(etaValue)}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Labels at the bottom of the list */}
        <div className="flex gap-2 mt-4">
          <div className="flex-1 text-center text-sm text-black">站名</div>
          <div className="w-24 text-center text-sm text-black">時間</div>
        </div>
      </main>

      {/* Divider */}
      <div className="border-t border-gray-200"></div>

      {/* Error message */}
      {error && (
        <div className="max-w-md mx-auto px-4 pt-4">
          <div className="bg-white border border-red-200 text-red-600 p-3 rounded-xl text-sm">
            {error}
          </div>
        </div>
      )}

      {/* Bottom Button */}
      <footer className="bg-white border-t border-gray-100">
        <div className="max-w-md mx-auto px-4 py-5">
          <button
            onClick={handleBoard}
            disabled={loading}
            className="w-full rounded-xl bg-[#5AB4C5] text-white px-6 py-4 text-lg font-medium shadow-sm hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "處理中..." : "我要上車"}
          </button>
        </div>
      </footer>
    </div>
  );
}

