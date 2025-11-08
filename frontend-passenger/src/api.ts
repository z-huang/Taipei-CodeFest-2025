// API 基礎配置
// 開發環境：使用相對路徑，讓 Vite proxy 處理（避免 CORS 和混合內容問題）
// 生產環境：使用環境變數中的完整 URL
const API_BASE_URL = import.meta.env.DEV 
  ? '' // 開發環境強制使用相對路徑，通過 Vite proxy（避免 HTTPS 頁面載入 HTTP 資源的問題）
  : (import.meta.env.VITE_API_BASE_URL || ''); // 生產環境使用完整 URL
console.log('API_BASE_URL:', API_BASE_URL || '(using relative path via Vite proxy)');
console.log('Environment:', import.meta.env.DEV ? 'development' : 'production');
console.log('VITE_API_BASE_URL env:', import.meta.env.VITE_API_BASE_URL || '(not set)');

// API 響應類型定義
export interface RouteInfo {
  route_id: string;
  gb: number;
  route_name: string;
  stop_list: string[];
}

export interface RouteInfoByPlate extends RouteInfo {
  plate_id: string;
}

export interface RouteETA {
  route_id: string;
  gb: number;
  eta: number[]; // -1: 未發生, -3: 交管不停靠, 其他整數: 幾分鐘
}

/**
 * 取得指定公車的名稱與站點列表
 */
export async function getRouteInfo(routeId: string, gb: number): Promise<RouteInfo> {
  // 確保使用相對路徑，通過 Vite proxy
  // 添加尾隨斜杠避免服務器 307 重定向
  // 如果 API_BASE_URL 為空，使用相對路徑 /api/...
  const url = API_BASE_URL 
    ? `${API_BASE_URL}/api/route_info/?route_id=${encodeURIComponent(routeId)}&gb=${gb}`
    : `/api/route_info/?route_id=${encodeURIComponent(routeId)}&gb=${gb}`;
  console.log('Fetching route info:', url);
  console.log('Full URL (window.location):', window.location.href);
  console.log('API_BASE_URL value:', API_BASE_URL);
  
  try {
    // 確保使用相對路徑時，請求會通過 Vite 代理
    // 使用 'same-origin' 模式，因為通過 proxy 後請求是同源的
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'same-origin', // 通過 proxy 後是同源請求
      headers: {
        'Accept': 'application/json',
      },
    });
    console.log('Response status:', response.status, response.statusText);
    console.log('Response headers:', Object.fromEntries(response.headers.entries()));
    
    const text = await response.text();
    console.log('Response text (first 200 chars):', text.substring(0, 200));
    
    if (!response.ok) {
      // Try to get error message from response
      let errorMessage = `API 錯誤: ${response.status}`;
      try {
        if (text) {
          const errorData = JSON.parse(text);
          if (errorData.message) {
            errorMessage = errorData.message;
          }
        }
      } catch (e) {
        // If response is not JSON, use default message
        console.error('Failed to parse error response:', e, 'Text:', text);
      }
      
      if (response.status === 404) {
        throw new Error(errorMessage || '找不到該公車路線');
      }
      throw new Error(errorMessage);
    }
    
    try {
      const data = JSON.parse(text);
      console.log('Parsed JSON successfully:', data);
      return data;
    } catch (e) {
      console.error('Failed to parse JSON response. Error:', e);
      console.error('Response text:', text);
      console.error('Text length:', text.length);
      console.error('First 500 chars:', text.substring(0, 500));
      throw new Error(`API 返回的資料格式錯誤: ${e instanceof Error ? e.message : String(e)}`);
    }
  } catch (error: any) {
    console.error('getRouteInfo error:', error);
    if (error.message) {
      throw error;
    }
    throw new Error(`網路錯誤: ${error.message || '無法連接到伺服器'}`);
  }
}

/**
 * 用車牌號碼取得指定公車的名稱與站點列表
 */
