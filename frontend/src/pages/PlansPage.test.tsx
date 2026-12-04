// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { plansApi } from '../api/plans'
import type { Plan } from '../types'
import { PlansPage } from './PlansPage'

const showToast = vi.fn()
vi.mock('../context/ToastContext', () => ({
  useToast: () => ({ showToast }),
}))

const owned: Plan = {
  id: 1, titulo: 'Plan propio', ciudad: 'Tuxtla', fecha: '2026-12-01',
  tipoActividad: 'Viaje', notas: '', estado: 'PENDIENTE', usuarioId: 1,
  nombreUsuario: 'Ana', ownership: 'OWNER',
}
const joined: Plan = { ...owned, id: 2, titulo: 'Plan compartido', ownership: 'MEMBER' }

describe('PlansPage - salir del plan', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    showToast.mockClear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    vi.spyOn(plansApi, 'list').mockResolvedValue([owned, joined])
    vi.spyOn(plansApi, 'listFavorites').mockResolvedValue([])
    await act(async () => root.render(<MemoryRouter><PlansPage /></MemoryRouter>))
  })

  afterEach(async () => {
    await act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const cards = () => Array.from(container.querySelectorAll('[data-testid="plan-card"]'))
  const leaveButtons = () =>
    Array.from(container.querySelectorAll('button')).filter((b) => b.textContent?.includes('Salir del plan'))
  const modalButton = (label: string) =>
    Array.from(document.body.querySelectorAll('button')).filter((b) => b.textContent === label).at(-1)!

  async function openConfirmation() {
    await act(async () => leaveButtons()[0].click())
  }

  it('solo muestra "Salir del plan" a participantes', () => {
    expect(cards()).toHaveLength(2)
    expect(leaveButtons()).toHaveLength(1)
    expect(cards()[0].textContent).not.toContain('Salir del plan')
    expect(cards()[1].textContent).toContain('Salir del plan')
  })

  it('pide confirmación y no llama al backend al cancelar', async () => {
    const leave = vi.spyOn(plansApi, 'leave').mockResolvedValue()
    await openConfirmation()
    expect(document.body.textContent).toContain('¿Seguro que deseas salir de este plan?')
    await act(async () => modalButton('Cancelar').click())
    expect(leave).not.toHaveBeenCalled()
    expect(cards()).toHaveLength(2)
  })

  it('retira la tarjeta y muestra el toast al salir con éxito', async () => {
    const leave = vi.spyOn(plansApi, 'leave').mockResolvedValue()
    await openConfirmation()
    await act(async () => modalButton('Salir del plan').click())
    expect(leave).toHaveBeenCalledWith(2)
    expect(cards()).toHaveLength(1)
    expect(container.textContent).not.toContain('Plan compartido')
    expect(showToast).toHaveBeenCalledWith('Saliste del plan correctamente.')
  })

  it('mantiene el plan visible si la solicitud falla', async () => {
    vi.spyOn(plansApi, 'leave').mockRejectedValue(new Error('boom'))
    await openConfirmation()
    await act(async () => modalButton('Salir del plan').click())
    expect(cards()).toHaveLength(2)
    expect(container.textContent).toContain('Plan compartido')
    expect(showToast).not.toHaveBeenCalled()
  })
})
