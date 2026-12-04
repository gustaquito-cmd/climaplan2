// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import api from '../api/client'
import { favoritesApi } from '../api/favorites'
import { plansApi } from '../api/plans'
import type { Favorite, Plan } from '../types'
import { FavoritesPage } from './FavoritesPage'
import { PlansPage } from './PlansPage'

vi.mock('../context/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}))

const plan: Plan = {
  id: 12, titulo: 'Paseo favorito', ciudad: 'Tuxtla', fecha: '2026-12-01',
  tipoActividad: 'Viaje', notas: '', estado: 'PENDIENTE', usuarioId: 1,
  nombreUsuario: 'Ana', ownership: 'OWNER',
}
const destination: Favorite = {
  id: 7, ciudad: 'Mérida', pais: 'México', latitud: 20.97, longitud: -89.62, usuarioId: 1,
}

describe('FavoritesPage', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    vi.spyOn(favoritesApi, 'list').mockResolvedValue([destination])
    vi.spyOn(plansApi, 'listFavorites').mockResolvedValue([plan])
  })

  afterEach(async () => {
    await act(() => root.unmount())
    container.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function render() {
    await act(async () => root.render(<FavoritesPage />))
  }

  it('muestra el plan marcado y el destino en secciones separadas', async () => {
    await render()
    const plans = container.querySelector('[aria-label="Planes favoritos"]')!
    const destinations = container.querySelector('[aria-label="Destinos favoritos"]')!
    expect(plans.textContent).toContain('Paseo favorito')
    expect(plans.textContent).toContain('Tuxtla')
    expect(plans.textContent).toContain('2026-12-01')
    expect(plans.textContent).toContain('Pendiente')
    expect(plans.textContent).toContain('Viaje')
    expect(destinations.textContent).toContain('Mérida')
    expect(destinations.textContent).toContain('México')
    expect(destinations.textContent).toContain('Editar')
    expect(destinations.textContent).toContain('Eliminar')
  })

  it('muestra los planes cuando el backend desplegado devuelve IDs', async () => {
    vi.mocked(plansApi.listFavorites).mockRestore()
    const get = vi.spyOn(api, 'get').mockImplementation(async (url) => {
      if (url === '/api/v1/plans/favorites') return { data: [12] }
      if (url === '/api/v1/plans') return { data: [plan, { ...plan, id: 13, titulo: 'No favorito' }] }
      throw new Error(`Unexpected request: ${url}`)
    })
    await render()
    expect(container.textContent).toContain('Paseo favorito')
    expect(container.textContent).toContain('Mérida')
    expect(container.textContent).not.toContain('No favorito')
    expect(get).toHaveBeenCalledWith('/api/v1/plans')
  })

  it('mantiene la estrella seleccionada en planes con la respuesta antigua de IDs', async () => {
    vi.mocked(plansApi.listFavorites).mockRestore()
    vi.spyOn(plansApi, 'list').mockResolvedValue([plan])
    vi.spyOn(api, 'get').mockImplementation(async (url) => ({
      data: url === '/api/v1/plans/favorites' ? [plan.id] : [plan],
    }))
    await act(async () => root.render(<MemoryRouter><PlansPage /></MemoryRouter>))
    expect(container.querySelector('[aria-label="Quitar de favoritos: Paseo favorito"]')).not.toBeNull()
  })

  it('consume el contrato nuevo de planes completos sin consultar la lista general', async () => {
    vi.mocked(plansApi.listFavorites).mockRestore()
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: [plan] })
    await render()
    expect(container.textContent).toContain('Paseo favorito')
    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith('/api/v1/plans/favorites')
  })

  it('muestra campos ausentes o nulos sin romper la página', async () => {
    vi.mocked(plansApi.listFavorites).mockRestore()
    vi.spyOn(api, 'get').mockResolvedValue({ data: [{
      id: 12, titulo: 'Paseo favorito', ciudad: null, fecha: null, estado: null,
      tipoActividad: null, notas: null, nombreUsuario: null, usuarioId: null, ownership: null,
    }] })
    await render()
    expect(container.textContent).toContain('Paseo favorito')
    expect(container.textContent).toContain('Sin fecha')
    expect(container.textContent).toContain('Sin estado')
    expect(container.textContent).toContain('Sin ciudad')
    expect(container.textContent).toContain('Mérida')
  })

  it('rechaza respuestas inválidas sin ocultar los destinos', async () => {
    vi.mocked(plansApi.listFavorites).mockRestore()
    vi.spyOn(api, 'get').mockResolvedValue({ data: { unexpected: true } })
    await render()
    expect(container.textContent).toContain('La respuesta de planes favoritos no tiene el formato esperado.')
    expect(container.textContent).toContain('Mérida')
    expect(container.textContent).not.toContain('No tienes planes favoritos todavía.')
  })

  it('aísla un error de renderizado de planes y permite reintentar', async () => {
    const broken = Object.defineProperty({ ...plan }, 'estado', {
      get() { throw new Error('Error de prueba en plan') },
    })
    vi.mocked(plansApi.listFavorites).mockResolvedValueOnce([broken]).mockResolvedValue([plan])
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    await render()
    expect(container.textContent).toContain('No se pudieron mostrar los planes favoritos.')
    expect(container.textContent).toContain('Mérida')
    expect(log).toHaveBeenCalled()
    const retry = Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent === 'Reintentar')!
    await act(async () => retry.click())
    expect(container.textContent).toContain('Paseo favorito')
    expect(container.textContent).toContain('Mérida')
  })

  it('muestra en favoritos el plan marcado previamente en planes', async () => {
    let marked = false
    vi.spyOn(plansApi, 'list').mockResolvedValue([plan])
    vi.mocked(plansApi.listFavorites).mockImplementation(async () => marked ? [plan] : [])
    const add = vi.spyOn(plansApi, 'addFavorite').mockImplementation(async () => { marked = true })
    await act(async () => root.render(<MemoryRouter><PlansPage /></MemoryRouter>))
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Agregar a favoritos: Paseo favorito"]')!.click()
    })
    expect(add).toHaveBeenCalledWith(plan.id)
    expect(container.querySelector('[aria-label="Quitar de favoritos: Paseo favorito"]')).not.toBeNull()
    await act(async () => root.render(<MemoryRouter><FavoritesPage /></MemoryRouter>))
    expect(container.querySelector('[aria-label="Planes favoritos"]')!.textContent).toContain('Paseo favorito')
  })

  it('quita el plan tras DELETE exitoso sin afectar destinos', async () => {
    let finish!: () => void
    const remove = vi.spyOn(api, 'delete').mockImplementation(() =>
      new Promise((resolve) => { finish = () => resolve({ data: undefined }) }),
    )
    await render()
    const button = container.querySelector<HTMLButtonElement>('[aria-label="Quitar de favoritos: Paseo favorito"]')!
    await act(() => button.click())
    expect(remove).toHaveBeenCalledWith('/api/v1/plans/12/favorite')
    expect(container.textContent).toContain('Paseo favorito')
    expect(button.disabled).toBe(true)
    await act(async () => finish())
    expect(container.textContent).not.toContain('Paseo favorito')
    expect(container.textContent).toContain('No tienes planes favoritos todavía.')
    expect(container.textContent).toContain('Mérida')
  })

  it('mantiene el plan y muestra el error si falla DELETE', async () => {
    vi.spyOn(plansApi, 'removeFavorite').mockRejectedValue({
      response: { status: 500, data: { message: 'No se pudo quitar el plan.' } },
    })
    await render()
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[aria-label="Quitar de favoritos: Paseo favorito"]')!.click()
    })
    expect(container.textContent).toContain('Paseo favorito')
    expect(container.textContent).toContain('No se pudo quitar el plan.')
  })

  it('muestra el estado vacío de planes sin ocultar destinos', async () => {
    vi.mocked(plansApi.listFavorites).mockResolvedValue([])
    await render()
    expect(container.textContent).toContain('No tienes planes favoritos todavía.')
    expect(container.textContent).toContain('Mérida')
  })

  it('muestra ambas secciones cuando no hay favoritos', async () => {
    vi.mocked(plansApi.listFavorites).mockResolvedValue([])
    vi.mocked(favoritesApi.list).mockResolvedValue([])
    await render()
    expect(container.textContent).toContain('No tienes planes favoritos todavía.')
    expect(container.textContent).toContain('Aún no tienes destinos favoritos')
  })

  it('muestra los planes si falla la API de destinos', async () => {
    vi.mocked(favoritesApi.list).mockRejectedValue({
      response: { status: 500, data: { message: 'Error al cargar destinos' } },
    })
    await render()
    expect(container.textContent).toContain('Paseo favorito')
    expect(container.textContent).toContain('Error al cargar destinos')
    expect(container.textContent).not.toContain('Aún no tienes destinos favoritos')
  })

  it('permite eliminar un destino como antes sin afectar los planes', async () => {
    const remove = vi.spyOn(favoritesApi, 'remove').mockResolvedValue()
    vi.mocked(favoritesApi.list).mockResolvedValueOnce([destination]).mockResolvedValue([])
    await render()
    const destinationSection = container.querySelector('[aria-label="Destinos favoritos"]')!
    const deleteButton = Array.from(destinationSection.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('Eliminar'))!
    await act(() => deleteButton.click())
    await act(async () => container.querySelector<HTMLButtonElement>('.modal-footer .button-danger')!.click())
    expect(remove).toHaveBeenCalledWith(destination.id)
    expect(container.textContent).not.toContain('Mérida')
    expect(container.textContent).toContain('Paseo favorito')
  })

  it('muestra un error de carga de planes sin ocultar destinos ni fingir estado vacío', async () => {
    vi.mocked(plansApi.listFavorites).mockRejectedValue({
      response: { status: 500, data: { message: 'Servicio no disponible' } },
    })
    await render()
    expect(container.textContent).toContain('Servicio no disponible')
    expect(container.textContent).not.toContain('No tienes planes favoritos todavía.')
    expect(container.textContent).toContain('Mérida')
  })
})
