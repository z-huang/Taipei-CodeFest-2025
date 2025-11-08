import { useState, useEffect } from "react";
import QRScannerPage from "./QRcode";
import BoardPage from "./BoardPage";
import AlightPage from "./AlightPage";
import { getRouteInfo, getRouteInfoByPlate } from "./api";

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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");

  // 日誌：狀態變化
  useEffect(() => {
    console.log('[App] State changed:', {
      currentPage,
      hasBoardData: !!boardData,
      hasAlightData: !!alightData,
      loading,
      error,
    });
  }, [currentPage, boardData, alightData, loading, error]);

  // 初始化 Flutter 通信
  useEffect(() => {
    console.log('[App] Initializing Flutter communication...');
    console.log('[App] window.flutterObject:', (window as any).flutterObject);
    console.log('[App] window.flutter_inappwebview:', (window as any).flutter_inappwebview);
    
    // 獲取 Flutter 對象
    const flutterObject = (window as any).flutterObject || (window as any).flutter_inappwebview;
    
    if (!flutterObject) {
      console.log('[Flutter] flutterObject not available, using web QR scanner');
      console.log('[Flutter] Available window properties:', Object.keys(window).filter(k => k.toLowerCase().includes('flutter')));
      // 如果不在 Flutter 環境中，保持原來的行為（顯示網頁版掃描器）
      return;
    }

    console.log('[Flutter] Found flutterObject:', flutterObject);
    console.log('[Flutter] flutterObject type:', typeof flutterObject);
    console.log('[Flutter] flutterObject.postMessage:', typeof flutterObject.postMessage);
    console.log('[Flutter] flutterObject.addEventListener:', typeof flutterObject.addEventListener);
    console.log('[Flutter] flutterObject.onmessage:', typeof flutterObject.onmessage);

    // 設置消息監聽器
    const handleFlutterMessage = async (event: any) => {
      try {
        console.log('[Flutter] Raw message event:', event);
        console.log('[Flutter] Event type:', typeof event);
        console.log('[Flutter] Event.data:', event.data);
        console.log('[Flutter] Event.data type:', typeof event.data);
        
        // 處理不同格式的消息
        let message;
        if (typeof event === 'string') {
          // 直接是字符串
          message = JSON.parse(event);
        } else if (event.data) {
          // 有 data 屬性
          message = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        } else {
          // 整個 event 就是消息對象
          message = event;
        }
        
        console.log('[Flutter] Parsed message:', message);
        console.log('[Flutter] Message name:', message.name);
        console.log('[Flutter] Message data:', message.data);

        // 處理掃描成功的消息 - 支持多種消息格式
        // 注意：Flutter 發送的消息格式是 {"name": "bus_qr_code_scan", "data": "stop/0100000....."}
        const isQRCodeMessage = 
          message.name === 'bus_qr_code_scan' ||  // Flutter 發送的消息名稱
          message.name === 'qr_code_scanned' || 
          message.name === 'bus_qr_code_scan_result' ||
          message.name === 'qr_scan_result' ||
          message.type === 'qr_code_scanned' ||
          message.type === 'bus_qr_code_scan_result' ||
          message.type === 'bus_qr_code_scan';
        
        console.log('[Flutter] Is QR code message?', isQRCodeMessage);
        
        if (isQRCodeMessage) {
          // 嘗試從不同位置獲取 QR 文本
          // 優先順序：message.data (字符串) > message.data.qrText > message.data.text > 其他
          let qrText;
          
          // 如果 message.data 是字符串，直接使用
          if (typeof message.data === 'string' && message.data.trim().length > 0) {
            qrText = message.data;
          } else if (message.data) {
            // 如果 message.data 是對象，嘗試提取
            qrText = 
              message.data.qrText || 
              message.data.text || 
              message.data.qr_code ||
              (typeof message.data === 'string' ? message.data : null);
          } else {
            // 嘗試從 message 根級別獲取
            qrText = 
              message.qrText ||
              message.text ||
              message.qr_code ||
              (typeof message.data === 'string' ? message.data : null);
          }
          
          console.log('[Flutter] Extracted QR text:', qrText);
          console.log('[Flutter] QR text type:', typeof qrText);
          
          // 只有在確認有 QR 文本時才處理，否則靜默忽略（可能是初始化消息）
          if (qrText && typeof qrText === 'string' && qrText.trim().length > 0) {
            // 確保是字符串格式
            const finalQrText = qrText.trim();
            
            console.log('[Flutter] Final QR text:', finalQrText);
            console.log('[Flutter] Processing QR code...');
            await processQRCodeFromFlutter(finalQrText);
          } else {
            console.log('[Flutter] QR code message but no valid QR text found, ignoring:', message);
          }
        } else {
          console.log('[Flutter] Message not a QR code scan result, ignoring:', message);
          console.log('[Flutter] Message name:', message.name);
          console.log('[Flutter] Message type:', message.type);
        }
      } catch (error) {
        console.error('[Flutter] Error processing message:', error);
        console.error('[Flutter] Error stack:', (error as Error).stack);
        setError('處理掃描結果時發生錯誤：' + ((error as Error).message || String(error)));
      }
    };

    // 使用 addEventListener 或 onmessage
    // 注意：Flutter WebView 可能使用不同的方式
    if (flutterObject.addEventListener) {
      console.log('[Flutter] Using addEventListener');
      flutterObject.addEventListener('message', handleFlutterMessage);
    } else {
      console.log('[Flutter] Using onmessage');
      flutterObject.onmessage = handleFlutterMessage;
    }
    
    // 也嘗試監聽 window 的 message 事件（某些 WebView 實現會使用這個）
    const handleWindowMessage = (event: MessageEvent) => {
      // 只處理來自 Flutter 的消息
      if (event.origin === window.location.origin || event.source === window) {
        console.log('[Flutter] Window message event:', event);
        handleFlutterMessage(event);
      }
    };
    window.addEventListener('message', handleWindowMessage);
    
    // 發送初始消息，請求 Flutter 打開掃描器
    try {
      flutterObject.postMessage(JSON.stringify({
        name: "bus_qr_code_scan",
        data: null
      }));
      console.log('[Flutter] Sent bus_qr_code_scan message');
    } catch (error) {
      console.error('[Flutter] Failed to send message:', error);
    }

    // 清理函數
    return () => {
      if (flutterObject.removeEventListener) {
        flutterObject.removeEventListener('message', handleFlutterMessage);
      } else if (flutterObject.onmessage === handleFlutterMessage) {
        flutterObject.onmessage = null;
      }
      window.removeEventListener('message', handleWindowMessage);
    };
  }, []);

  // 處理從 Flutter 收到的 QR Code
  async function processQRCodeFromFlutter(qrText: string) {
    console.log('[App] processQRCodeFromFlutter called with:', qrText);
    setLoading(true);
    setError("");
    console.log('[App] Set loading to true');
    
    try {
      const cleanedText = qrText.trim();
      console.log('[App] Cleaned QR text:', cleanedText);
      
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
        console.log('[App] Setting board data and navigating to board page');
        setBoardData({
          routeId,
          gb,
          stopId,
          routeName: routeInfo.route_name,
          stopList: routeInfo.stop_list,
          stopName,
        });
        setCurrentPage("board");
        console.log('[App] Navigation to board page completed');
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
        console.log('[App] Setting alight data and navigating to alight page');
        setAlightData({
          plate,
          routeId: routeInfo.route_id,
          gb: routeInfo.gb,
          routeName: routeInfo.route_name,
          stopList: routeInfo.stop_list,
        });
        setCurrentPage("alight");
        console.log('[App] Navigation to alight page completed');
      } else {
        throw new Error('QR Code 格式不正確：應為 stop/{route_id}/{gb}/{stop_id} 或 bus/{plate}');
      }
    } catch (error: any) {
      console.error('[App] QR Code processing error:', error);
      console.error('[App] Error stack:', error?.stack);
      console.error('[App] Error message:', error?.message);
      setError(error?.message || '處理 QR Code 時發生錯誤');
    } finally {
      console.log('[App] Set loading to false');
      setLoading(false);
    }
  }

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
    console.log('[App] handleBackToScan called');
    
    // 先重置狀態
    setCurrentPage("scan");
    setBoardData(null);
    setAlightData(null);
    setError("");
    setLoading(false);
    console.log('[App] Reset to scan page');
    
    // 如果回到掃描頁面，再次發送消息給 Flutter
    const flutterObject = (window as any).flutterObject || (window as any).flutter_inappwebview;
    console.log('[App] Checking flutterObject for rescan:', {
      hasFlutterObject: !!flutterObject,
      hasPostMessage: flutterObject && typeof flutterObject.postMessage === 'function'
    });
    
    if (flutterObject && typeof flutterObject.postMessage === 'function') {
      try {
        const message = JSON.stringify({
          name: "bus_qr_code_scan",
          data: null
        });
        console.log('[Flutter] Sending message (back to scan):', message);
        flutterObject.postMessage(message);
        console.log('[Flutter] Sent bus_qr_code_scan message (back to scan)');
      } catch (error) {
        console.error('[Flutter] Failed to send message:', error);
        console.error('[Flutter] Error details:', error);
      }
    } else {
      console.log('[Flutter] Cannot send message: flutterObject not available or postMessage not a function');
      console.log('[Flutter] flutterObject:', flutterObject);
      if (flutterObject) {
        console.log('[Flutter] flutterObject.postMessage type:', typeof flutterObject.postMessage);
      }
    }
  };

  // 日誌：渲染邏輯
  console.log('[App] Render check:', {
    loading,
    error,
    currentPage,
    hasBoardData: !!boardData,
    hasAlightData: !!alightData,
    flutterObject: !!(window as any).flutterObject || !!(window as any).flutter_inappwebview,
  });

  // 顯示載入或錯誤訊息
  if (loading || error) {
    console.log('[App] Rendering loading/error screen');
    return (
      <div className="min-h-screen bg-[#E3E7E9] flex items-center justify-center">
        <div className="max-w-md mx-auto px-5 text-center">
          {loading && (
            <div className="text-[#5AB4C5] text-lg">正在處理 QR Code...</div>
          )}
          {error && (
            <div className="mt-4 rounded-xl bg-white border border-red-200 text-red-600 p-3 text-sm shadow">
              {error}
              <button
                onClick={handleBackToScan}
                className="mt-3 w-full rounded-full bg-[#5AB4C5] text-white px-6 py-3 font-medium"
              >
                重新掃描
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (currentPage === "board" && boardData) {
    console.log('[App] Rendering BoardPage');
    return <BoardPage {...boardData} onBack={handleBackToScan} />;
  }

  if (currentPage === "alight" && alightData) {
    console.log('[App] Rendering AlightPage');
    return <AlightPage {...alightData} onBack={handleBackToScan} />;
  }

  // 如果在 Flutter 環境中，不顯示網頁版掃描器
  // 但如果正在載入或處理錯誤，已經在上面顯示了，這裡只顯示等待訊息
  const flutterObject = (window as any).flutterObject || (window as any).flutter_inappwebview;
  if (flutterObject && !loading && !error) {
    console.log('[App] Rendering Flutter waiting screen');
    return (
      <div className="min-h-screen bg-[#E3E7E9] flex items-center justify-center">
        <div className="max-w-md mx-auto px-5 text-center">
          <div className="text-[#5AB4C5] text-lg">等待 QR Code 掃描...</div>
          <div className="mt-4 text-sm text-gray-600">
            如果相機沒有自動打開，請檢查權限設定
          </div>
        </div>
      </div>
    );
  }

  // 如果不在 Flutter 環境中，顯示網頁版掃描器
  console.log('[App] Rendering QRScannerPage (web version)');
  return <QRScannerPage onNavigate={handleNavigate} />;
}
