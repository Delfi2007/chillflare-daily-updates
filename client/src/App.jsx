import { useEffect, useMemo, useState } from 'react'
import './App.css'

const STATUS_OPTIONS = ['In Progress', 'Completed', 'Pending', 'Delayed']

const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const apiRequest = async (path, options = {}) => {
  const response = await fetch(path, options)

  if (!response.ok) {
    let message = `Request failed: ${response.status}`
    try {
      const body = await response.json()
      if (body?.error) {
        message = body.error
      }
    } catch {
      // No-op fallback when the response body is not JSON.
    }
    throw new Error(message)
  }

  if (response.status === 204) {
    return null
  }

  return response.json()
}

const toIsoDate = (value) => {
  const dateValue = value instanceof Date ? value : new Date(value)
  const year = dateValue.getFullYear()
  const month = String(dateValue.getMonth() + 1).padStart(2, '0')
  const day = String(dateValue.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const parseIsoDate = (isoString) => {
  const [year, month, day] = isoString.split('-').map(Number)
  return new Date(year, month - 1, day)
}

const formatDateForHeading = (isoDate) =>
  parseIsoDate(isoDate).toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

const formatTime = (value) =>
  new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

const getCalendarCells = (monthAnchor) => {
  const monthStart = new Date(monthAnchor.getFullYear(), monthAnchor.getMonth(), 1)
  const monthStartOffset = (monthStart.getDay() + 6) % 7
  const firstVisible = new Date(monthStart)
  firstVisible.setDate(monthStart.getDate() - monthStartOffset)

  return Array.from({ length: 42 }, (_, index) => {
    const dateValue = new Date(firstVisible)
    dateValue.setDate(firstVisible.getDate() + index)
    const isoDate = toIsoDate(dateValue)

    return {
      isoDate,
      day: dateValue.getDate(),
      inMonth: dateValue.getMonth() === monthAnchor.getMonth(),
      isToday: isoDate === toIsoDate(new Date()),
    }
  })
}

function App() {
  const todayIso = toIsoDate(new Date())
  const [selectedDate, setSelectedDate] = useState(todayIso)
  const [monthAnchor, setMonthAnchor] = useState(() => parseIsoDate(todayIso))
  const [logs, setLogs] = useState([])
  const [calendarCounts, setCalendarCounts] = useState({})
  const [dashboard, setDashboard] = useState({
    totalLogs: 0,
    completed: 0,
    inProgress: 0,
    pending: 0,
    delayed: 0,
    recent: [],
  })
  const [formState, setFormState] = useState({
    title: '',
    description: '',
    status: STATUS_OPTIONS[0],
  })
  const [editingId, setEditingId] = useState(null)
  const [loadingLogs, setLoadingLogs] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const monthLabel = useMemo(
    () =>
      monthAnchor.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [monthAnchor],
  )

  const calendarCells = useMemo(() => getCalendarCells(monthAnchor), [monthAnchor])

  const loadSelectedDateLogs = async (dateValue) => {
    setLoadingLogs(true)
    setErrorMessage('')
    try {
      const rows = await apiRequest(`/api/logs?date=${dateValue}`)
      setLogs(rows)
    } catch (error) {
      setErrorMessage(error.message)
    } finally {
      setLoadingLogs(false)
    }
  }

  const loadDashboard = async () => {
    try {
      const data = await apiRequest('/api/dashboard')
      setDashboard(data)
    } catch (error) {
      setErrorMessage(error.message)
    }
  }

  const loadCalendarDates = async () => {
    try {
      const rows = await apiRequest('/api/calendar-dates')
      const counts = rows.reduce((accumulator, row) => {
        accumulator[row.date] = Number(row.count)
        return accumulator
      }, {})
      setCalendarCounts(counts)
    } catch (error) {
      setErrorMessage(error.message)
    }
  }

  const refreshData = async () => {
    await Promise.all([loadDashboard(), loadCalendarDates(), loadSelectedDateLogs(selectedDate)])
  }

  useEffect(() => {
    refreshData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    loadSelectedDateLogs(selectedDate)
    setEditingId(null)
    setFormState({ title: '', description: '', status: STATUS_OPTIONS[0] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate])

  useEffect(() => {
    const handlePointer = (event) => {
      const x = event.clientX / window.innerWidth - 0.5
      const y = event.clientY / window.innerHeight - 0.5
      document.documentElement.style.setProperty('--pointer-x', x.toFixed(4))
      document.documentElement.style.setProperty('--pointer-y', y.toFixed(4))
    }

    window.addEventListener('pointermove', handlePointer)
    return () => window.removeEventListener('pointermove', handlePointer)
  }, [])

  const changeMonth = (step) => {
    const next = new Date(monthAnchor)
    next.setMonth(next.getMonth() + step)
    setMonthAnchor(next)
  }

  const onCalendarPick = (isoDate) => {
    setSelectedDate(isoDate)
    const picked = parseIsoDate(isoDate)
    setMonthAnchor(new Date(picked.getFullYear(), picked.getMonth(), 1))
  }

  const onFormSubmit = async (event) => {
    event.preventDefault()
    setErrorMessage('')

    const payload = {
      title: formState.title.trim(),
      description: formState.description.trim(),
      status: formState.status,
      logDate: selectedDate,
    }

    if (!payload.title || !payload.description) {
      setErrorMessage('Please add both title and description for the work log.')
      return
    }

    try {
      if (editingId) {
        await apiRequest(`/api/logs/${editingId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      } else {
        await apiRequest('/api/logs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      }

      setEditingId(null)
      setFormState({ title: '', description: '', status: STATUS_OPTIONS[0] })
      await Promise.all([loadDashboard(), loadCalendarDates(), loadSelectedDateLogs(selectedDate)])
    } catch (error) {
      setErrorMessage(error.message)
    }
  }

  const onDeleteLog = async (id) => {
    setErrorMessage('')
    try {
      await apiRequest(`/api/logs/${id}`, { method: 'DELETE' })
      if (editingId === id) {
        setEditingId(null)
        setFormState({ title: '', description: '', status: STATUS_OPTIONS[0] })
      }
      await Promise.all([loadDashboard(), loadCalendarDates(), loadSelectedDateLogs(selectedDate)])
    } catch (error) {
      setErrorMessage(error.message)
    }
  }

  const onEditLog = (log) => {
    setEditingId(log.id)
    setFormState({
      title: log.title,
      description: log.description,
      status: log.status,
    })
  }

  const cancelEditing = () => {
    setEditingId(null)
    setFormState({ title: '', description: '', status: STATUS_OPTIONS[0] })
  }

  return (
    <div className="app-shell">
      <div className="background-layer gradient-a" aria-hidden="true" />
      <div className="background-layer gradient-b" aria-hidden="true" />

      <header className="glass hero-card reveal">
        <p className="project-tag">TANCAM INFRASTRUCTURE PROJECT</p>
        <h1>WORK TRACKER</h1>
        <p className="hero-text">
          Date-based construction work logging with real-time status visibility, timeline context, and
          persistent records.
        </p>
      </header>

      <section className="stats-grid reveal">
        <article className="glass stat-card parallax-shift">
          <span>Total Logs</span>
          <strong>{dashboard.totalLogs}</strong>
        </article>
        <article className="glass stat-card parallax-shift">
          <span>Completed</span>
          <strong className="status-completed">{dashboard.completed}</strong>
        </article>
        <article className="glass stat-card parallax-shift">
          <span>In Progress</span>
          <strong className="status-progress">{dashboard.inProgress}</strong>
        </article>
        <article className="glass stat-card parallax-shift">
          <span>Pending</span>
          <strong className="status-pending">{dashboard.pending}</strong>
        </article>
        <article className="glass stat-card parallax-shift">
          <span>Delayed</span>
          <strong className="status-delayed">{dashboard.delayed}</strong>
        </article>
      </section>

      <section className="workspace-grid">
        <article className="glass panel reveal">
          <div className="panel-title-row">
            <h2>Project Calendar</h2>
            <div className="month-controls">
              <button type="button" onClick={() => changeMonth(-1)}>
                Prev
              </button>
              <span>{monthLabel}</span>
              <button type="button" onClick={() => changeMonth(1)}>
                Next
              </button>
            </div>
          </div>

          <div className="day-header-row">
            {dayLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="calendar-grid">
            {calendarCells.map((cell) => {
              const count = calendarCounts[cell.isoDate] ?? 0
              const isSelected = cell.isoDate === selectedDate
              return (
                <button
                  type="button"
                  key={cell.isoDate}
                  className={[
                    'calendar-cell',
                    cell.inMonth ? '' : 'is-faded',
                    isSelected ? 'is-selected' : '',
                    cell.isToday ? 'is-today' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => onCalendarPick(cell.isoDate)}
                >
                  <span>{cell.day}</span>
                  {count > 0 && <small className="log-dot">{count}</small>}
                </button>
              )
            })}
          </div>
        </article>

        <article className="glass panel reveal">
          <div className="panel-title-row">
            <h2>{formatDateForHeading(selectedDate)}</h2>
            <p>{logs.length} log(s) on this date</p>
          </div>

          <form className="log-form" onSubmit={onFormSubmit}>
            <input
              type="text"
              placeholder="Work title"
              value={formState.title}
              onChange={(event) => setFormState((prev) => ({ ...prev, title: event.target.value }))}
              maxLength={120}
            />
            <textarea
              placeholder="Describe the work completed or in progress"
              value={formState.description}
              onChange={(event) =>
                setFormState((prev) => ({ ...prev, description: event.target.value }))
              }
              rows={4}
            />
            <div className="form-row">
              <select
                value={formState.status}
                onChange={(event) => setFormState((prev) => ({ ...prev, status: event.target.value }))}
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>

              <div className="form-actions">
                {editingId ? (
                  <>
                    <button className="primary" type="submit">
                      Save Changes
                    </button>
                    <button type="button" onClick={cancelEditing}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button className="primary" type="submit">
                    Add Log
                  </button>
                )}
              </div>
            </div>
          </form>

          {errorMessage && <p className="error-message">{errorMessage}</p>}

          <div className="logs-list">
            {loadingLogs && <p className="empty">Loading logs...</p>}

            {!loadingLogs && logs.length === 0 && <p className="empty">No logs for this day yet.</p>}

            {!loadingLogs &&
              logs.map((log) => (
                <article key={log.id} className="log-item">
                  <div className="log-top-row">
                    <h3>{log.title}</h3>
                    <span className={`badge ${log.status.toLowerCase().replace(/\s+/g, '-')}`}>
                      {log.status}
                    </span>
                  </div>
                  <p>{log.description}</p>
                  <div className="log-meta-row">
                    <small>Updated {formatTime(log.updatedAt)}</small>
                    <div>
                      <button type="button" onClick={() => onEditLog(log)}>
                        Edit
                      </button>
                      <button type="button" onClick={() => onDeleteLog(log.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
          </div>
        </article>
      </section>

      <section className="glass recent-panel reveal">
        <div className="panel-title-row">
          <h2>Recent Activity</h2>
          <span>Latest updates across all dates</span>
        </div>

        <div className="recent-list">
          {dashboard.recent.length === 0 && <p className="empty">No activity yet. Start by adding your first log.</p>}

          {dashboard.recent.map((item) => (
            <article key={item.id} className="recent-item">
              <div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
              <div className="recent-meta">
                <span className={`badge ${item.status.toLowerCase().replace(/\s+/g, '-')}`}>
                  {item.status}
                </span>
                <small>
                  {item.logDate} • {formatTime(item.updatedAt)}
                </small>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

export default App
