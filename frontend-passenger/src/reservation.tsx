import { useState } from "react";

interface StationTime {
  stationName: string;
  time: string;
}

export default function ReservationPage() {
  const [currentStation, setCurrentStation] = useState<string>("");
  const [rideNumber, setRideNumber] = useState<string>("");
  const [stations, setStations] = useState<StationTime[]>([
    { stationName: "台北車站", time: "10:30" },
    { stationName: "西門站", time: "10:45" },
    { stationName: "中正紀念堂", time: "11:00" },
    { stationName: "公館站", time: "11:15" },
  ]);

  const handleBoard = () => {
    // Handle boarding action
    console.log("我要上車", { currentStation, rideNumber });
    // You can add navigation or API call here
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* Header - Light blue background */}
      <header className="bg-[#5AB4C5] text-white" style={{ backgroundColor: '#5AB4C5' }}>
        <div className="max-w-md mx-auto px-5 py-6" style={{ color: 'white' }}>
          <p className="text-lg leading-tight" style={{ color: 'white' }}>
            您現在位於<span className="font-semibold" style={{ color: 'white' }}>[{currentStation || " "}]</span>站
          </p>
          <p className="text-lg leading-tight mt-1" style={{ color: 'white' }}>
            即將搭乘<span className="font-semibold" style={{ color: 'white' }}>[{rideNumber || " "}]</span>次
          </p>
        </div>
      </header>

      {/* Divider */}
      <div className="border-t border-gray-200"></div>

      {/* Labels at the bottom of the list */}
        <div className="flex gap-2 mt-4">
          <div className="flex-1 text-center text-sm text-gray-600">站名</div>
          <div className="w-24 text-center text-sm text-gray-600">時間</div>
        </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-md w-full mx-auto px-4 py-4 overflow-y-auto">
        <div className="space-y-2">
          {stations.map((item, index) => (
            <div key={index} className="flex gap-2">
              {/* Left column - Station Name (wider) */}
              <div className="flex-1 bg-[#E3E7E9] rounded px-4 py-3 min-h-[60px] flex items-center">
                <span className="text-black">{item.stationName}</span>
              </div>
              {/* Right column - Time (narrower) */}
              <div className="w-24 bg-[#E3E7E9] rounded px-4 py-3 min-h-[60px] flex items-center justify-center">
                <span className="text-black">{item.time}</span>
              </div>
            </div>
          ))}
        </div>

      </main>

      {/* Divider */}
      <div className="border-t border-gray-200"></div>

      {/* Bottom Button */}
      <footer className="bg-white">
        <div className="max-w-md mx-auto px-4 py-5">
          <button
            onClick={handleBoard}
            className="w-full rounded-lg bg-[#5AB4C5] text-white px-6 py-4 text-lg font-medium hover:opacity-90 active:scale-[0.98] transition-all"
          >
            我要上車
          </button>
        </div>
      </footer>
    </div>
  );
}

