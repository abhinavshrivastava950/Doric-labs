import { Link } from 'react-router-dom'

export function Wordmark() {
  return (
    <Link className="wordmark" to="/" viewTransition aria-label="Doric Labs home">
      <svg width="30" height="35" viewBox="0 0 30 35" fill="currentColor" aria-hidden="true">
        <path d="M0 1h30v3H0zm2 5h26l-4 4H6zM6 12h4l-.7 19H5zm7 0h4l.2 19h-4.4zm7 0h4l1 19h-4.3zM3 33h24v2H3z" />
      </svg>
      Doric Labs
    </Link>
  )
}
