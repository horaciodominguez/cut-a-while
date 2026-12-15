import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { isSeasonalWindow, seasonalFooterLine } from '../core/utils/seasonal.ts'
import { formatSecondsToTime, isLongBreakPhase } from '../core/utils/time.ts'
import type { WebviewToHostMessage } from '../shared/messages.ts'
import { TimerArc } from './components/TimerArc.tsx'
import { SessionDots } from './components/SessionDots.tsx'
import { IconPlay, IconPause, IconStop, IconReset, IconSkip, IconSettings, IconStats, IconTodo } from './components/Icons.tsx'
import { playCycleSound, unlockAudio } from './hooks/useSound.ts'
import { SettingsPanel } from './components/SettingsPanel.tsx'
import { StatsPanel } from './components/StatsPanel.tsx'
import { TodoPanel } from './components/TodoPanel.tsx'
import { applyAccent, accentColor } from './theme.ts'
import { getVsCodeState, postMessage, setVsCodeState } from './vscodeApi.ts'

type TimerStatus = 'idle' | 'running' | 'paused' | 'break'

interface TimerState {
  status: TimerStatus
  timeLeft: number
  totalTime: number
  cycleType: 'work' | 'break'
  completedSessions: number
  currentTask: string
}

interface TodoItem {
  id: string
  text: string
  done: boolean
  createdAt: number
  completedAt?: number
}

const STATUS_LABELS: Record<TimerStatus, string> = {
  idle: 'Ready',
  running: 'Focus',
  paused: 'Paused',
  break: 'Break',
}

const TIMER_STATUSES: TimerStatus[] = ['idle', 'running', 'paused', 'break']

function readCachedState(): TimerState | null {
  const raw = getVsCodeState()
  if (!raw || typeof raw !== 'object') return null
  const saved = raw as Partial<TimerState>
  if (typeof saved.timeLeft !== 'number' || typeof saved.status !== 'string') return null
  if (!TIMER_STATUSES.includes(saved.status as TimerStatus)) return null
  return {
    status: saved.status as TimerStatus,
    timeLeft: saved.timeLeft,
    totalTime: typeof saved.totalTime === 'number' ? saved.totalTime : saved.timeLeft,
    cycleType: saved.cycleType === 'break' ? 'break' : 'work',
    completedSessions: typeof saved.completedSessions === 'number' ? saved.completedSessions : 0,
    currentTask: typeof saved.currentTask === 'string' ? saved.currentTask : '',
  }
}

function phaseLabel(state: TimerState, interval: number): string {
  if (state.status === 'paused') return 'Paused'
  const onBreak = state.cycleType === 'break' && state.status === 'break'
  if (onBreak) {
    return isLongBreakPhase(state.completedSessions, interval, 'break') ? 'Long break' : 'Break'
  }
  return STATUS_LABELS[state.status]
}

