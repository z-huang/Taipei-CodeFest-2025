import { useState, useEffect, useCallback, useRef } from "react";
import { alightBus, getRouteETA } from "./api";

interface AlightPageProps {
  plate: string;
  routeId: string;
  gb: number;
  routeName: string;
  stopList: string[];
  onBack?: () => void;
}

export default function AlightPage({
  plate,
  routeId,
  gb,
  routeName,
  stopList,
  onBack,
}: AlightPageProps) {
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");
  const [success, setSuccess] = useState(false);
  const [eta, setEta] = useState<number[] | null>(null);
  const [etaLoading, setEtaLoading] = useState(true);
  const [currentStopIndex, setCurrentStopIndex] = useState<number | null>(null);
  const [refreshCountdown, setRefreshCountdown] = useState(20);
  const intervalRef = useRef<number | null>(null);
  const countdownRef = useRef<number | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);
  const stopRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const hasScrolledRef = useRef<boolean>(false);
  const notificationSentRef = useRef<boolean>(false);

  // 發送通知給 Flutter
  const sendNotification = useCallback((title: string, content: string) => {
    try {
      const flutterObject = (window as any).flutterObject || (window as any).flutter_inappwebview;
      if (flutterObject && typeof flutterObject.postMessage === 'function') {
        const payload = {
          name: 'notify',
          data: { title, content }
        };
        flutterObject.postMessage(JSON.stringify(payload));
        console.log('[AlightPage] Notification sent:', title, content);
      }
    } catch (error) {
      console.error('[AlightPage] Failed to send notification:', error);
    }
  }, []);

  // 根據 ETA 推斷班車當前位置
  const inferCurrentStop = useCallback((etaArray: number[]): number | null => {
    // 找到 ETA 最小且為正數的站點（最接近的站）
    let minEta = Infinity;
    let minIndex = -1;
    
    for (let i = 0; i < etaArray.length; i++) {
      const etaValue = etaArray[i];
      // 跳過特殊值：-1 (未發車), -2 (末班車已過), -3 (交管不停靠)
      if (etaValue >= 0 && etaValue < minEta) {
        minEta = etaValue;
        minIndex = i;
      }
    }
    
    // 如果找到有效的站點
    if (minIndex >= 0) {
      // 如果 ETA 為 0，表示班車正在該站
      if (minEta === 0) {
        return minIndex + 1; // 返回當前站（1-indexed）
      }
      // 如果 ETA 很小（1-2 分鐘），可能表示班車正在接近該站，顯示前一站
      if (minEta <= 2 && minIndex > 0) {
        return minIndex; // 返回前一站（1-indexed）
      }
      // 如果 ETA 很小但沒有前一站，顯示該站
      if (minEta <= 2) {
        return minIndex + 1; // 返回當前站（1-indexed）
      }
      // 如果 ETA 較大，顯示前一個站（如果有的話），表示班車還沒到
      return minIndex > 0 ? minIndex : minIndex + 1;
    }
    
    return null;
  }, []);

  // 捲動到當前站
  const scrollToCurrentStop = useCallback((stopId: number) => {
    // 使用 setTimeout 確保 DOM 已經渲染
    setTimeout(() => {
      const stopElement = stopRefs.current.get(stopId);
      const mainElement = mainScrollRef.current;
      
      if (stopElement && mainElement) {
        // 計算元素相對於 main 容器的位置
        const mainRect = mainElement.getBoundingClientRect();
        const stopRect = stopElement.getBoundingClientRect();
        const scrollTop = mainElement.scrollTop;
        const relativeTop = stopRect.top - mainRect.top + scrollTop;
        
        // 捲動到該位置，讓當前站在最上面
        mainElement.scrollTo({
          top: relativeTop - 8, // 減去一點點間距
          behavior: 'smooth'
        });
      }
    }, 100);
  }, []);

  // 獲取 ETA 數據
  const fetchETA = useCallback(async () => {
    try {
      setEtaLoading(true);
      const etaData = await getRouteETA(routeId, gb);
      setEta(etaData.eta);
      const currentStop = inferCurrentStop(etaData.eta);
      setCurrentStopIndex(currentStop);
      
      // 檢查是否需要發送通知（下一站是下車站）
      // 只有在成功頁面（已選擇下車站）時才檢查
      if (success && selectedStopId && currentStop !== null) {
        const nextStop = currentStop + 1; // 下一站（1-indexed）
        const stopName = stopList[selectedStopId - 1];
        
        // 當下一站是下車站且尚未發送通知時，發送通知
        if (nextStop === selectedStopId && !notificationSentRef.current) {
          sendNotification('公車', `下一站停靠：${stopName}`);
          notificationSentRef.current = true;
        }
      }
    } catch (err: any) {
      // ETA 失敗不影響主要功能，靜默處理
      console.log('ETA API not available, cannot show current bus location');
      setEta(null);
      setCurrentStopIndex(null);
    } finally {
      setEtaLoading(false);
    }
  }, [routeId, gb, inferCurrentStop, success, selectedStopId, stopList, sendNotification]);

  // 當 currentStopIndex 確定後，自動捲動到該站（僅第一次）
  useEffect(() => {
    if (currentStopIndex !== null && !hasScrolledRef.current) {
      // 使用較長的延遲確保 DOM 完全渲染
      const timer = setTimeout(() => {
        scrollToCurrentStop(currentStopIndex);
        hasScrolledRef.current = true;
      }, 300);
      
      return () => clearTimeout(timer);
    }
  }, [currentStopIndex, scrollToCurrentStop]);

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

  const handleAlight = async () => {
    if (!selectedStopId) {
      setError("請選擇下車站");
      return;
    }

    setLoading(true);
    setError("");
    
    try {
      await alightBus(plate, selectedStopId);
      // 重置通知標記，因為選擇了新的下車站
      notificationSentRef.current = false;
      setSuccess(true);
    } catch (err: any) {
      setError(err?.message || "下車請求失敗");
    } finally {
      setLoading(false);
    }
  };

  // 當選擇的下車站改變時，重置通知標記
  useEffect(() => {
    notificationSentRef.current = false;
  }, [selectedStopId]);

  if (success && selectedStopId) {
    const stopName = stopList[selectedStopId - 1];
    const stopIndex = selectedStopId - 1; // 轉換為 0-indexed
    const etaValue = eta && eta[stopIndex] !== undefined ? eta[stopIndex] : null;
    
    const formatTime = (etaVal: number | null): string => {
      if (etaVal === null || etaLoading) return "載入中...";
      if (etaVal === -1) return "未發車";
      if (etaVal === -2) return "末班車已過";
      if (etaVal === -3) return "交管不停靠";
      if (etaVal === 0) return "即將到達";
      return `約 ${etaVal} 分鐘`;
    };

    const currentStopName = currentStopIndex !== null && currentStopIndex > 0 && currentStopIndex <= stopList.length
      ? stopList[currentStopIndex - 1]
      : null;

    // 計算接下來三站
    const getNextThreeStops = () => {
      if (!eta || eta.length === 0) return [];
      
      // 從當前站開始，如果沒有當前站則從下車站開始
      const startIndex = currentStopIndex !== null && currentStopIndex > 0 
        ? currentStopIndex - 1 // 轉換為 0-indexed
        : stopIndex;
      
      const nextStops = [];
      for (let i = startIndex + 1; i < Math.min(startIndex + 4, stopList.length); i++) {
        const stopEta = eta[i] !== undefined ? eta[i] : null;
        nextStops.push({
          stopName: stopList[i],
          eta: stopEta,
          index: i
        });
      }
      return nextStops;
    };

    const nextThreeStops = getNextThreeStops();

    return (
      <div className="h-screen flex flex-col bg-white overflow-hidden">
        <header className="bg-[#5AB4C5] text-white shrink-0" style={{ backgroundColor: '#5AB4C5' }}>
          <div className="max-w-md mx-auto px-5 py-5" style={{ color: 'white' }}>
            <p className="text-2xl font-bold" style={{ color: 'white' }}>下車預約成功！</p>
            <p className="mt-2" style={{ color: 'white' }}>已成功預約下車鈴</p>
          </div>
        </header>
        
        {/* 倒數/刷新列 */}
        <div className="max-w-md mx-auto w-full px-4 pt-2 pb-1 flex items-center justify-end gap-3 bg-white shrink-0">
          <div className="text-sm text-gray-600">重新整理時間：{refreshCountdown}秒</div>
          <button
            onClick={handleManualRefresh}
            disabled={etaLoading}
            className="px-4 py-1 text-sm font-medium text-[#5AB4C5] bg-white border border-[#5AB4C5] rounded-lg hover:bg-[#5AB4C5] hover:text-white active:scale-95 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {etaLoading ? "重新整理中..." : "立刻重新整理"}
          </button>
        </div>
        
        <main className="flex-1 max-w-md w-full mx-auto px-4 py-6 overflow-hidden flex flex-col">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 overflow-hidden">
            <p className="text-lg text-black mb-2">路線：{routeName}</p>
            <p className="text-lg text-black mb-2">車牌：{plate}</p>
            <p className="text-lg text-black mb-4">下車站：{stopName}</p>
            
            {/* 顯示 ETA 和當前位置資訊 */}
            <div className="pt-4 border-t border-gray-200 space-y-2">
              {etaValue !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-base text-gray-600">距離下車站：</span>
                  <span className="text-lg font-semibold text-[#5AB4C5]">
                    {formatTime(etaValue)}
                  </span>
                </div>
              )}
              {currentStopName && (
                <div className="flex items-center justify-between">
                  <span className="text-base text-gray-600">班車目前位置：</span>
                  <span className="text-lg font-semibold text-[#166573]">
                    {currentStopName}
                  </span>
                </div>
              )}
              {etaLoading && (
                <div className="text-sm text-gray-500 text-center py-2">
                  正在載入班車資訊...
                </div>
              )}
            </div>
            
            {/* 接下來三站 */}
            {nextThreeStops.length > 0 && (
              <div className="pt-4 border-t border-gray-200 mt-4">
                <p className="text-base font-semibold text-gray-700 mb-3">接下來三站</p>
                <div className="space-y-2">
                  {nextThreeStops.map((stop) => {
                    const isAlightStop = stop.index + 1 === selectedStopId; // stop.index 是 0-indexed，selectedStopId 是 1-indexed
                    return (
                      <div 
                        key={stop.index} 
                        className={`flex items-center justify-between py-2 px-3 rounded-lg ${
                          isAlightStop 
                            ? 'bg-[#166573] border-2 border-[#166573] shadow-sm' 
                            : 'bg-gray-50'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`text-base ${isAlightStop ? 'font-semibold text-white' : 'text-gray-800'}`}>
                            {stop.stopName}
                          </span>
                          {isAlightStop && <span className="text-sm">🎯</span>}
                        </div>
                        <span className={`text-base font-medium ${isAlightStop ? 'text-white' : 'text-[#5AB4C5]'}`}>
                          {formatTime(stop.eta)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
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
  <div className="h-screen flex flex-col bg-white">
    {/* Top（固定） */}
    <div className="basis-[18%] shrink-0 overflow-hidden">
      <header
        className="h-full bg-[#5AB4C5] text-white flex items-end"
        style={{ backgroundColor: '#5AB4C5' }}
      >
        <div className="max-w-md mx-auto w-full px-5 py-4" style={{ color: 'white' }}>
          <p className="text-lg leading-tight">
            車牌：<span className="font-semibold">{plate}</span>
          </p>
          <p className="text-lg leading-tight mt-1">
            路線：<span className="font-semibold">{routeName}</span>
          </p>
          {currentStopIndex !== null && currentStopIndex > 0 && currentStopIndex <= stopList.length && (
            <p className="text-sm mt-2 opacity-90">
              目前位置：<span className="font-semibold">{stopList[currentStopIndex - 1]}</span>
            </p>
          )}
          <p className="text-sm mt-2 opacity-90">請選擇要下車的站牌</p>
        </div>
      </header>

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

      <div className="border-t border-gray-200" />
    </div>

    {/* Middle（可捲動） */}
    <main
      ref={mainScrollRef}
      className="flex-1 max-w-md w-full mx-auto px-4 py-4 overflow-y-auto"
      style={{ WebkitOverflowScrolling: 'touch' }} // iOS 慣性捲動
    >
      <div className="space-y-2">
        {stopList.map((stop, index) => {
          const stopId = index + 1;
          const isSelected = selectedStopId === stopId;
          const isCurrentStop = currentStopIndex === stopId;
          const etaValue = eta && eta[index] !== undefined ? eta[index] : null;

          const formatTime = (etaVal: number | null): string => {
            if (etaVal === null || etaLoading) return "";
            if (etaVal === -1) return "未發車";
            if (etaVal === -2) return "末班車已過";
            if (etaVal === -3) return "交管不停靠";
            return `${etaVal} 分鐘`;
          };

          // 檢查是否應該禁用：
          // 1. 交管不停靠 (-3)
          // 2. 在班車當前位置之前的站點（已經經過的站點）
          const isPassed = currentStopIndex !== null && stopId < currentStopIndex;
          const isDisabled = etaValue === -3 || isPassed;

          return (
            <button
              key={index}
              ref={(el) => {
                if (el) {
                  stopRefs.current.set(stopId, el);
                } else {
                  stopRefs.current.delete(stopId);
                }
              }}
              onClick={() => {
                if (!isDisabled) {
                  setSelectedStopId(stopId);
                }
              }}
              disabled={isDisabled}
              className={`w-full text-left rounded-xl px-4 py-3 min-h-[60px] flex items-center transition-all ${
                isDisabled
                  ? 'bg-gray-200 text-gray-400 cursor-not-allowed opacity-60'
                  : isSelected
                  ? 'bg-[#5AB4C5] text-white font-semibold shadow-sm'
                  : isCurrentStop
                  ? 'bg-[#FFD700] text-black font-semibold shadow-sm border-2 border-[#5AB4C5]'
                  : 'bg-[#E3E7E9] text-black hover:bg-[#D1D5D9]'
              }`}
            >
              <div className="flex-1 flex items-center gap-2">
                <span>{stop}</span>
                {isCurrentStop && <span className="text-sm">🚌</span>}
              </div>
              <div className="flex items-center gap-2">
                {etaValue !== null && !etaLoading && (
                  <span className={`text-sm ${isSelected ? 'text-white' : 'text-gray-600'}`}>
                    {formatTime(etaValue)}
                  </span>
                )}
                {isSelected && <span className="text-sm">✓ 已選擇</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* 錯誤訊息放中間區，避免被底部覆蓋 */}
      {error && (
        <div className="pt-4">
          <div className="bg-white border border-red-200 text-red-600 p-3 rounded-xl text-sm">
            {error}
          </div>
        </div>
      )}
      {/* 讓底部按鈕有空間（避免最後一項被遮到） */}
      <div className="h-4" />
    </main>

    {/* Bottom（固定） */}
    <footer className="basis-[10%] shrink-0 bg-[#5AB4C5] border-t border-[#5AB4C5]">
      <div className="h-full max-w-md mx-auto px-4 flex items-center justify-center pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-2">
        <button
          onClick={handleAlight}
          disabled={loading || !selectedStopId}
          className="w-full rounded-xl bg-white text-[#166573] px-6 py-4 text-lg font-semibold shadow-sm hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? '處理中...' : '預先按鈴'}
        </button>
      </div>
    </footer>
  </div>
);
}

