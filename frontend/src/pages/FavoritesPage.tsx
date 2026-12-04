import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { getApiErrorMessage } from '../api/errors'
import { favoritesApi } from '../api/favorites'
import { InvalidFavoritePlansResponseError, plansApi, type FavoritePlan } from '../api/plans'
import { ConfirmModal } from '../components/ConfirmModal'
import { FavoritePlansBoundary } from '../components/FavoritePlansBoundary'
import { EmptyState, ErrorMessage, LoadingState } from '../components/Feedback'
import { Icon } from '../components/Icon'
import { Modal } from '../components/Modal'
import { PageHeader } from '../components/PageHeader'
import { useToast } from '../context/ToastContext'
import type { Favorite, FavoriteInput } from '../types'

const emptyFavorite = (): FavoriteInput => ({
  ciudad: '',
  pais: '',
  latitud: 0,
  longitud: 0,
})

function FavoritePlansSection() {
  const [favoritePlans, setFavoritePlans] = useState<FavoritePlan[]>([])
  const [plansLoading, setPlansLoading] = useState(true)
  const [planLoadError, setPlanLoadError] = useState('')
  const [planError, setPlanError] = useState('')
  const [removingPlanId, setRemovingPlanId] = useState<number | null>(null)

  const loadFavoritePlans = useCallback(async () => {
    setPlansLoading(true)
    setPlanLoadError('')
    try {
      setFavoritePlans(await plansApi.listFavorites())
    } catch (requestError) {
      setPlanLoadError(requestError instanceof InvalidFavoritePlansResponseError
        ? requestError.message
        : getApiErrorMessage(requestError))
    } finally {
      setPlansLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadFavoritePlans()
  }, [loadFavoritePlans])

  async function removeFavoritePlan(id: number) {
    if (removingPlanId !== null) return
    setRemovingPlanId(id)
    setPlanError('')
    try {
      await plansApi.removeFavorite(id)
      setFavoritePlans((current) => current.filter((plan) => plan.id !== id))
    } catch (requestError) {
      setPlanError(getApiErrorMessage(requestError))
    } finally {
      setRemovingPlanId(null)
    }
  }

  return (
    <section className="data-section favorites-section" aria-label="Planes favoritos">
      <div className="list-heading">
        <h2>Planes favoritos <span className="count-badge">{favoritePlans.length}</span></h2>
      </div>
      {planError && <ErrorMessage message={planError} />}
      {plansLoading ? (
        <LoadingState label="Cargando planes favoritos..." />
      ) : planLoadError ? (
        <div>
          <ErrorMessage message={`No se pudieron cargar los planes favoritos: ${planLoadError}`} />
          <button className="text-button" type="button" onClick={() => void loadFavoritePlans()}>
            Reintentar
          </button>
        </div>
      ) : favoritePlans.length === 0 ? (
        <EmptyState title="No tienes planes favoritos todavía." description="Marca un plan para guardarlo aquí." />
      ) : (
        <div className="plan-list">
          {favoritePlans.map((plan) => (
            <article className="plan-card" key={plan.id}>
              <div className="plan-summary">
                <div className="plan-card-top">
                  <span className="date-chip"><Icon name="calendar" size={14} />{plan.fecha || 'Sin fecha'}</span>
                  <span className={`status-badge${plan.estado ? ` status-${plan.estado.toLowerCase()}` : ''}`}>
                    {plan.estado ? plan.estado.charAt(0) + plan.estado.slice(1).toLowerCase() : 'Sin estado'}
                  </span>
                </div>
                <h3>{plan.titulo || 'Plan sin título'}</h3>
                <p className="plan-location">
                  <Icon name="pin" size={15} />{plan.ciudad || 'Sin ciudad'}<span aria-hidden="true">·</span>{plan.tipoActividad || 'Sin actividad'}
                </p>
              </div>
              <button
                className="text-button plan-favorite-button"
                type="button"
                aria-label={`Quitar de favoritos: ${plan.titulo || 'Plan sin título'}`}
                aria-pressed="true"
                disabled={removingPlanId !== null}
                onClick={() => void removeFavoritePlan(plan.id)}
              >
                <span aria-hidden="true">★</span>
                {removingPlanId === plan.id && 'Guardando...'}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

export function FavoritesPage() {
  const { showToast } = useToast()
  const [favorites, setFavorites] = useState<Favorite[]>([])
  const [form, setForm] = useState<FavoriteInput>(emptyFavorite)
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [loadingFavoriteId, setLoadingFavoriteId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [deleteFavorite, setDeleteFavorite] = useState<Favorite | null>(null)

  const loadFavorites = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const result = await favoritesApi.list()
      if (!Array.isArray(result)) {
        setLoadError('La respuesta de destinos favoritos no tiene el formato esperado.')
        return
      }
      setFavorites(result)
    } catch (requestError) {
      setLoadError(getApiErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadFavorites()
  }, [loadFavorites])

  function resetForm() {
    setForm(emptyFavorite())
    setLatitude('')
    setLongitude('')
    setEditingId(null)
  }

  function openCreate() {
    resetForm()
    setError('')
    setFormOpen(true)
  }

  function closeForm() {
    if (saving) return
    setFormOpen(false)
    setError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const latitud = Number(latitude)
    const longitud = Number(longitude)
    if (
      !Number.isFinite(latitud) ||
      !Number.isFinite(longitud) ||
      latitud < -90 ||
      latitud > 90 ||
      longitud < -180 ||
      longitud > 180
    ) {
      setError('Ingresa una latitud entre -90 y 90 y una longitud entre -180 y 180.')
      return
    }

    setSaving(true)
    setError('')
    try {
      const updating = editingId !== null
      const input = { ...form, latitud, longitud }
      if (editingId === null) {
        await favoritesApi.create(input)
      } else {
        await favoritesApi.update(editingId, input)
      }
      setFormOpen(false)
      resetForm()
      showToast(updating ? 'Favorito guardado correctamente.' : 'Favorito agregado correctamente.')
      await loadFavorites()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function beginEdit(id: number) {
    setError('')
    setLoadingFavoriteId(id)
    try {
      const favorite = await favoritesApi.get(id)
      setForm({
        ciudad: favorite.ciudad,
        pais: favorite.pais,
        latitud: favorite.latitud,
        longitud: favorite.longitud,
      })
      setLatitude(String(favorite.latitud))
      setLongitude(String(favorite.longitud))
      setEditingId(favorite.id)
      setFormOpen(true)
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
    } finally {
      setLoadingFavoriteId(null)
    }
  }

  async function confirmRemove() {
    if (!deleteFavorite) return
    setRemoving(true)
    setError('')
    try {
      await favoritesApi.remove(deleteFavorite.id)
      setDeleteFavorite(null)
      showToast('Favorito eliminado correctamente.')
      await loadFavorites()
    } catch (requestError) {
      setError(getApiErrorMessage(requestError))
      setDeleteFavorite(null)
    } finally {
      setRemoving(false)
    }
  }

  return (
    <section>
      <PageHeader
        title="Favoritos"
        description="Consulta tus planes y destinos guardados."
        action={
          <button className="button button-primary" type="button" onClick={openCreate}>
            <Icon name="plus" size={17} /> Agregar destino
          </button>
        }
      />

      {error && <ErrorMessage message={error} />}
      {loadError && <ErrorMessage message={loadError} />}
      <FavoritePlansBoundary>
        <FavoritePlansSection />
      </FavoritePlansBoundary>

      <section className="data-section favorites-section" aria-label="Destinos favoritos">
        <div className="list-heading">
          <h2>Destinos favoritos <span className="count-badge">{favorites.length}</span></h2>
          {!loading && favorites.length > 0 && (
            <button className="button button-quiet" onClick={() => void loadFavorites()} type="button" disabled={loading}>
              Actualizar
            </button>
          )}
        </div>
        {loading ? (
          <LoadingState label="Cargando favoritos..." />
        ) : loadError ? null : favorites.length === 0 ? (
          <EmptyState
            title="Aún no tienes destinos favoritos"
            description="Agrega una ciudad para tenerla a mano."
          />
        ) : (
          <div className="favorite-grid">
            {favorites.map((favorite) => (
              <article className="favorite-card" key={favorite.id}>
                <div className="favorite-heading">
                  <span className="favorite-icon"><Icon name="pin" size={18} /></span>
                  <div>
                    <h3>{favorite.ciudad}</h3>
                    <p>{favorite.pais}</p>
                  </div>
                </div>
                <dl className="coordinate-list">
                  <div><dt>Latitud</dt><dd>{favorite.latitud}</dd></div>
                  <div><dt>Longitud</dt><dd>{favorite.longitud}</dd></div>
                </dl>
                <div className="card-actions">
                  <button
                    className="text-button"
                    onClick={() => void beginEdit(favorite.id)}
                    type="button"
                    disabled={loadingFavoriteId === favorite.id}
                  >
                    <Icon name="edit" size={15} />{loadingFavoriteId === favorite.id ? 'Cargando...' : 'Editar'}
                  </button>
                  <button className="text-button danger-text" onClick={() => setDeleteFavorite(favorite)} type="button">
                    <Icon name="trash" size={15} />Eliminar
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={formOpen}
        title={editingId === null ? 'Agregar destino favorito' : 'Editar destino'}
        onClose={closeForm}
        closeOnOverlay={!saving}
        footer={
          <>
            <button className="button button-secondary" type="button" onClick={closeForm} disabled={saving}>Cancelar</button>
            <button className="button button-primary" type="submit" form="favorite-form" disabled={saving}>
              {saving ? 'Guardando...' : editingId === null ? 'Guardar destino' : 'Guardar cambios'}
            </button>
          </>
        }
      >
        {error && <ErrorMessage message={error} />}
        <form id="favorite-form" className="form-stack" onSubmit={handleSubmit}>
          <label>
            Ciudad
            <input
              value={form.ciudad}
              onChange={(event) => setForm((current) => ({ ...current, ciudad: event.target.value }))}
              maxLength={100}
              required
            />
          </label>
          <label>
            País
            <input
              value={form.pais}
              onChange={(event) => setForm((current) => ({ ...current, pais: event.target.value }))}
              maxLength={100}
              required
            />
          </label>
          <div className="form-row">
            <label>
              Latitud
              <input
                type="number"
                min="-90"
                max="90"
                step="any"
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
                required
              />
            </label>
            <label>
              Longitud
              <input
                type="number"
                min="-180"
                max="180"
                step="any"
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
                required
              />
            </label>
          </div>
          <p className="field-hint">Usa las coordenadas del lugar para identificarlo con precisión.</p>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteFavorite !== null}
        title="Eliminar destino"
        message={deleteFavorite ? `¿Quieres eliminar ${deleteFavorite.ciudad}, ${deleteFavorite.pais} de tus favoritos?` : ''}
        loading={removing}
        onConfirm={() => void confirmRemove()}
        onClose={() => setDeleteFavorite(null)}
      />
    </section>
  )
}
