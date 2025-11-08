import { useState, useEffect, useRef, useCallback } from "react";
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
  const [refreshCountdown, setRefreshCountdown] = useState(20);
  const intervalRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);

  // 獲取 ETA 數據
  const fetchETA = useCallback(async () => {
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
  }, [routeId, gb]);

  // 手動刷新 ETA
  const handleManualRefresh = useCallback(() => {
    setRefreshCountdown(20);
    fetchETA();
  }, [fetchETA]);

  // 初始載入和自動刷新邏輯
  useEffect(() => {
    // 初始載入
    fetchETA();

    // 設置倒計時
    const startCountdown = () => {
      setRefreshCountdown(20);
      if (countdownRef.current) {
        clearInterval(countdownRef.current);
      }
      countdownRef.current = window.setInterval(() => {
        setRefreshCountdown((prev) => {
          if (prev <= 1) {
            return 20;
          }
          return prev - 1;
        });
      }, 1000);
    };

    // 設置自動刷新
    startCountdown();
    intervalRef.current = window.setInterval(() => {
      fetchETA();
      startCountdown();
    }, 20000);

    // 清理函數
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      if (countdownRef.current) {
        clearInterval(countdownRef.current);
      }
    };
  }, [fetchETA]);

  const handleBoard = async () => {
    setLoading(true);
    setError("");
    
    try {
      await boardBus(routeId, gb, stopId);
      console.log('[BoardPage] Board success, setting success to true');
      setSuccess(true);
    } catch (err: any) {
      console.error('[BoardPage] Board error:', err);
      setError(err?.message || "上車請求失敗");
    } finally {
      setLoading(false);
    }
  };

  // 調試：確認 success 狀態
  console.log('[BoardPage] Render check - success:', success, 'loading:', loading, 'error:', error);

  if (success) {
    console.log('[BoardPage] Rendering success state with 回首頁 button');
    return (
      <div className="h-screen flex flex-col bg-white">
        {/* Top 1/6：標題 + 倒數/刷新 + 欄位標題（固定） */}
        <div className="basis-[19%] shrink-0 overflow-hidden">
          <header className="h-1/2 bg-[#5AB4C5] text-white relative flex items-center" style={{ backgroundColor: '#5AB4C5' }}>
            <div className="max-w-md mx-auto px-5" style={{ color: 'white' }}>
              <p className="text-2xl font-extrabold leading-tight">您現在位於 <span className="font-extrabold">{stopName}</span> 站</p>
              <p className="text-2xl font-extrabold leading-tight mt-1">即將搭乘 <span className="font-extrabold">{routeName}</span> 路</p>
            </div>
          </header>

          <div className="text-2xl text-center text-[#5AB4C5]">預約成功！</div>

          <div className="border-t border-gray-200"></div>

          {/* 倒數/刷新列 */}
          <div className="max-w-md mx-auto px-4 pt-2 pb-1 flex items-center justify-end gap-3 bg-white">
            <div className="text-sm text-gray-600">重新整理時間：{refreshCountdown}秒</div>
            <button
              onClick={handleManualRefresh}
              disabled={etaLoading}
              className="px-4 py-2 text-sm font-medium text-[#5AB4C5] bg-white border border-[#5AB4C5] rounded-lg hover:bg-[#5AB4C5] hover:text-white active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {etaLoading ? "重新整理中..." : "立刻重新整理"}
            </button>
          </div>

          {/* 欄位標題 */}
          <div className="max-w-md mx-auto px-4 bg-white">
            <div className="flex gap-2 mt-2">
              <div className="flex-1 text-center text-sm text-black">站名</div>
              <div className="w-24 text-center text-sm text-black">時間</div>
            </div>
          </div>
        </div>

        {/* Middle：可捲動清單 */}
        <main
          className="flex-1 max-w-md w-full mx-auto px-4 py-3 overflow-y-auto"
          style={{ WebkitOverflowScrolling: 'touch' }} // iOS 慣性捲動
        >
          <div className="space-y-2">
            {stopList.map((stop, index) => {
              const isCurrentStop = index + 1 === stopId;
              const etaValue = eta && eta[index] !== undefined ? eta[index] : null;

              const formatTime = (etaVal: number | null): string => {
                if (etaVal === null || etaLoading) return "-";
                if (etaVal === -1) return "未發車";
                if (etaVal === -2) return "末班車已過";
                if (etaVal === -3) return "交管不停靠";
                return `${etaVal} 分鐘`;
              };

              return (
                <div key={index} className="flex gap-2">
                  <div className={`flex-1 rounded-xl px-4 py-3 min-h-[60px] flex items-center transition-all ${
                    isCurrentStop ? "bg-[#5AB4C5] text-white font-semibold shadow-sm" : "bg-[#E3E7E9] text-black"
                  }`}>
                    <span>{stop}</span>
                    {isCurrentStop && <span className="ml-2 text-sm opacity-90">📍</span>}
                  </div>
                  <div className={`w-24 rounded-xl px-4 py-3 min-h-[60px] flex items-center justify-center transition-all ${
                    isCurrentStop ? "bg-[#5AB4C5] text-white font-semibold shadow-sm" : "bg-[#E3E7E9] text-black"
                  }`}>
                    <span className="text-sm">{formatTime(etaValue)}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 錯誤提示（放中間區，避免被底部覆蓋） */}
          {error && (
            <div className="pt-4">
              <div className="bg-white border border-red-200 text-red-600 p-3 rounded-xl text-sm">
                {error}
              </div>
            </div>
          )}
        </main>

        {/* Bottom 1/12：藍底容器 + 中央按鈕（固定） */}
        <footer className="basis-[8.3333%] shrink-0 bg-[#5AB4C5] border-t border-[#5AB4C5]">
          <div className="h-full max-w-md mx-auto px-4 flex items-center justify-center pb-[env(safe-area-inset-bottom)]">
            {onBack && (
              <button
                onClick={onBack}
                className="w-full rounded-xl bg-white text-[#166573] px-6 py-4 text-lg font-semibold shadow-sm hover:opacity-90 active:scale-[0.98] transition-all"
              >
                回首頁
              </button>
            )}
          </div>
        </footer>
      </div>
    );
  }

  return (
  <div className="h-screen flex flex-col bg-white">
    {/* Top 1/6：標題 + 倒數/刷新 + 欄位標題（固定） */}
    <div className="basis-[15%] shrink-0 overflow-hidden">
      <header className="h-1/2 bg-[#5AB4C5] text-white relative flex items-center" style={{ backgroundColor: '#5AB4C5' }}>
        {onBack && (
          <button
            onClick={onBack}
            className="absolute left-10 top-6 z-10 bg-white/20 hover:bg-white/30 active:scale-95 transition-all flex items-center justify-center w-15 h-15 rounded-full backdrop-blur-sm"
          >
            <span className="text-white text-3xl font-bold leading-none">←</span>
          </button>
        )}
        <div className="max-w-md mx-auto px-5" style={{ color: 'white' }}>
          <p className="text-2xl font-extrabold leading-tight">您現在位於 <span className="font-extrabold">{stopName}</span> 站</p>
          <p className="text-2xl font-extrabold leading-tight mt-1">即將搭乘 <span className="font-extrabold">{routeName}</span> 路</p>
        </div>
      </header>

      <div className="border-t border-gray-200"></div>

      {/* 倒數/刷新列 */}
      <div className="max-w-md mx-auto px-4 pt-2 pb-1 flex items-center justify-end gap-3 bg-white">
        <div className="text-sm text-gray-600">重新整理時間：{refreshCountdown}秒</div>
        <button
          onClick={handleManualRefresh}
          disabled={etaLoading}
          className="px-4 py-2 text-sm font-medium text-[#5AB4C5] bg-white border border-[#5AB4C5] rounded-lg hover:bg-[#5AB4C5] hover:text-white active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {etaLoading ? "重新整理中..." : "立刻重新整理"}
        </button>
      </div>

      {/* 欄位標題 */}
      <div className="max-w-md mx-auto px-4 bg-white">
        <div className="flex gap-2 mt-2">
          <div className="flex-1 text-center text-sm text-black">站名</div>
          <div className="w-24 text-center text-sm text-black">時間</div>
        </div>
      </div>
    </div>

    {/* Middle：可捲動清單 */}
    <main
    className="flex-1 max-w-md w-full mx-auto px-4 py-3 overflow-y-auto"
    style={{ WebkitOverflowScrolling: 'touch' }} // iOS 慣性捲動
  >
      <div className="space-y-2">
        {stopList.map((stop, index) => {
          const isCurrentStop = index + 1 === stopId;
          const etaValue = eta && eta[index] !== undefined ? eta[index] : null;

          const formatTime = (etaVal: number | null): string => {
            if (etaVal === null || etaLoading) return "-";
            if (etaVal === -1) return "未發車";
            if (etaVal === -2) return "末班車已過";
            if (etaVal === -3) return "交管不停靠";
            return `${etaVal} 分鐘`;
          };

          return (
            <div key={index} className="flex gap-2">
              <div className={`flex-1 rounded-xl px-4 py-3 min-h-[60px] flex items-center transition-all ${
                isCurrentStop ? "bg-[#5AB4C5] text-white font-semibold shadow-sm" : "bg-[#E3E7E9] text-black"
              }`}>
                <span>{stop}</span>
                {isCurrentStop && <span className="ml-2 text-sm opacity-90">📍</span>}
              </div>
              <div className={`w-24 rounded-xl px-4 py-3 min-h-[60px] flex items-center justify-center transition-all ${
                isCurrentStop ? "bg-[#5AB4C5] text-white font-semibold shadow-sm" : "bg-[#E3E7E9] text-black"
              }`}>
                <span className="text-sm">{formatTime(etaValue)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* 錯誤提示（放中間區，避免被底部覆蓋） */}
      {error && (
        <div className="pt-4">
          <div className="bg-white border border-red-200 text-red-600 p-3 rounded-xl text-sm">
            {error}
          </div>
        </div>
      )}
    </main>

    {/* Bottom 1/12：藍底容器 + 中央按鈕（固定） */}
    <footer className="basis-[8.3333%] shrink-0 bg-[#5AB4C5] border-t border-[#5AB4C5]">
      <div className="h-full max-w-md mx-auto px-4 flex items-center justify-center pb-[env(safe-area-inset-bottom)]">
        <button
          onClick={handleBoard}
          disabled={loading}
          className="w-full rounded-xl bg-white text-[#166573] px-6 py-4 text-lg font-semibold shadow-sm hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? "處理中..." : "我要上車"}
        </button>
      </div>
    </footer>
  </div>
);

}