function App() {
  const cached = readCachedState()
  const [state, setState] = useState<TimerState>(cached ?? {
    status: 'idle',
    timeLeft: 25 * 60,
    totalTime: 25 * 60,
    cycleType: 'work',
    completedSessions: 0,
    currentTask: '',
  })
  const [hasState, setHasState] = useState(cached !== null)
  const [todayCount, setTodayCount] = useState(0)
  const [task, setTask] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [statsOpen, setStatsOpen] = useState(false)
  const [todoOpen, setTodoOpen] = useState(false)
  const [todos, setTodos] = useState<TodoItem[]>([])
  const [accent, setAccent] = useState('blue')
  const taskInputRef = useRef<HTMLInputElement>(null)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [soundTheme, setSoundTheme] = useState('bell')
  const [longBreakInterval, setLongBreakInterval] = useState(4)
  const [seasonalTheme, setSeasonalTheme] = useState(true)
  const [seasonalPulse, setSeasonalPulse] = useState(false)
  const soundEnabledRef = useRef(soundEnabled)
  const soundThemeRef = useRef(soundTheme)
  const seasonalPulseTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  soundEnabledRef.current = soundEnabled
  soundThemeRef.current = soundTheme

  const handleAccentChange = useCallback((id: string) => {
    setAccent(id)
    applyAccent(id)
  }, [])

  useEffect(() => {
    applyAccent(accent)
  }, [accent])

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      const msg = event.data
      if (msg.command === 'stateUpdate') {
        const status = (TIMER_STATUSES.includes(msg.status) ? msg.status : 'idle') as TimerStatus
        const timerState: TimerState = {
          status,
          timeLeft: msg.timeLeft,
          totalTime: msg.totalTime,
          cycleType: msg.cycleType === 'break' ? 'break' : 'work',
          completedSessions: msg.completedSessions,
          currentTask: msg.currentTask ?? '',
        }
        setState(timerState)
        setHasState(true)
        setVsCodeState(timerState)
        if (typeof msg.todayCount === 'number') setTodayCount(msg.todayCount)
      }
      if (msg.command === 'settingsUpdate') {
        setSoundEnabled(msg.settings.soundEnabled)
        if (msg.settings.soundTheme) setSoundTheme(msg.settings.soundTheme)
        if (msg.settings.accent) handleAccentChange(msg.settings.accent)
        if (typeof msg.settings.longBreakInterval === 'number') {
          setLongBreakInterval(Math.max(1, msg.settings.longBreakInterval))
        }
        if (typeof msg.settings.seasonalTheme === 'boolean') {
          setSeasonalTheme(msg.settings.seasonalTheme)
        }
      }
      if (msg.command === 'todosUpdate') setTodos(msg.todos)
      if (msg.command === 'openStats') {
        setStatsOpen(true)
        setSettingsOpen(false)
        setTodoOpen(false)
      }
      if (msg.command === 'playSound' && (msg.type === 'work' || msg.type === 'break')) {
        unlockAudio()
        void playCycleSound(
          typeof msg.theme === 'string' ? msg.theme : soundThemeRef.current,
          msg.type,
          msg.preview === true ? true : soundEnabledRef.current,
        )
        if (msg.preview !== true) {
          if (seasonalPulseTimer.current) clearTimeout(seasonalPulseTimer.current)
          setSeasonalPulse(true)
          seasonalPulseTimer.current = setTimeout(() => setSeasonalPulse(false), 600)
        }
      }
    }
    window.addEventListener('message', handler)
    postMessage({ command: 'getState' })
    postMessage({ command: 'getSettings' })
    postMessage({ command: 'getTodos' })
    return () => {
      window.removeEventListener('message', handler)
      if (seasonalPulseTimer.current) clearTimeout(seasonalPulseTimer.current)
    }
  }, [handleAccentChange])

  useEffect(() => {
    if (document.activeElement === taskInputRef.current) return
    setTask(state.currentTask)
  }, [state.currentTask])

  const send = useCallback((msg: WebviewToHostMessage) => {
    postMessage(msg)
  }, [])

  const handleStart = (taskText?: string) => {
    const t = (taskText ?? task).trim()
    send({ command: 'start', task: t })
  }

  const commitTaskEdit = () => {
    const t = task.trim()
    if (t === state.currentTask) return
    send({ command: 'setTask', task: t })
  }

  const openPanel = (panel: 'settings' | 'stats' | 'todo') => {
    const alreadyOpen =
      (panel === 'settings' && settingsOpen) ||
      (panel === 'stats' && statsOpen) ||
      (panel === 'todo' && todoOpen)
    setSettingsOpen(panel === 'settings' && !alreadyOpen)
    setStatsOpen(panel === 'stats' && !alreadyOpen)
    setTodoOpen(panel === 'todo' && !alreadyOpen)
  }

  const confirmStop = () => {
    const isBreakNow =
      state.cycleType === 'break' && (state.status === 'break' || state.status === 'paused')
    if (isBreakNow) {
      send({ command: 'stop' })
      return
    }
    if (state.status === 'running' || state.status === 'paused') {
      send({ command: 'confirmStop' })
      return
    }
    send({ command: 'stop' })
  }

  const confirmReset = () => {
    send({ command: 'confirmReset' })
  }

  if (!hasState) {
    return <div className="timer-shell" aria-busy="true" />
  }

  const pendingTodos = todos.filter((t) => !t.done)
  const isBreak = state.cycleType === 'break'
  const breakPaused = state.status === 'paused' && isBreak
  const onBreak = state.status === 'break' || breakPaused
  const isActive = state.status === 'running' || state.status === 'break'
  const timeStr = formatSecondsToTime(state.timeLeft)
  const accentHex = accentColor(accent)
  const phaseColor = isBreak ? 'var(--break)' : accentHex
  const arcStroke = isBreak ? 'var(--break)' : accentHex
  // Same order as Tasks drawer (oldest first), last 5 pending.
  const recentTodos = [...pendingTodos].sort((a, b) => a.createdAt - b.createdAt).slice(-5)
  const dotsColor = arcStroke
  const seasonalActive = seasonalTheme && isSeasonalWindow()
  const seasonalNote = seasonalActive && state.status === 'idle' ? seasonalFooterLine() : null

  const shellClass = [
    'timer-shell',
    seasonalActive ? 'is-seasonal' : '',
    seasonalActive && seasonalPulse ? 'is-cycle-complete' : '',
  ].filter(Boolean).join(' ')

  return (
    <div className={shellClass}>
      <header className="timer-header">
        <nav className="header-actions" aria-label="Panel navigation">
          <button className="icon-btn" onClick={() => openPanel('settings')} aria-label="Settings" title="Settings" aria-pressed={settingsOpen}>
            <IconSettings />
          </button>
          <button className="icon-btn" onClick={() => openPanel('stats')} aria-label="Stats" title="Stats" aria-pressed={statsOpen}>
            <IconStats />
          </button>
          <button className="icon-btn" onClick={() => openPanel('todo')} aria-label="Tasks" title="Tasks" aria-pressed={todoOpen}>
            <IconTodo />
          </button>
        </nav>
      </header>

      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} onAccentChange={handleAccentChange} />
      <StatsPanel open={statsOpen} onClose={() => setStatsOpen(false)} completedSessions={state.completedSessions} />
      <TodoPanel open={todoOpen} onClose={() => setTodoOpen(false)} />

      <section className="timer-hero">
        <div className="relative">
          <TimerArc
            timeLeft={state.timeLeft}
            totalTime={state.totalTime}
            stroke={arcStroke}
            status={state.status}
          />
          <div className="timer-display">
            <time
              className="timer-time"
              dateTime={`PT${state.timeLeft}S`}
              style={{ '--phase-color': phaseColor } as CSSProperties}
            >
              {timeStr}
            </time>
            <span
              className={`timer-phase ${isActive ? 'is-active' : ''}`}
              style={{ '--phase-color': phaseColor } as CSSProperties}
              aria-live="polite"
            >
              {phaseLabel(state, longBreakInterval)}
            </span>
          </div>
        </div>
      </section>

      <div className="timer-meta">
        <SessionDots
          completed={state.completedSessions}
          total={longBreakInterval}
          cycleType={state.cycleType}
          accent={dotsColor}
        />
        {state.status === 'idle' && recentTodos.length > 0 && (
          <div className="task-chips">
            {recentTodos.map((td) => (
              <button
                key={td.id}
                type="button"
                className={`task-chip${task === td.text ? ' is-selected' : ''}`}
                title={td.text}
                aria-pressed={task === td.text}
                onClick={() => {
                  const next = task === td.text ? '' : td.text
                  setTask(next)
                  send({ command: 'setTask', task: next })
                }}
              >
                {td.text}
              </button>
            ))}
          </div>
        )}

        {onBreak && state.currentTask && (
          <p className="task-label">{state.currentTask}</p>
        )}

        {!onBreak && (
          <input
            ref={taskInputRef}
            type="text"
            value={task}
            onChange={(e) => setTask(e.target.value)}
            onBlur={commitTaskEdit}
            placeholder="What are you working on?"
            className="task-input"
            aria-label="Current task"
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              if (state.status === 'running' || state.status === 'paused') {
                commitTaskEdit()
                return
              }
              handleStart()
            }}
          />
        )}

        <div className="timer-actions">
          {state.status === 'idle' && (
            <>
              <button className="btn-primary" onClick={() => handleStart()}>
                <IconPlay /> Start
              </button>
              {state.completedSessions > 0 && (
                <button className="btn-ghost" onClick={confirmReset}>
                  <IconReset /> Reset cycle
                </button>
              )}
            </>
          )}
          {state.status === 'running' && (
            <>
              <button className="btn-primary" onClick={() => send({ command: 'pause' })}>
                <IconPause /> Pause
              </button>
              <button className="btn-ghost" onClick={confirmStop}>
                <IconStop /> Stop
              </button>
            </>
          )}
          {state.status === 'paused' && !isBreak && (
            <>
              <button className="btn-primary" onClick={() => send({ command: 'resume' })}>
                <IconPlay /> Resume
              </button>
              <button className="btn-ghost" onClick={confirmStop}>
                <IconStop /> Stop
              </button>
            </>
          )}
          {state.status === 'break' && (
            <>
              <button className="btn-primary" onClick={() => send({ command: 'pause' })}>
                <IconPause /> Pause
              </button>
              <button className="btn-ghost" onClick={() => send({ command: 'skipBreak' })}>
                <IconSkip /> Start next focus
              </button>
            </>
          )}
          {breakPaused && (
            <>
              <button className="btn-primary" onClick={() => send({ command: 'resume' })}>
                <IconPlay /> Resume
              </button>
              <button className="btn-ghost" onClick={() => send({ command: 'skipBreak' })}>
                <IconSkip /> Start next focus
              </button>
            </>
          )}
        </div>
      </div>

      {(todayCount > 0 || seasonalNote) && (
        <footer className="timer-footer">
          {todayCount > 0 && (
            <span>
              {todayCount} pomodoro{todayCount !== 1 ? 's' : ''} today
            </span>
          )}
          {seasonalNote && <span className="seasonal-note">{seasonalNote}</span>}
        </footer>
      )}
    </div>
  )
}

export default App
