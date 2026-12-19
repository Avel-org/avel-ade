import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, render } from '@testing-library/react'

import { routeTree } from '@/routeTree.gen'

/**
 * Render the whole app at a URL, with the real routes, as a user would land on it. First run (welcome, agent scan) is
 * taken as done unless `firstRun` is set, so tests of later screens start where a returning person would.
 */
export async function renderApp(url = '/missions/m-booking/M4', { firstRun = false } = {}) {
  if (!firstRun) {
    localStorage.setItem('avel.ade.welcomed', '1')
    localStorage.setItem('avel.ade.scanned', '1')
  }
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [url] }) })
  await act(() => router.load())
  render(<RouterProvider router={router} />)
  return router
}
