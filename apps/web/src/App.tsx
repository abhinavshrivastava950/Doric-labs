import { lazy, Suspense, useCallback, useState, useEffect } from 'react'
import { Folder, Loader2, LogOut, Plus, Trash2, ChevronDown } from 'lucide-react'
import { FileUpload } from './components/ui/FileUpload'
import { LoginPage } from './components/LoginPage'
import { Wordmark } from './brand/Wordmark'
import { useAnalysis } from './hooks/useAnalysis'
import { projectStorage } from './editor/storage'
import './workspace.css'

const Results = lazy(() => import('./Results'))

interface AnalysisHistoryItem {
  file_id: string
  analyzed_at: string
  room_count: number
  room_names: string[]
  wall_count: number
  structural_score: number
  total_cost: number
  beam_count: number
  column_count: number
}

interface AuthUser {
  name: string
  email: string
}

async function readHistory(signal?: AbortSignal): Promise<AnalysisHistoryItem[] | undefined> {
  const response = await fetch('/api/analyses', { signal })
  if (response.ok) return (await response.json()).analyses ?? []
}

function App() {
  const { result, stage, progress, error, analyze, reset, loadFromData } = useAnalysis()
  const [showHistory, setShowHistory] = useState(false)
  const [history, setHistory] = useState<AnalysisHistoryItem[]>([])

  // Auth state
  const [authToken, setAuthToken] = useState<string | null>(localStorage.getItem('auth_token'))
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => {
    const stored = localStorage.getItem('auth_user')
    return stored ? JSON.parse(stored) : null
  })

  function fetchHistory(signal?: AbortSignal) {
    return readHistory(signal)
      .then((items) => {
        if (items && !signal?.aborted) setHistory(items)
      })
      .catch(() => {
        /* History is optional. */
      })
  }

  useEffect(() => {
    if (!authToken) return
    const controller = new AbortController()
    void fetchHistory(controller.signal)
    return () => controller.abort()
  }, [authToken])

  const handleLogin = useCallback((token: string, user: AuthUser) => {
    setAuthToken(token)
    setAuthUser(user)
  }, [])

  const handleLogout = useCallback(() => {
    reset()
    setHistory([])
    setShowHistory(false)
    localStorage.removeItem('auth_token')
    localStorage.removeItem('auth_user')
    setAuthToken(null)
    setAuthUser(null)
  }, [reset])

  const handleDeleteAnalysis = useCallback(async (fileId: string) => {
    try {
      const response = await fetch(`/api/analysis/${fileId}`, { method: 'DELETE' })
      if (!response.ok) throw new Error('Could not delete the project')
      setHistory((h) => h.filter((a) => a.file_id !== fileId))
      if (result?.file_id === fileId) reset()
      if (authUser) projectStorage(authUser.email, fileId).clear()
    } catch (cause) {
      console.error('Failed to delete analysis:', cause)
    }
  }, [authUser, reset, result?.file_id])

  const handleLoadAnalysis = useCallback(
    async (fileId: string) => {
      try {
        const res = await fetch(`/api/analysis/${fileId}`)
        if (res.ok) {
          const data = await res.json()
          loadFromData(data)
          setShowHistory(false)
        }
      } catch (e) {
        console.error('Failed to load analysis:', e)
      }
    },
    [loadFromData],
  )

  const isLoading = stage === 'uploading' || stage === 'analyzing'
  const handleFileSelect = (file: File) => {
    analyze(file).then(() => fetchHistory())
  }

  // Show login page if not authenticated
  if (!authToken) {
    return <LoginPage onLogin={handleLogin} />
  }

  return (
    <div className="workspace frame">
      <header className="workspace-head">
        <Wordmark />
        <button aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)}>
          <Folder size={17} />
          Projects
        </button>
        {result && (
          <button
            aria-label="New project"
            onClick={() => {
              reset()
              fetchHistory()
            }}
          >
            <Plus size={18} />
            <span>New project</span>
          </button>
        )}
        <details className="account">
          <summary aria-label="Account menu">
            <b>{authUser?.name?.slice(0, 1) || 'D'}</b>
            <span>{authUser?.name}</span>
            <ChevronDown size={15} />
          </summary>
          <div>
            <p>{authUser?.email}</p>
            <button onClick={handleLogout}>
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </details>
      </header>
      <main>
        {showHistory && (
          <section className="projects">
            <h2 className="notation">Saved analyses ({history.length})</h2>
            {!history.length && <p>No projects yet. Upload a floor plan to get started.</p>}
            {history.map((item) => (
              <div key={item.file_id}>
                <button onClick={() => handleLoadAnalysis(item.file_id)}>
                  {item.room_names?.join(', ') || item.room_count + ' rooms'}
                  <small>
                    {item.wall_count} walls · {item.beam_count} beams ·{' '}
                    {((item.structural_score || 0) * 100).toFixed(0)}% integrity · ₹
                    {((item.total_cost || 0) / 100000).toFixed(1)}L ·{' '}
                    {new Date(item.analyzed_at).toLocaleDateString()}
                  </small>
                </button>
                <button aria-label="Delete analysis" onClick={() => handleDeleteAnalysis(item.file_id)}>
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </section>
        )}
        {result ? (
          <Suspense fallback={<p role="status">Opening floor plan…</p>}>
            <Results key={result.file_id} plan={result.plan} onReset={reset}
              storage={authUser ? projectStorage(authUser.email, result.file_id) : undefined}
              onSave={plan => loadFromData({ ...result, plan })} />
          </Suspense>
        ) : (
          <div className="upload-area">
            <div>
              <p className="notation">New project</p>
              <h1>
                Upload your <em>plan.</em>
              </h1>
              <p>
                Choose a clear image of one floor. Include the outer walls and any dimensions shown on
                the drawing.
              </p>
            </div>
            <div>
              <FileUpload onFileSelect={handleFileSelect} isLoading={isLoading} />
              {isLoading && (
                <p role="status" className="flex gap-3 mt-5">
                  <Loader2 className="animate-spin" size={20} />
                  {progress}
                </p>
              )}
              {error && (
                <div role="alert">
                  {error}{' '}
                  <button onClick={reset} className="underline">
                    Try again
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
