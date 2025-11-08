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
  const isMountedRef = useRef(true);
  const [scanning, setScanning] = useState(false);
  const [decoded, setDecoded] = useState<string>("");
  const [errMsg, setErrMsg] = useState<string>("");
  const [loading, setLoading] = useState(false);

  // 向 Flutter WebView 發送消息
  function sendMessageToFlutter(name: string, data: any = null) {
    try {
      // 檢查是否在 Flutter WebView 環境中
      const flutterObject = (window as any).flutterObject || (window as any).flutter_inappwebview;
      
      if (flutterObject && typeof flutterObject.postMessage === 'function') {
        flutterObject.postMessage(JSON.stringify({
          name,
          data
        }));
        console.log('[Flutter] Message sent:', name, data);
      } else {
        console.log('[Flutter] flutterObject not available, skipping message');
      }
    } catch (error) {
      console.error('[Flutter] Failed to send message:', error);
    }
  }

  // stop scanner on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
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

  // 頁面載入時自動啟動相機
  useEffect(() => {
    // 延遲一點時間確保 DOM 已準備好
    const timer = setTimeout(() => {
      if (isMountedRef.current) {
        startScan().catch(err => {
          if (isMountedRef.current) {
            console.error('自動啟動相機失敗:', err);
          }
        });
      }
    }, 300); // 稍微延長等待時間，確保容器元素已渲染

    return () => {
      clearTimeout(timer);
    };
  }, []); // 只在組件掛載時執行一次

  // 修復 video 元素顯示問題（針對 WebView）
  function fixVideoElementDisplay() {
    const containerElement = document.getElementById(readerId);
    if (!containerElement) return;

    // 確保容器有正確的定位和樣式
    if (containerElement instanceof HTMLElement) {
      containerElement.style.position = 'relative';
      containerElement.style.overflow = 'hidden';
      containerElement.style.display = 'block';
    }

    // 修復 video 元素的函數
    const fixVideo = (videoElement: HTMLVideoElement) => {
      // 設置 video 元素屬性，確保正確顯示相機串流
      videoElement.setAttribute('autoplay', 'true');
      videoElement.setAttribute('playsinline', 'true');
      videoElement.setAttribute('muted', 'true');
      videoElement.setAttribute('webkit-playsinline', 'true');
      videoElement.setAttribute('x5-playsinline', 'true');
      videoElement.setAttribute('x5-video-player-type', 'h5');
      videoElement.setAttribute('x5-video-player-fullscreen', 'false');
      
      // 移除可能導致播放器 UI 的屬性
      videoElement.removeAttribute('controls');
      videoElement.removeAttribute('poster');
      
      // 設置樣式，確保正確顯示在容器內
      videoElement.style.display = 'block';
      videoElement.style.width = '100%';
      videoElement.style.height = '100%';
      videoElement.style.objectFit = 'cover';
      videoElement.style.position = 'relative';
      videoElement.style.top = 'auto';
      videoElement.style.left = 'auto';
      videoElement.style.zIndex = '1';
      videoElement.style.margin = '0';
      videoElement.style.padding = '0';
      videoElement.style.backgroundColor = 'transparent';
      
      // 確保 video 元素播放（如果是相機串流）
      if (videoElement.srcObject) {
        videoElement.play().catch(err => {
          console.warn('Video play failed:', err);
        });
      }
      
      // 隱藏任何播放器控制 UI（針對某些 WebView）
      const controls = videoElement.parentElement?.querySelectorAll('[class*="control"], [class*="player"], [id*="control"], [id*="player"]');
      controls?.forEach(el => {
        (el as HTMLElement).style.display = 'none';
      });
    };

    // 使用 MutationObserver 監聽 video 元素的創建
    const observer = new MutationObserver(() => {
      const videoElement = containerElement.querySelector('video') as HTMLVideoElement;
      if (videoElement) {
        fixVideo(videoElement);
        // 停止觀察，因為已經找到並修復了
        observer.disconnect();
      }
    });

    // 開始觀察容器元素的變化
    observer.observe(containerElement, {
      childList: true,
      subtree: true,
    });

    // 立即檢查一次（可能 video 已經存在）
    const existingVideo = containerElement.querySelector('video') as HTMLVideoElement;
    if (existingVideo) {
      fixVideo(existingVideo);
      if (containerElement instanceof HTMLElement) {
        containerElement.style.position = 'relative';
        containerElement.style.overflow = 'hidden';
        containerElement.style.display = 'block';
      }
      observer.disconnect();
    }

    // 5 秒後停止觀察（避免記憶體洩漏）
    setTimeout(() => observer.disconnect(), 5000);
  }

  // 檢查相機權限和環境
  async function checkCameraPermissions(): Promise<{ hasPermission: boolean; error?: string }> {
    try {
      // 檢查是否在安全上下文中（HTTPS 或 localhost）
      const isSecureContext = window.isSecureContext || 
        location.protocol === 'https:' || 
        location.hostname === 'localhost' || 
        location.hostname === '127.0.0.1';
      
      if (!isSecureContext) {
        return {
          hasPermission: false,
          error: '需要 HTTPS 連線才能使用相機功能。請確認使用 HTTPS 網址。'
        };
      }

      // 檢查 MediaDevices API 是否可用
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        return {
          hasPermission: false,
          error: '瀏覽器不支援相機 API。請確認使用現代瀏覽器或檢查 WebView 設定。'
        };
      }

      // 先清理可能存在的舊 stream（避免衝突）
      const containerElement = document.getElementById(readerId);
      if (containerElement) {
        const videoElement = containerElement.querySelector('video') as HTMLVideoElement;
        if (videoElement && videoElement.srcObject) {
          const oldStream = videoElement.srcObject as MediaStream;
          oldStream.getTracks().forEach(track => track.stop());
          videoElement.srcObject = null;
        }
      }

      // 嘗試獲取相機權限（只在第一次檢查時創建測試 stream）
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'environment' } 
        });
        // 立即停止測試串流
        stream.getTracks().forEach(track => track.stop());
        // 等待 stream 完全釋放（避免與後續的實際使用衝突）
        await new Promise(resolve => setTimeout(resolve, 200));
        return { hasPermission: true };
      } catch (permErr: any) {
        if (permErr.name === 'NotAllowedError' || permErr.name === 'PermissionDeniedError') {
          return {
            hasPermission: false,
            error: '相機權限被拒絕。請在瀏覽器設定中允許相機權限，或檢查 Flutter WebView 的權限設定。'
          };
        } else if (permErr.name === 'NotFoundError' || permErr.name === 'DevicesNotFoundError') {
          return {
            hasPermission: false,
            error: '找不到可用的相機裝置。'
          };
        } else if (permErr.name === 'NotReadableError' || permErr.name === 'TrackStartError') {
          return {
            hasPermission: false,
            error: '相機無法讀取。可能被其他應用程式使用中，或 WebView 需要額外權限設定。'
          };
        }
        return {
          hasPermission: false,
          error: `相機權限檢查失敗：${permErr.message || permErr.name}`
        };
      }
    } catch (err: any) {
      return {
        hasPermission: false,
        error: `環境檢查失敗：${err.message || '未知錯誤'}`
      };
    }
  }

  async function startScan() {
    setErrMsg("");
    setDecoded("");
    
    // 如果正在掃描，先停止
    if (scanning && qrRef.current) {
      await stopScan();
      // 等待資源完全釋放
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    
    // 先檢查權限（只在第一次或權限可能改變時檢查）
    // 如果已經有實例且正在運行，跳過權限檢查
    if (!qrRef.current || !scanning) {
      const permissionCheck = await checkCameraPermissions();
      if (!permissionCheck.hasPermission) {
        setErrMsg(permissionCheck.error || "無法啟動相機。請檢查權限設定。");
        setScanning(false);
        return;
      }
      // 等待權限檢查的 stream 完全釋放（避免第一次啟動失敗）
      await new Promise(resolve => setTimeout(resolve, 400));
    }

    try {
      // 確保容器是空的（重新啟動時）
      const containerElement = document.getElementById(readerId);
      if (containerElement) {
        containerElement.innerHTML = '';
        // 確保容器樣式正確
        containerElement.style.position = 'relative';
        containerElement.style.overflow = 'hidden';
        containerElement.style.display = 'block';
      }
      
      // 重新創建實例（確保乾淨的狀態）
      if (qrRef.current) {
        try {
          await qrRef.current.clear();
        } catch {}
        qrRef.current = null;
      }
      qrRef.current = new Html5Qrcode(readerId, { verbose: false });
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
      
      // 修復 video 元素顯示（針對 WebView）- 多次嘗試確保成功
      setTimeout(() => {
        fixVideoElementDisplay();
      }, 50);
      setTimeout(() => {
        fixVideoElementDisplay();
      }, 200);
      setTimeout(() => {
        fixVideoElementDisplay();
      }, 500);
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
        
        // 修復 video 元素顯示（針對 WebView）- 多次嘗試確保成功
        setTimeout(() => {
          fixVideoElementDisplay();
        }, 50);
        setTimeout(() => {
          fixVideoElementDisplay();
        }, 200);
        setTimeout(() => {
          fixVideoElementDisplay();
        }, 500);
      } catch (e: any) {
        // 提供更詳細的錯誤訊息
        let errorMsg = "無法啟動相機。";
        if (e?.message) {
          errorMsg += ` ${e.message}`;
        } else {
          errorMsg += "\n\n請確認：\n1. 使用 HTTPS 連線\n2. 已授予相機權限\n3. Flutter WebView 已設定相機權限\n\n詳細設定請參考 FLUTTER_WEBVIEW_SETUP.md";
        }
        setErrMsg(errorMsg);
        setScanning(false);
        console.error('相機啟動失敗:', e);
      }
    }
  }

  async function stopScan() {
    try {
      if (qrRef.current) {
        try {
          // 檢查狀態並停止掃描
          const state = (qrRef.current as any)?.getState?.() as Html5QrcodeScannerState | undefined;
          if (state === 2) { // 2 = SCANNING
            await qrRef.current.stop();
          }
        } catch (stopErr) {
          console.warn('停止掃描時發生錯誤:', stopErr);
        }
        
        try {
          // 清理資源
          await qrRef.current.clear();
        } catch (clearErr) {
          console.warn('清理資源時發生錯誤:', clearErr);
        }
        
        // 清理容器中的 video 元素（確保完全釋放）
        const containerElement = document.getElementById(readerId);
        if (containerElement) {
          const videoElement = containerElement.querySelector('video');
          if (videoElement) {
            // 停止所有 tracks
            const stream = (videoElement as HTMLVideoElement).srcObject as MediaStream;
            if (stream) {
              stream.getTracks().forEach(track => {
                track.stop();
              });
            }
            // 移除 video 元素
            videoElement.remove();
          }
          // 清理容器內容
          containerElement.innerHTML = '';
        }
      }
    } catch (err) {
      console.error('停止掃描時發生錯誤:', err);
    }
    setScanning(false);
    
    // 等待一小段時間確保資源完全釋放（WebView 可能需要更長時間）
    await new Promise(resolve => setTimeout(resolve, 300));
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
        
        // 向 Flutter 發送掃描成功消息
        sendMessageToFlutter('bus_qr_code_scan', null);
        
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
        
        // 向 Flutter 發送掃描成功消息
        sendMessageToFlutter('bus_qr_code_scan', null);
        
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
    <div className="fixed inset-0 h-screen w-screen bg-[#E3E7E9] flex flex-col overflow-hidden">
      {/* Top banner */}
      <header className="bg-[#71C5D5] text-white flex-shrink-0" style={{ backgroundColor: '#71C5D5' }}>
        <div className="max-w-md mx-auto px-5 py-4 text-center" style={{ color: 'white' }}>
          <p className="text-2xl font-bold leading-tight" style={{ color: 'white' }}>哈囉！乘客！</p>
          <p className="leading-tight" style={{ color: 'white' }}>Dear Passenger,</p>
          <p className="mt-2 leading-tight" style={{ color: 'white' }}>請掃描公車站QR Code</p>
          <p className="leading-tight" style={{ color: 'white' }}>Please scan the bus station QR Code</p>
        </div>
      </header>

      {/* Scanner area */}
      <main className="flex-1 max-w-md w-full mx-auto px-5 py-3 overflow-y-auto flex flex-col min-h-0">
        <div className="relative rounded-xl overflow-hidden bg-black/60 flex-1 min-h-0">
          {/* Camera feed container the library will use */}
          <div 
            id={readerId} 
            className="w-full h-full bg-black/40"
            style={{
              position: 'relative',
              minHeight: '200px',
              overflow: 'hidden'
            }}
          />

          {/* Frame corners overlay */}
          <div 
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            style={{ zIndex: 2 }}
          >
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
          <div className="mt-3 rounded-xl bg-white border border-[#5AB4C5] text-[#5AB4C5] p-3 text-sm shadow text-center flex-shrink-0">
            正在處理 QR Code...
          </div>
        )}

        {/* Result / Error */}
        {decoded && !loading && (
          <div className="mt-3 rounded-xl bg-white p-3 text-sm break-words shadow flex-shrink-0">
            <div className="font-semibold mb-1">掃描結果</div>
            <div className="text-black">{decoded}</div>
          </div>
        )}
        {errMsg && (
          <div className="mt-3 rounded-xl bg-white border border-red-200 text-red-600 p-3 text-sm shadow whitespace-pre-line flex-shrink-0">
            {errMsg}
          </div>
        )}
      </main>

      {/* Bottom Button Bar - Fixed to bottom */}
      <footer className="bg-[#5AB4C5] flex-shrink-0 h-[22vh] flex items-center">
        <div className="max-w-md mx-auto px-5 w-full">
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



