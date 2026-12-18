import { useState } from 'react'
import { ArrowUpRight, Loader2 } from 'lucide-react'

import { Wordmark } from '../brand/Wordmark'
import { Link } from 'react-router-dom'

interface LoginPageProps {
  onLogin: (token: string, user: { name: string; email: string }) => void
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [isRegister, setIsRegister] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login'
      const body = isRegister ? { name, email, password } : { email, password }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.detail || 'Authentication failed')
      }

      const data = await response.json()
      localStorage.setItem('auth_token', data.token)
      localStorage.setItem('auth_user', JSON.stringify(data.user))
      onLogin(data.token, data.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="workspace frame">
      <header className="workspace-head">
        <Wordmark />
        <Link viewTransition to="/">
          Back to site <ArrowUpRight size={16} />
        </Link>
      </header>
      <main className="sign-in">
        <div>
          <h1>
            {isRegister ? (
              <>
                Create an <em>account.</em>
              </>
            ) : (
              <>
                Welcome <em>back.</em>
              </>
            )}
          </h1>
          <p>
            {isRegister
              ? 'Sign up to start a project.'
              : 'Sign in to upload your plan or open a project.'}
          </p>
          <form onSubmit={handleSubmit}>
            {isRegister && (
              <label>
                Name
                <input
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </label>
            )}
            <label>
              Email
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                required
                type="password"
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
              />
            </label>
            {error && <div role="alert">{error}</div>}
            <button className="app-link" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="animate-spin" size={18} />
                  {isRegister ? 'Creating account…' : 'Signing in…'}
                </>
              ) : (
                <>
                  {isRegister ? 'Create account' : 'Sign in'}
                  <ArrowUpRight size={18} />
                </>
              )}
            </button>
          </form>
          <p>
            {isRegister ? 'Already have an account?' : 'Don’t have an account?'}{' '}
            <button
              className="underline"
              onClick={() => {
                setIsRegister(!isRegister)
                setError('')
              }}
            >
              {isRegister ? 'Sign in' : 'Sign up'}
            </button>
          </p>
        </div>
        <figure>
          <img src="/assets/model.webp" alt="Courtyard house model" width="1280" height="1024" />
          <figcaption className="notation">Fig. 01 &nbsp; / &nbsp; Courtyard House</figcaption>
        </figure>
      </main>
    </div>
  )
}
