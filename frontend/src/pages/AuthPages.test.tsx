// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { authApi } from '../api/auth'
import { LoginPage } from './LoginPage'
import { RegisterPage } from './RegisterPage'

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ setAuthenticated: vi.fn() }),
}))

function Location() {
  const { pathname } = useLocation()
  return <div data-testid="location">{pathname}</div>
}

describe('formularios de autenticación', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function render(path: string) {
    await act(() => root.render(
      <MemoryRouter initialEntries={[path]}>
        <Location />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<div>Verificación de correo</div>} />
          <Route path="/verify-2fa" element={<div>Verificación 2FA</div>} />
        </Routes>
      </MemoryRouter>,
    ))
  }

  function setInput(name: string, value: string) {
    const input = container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    setter.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  it.each([
    ['/login', ['password']],
    ['/register', ['password', 'confirmation']],
  ])('alterna cada contraseña en %s sin cambiar su valor', async (path, names) => {
    await render(path)
    for (const name of names) {
      const input = container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!
      const button = input.parentElement!.querySelector('button')!
      await act(() => setInput(name, 'password123'))
      expect(input.type).toBe('password')
      expect(button.getAttribute('aria-label')).toBe('Mostrar contraseña')
      expect(button.type).toBe('button')
      await act(() => button.click())
      expect(input.type).toBe('text')
      expect(input.value).toBe('password123')
      expect(button.getAttribute('aria-label')).toBe('Ocultar contraseña')
      await act(() => button.click())
      expect(input.type).toBe('password')
      expect(input.value).toBe('password123')
    }
  })

  it('muestra el conflicto y permanece en registro sin navegar a verificación', async () => {
    const register = vi.spyOn(authApi, 'register').mockRejectedValue({
      response: { status: 409, data: { message: 'Este correo ya está registrado. Inicia sesión.' } },
    })
    await render('/register')
    await act(() => {
      setInput('nombre', 'Test User')
      setInput('email', 'user@example.com')
      setInput('password', 'password123')
      setInput('confirmation', 'password123')
    })
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(register).toHaveBeenCalledWith({ nombre: 'Test User', email: 'user@example.com', password: 'password123' })
    expect(container.textContent).toContain('Este correo ya está registrado. Inicia sesión.')
    expect(container.querySelector('[data-testid="location"]')!.textContent).toBe('/register')
  })

  it('navega a verificar correo después de un registro nuevo aceptado', async () => {
    vi.spyOn(authApi, 'register').mockResolvedValue({ message: 'Código enviado' })
    await render('/register')
    await act(() => {
      setInput('nombre', 'Test User')
      setInput('email', 'user@example.com')
      setInput('password', 'password123')
      setInput('confirmation', 'password123')
    })
    await act(async () => {
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(container.querySelector('[data-testid="location"]')!.textContent).toBe('/verify-email')
  })
})
