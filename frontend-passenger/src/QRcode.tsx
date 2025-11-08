import { useEffect, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats, Html5QrcodeScannerState } from "html5-qrcode";
import { getRouteInfo, getRouteInfoByPlate } from "./api";

/**
 * QRScannerPage
 * - Install deps: npm i html5-qrcode
 * - Drop this file into src/ and set as your route or <App/> content.
 * - Works on HTTPS origins (or localhost). Mobile uses back camera by default.
 */
interface QRScannerPageProps {
  onNavigate?: (data: {
    type: 'board' | 'alight';
    routeId?: string;
    gb?: number;
    stopId?: number;
    plate?: string;
    routeName: string;
    stopList: string[];
    stopName?: string;
  }) => void;
}

export default function QRScannerPage({ onNavigate }: QRScannerPageProps) {
  const readerId = "qr-reader";
  const qrRef = useRef<Html5Qrcode | null>(null);
  const [scanning, setScanning] = useState(false);
  const [decoded, setDecoded] = useState<string>("");
  const [errMsg, setErrMsg] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // stop scanner on unmount
  useEffect(() => {
    return () => {
      if (qrRef.current) {
        try { qrRef.current.stop(); qrRef.current.clear(); } catch {}
      }
    };
  }, []);

  // 開發模式：快速測試功能（可在 Console 中調用）
  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as any).testQRCode = async (text: string) => {
        setDecoded(text);
        await processQRResult(text);
      };
      console.log('💡 開發模式：可在 Console 中使用 testQRCode("stop/0100000100/0/1") 或 testQRCode("bus/ABC123") 來測試');
    }
  }, []);

  async function startScan() {
    setErrMsg("");
    setDecoded("");
    try {
      // Create instance if needed
      if (!qrRef.current) {
        qrRef.current = new Html5Qrcode(readerId, { verbose: false });
      }
      // Pick environment camera when possible
      const config = {
        fps: 15,
        qrbox: (vw: number, vh: number) => {
          const side = Math.min(vw, vh) * 0.7; // square box 70% of the short side
          return { width: side, height: side } as const;
        },
        rememberLastUsedCamera: true,
        supportedScanTypes: [Html5QrcodeScanType.SCAN_TYPE_CAMERA],
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE]
      } as const;

      await qrRef.current.start(
        { facingMode: { exact: "environment" } },
        config,
        async (text) => {
          setDecoded(text);
          // Auto stop when we get first result
          await stopScan();
          // Process the scanned result
          await processQRResult(text);
        },
        // optional: onFrameDecodeFailure
        () => {}
      );
      setScanning(true);
    } catch (err: any) {
      // fallback: try default camera without exact env constraint
      try {
        await qrRef.current?.start(
          { facingMode: "environment" },
          {
            fps: 15,
            qrbox: 300
          },
          async (text) => { 
            setDecoded(text); 
            await stopScan();
            await processQRResult(text);
          },
          () => {}
        );
        setScanning(true);
      } catch (e: any) {
        setErrMsg(e?.message || "Unable to start camera. Check permissions/HTTPS.");
        setScanning(false);
      }
    }
  }

  async function stopScan() {
    try {
      if (qrRef.current) {
        // Only stop when actually running
        const state = (qrRef.current as any)?.getState?.() as Html5QrcodeScannerState | undefined;
        if (!state || state === 2) { // 2 = SCANNING
          await qrRef.current.stop();
        }
        await qrRef.current.clear();
      }
    } catch {}
    setScanning(false);
  }

  async function pickImageAndScan(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    if (!file) return;
    setErrMsg("");
    setDecoded("");
    try {
      if (!qrRef.current) qrRef.current = new Html5Qrcode(readerId);
      const result = await qrRef.current.scanFile(file, true);
      setDecoded(result);
      await processQRResult(result);
    } catch (e: any) {
      setErrMsg(e?.message || "Image decode failed.");
    } finally {
      ev.target.value = ""; // allow re-pick same file
    }
  }

  async function processQRResult(text: string) {
    setLoading(true);
    setErrMsg("");
    
    try {
      // Trim whitespace and newlines from the scanned text
      const cleanedText = text.trim();
      
      // Parse QR code format: stop/{route_id}/{gb}/{stop_id} or bus/{plate}
      if (cleanedText.startsWith('stop/')) {
        // Format: stop/{route_id}/{gb}/{stop_id}
        const parts = cleanedText.split('/');
        if (parts.length !== 4) {
          throw new Error('QR Code 格式錯誤：應為 stop/{route_id}/{gb}/{stop_id}');
        }
        
        const [, routeId, gbStr, stopIdStr] = parts;
        const gb = parseInt(gbStr, 10);
        const stopId = parseInt(stopIdStr, 10);
        
        if (isNaN(gb) || isNaN(stopId)) {
          throw new Error('QR Code 參數格式錯誤');
        }
        
        // Fetch route info
        const routeInfo = await getRouteInfo(routeId, gb);
        
        // Get stop name (stop_id is 1-indexed)
        const stopName = routeInfo.stop_list[stopId - 1];
        if (!stopName) {
          throw new Error('找不到對應的站牌');
        }
        
        // Navigate to board page
        if (onNavigate) {
          onNavigate({
            type: 'board',
            routeId,
            gb,
            stopId,
            routeName: routeInfo.route_name,
            stopList: routeInfo.stop_list,
            stopName,
          });
        }
      } else if (cleanedText.startsWith('bus/')) {
        // Format: bus/{plate}
        const parts = cleanedText.split('/');
        if (parts.length !== 2) {
          throw new Error('QR Code 格式錯誤：應為 bus/{plate}');
        }
        
        const plate = parts[1];
        if (!plate) {
          throw new Error('QR Code 車牌號碼為空');
        }
        
        // Fetch route info by plate
        const routeInfo = await getRouteInfoByPlate(plate);
        
        // Navigate to alight page
        if (onNavigate) {
          onNavigate({
            type: 'alight',
            plate,
            routeId: routeInfo.route_id,
            gb: routeInfo.gb,
            routeName: routeInfo.route_name,
            stopList: routeInfo.stop_list,
          });
        }
      } else {
        throw new Error('QR Code 格式不正確：應為 stop/{route_id}/{gb}/{stop_id} 或 bus/{plate}');
      }
    } catch (error: any) {
      setErrMsg(error?.message || '處理 QR Code 時發生錯誤');
      console.error('QR Code processing error:', error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#E3E7E9] flex flex-col">
      {/* Top banner */}
      <header className="bg-[#71C5D5] text-white" style={{ backgroundColor: '#71C5D5' }}>
        <div className="max-w-md mx-auto px-5 py-6 text-center" style={{ color: 'white' }}>
          <p className="text-2xl font-bold leading-tight" style={{ color: 'white' }}>哈囉！乘客！</p>
          <p className="leading-tight" style={{ color: 'white' }}>Dear Passenger,</p>
          <p className="mt-2 leading-tight" style={{ color: 'white' }}>請掃描公車站QR Code</p>
          <p className="leading-tight" style={{ color: 'white' }}>Please scan the bus station QR Code</p>
        </div>
      </header>

      {/* Scanner area */}
      <main className="flex-1 max-w-md w-full mx-auto px-5 py-6 overflow-y-auto">
        <div className="relative rounded-xl overflow-hidden bg-black/60">
          {/* Camera feed container the library will use */}
          <div id={readerId} className="aspect-[4/3] w-full bg-black/40" />

          {/* Frame corners overlay */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative w-[82%] max-w-[520px] aspect-square">
              {/** 4 corners **/}
              <Corner position="tl" />
              <Corner position="tr" />
              <Corner position="bl" />
              <Corner position="br" />
            </div>
          </div>
        </div>

        {/* Loading indicator */}
        {loading && (
          <div className="mt-4 rounded-xl bg-white border border-[#5AB4C5] text-[#5AB4C5] p-3 text-sm shadow text-center">
            正在處理 QR Code...
          </div>
        )}

        {/* Result / Error */}
        {decoded && !loading && (
          <div className="mt-4 rounded-xl bg-white p-3 text-sm break-words shadow">
            <div className="font-semibold mb-1">掃描結果</div>
            <div className="text-black">{decoded}</div>
          </div>
        )}
        {errMsg && (
          <div className="mt-4 rounded-xl bg-white border border-red-200 text-red-600 p-3 text-sm shadow">
            {errMsg}
          </div>
        )}
      </main>

      {/* Bottom Button Bar - Fixed to bottom, 1/5 of screen height */}
      {/* <footer className="bg-[#5AB4C5] mt-auto h-[20vh] flex items-center">
        <div className="max-w-md w-30 mx-auto px-5">
          {!scanning ? (
            <button
              onClick={startScan}
              className="w-30 rounded-3xl border border-black/20 bg-[#E3E7E9] text-black px-6 font-medium shadow hover:opacity-90 active:translate-y-[1px]"
              style={{ paddingTop: '1.75rem', paddingBottom: '1.75rem', fontSize: '1.2rem' }}
            >
              Scan the QRCode
            </button>
          ) : (
            <button
              onClick={stopScan}
              className="w-30 rounded-3xl border border-gray-300 bg-[#E3E7E9] text-black px-6 font-medium shadow hover:opacity-90 active:translate-y-[1px]"
              style={{ paddingTop: '1.75rem', paddingBottom: '1.75rem', fontSize: '1.2rem' }}
            >
              Stop scanning
            </button>
          )}
        </div>
      </footer> */}
      <footer className="bg-[#5AB4C5] mt-auto h-[22vh] flex items-center">
        <div className="max-w-md mx-auto px-5 w-half">
            {!scanning ? (
            <CuteButton onClick={startScan} label="Scan the QRCode" size="xl" />
            ) : (
            <CuteButton onClick={stopScan} label="Stop scanning" variant="secondary" size="xl" />
            )}
        </div>
        </footer>

    </div>
  );
}

// Little corner frame component
function Corner({ position }: { position: "tl" | "tr" | "bl" | "br" }) {
  const base = "absolute w-10 h-10 md:w-14 md:h-14 border-[6px] md:border-8 rounded";
  const color = "border-[#5AB4C5]";
  const pos = {
    tl: "-top-1 -left-1 border-b-0 border-r-0",
    tr: "-top-1 -right-1 border-b-0 border-l-0",
    bl: "-bottom-1 -left-1 border-t-0 border-r-0",
    br: "-bottom-1 -right-1 border-t-0 border-l-0",
  }[position];
  return <div className={`${base} ${color} ${pos}`} />;
}

function CuteButton({
  label,
  onClick,
  variant = "primary",
  size = "xl",
}: {
  label: string;
  onClick: () => void;
  variant?: "primary" | "secondary";
  size?: "md" | "lg" | "xl";
}) {
  const sizeCls =
    size === "xl"
      ? // 超厚 + 大字 + 觸控友善
        "min-h-[70px] md:min-h-[78px] py-6 md:py-7 text-2xl md:text-3xl"
      : size === "lg"
      ? "min-h-[62px] py-5 text-xl md:text-2xl"
      : "min-h-[56px] py-4 text-lg";

  const base =
    "relative w-full rounded-full px-6 font-semibold leading-none tracking-wide " +
    "appearance-none select-none " + // 解除 iOS 預設膠囊樣式
    "[-webkit-tap-highlight-color:transparent] " +
    "transition-[transform,opacity,box-shadow] duration-200 active:translate-y-[1px] " +
    "shadow-[0_12px_28px_rgba(0,0,0,0.12)] focus:outline-none focus:ring-4 " +
    sizeCls;

  const glossy =
    "after:pointer-events-none after:absolute after:inset-x-0 after:top-0 after:h-1/2 " +
    "after:bg-white/25 after:opacity-70 after:rounded-full after:blur-[2px]";

  const primary =
    "bg-gradient-to-r from-[#BFE7EF] to-[#E3E7E9] text-black " +
    "ring-1 ring-black/10 hover:opacity-95 focus:ring-cyan-200";

  const secondary =
    "bg-white text-black ring-1 ring-black/10 hover:bg-white/95 focus:ring-cyan-200";

  return (
    <button
      onClick={onClick}
      className={[base, glossy, variant === "primary" ? primary : secondary].join(" ")}
    >
      {/* 內陰影讓它看起來更厚 */}
      <span className="absolute inset-0 rounded-full shadow-[inset_0_3px_8px_rgba(255,255,255,0.75),inset_0_-10px_20px_rgba(0,0,0,0.08)]" />
      <span className="relative z-[1]">{label}</span>
    </button>
  );
}



// Type helper for scan type enum (not exported by default types)
const Html5QrcodeScanType = {
  SCAN_TYPE_CAMERA: 1,
  SCAN_TYPE_FILE: 2,
} as const;
