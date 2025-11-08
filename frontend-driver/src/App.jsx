import React, { useEffect, useMemo, useRef, useState } from 'react'
import routeNameToCode from './data/routeNameToCode.json'
import routeIdToDirectionName from './data/routeIdToDirectionName.json'

// In dev, use Vite proxy with relative /api to avoid CORS; in prod, use absolute base URL from env
const API_BASE = import.meta.env.DEV ? '' : import.meta.env.VITE_API_BASE_URL

function HeaderBar({ isActive, titleText, rightButtonText, onRightButtonClick }) {
  return (
    <div className="safe-top bg-primary text-white">
      <div className="mx-auto w-full max-w-screen-sm px-4 py-3 flex items-center justify-between">
        <div className="text-base font-medium whitespace-pre-line">{titleText}</div>
        {isActive ? (
          <button
            onClick={onRightButtonClick}
            className="ml-3 rounded-md bg-white/0 px-3 py-1 text-white border border-white/70"
          >
            {rightButtonText}
          </button>
        ) : (
          <div className="w-[72px]" />
        )}
      </div>
    </div>
  )
}

export default function App() {
  const [plate, setPlate] = useState('')
  const [routeName, setRouteName] = useState('')
  const [direction, setDirection] = useState('')
  const [routeQuery, setRouteQuery] = useState('')

  const [isRunningView, setIsRunningView] = useState(false) // header + status mode after confirm
  const [onboarded, setOnboarded] = useState(false)
  const [onboardingMessage, setOnboardingMessage] = useState('')

  const [displayStatus, setDisplayStatus] = useState({
    next_stop_name: '',
    board_count: 0,
    alight_count: 0
  })
  const lastStopNameRef = useRef('')

  const onboardRetryRef = useRef(null)
  const statusPollRef = useRef(null)
  const pendingOnboardRef = useRef(false)
  const plateRef = useRef('')
  const lastRestartAtRef = useRef(0)

  // simple persistence keys
  const STORAGE_ACTIVE = 'driver:activePlate'
  const sessionKeyFor = (p) => `driver:${p}`

  function saveSessionForPlate(p, info) {
    try {
      localStorage.setItem(STORAGE_ACTIVE, p)
      localStorage.setItem(sessionKeyFor(p), JSON.stringify(info || {}))
    } catch {
      // ignore storage errors
    }
  }

  function loadSessionForPlate(p) {
    try {
      const raw = localStorage.getItem(sessionKeyFor(p))
      if (!raw) return null
      return JSON.parse(raw)
    } catch {
      return null
    }
  }

  function clearSessionForPlate(p) {
    try {
      localStorage.removeItem(STORAGE_ACTIVE)
      localStorage.removeItem(sessionKeyFor(p))
    } catch {
      // ignore
    }
  }

  // very small hash-based router: #/status/<plate> or #/
  function getPlateFromHash() {
    const hash = window.location.hash || ''
    const m = hash.match(/^#\/status\/([^/?#]+)/)
    return m ? decodeURIComponent(m[1]) : ''
  }
  function navigateToStatus(p) {
    window.location.hash = `#/status/${encodeURIComponent(p)}`
  }
  function navigateHome() {
    window.location.hash = '#/'
  }

  const routeNames = useMemo(() => {
    return Object.keys(routeNameToCode).sort((a, b) => {
      // custom sort: numeric first when both numeric, then others by locale
      const na = Number(a)
      const nb = Number(b)
      const aNum = !Number.isNaN(na)
      const bNum = !Number.isNaN(nb)
      if (aNum && bNum) return na - nb
      if (aNum) return -1
      if (bNum) return 1
      return a.localeCompare(b, 'zh-Hant')
    })
  }, [])

  const canSubmit = plate.trim() && routeName && direction !== ''
  const currentRouteId = useMemo(() => (routeName ? routeNameToCode[routeName] : ''), [routeName])
  const currentDirections = useMemo(() => {
    if (!currentRouteId) return []
    const map = routeIdToDirectionName[currentRouteId] || {}
    return Object.entries(map).map(([gb, name]) => ({ gb, name }))
  }, [currentRouteId])
  const filteredRouteNames = useMemo(() => {
    const normalize = (s) => s.replace(/\s+/g, '').toLowerCase()
    const q = normalize(routeQuery)
    if (!q) return routeNames
    return routeNames.filter((name) => normalize(name).includes(q))
  }, [routeNames, routeQuery])

  useEffect(() => {
    return () => {
      clearIntervals()
    }
  }, [])

  // keep latest trimmed plate in a ref for polling to avoid stale closures
  useEffect(() => {
    plateRef.current = plate.trim()
  }, [plate])

  // Sync UI from location on load and when hash changes
  useEffect(() => {
    function syncFromLocation() {
      const p = getPlateFromHash()
      if (p) {
        // Enter running view with given plate
        const upper = p.toUpperCase()
        setPlate(upper)
        // make sure immediate fetch sees latest plate without waiting another render
        plateRef.current = upper
        const saved = loadSessionForPlate(p)
        if (saved) {
          if (saved.routeName) setRouteName(saved.routeName)
          if (saved.direction) setDirection(saved.direction)
        }
        setIsRunningView(true)
        // Start polling unless we're in the middle of onboarding flow
        if (!pendingOnboardRef.current) {
          restartStatusPolling()
        }
      } else {
        // Back to home/form
        clearIntervals()
        setIsRunningView(false)
      }
    }
    syncFromLocation()
    window.addEventListener('hashchange', syncFromLocation)
    return () => {
      window.removeEventListener('hashchange', syncFromLocation)
    }
  }, [])

  // On reconnect or when app becomes visible/focused, fetch immediately and restart 20s cadence
  useEffect(() => {
    function triggerRestart() {
      const p = getPlateFromHash()
      if (p && !pendingOnboardRef.current) {
        restartStatusPolling()
      }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerRestart()
    }
    window.addEventListener('online', triggerRestart)
    window.addEventListener('focus', triggerRestart)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('online', triggerRestart)
      window.removeEventListener('focus', triggerRestart)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  function clearIntervals() {
    if (onboardRetryRef.current) {
      clearInterval(onboardRetryRef.current)
      onboardRetryRef.current = null
    }
    if (statusPollRef.current) {
      clearInterval(statusPollRef.current)
      statusPollRef.current = null
    }
  }

  async function postOnboard() {
    const routeId = routeNameToCode[routeName]
    const url = `${API_BASE}/api/driver/onboard?route_id=${encodeURIComponent(
      routeId
    )}&plate=${encodeURIComponent(plate.trim())}&gb=${encodeURIComponent(direction)}`
    try {
      const res = await fetch(url, { method: 'POST' })
      if (res.status === 200) {
        setOnboardingMessage('')
        setOnboarded(true)
        pendingOnboardRef.current = false
        // Start status polling ONLY after successful onboard
        restartStatusPolling()
        if (onboardRetryRef.current) {
          clearInterval(onboardRetryRef.current)
          onboardRetryRef.current = null
        }
      } else if (res.status === 404) {
        // show message and ensure retry is running
        setOnboardingMessage('登錄中...請發車')
        if (!onboardRetryRef.current) {
          onboardRetryRef.current = setInterval(() => {
            postOnboard().catch(() => void 0)
          }, 20000)
        }
      } else {
        // Non-404 failure: show error message and DO NOT retry
        let detail = ''
        try {
          const text = await res.text()
          if (text) detail = ` - ${text.slice(0, 200)}`
        } catch {
          // ignore
        }
        setOnboardingMessage(`登錄失敗：${res.status} ${res.statusText}${detail}`)
        if (onboardRetryRef.current) {
          clearInterval(onboardRetryRef.current)
          onboardRetryRef.current = null
        }
      }
    } catch (e) {
      // Network or unexpected error: show error and DO NOT retry
      setOnboardingMessage(`登錄失敗：${e?.message || '無法連線'}`)
      if (onboardRetryRef.current) {
        clearInterval(onboardRetryRef.current)
        onboardRetryRef.current = null
      }
    }
  }

  async function fetchStatus() {
    const currentPlate = plateRef.current
    if (!currentPlate) return
    const url = `${API_BASE}/api/driver/status?plate=${encodeURIComponent(currentPlate)}`
    try {
      const res = await fetch(url)
      if (!res.ok) return
      const data = await res.json()
      const nextName = data?.next_stop_name ?? ''
      const boardCount = Number.isFinite(data?.board_count) ? data.board_count : 0
      const alightCount = Number.isFinite(data?.alight_count) ? data.alight_count : 0
      // Always update latest data on screen
      setDisplayStatus({
        next_stop_name: nextName,
        board_count: boardCount,
        alight_count: alightCount
      })
      if (
        nextName &&
        nextName !== lastStopNameRef.current &&
        (boardCount > 0 || alightCount > 0)
      ) {
        // flutter notify when stop changes (including first time)
        try {
          const payload = {
            name: 'notify',
            data: { title: '公車', content: '下一站停靠' }
          }
          // eslint-disable-next-line no-undef
          if (window.flutterObject && typeof window.flutterObject.postMessage === 'function') {
            // eslint-disable-next-line no-undef
            window.flutterObject.postMessage(JSON.stringify(payload))
          }
        } catch {
          // ignore bridge errors
        }
        lastStopNameRef.current = nextName
      }
    } catch {
      // ignore errors, next tick will retry
    }
  }

  function startStatusPolling() {
    if (statusPollRef.current) return
    // immediately fetch once
    fetchStatus().catch(() => void 0)
    statusPollRef.current = setInterval(() => {
      fetchStatus().catch(() => void 0)
    }, 20000)
  }

  function restartStatusPolling() {
    // throttle rapid restarts (StrictMode double effects, focus+hashchange on refresh)
    const now = Date.now()
    if (now - lastRestartAtRef.current < 800) return
    lastRestartAtRef.current = now
    if (statusPollRef.current) {
      clearInterval(statusPollRef.current)
      statusPollRef.current = null
    }
    // immediately fetch once, then restart 20s cadence
    fetchStatus().catch(() => void 0)
    statusPollRef.current = setInterval(() => {
      fetchStatus().catch(() => void 0)
    }, 20000)
  }

  function handleConfirm(e) {
    e.preventDefault()
    if (!canSubmit) return
    setIsRunningView(true) // header switches immediately after confirm
    setOnboarded(false)
    setOnboardingMessage('')
    lastStopNameRef.current = ''
    pendingOnboardRef.current = true
    // persist session and move to status route
    const p = plate.trim()
    saveSessionForPlate(p, { routeName, direction })
    navigateToStatus(p)
    // attempt onboard now; status polling will begin only after success
    postOnboard().catch(() => void 0)
  }

  async function handleOffboard() {
    const url = `${API_BASE}/api/driver/offboard?plate=${encodeURIComponent(plate.trim())}`
    try {
      await fetch(url, { method: 'POST' })
    } catch {
      // ignore
    }
    clearIntervals()
    pendingOnboardRef.current = false
    // clear persisted session and route
    clearSessionForPlate(plate.trim())
    navigateHome()
    // reset to form
    setIsRunningView(false)
    setOnboarded(false)
    setOnboardingMessage('')
    setDisplayStatus({ next_stop_name: '', board_count: 0, alight_count: 0 })
    lastStopNameRef.current = ''
    setRouteName('')
    setRouteQuery('')
    setDirection('')
  }

  const isAlert =
    isRunningView &&
    (displayStatus.board_count > 0 || displayStatus.alight_count > 0)

  const headerTitle = isRunningView
    ? `${routeName || ''}  ${plate || ''}`.trim()
    : '司機您好！\n\n請輸入您的資訊再出發'

  return (
    <div className="flex h-full w-full flex-col">
      <HeaderBar
        isActive={isRunningView}
        titleText={headerTitle}
        rightButtonText="下班"
        onRightButtonClick={handleOffboard}
      />

      {!isRunningView ? (
        <main className="mx-auto w-full max-w-screen-sm flex-1 px-4 py-6">
          <form onSubmit={handleConfirm} className="space-y-6">
            <div>
              <label className="block text-sm mb-2">1. 您的車牌號（不用輸入 - ）</label>
              <input
                value={plate}
                inputMode="latin"
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder="例如 ABC1234"
                className="w-full rounded-md border border-gray-300 px-3 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-sm mb-2">2. 路線名稱</label>
              <input
                value={routeQuery}
                onChange={(e) => setRouteQuery(e.target.value)}
                placeholder="搜尋路線（例如 307、紅3、幹線）"
                className="w-full rounded-md border border-gray-300 px-3 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
              />
              <select
                value={routeName}
                onChange={(e) => {
                  setRouteName(e.target.value)
                  setDirection('') // reset direction when route changes
                  if (e.target.value) setRouteQuery(e.target.value)
                }}
                className="mt-2 w-full rounded-md border border-gray-300 px-3 py-3 bg-white focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="" disabled>
                  請選擇路線
                </option>
                {filteredRouteNames.length === 0 ? (
                  <option value="" disabled>
                    無符合選項
                  </option>
                ) : (
                  filteredRouteNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block text-sm mb-2">3. 行進方向</label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value)}
                disabled={!routeName || currentDirections.length === 0}
                className="w-full rounded-md border border-gray-300 px-3 py-3 bg-white disabled:bg-gray-100 disabled:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="" disabled>
                  {routeName ? (currentDirections.length ? '請選擇方向' : '此路線無方向資料') : '請先選擇路線名稱'}
                </option>
                {currentDirections.map((d) => (
                  <option key={d.gb} value={d.gb}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={!canSubmit}
                className="w-full rounded-md bg-primary px-4 py-3 text-white disabled:opacity-50"
              >
                確認
              </button>
            </div>
          </form>
        </main>
      ) : (
        <main
          className={`mx-auto w-full max-w-screen-sm flex-1 px-4 py-8 safe-bottom transition-opacity flex flex-col justify-between ${
            isAlert ? 'bg-primary text-white' : 'bg-white text-black'
          }`}
        >
          {onboardingMessage ? (
            <div className="mb-6 rounded-md bg-yellow-50 px-4 py-3 text-yellow-900 border border-yellow-200">
              {onboardingMessage}
            </div>
          ) : null}

          <div className="flex-1 min-h-0 flex items-center justify-center text-center overflow-hidden">
            <div className="text-7xl md:text-7xl font-medium tracking-wide leading-tight break-words">
              {displayStatus.next_stop_name || '—'}
            </div>
          </div>
          <div className="mt-4 text-base text-center">
            <div>預計上車人數：{displayStatus.board_count}</div>
            <div className="mt-1">預計下車人數：{displayStatus.alight_count}</div>
          </div>
        </main>
      )}
    </div>
  )
}


