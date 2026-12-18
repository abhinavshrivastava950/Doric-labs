import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, Outlet, ScrollRestoration } from 'react-router-dom'
import './index.css'
import { Landing } from './site/Landing'

const Workspace = lazy(() => import('./App'))

const router = createBrowserRouter([
  {
    element: (
      <>
        <Outlet />
        <ScrollRestoration />
      </>
    ),
    children: [
      { path: '/', element: <Landing /> },
      {
        path: '/app',
        element: (
          <Suspense
            fallback={
              <p role="status" className="grid min-h-screen place-items-center">
                Opening workspace…
              </p>
            }
          >
            <Workspace />
          </Suspense>
        ),
      },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