export async function getRouteInfoByPlate(plate: string): Promise<RouteInfoByPlate> {
  // Mock backend converts plate to uppercase, so we do the same
  const cleanedPlate = plate.trim().toUpperCase().replace(/[-\s]/g, '');
  const url = `${API_BASE_URL}/api/route_info/plate?plate=${encodeURIComponent(cleanedPlate)}`;
  console.log('Fetching route info by plate:', url);
  
  try {
    const response = await fetch(url);
    console.log('Response status:', response.status, response.statusText);
    
    const text = await response.text();
    console.log('Response text (first 200 chars):', text.substring(0, 200));
    
    if (!response.ok) {
      // Try to get error message from response
      let errorMessage = `API 錯誤: ${response.status}`;
      try {
        if (text) {
          const errorData = JSON.parse(text);
          if (errorData.message) {
            errorMessage = errorData.message;
          }
        }
      } catch (e) {
        // If response is not JSON, use default message
        console.error('Failed to parse error response:', e, 'Text:', text);
      }
      
      if (response.status === 404) {
        throw new Error(errorMessage || '找不到該車牌的公車');
      }
      throw new Error(errorMessage);
    }
    
    try {
      const data = JSON.parse(text);
      console.log('Parsed JSON successfully:', data);
      return data;
    } catch (e) {
      console.error('Failed to parse JSON response. Error:', e);
      console.error('Response text:', text);
      throw new Error(`API 返回的資料格式錯誤: ${e instanceof Error ? e.message : String(e)}`);
    }
  } catch (error: any) {
    console.error('getRouteInfoByPlate error:', error);
    if (error.message) {
      throw error;
    }
    throw new Error(`網路錯誤: ${error.message || '無法連接到伺服器'}`);
  }
}

/**
 * 發送上車請求
 */
export async function boardBus(routeId: string, gb: number, stopId: number): Promise<void> {
  const url = `${API_BASE_URL}/api/passenger/board?route_id=${encodeURIComponent(routeId)}&gb=${gb}&stop_id=${stopId}`;
  const response = await fetch(url, {
    method: 'POST',
  });
  
  if (!response.ok) {
    // Try to get error message from response
    let errorMessage = `API 錯誤: ${response.status}`;
    try {
      const errorData = await response.json();
      if (errorData.message) {
        errorMessage = errorData.message;
      }
    } catch {
      // If response is not JSON, use default message
    }
    
    if (response.status === 400) {
      throw new Error(errorMessage || '參數格式錯誤');
    }
    if (response.status === 404) {
      throw new Error(errorMessage || '找不到該公車或站牌');
    }
    throw new Error(errorMessage);
  }
}

/**
 * 取得路線的 ETA（預估到達時間）
 */
export async function getRouteETA(routeId: string, gb: number): Promise<RouteETA> {
  const url = `${API_BASE_URL}/api/route_info/eta?route_id=${encodeURIComponent(routeId)}&gb=${gb}`;
  console.log('Fetching route ETA:', url);
  
  try {
    const response = await fetch(url);
    console.log('Response status:', response.status, response.statusText);
    
    const text = await response.text();
    console.log('Response text (first 200 chars):', text.substring(0, 200));
    
    if (!response.ok) {
      // Try to get error message from response
      let errorMessage = `API 錯誤: ${response.status}`;
      try {
        if (text) {
          const errorData = JSON.parse(text);
          if (errorData.message) {
            errorMessage = errorData.message;
          }
        }
      } catch (e) {
        // If response is not JSON, use default message
        console.error('Failed to parse error response:', e, 'Text:', text);
      }
      
      if (response.status === 404) {
        throw new Error(errorMessage || '找不到該路線的 ETA');
      }
      throw new Error(errorMessage);
    }
    
    try {
      const data = JSON.parse(text);
      console.log('Parsed ETA JSON successfully:', data);
      return data;
    } catch (e) {
      console.error('Failed to parse JSON response. Error:', e);
      console.error('Response text:', text);
      throw new Error(`API 返回的資料格式錯誤: ${e instanceof Error ? e.message : String(e)}`);
    }
  } catch (error: any) {
    console.error('getRouteETA error:', error);
    if (error.message) {
      throw error;
    }
    throw new Error(`網路錯誤: ${error.message || '無法連接到伺服器'}`);
  }
}

/**
 * 發送下車請求
 */
export async function alightBus(plate: string, stopId: number): Promise<void> {
  // Mock backend converts plate to uppercase, so we do the same
  const cleanedPlate = plate.trim().toUpperCase().replace(/[-\s]/g, '');
  const url = `${API_BASE_URL}/api/passenger/alight?plate=${encodeURIComponent(cleanedPlate)}&stop_id=${stopId}`;
  const response = await fetch(url, {
    method: 'POST',
  });
  
  if (!response.ok) {
    // Try to get error message from response
    let errorMessage = `API 錯誤: ${response.status}`;
    try {
      const errorData = await response.json();
      if (errorData.message) {
        errorMessage = errorData.message;
      }
    } catch {
      // If response is not JSON, use default message
    }
    
    if (response.status === 400) {
      throw new Error(errorMessage || '參數格式錯誤');
    }
    if (response.status === 404) {
      throw new Error(errorMessage || '找不到該公車或站牌');
    }
    throw new Error(errorMessage);
  }
}

