# Flutter WebView 相機權限設定指南

## 問題描述

當將前端應用嵌入到 Flutter WebView 時，即使使用 HTTPS，也可能會遇到 "Unable to start camera. Check permissions/HTTPS." 的錯誤。這是因為 Flutter WebView 需要額外的權限配置。

## 解決方案

### 1. Android 設定

#### 在 `android/app/src/main/AndroidManifest.xml` 中添加權限：

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- 相機權限 -->
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />
    
    <!-- 網路權限（如果還沒有） -->
    <uses-permission android:name="android.permission.INTERNET" />
    
    <application
        android:label="your_app_name"
        android:name="${applicationName}"
        android:icon="@mipmap/ic_launcher">
        
        <!-- 其他設定 -->
    </application>
</manifest>
```

#### 在 Flutter 代碼中請求權限：

```dart
import 'package:permission_handler/permission_handler.dart';

// 在初始化 WebView 之前請求相機權限
Future<void> requestCameraPermission() async {
  final status = await Permission.camera.request();
  if (status.isDenied) {
    // 權限被拒絕，顯示提示
    print('相機權限被拒絕');
  }
}
```

#### 在 `pubspec.yaml` 中添加依賴：

```yaml
dependencies:
  permission_handler: ^11.0.0
  webview_flutter: ^4.0.0
```

#### WebView 設定（使用 `webview_flutter`）：

```dart
import 'package:webview_flutter/webview_flutter.dart';

WebViewController controller = WebViewController()
  ..setJavaScriptMode(JavaScriptMode.unrestricted)
  ..setBackgroundColor(Colors.white)
  ..setNavigationDelegate(
    NavigationDelegate(
      onPageFinished: (String url) {
        // 頁面載入完成後可以執行額外操作
      },
    ),
  )
  ..loadRequest(Uri.parse('https://your-domain.com/passenger/'));

WebViewWidget(controller: controller)
```

### 2. iOS 設定

#### 在 `ios/Runner/Info.plist` 中添加權限說明：

```xml
<key>NSCameraUsageDescription</key>
<string>此應用需要相機權限以掃描 QR Code</string>
<key>NSMicrophoneUsageDescription</key>
<string>此應用需要麥克風權限（雖然不使用，但某些 WebView 需要）</string>
```

#### 在 Flutter 代碼中請求權限（iOS 會自動顯示系統提示）：

```dart
import 'package:permission_handler/permission_handler.dart';

Future<void> requestCameraPermission() async {
  final status = await Permission.camera.request();
  if (status.isDenied) {
    print('相機權限被拒絕');
  }
}
```

### 3. WebView 初始化範例（完整）

```dart
import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:permission_handler/permission_handler.dart';

class QRScannerWebView extends StatefulWidget {
  final String url;
  
  const QRScannerWebView({Key? key, required this.url}) : super(key: key);

  @override
  State<QRScannerWebView> createState() => _QRScannerWebViewState();
}

class _QRScannerWebViewState extends State<QRScannerWebView> {
  late final WebViewController _controller;
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _requestPermissions();
    _initializeWebView();
  }

  Future<void> _requestPermissions() async {
    // 請求相機權限
    final cameraStatus = await Permission.camera.request();
    if (cameraStatus.isDenied) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('需要相機權限才能掃描 QR Code'),
          ),
        );
      }
    }
  }

  void _initializeWebView() {
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.white)
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageStarted: (String url) {
            setState(() {
              _isLoading = true;
            });
          },
          onPageFinished: (String url) {
            setState(() {
              _isLoading = false;
            });
          },
          onWebResourceError: (WebResourceError error) {
            print('WebView 錯誤: ${error.description}');
          },
        ),
      )
      ..loadRequest(Uri.parse(widget.url));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('QR Code 掃描'),
      ),
      body: Stack(
        children: [
          WebViewWidget(controller: _controller),
          if (_isLoading)
            const Center(
              child: CircularProgressIndicator(),
            ),
        ],
      ),
    );
  }
}
```

### 4. 使用範例

```dart
import 'package:flutter/material.dart';
import 'qr_scanner_webview.dart';

void main() {
  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({Key? key}) : super(key: key);

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'QR Scanner',
      home: QRScannerWebView(
        url: 'https://codefest.mslab.csie.ntu.edu.tw/passenger/',
      ),
    );
  }
}
```

## 常見問題排查

### 1. 權限已授予但仍無法使用相機

- **檢查 WebView 設定**：確認 `setJavaScriptMode(JavaScriptMode.unrestricted)` 已設定
- **檢查 URL**：確認使用 HTTPS（不是 HTTP）
- **檢查控制台**：查看 Flutter 和 WebView 的錯誤日誌

### 2. Android 上權限請求沒有顯示

- 確認 `AndroidManifest.xml` 中已添加 `<uses-permission>`
- 確認 `permission_handler` 版本是最新的
- 在 Android 6.0+ 上，某些權限需要在運行時請求

### 3. iOS 上權限請求沒有顯示

- 確認 `Info.plist` 中已添加 `NSCameraUsageDescription`
- 確認描述文字不為空
- 重新編譯應用（不要只熱重載）

### 4. WebView 無法載入 HTTPS 頁面

- 檢查網路連線
- 確認 SSL 憑證有效
- 在開發環境中，可能需要允許自簽名憑證（不建議在生產環境使用）

## 測試步驟

1. **編譯並安裝應用**到實體設備（模擬器可能無法測試相機）
2. **首次啟動時**，應該會看到相機權限請求
3. **授予權限後**，打開 WebView 頁面
4. **點擊「Scan the QRCode」按鈕**
5. **應該能看到相機畫面**，如果沒有，檢查錯誤訊息

## 前端改進

前端代碼已經改進，現在會：
- 自動檢測相機權限狀態
- 提供更詳細的錯誤訊息
- 在 HTML 中添加了 `Permissions-Policy` meta 標籤
- 在啟動相機前進行權限檢查

如果仍然遇到問題，請檢查：
1. Flutter 應用的權限設定
2. WebView 的 JavaScript 是否啟用
3. 網路連線和 HTTPS 設定
4. 設備的相機是否正常工作

