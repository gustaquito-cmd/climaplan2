import api from './client'
import type {
  Plan,
  PlanCreateInput,
  PlanInvitation,
  PlanInput,
  PlanMember,
  PlanShareStatus,
  PlanWeatherCheck,
  SharedPlan,
} from '../types'
import { publicApi } from './client'

export interface FavoritePlan {
  id: number
  titulo?: string | null
  ciudad?: string | null
  fecha?: string | null
  tipoActividad?: string | null
  estado?: string | null
}

export class InvalidFavoritePlansResponseError extends Error {
  constructor() {
    super('La respuesta de planes favoritos no tiene el formato esperado.')
  }
}

function isFavoritePlan(value: unknown): value is FavoritePlan {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  if (!('id' in value) || typeof value.id !== 'number' || !Number.isSafeInteger(value.id) || value.id <= 0) return false
  return ['titulo', 'ciudad', 'fecha', 'tipoActividad', 'estado'].every((key) => {
    if (!(key in value)) return true
    const field = Reflect.get(value, key)
    return field == null || typeof field === 'string'
  })
}

export const plansApi = {
  async list(): Promise<Plan[]> {
    const response = await api.get<Plan[]>('/api/v1/plans')
    return response.data
  },

  async get(id: number): Promise<Plan> {
    const response = await api.get<Plan>(`/api/v1/plans/${id}`)
    return response.data
  },

  async create(input: PlanCreateInput): Promise<Plan> {
    const response = await api.post<Plan>('/api/v1/plans', input)
    return response.data
  },

  async update(id: number, input: PlanInput): Promise<Plan> {
    const response = await api.put<Plan>(`/api/v1/plans/${id}`, input)
    return response.data
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/api/v1/plans/${id}`)
  },

  async listFavorites(): Promise<FavoritePlan[]> {
    const response = await api.get<unknown>('/api/v1/plans/favorites')
    if (!Array.isArray(response.data)) throw new InvalidFavoritePlansResponseError()
    if (response.data.every(isFavoritePlan)) return response.data
    if (!response.data.every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) {
      throw new InvalidFavoritePlansResponseError()
    }

    const ids = new Set<number>(response.data)
    const plans = await api.get<unknown>('/api/v1/plans')
    if (!Array.isArray(plans.data) || !plans.data.every(isFavoritePlan)) {
      throw new InvalidFavoritePlansResponseError()
    }
    return plans.data.filter((plan) => ids.has(plan.id))
  },

  async addFavorite(id: number): Promise<void> {
    await api.put(`/api/v1/plans/${id}/favorite`)
  },

  async removeFavorite(id: number): Promise<void> {
    await api.delete(`/api/v1/plans/${id}/favorite`)
  },

  async weatherCheck(id: number): Promise<PlanWeatherCheck> {
    const response = await api.get<PlanWeatherCheck>(
      `/api/v1/plans/${id}/weather-check`,
    )
    return response.data
  },

  async createShare(id: number): Promise<PlanShareStatus> {
    const response = await api.post<PlanShareStatus>(
      `/api/v1/plans/${id}/share`,
    )
    return response.data
  },

  async getShare(id: number): Promise<PlanShareStatus> {
    const response = await api.get<PlanShareStatus>(
      `/api/v1/plans/${id}/share`,
    )
    return response.data
  },

  async revokeShare(id: number): Promise<void> {
    await api.delete(`/api/v1/plans/${id}/share`)
  },

  async getSharedPlan(token: string): Promise<SharedPlan> {
    const response = await publicApi.get<SharedPlan>(
      `/api/v1/shared/plans/${encodeURIComponent(token)}`,
    )
    return response.data
  },

  async listMembers(id: number): Promise<PlanMember[]> {
    const response = await api.get<PlanMember[]>(`/api/v1/plans/${id}/members`)
    return response.data
  },

  async inviteMember(id: number, email: string): Promise<PlanMember> {
    const response = await api.post<PlanMember>(`/api/v1/plans/${id}/members`, { email })
    return response.data
  },

  async removeMember(id: number, userId: number): Promise<void> {
    await api.delete(`/api/v1/plans/${id}/members/${userId}`)
  },

  async leave(id: number): Promise<void> {
    await api.delete(`/api/v1/plans/${id}/members/me`)
  },

  async listInvitations(): Promise<PlanInvitation[]> {
    const response = await api.get<PlanInvitation[]>('/api/v1/plan-invitations')
    return response.data
  },

  async acceptInvitation(id: number): Promise<void> {
    await api.post(`/api/v1/plan-invitations/${id}/accept`)
  },

  async rejectInvitation(id: number): Promise<void> {
    await api.post(`/api/v1/plan-invitations/${id}/reject`)
  },
}
