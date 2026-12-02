import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import '@/core/ui/theme/index.css'
import { bootstrap } from './app/container'
import { Providers } from './app/providers'
import { createAppRouter } from './app/router'

const router = createAppRouter()

void bootstrap().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  )
})
