import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from '../src/App'
import { setTheme, THEME_STORAGE_KEY } from '../src/lib/theme'

function renderApp() {
  return render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AppRoutes /></MemoryRouter>)
}

afterEach(() => setTheme('system'))

test('switches between light and dark theme from the header and remembers the choice', async () => {
  const user = userEvent.setup()
  renderApp()
  const root = document.documentElement
  expect(root).not.toHaveClass('dark')

  await user.click(screen.getByRole('button', { name: 'Koyu temaya geç' }))
  expect(root).toHaveClass('dark')
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

  await user.click(screen.getByRole('button', { name: 'Açık temaya geç' }))
  expect(root).not.toHaveClass('dark')
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
})

test('following the system setting clears the saved choice', () => {
  setTheme('dark')
  setTheme('system')
  expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
  expect(document.documentElement).not.toHaveClass('dark')
})
