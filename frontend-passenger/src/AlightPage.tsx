import { useState } from "react";
import { alightBus } from "./api";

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

  const handleAlight = async () => {
    if (!selectedStopId) {
      setError("請選擇下車站");
      return;
    }

    setLoading(true);
    setError("");
    
    try {
      await alightBus(plate, selectedStopId);
      setSuccess(true);
    } catch (err: any) {
      setError(err?.message || "下車請求失敗");
    } finally {
      setLoading(false);
    }
  };

  if (success && selectedStopId) {
    const stopName = stopList[selectedStopId - 1];
    return (
      <div className="min-h-screen flex flex-col bg-white">
        <header className="bg-[#5AB4C5] text-white" style={{ backgroundColor: '#5AB4C5' }}>
          <div className="max-w-md mx-auto px-5 py-6" style={{ color: 'white' }}>
            <p className="text-2xl font-bold" style={{ color: 'white' }}>下車預約成功！</p>
            <p className="mt-2" style={{ color: 'white' }}>已成功預約下車鈴</p>
          </div>
        </header>
        <main className="flex-1 max-w-md w-full mx-auto px-4 py-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
            <p className="text-lg text-black mb-2">路線：{routeName}</p>
            <p className="text-lg text-black mb-2">車牌：{plate}</p>
            <p className="text-lg text-black">下車站：{stopName}</p>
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
            車牌：<span className="font-semibold" style={{ color: 'white' }}>{plate}</span>
          </p>
          <p className="text-lg leading-tight mt-1" style={{ color: 'white' }}>
            路線：<span className="font-semibold" style={{ color: 'white' }}>{routeName}</span>
          </p>
          <p className="text-sm mt-2" style={{ color: 'rgba(255, 255, 255, 0.9)' }}>請選擇要下車的站牌</p>
        </div>
      </header>

      {/* Divider */}
      <div className="border-t border-gray-200"></div>

      {/* Main Content Area - Select stop */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 py-4 overflow-y-auto">
        <div className="space-y-2">
          {stopList.map((stop, index) => {
            const stopId = index + 1;
            const isSelected = selectedStopId === stopId;
            return (
              <button
                key={index}
                onClick={() => setSelectedStopId(stopId)}
                className={`w-full text-left rounded-xl px-4 py-3 min-h-[60px] flex items-center transition-all ${
                  isSelected
                    ? "bg-[#5AB4C5] text-white font-semibold shadow-sm"
                    : "bg-[#E3E7E9] text-black hover:bg-[#D1D5D9]"
                }`}
              >
                <span>{stop}</span>
                {isSelected && (
                  <span className="ml-auto text-sm">✓ 已選擇</span>
                )}
              </button>
            );
          })}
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
            onClick={handleAlight}
            disabled={loading || !selectedStopId}
            className="w-full rounded-xl bg-[#5AB4C5] text-white px-6 py-4 text-lg font-medium shadow-sm hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "處理中..." : "預先按鈴"}
          </button>
        </div>
      </footer>
    </div>
  );
}

