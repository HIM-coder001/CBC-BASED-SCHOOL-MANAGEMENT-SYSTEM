import { useCallback, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import {
  Bus, Plus, MapPin, Users, Eye, Phone, UserPlus, UserCheck,
} from 'lucide-react'
import {
  Card, Button, Input, Modal, EmptyState, SkeletonTable, Skeleton, PageHeader, Badge, StatCard,
} from '../components/ui'
import Pagination from '../components/Pagination'
import {
  DetailDrawer, DirectorySearch, ErrorBanner, InfoField, PersonAvatar, SearchSelect, StudentPicker,
} from '../components/directory'
import { transportAPI, apiErrorMessage } from '../api'
import { notifySuccess } from '../utils/toast'
import { useAuthStore } from '../store'

const PAGE_SIZE = 8
const EMPTY_ROUTE_FORM = { name: '', zone: '', fee: '', vehicleId: '' }
const EMPTY_ASSIGN_FORM = { studentId: '', routeId: '', pickupPoint: '' }
const EMPTY_DRIVER_FORM = { fullName: '', phone: '', licenseNo: '' }
const EMPTY_VEHICLE_FORM = { plateNumber: '', capacity: '', driverId: '' }

const formatKes = (value) =>
  `KES ${Number(value || 0).toLocaleString('en-KE', { maximumFractionDigits: 0 })}`

export default function Transport() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'ADMIN'

  const [routes, setRoutes] = useState([])
  const [drivers, setDrivers] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState('')

  const [tab, setTab] = useState('routes')
  const [search, setSearch] = useState('')
  const [driverSearch, setDriverSearch] = useState('')
  const [vehicleSearch, setVehicleSearch] = useState('')
  const [page, setPage] = useState(1)

  const [selectedRouteId, setSelectedRouteId] = useState(null)

  const [routeModal, setRouteModal] = useState(false)
  const [routeForm, setRouteForm] = useState(EMPTY_ROUTE_FORM)
  const [routeError, setRouteError] = useState('')
  const [savingRoute, setSavingRoute] = useState(false)

  const [assignModal, setAssignModal] = useState(false)
  const [assignForm, setAssignForm] = useState(EMPTY_ASSIGN_FORM)
  const [assignError, setAssignError] = useState('')
  const [assigning, setAssigning] = useState(false)

  const [driverModal, setDriverModal] = useState(false)
  const [driverForm, setDriverForm] = useState(EMPTY_DRIVER_FORM)
  const [driverError, setDriverError] = useState('')
  const [savingDriver, setSavingDriver] = useState(false)

  const [vehicleModal, setVehicleModal] = useState(false)
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE_FORM)
  const [vehicleError, setVehicleError] = useState('')
  const [savingVehicle, setSavingVehicle] = useState(false)

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setPageError('')
    const requests = [transportAPI.getRoutes()]
    if (isAdmin) requests.push(transportAPI.getDrivers(), transportAPI.getVehicles())
    const results = await Promise.allSettled(requests)

    const routesRes = results[0]
    if (routesRes.status === 'fulfilled') {
      setRoutes(routesRes.value.data?.data ?? [])
    }
    if (isAdmin) {
      if (results[1]?.status === 'fulfilled') setDrivers(results[1].value.data?.data ?? [])
      if (results[2]?.status === 'fulfilled') setVehicles(results[2].value.data?.data ?? [])
    } else {
      setDrivers([])
      setVehicles([])
    }

    const failed = results.find(result => result.status === 'rejected')
    if (failed) setPageError(apiErrorMessage(failed.reason, 'Failed to load transport data.'))
    if (!silent) setLoading(false)
  }, [isAdmin])

  useEffect(() => { load() }, [load])
  useEffect(() => { setPage(1) }, [tab, search, driverSearch, vehicleSearch])

  const selectedRoute = useMemo(
    () => routes.find(route => route.id === selectedRouteId) ?? null,
    [routes, selectedRouteId],
  )

  const stats = useMemo(() => {
    const assignedCount = routes.reduce((sum, route) => sum + (route.students?.length ?? 0), 0)
    const routeVehicles = routes.map(route => route.vehicle).filter(Boolean)
    const uniqueVehicles = isAdmin
      ? vehicles
      : Array.from(new Map(routeVehicles.map(vehicle => [vehicle.id, vehicle])).values())
    const routeDrivers = routeVehicles.map(vehicle => vehicle.driver).filter(Boolean)
    const uniqueDrivers = isAdmin
      ? drivers
      : Array.from(new Map(routeDrivers.map(driver => [driver.id, driver])).values())
    const capacity = uniqueVehicles.reduce((sum, vehicle) => sum + Number(vehicle.capacity || 0), 0)
    return {
      routes: routes.length,
      zoned: routes.filter(route => route.zone).length,
      assignedCount,
      vehicles: uniqueVehicles.length,
      drivers: uniqueDrivers.length,
      capacity,
    }
  }, [routes, isAdmin, vehicles, drivers])

  const filteredRoutes = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return routes
    return routes.filter(route => {
      const learnerText = (route.students ?? [])
        .map(entry => `${entry.student?.fullName ?? ''} ${entry.student?.admissionNo ?? ''} ${entry.pickupPoint ?? ''}`)
        .join(' ')
      return [
        route.name,
        route.zone,
        route.vehicle?.plateNumber,
        route.vehicle?.driver?.fullName,
        learnerText,
      ].filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [routes, search])

  const filteredDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase()
    if (!q) return drivers
    return drivers.filter(driver =>
      [driver.fullName, driver.phone, driver.licenseNo].filter(Boolean).join(' ').toLowerCase().includes(q))
  }, [drivers, driverSearch])

  const filteredVehicles = useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase()
    if (!q) return vehicles
    return vehicles.filter(vehicle =>
      [vehicle.plateNumber, vehicle.capacity, vehicle.driver?.fullName, vehicle.driver?.phone]
        .filter(Boolean).join(' ').toLowerCase().includes(q))
  }, [vehicles, vehicleSearch])

  const pageTotal = tab === 'routes'
    ? filteredRoutes.length
    : tab === 'drivers' ? filteredDrivers.length : filteredVehicles.length
  const pageItems = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    if (tab === 'routes') return filteredRoutes.slice(start, start + PAGE_SIZE)
    if (tab === 'drivers') return filteredDrivers.slice(start, start + PAGE_SIZE)
    return filteredVehicles.slice(start, start + PAGE_SIZE)
  }, [tab, page, filteredRoutes, filteredDrivers, filteredVehicles])

  const routeOptions = useMemo(
    () => routes.map(route => ({
      value: String(route.id),
      label: route.name,
      sublabel: [route.zone, formatKes(route.fee)].filter(Boolean).join(' · '),
    })),
    [routes],
  )
  const vehicleOptions = useMemo(
    () => [
      { value: '', label: 'No vehicle assigned' },
      ...vehicles.map(vehicle => ({
        value: String(vehicle.id),
        label: vehicle.plateNumber,
        sublabel: [vehicle.capacity ? `${vehicle.capacity} seats` : '', vehicle.driver?.fullName]
          .filter(Boolean).join(' · '),
      })),
    ],
    [vehicles],
  )
  const driverOptions = useMemo(
    () => [
      { value: '', label: 'No driver assigned' },
      ...drivers.map(driver => ({
        value: String(driver.id),
        label: driver.fullName,
        sublabel: [driver.phone, driver.licenseNo].filter(Boolean).join(' · '),
      })),
    ],
    [drivers],
  )

  const openRouteModal = () => {
    setRouteForm(EMPTY_ROUTE_FORM)
    setRouteError('')
    setRouteModal(true)
  }

  const openAssignModal = (routeId = '') => {
    setAssignForm({ ...EMPTY_ASSIGN_FORM, routeId: routeId ? String(routeId) : '' })
    setAssignError('')
    setAssignModal(true)
  }

  const openDriverModal = () => {
    setDriverForm(EMPTY_DRIVER_FORM)
    setDriverError('')
    setDriverModal(true)
  }

  const openVehicleModal = () => {
    setVehicleForm(EMPTY_VEHICLE_FORM)
    setVehicleError('')
    setVehicleModal(true)
  }

  const handleCreateRoute = async (event) => {
    event.preventDefault()
    const name = routeForm.name.trim()
    if (!name) {
      setRouteError('Route name is required.')
      return
    }
    const feeValue = routeForm.fee === '' ? 0 : Number(routeForm.fee)
    if (!Number.isFinite(feeValue) || feeValue < 0) {
      setRouteError('Fee must be a valid amount of 0 or more.')
      return
    }
    setSavingRoute(true)
    setRouteError('')
    try {
      await transportAPI.createRoute({
        name,
        zone: routeForm.zone.trim() || undefined,
        fee: feeValue,
        vehicleId: routeForm.vehicleId ? Number(routeForm.vehicleId) : undefined,
      })
      notifySuccess('Route added.')
      setRouteModal(false)
      await load({ silent: true })
    } catch (err) {
      setRouteError(apiErrorMessage(err, 'Could not create the route.'))
    } finally {
      setSavingRoute(false)
    }
  }

  const handleAssignStudent = async (event) => {
    event.preventDefault()
    if (!assignForm.studentId) {
      setAssignError('Select a learner to assign.')
      return
    }
    if (!assignForm.routeId) {
      setAssignError('Select a route.')
      return
    }
    setAssigning(true)
    setAssignError('')
    try {
      await transportAPI.assignStudent({
        studentId: Number(assignForm.studentId),
        routeId: Number(assignForm.routeId),
        pickupPoint: assignForm.pickupPoint.trim() || undefined,
      })
      notifySuccess('Learner assigned to route.')
      setAssignModal(false)
      await load({ silent: true })
    } catch (err) {
      setAssignError(apiErrorMessage(err, 'Could not assign the learner.'))
    } finally {
      setAssigning(false)
    }
  }

  const handleCreateDriver = async (event) => {
    event.preventDefault()
    const fullName = driverForm.fullName.trim()
    const phone = driverForm.phone.trim()
    if (fullName.length < 2) {
      setDriverError('Enter the driver\'s full name.')
      return
    }
    if (!phone) {
      setDriverError('Phone number is required.')
      return
    }
    setSavingDriver(true)
    setDriverError('')
    try {
      await transportAPI.createDriver({
        fullName,
        phone,
        licenseNo: driverForm.licenseNo.trim() || undefined,
      })
      notifySuccess('Driver added.')
      setDriverModal(false)
      await load({ silent: true })
    } catch (err) {
      setDriverError(apiErrorMessage(err, 'Could not add the driver.'))
    } finally {
      setSavingDriver(false)
    }
  }

  const handleCreateVehicle = async (event) => {
    event.preventDefault()
    const plateNumber = vehicleForm.plateNumber.trim()
    if (!plateNumber) {
      setVehicleError('Plate number is required.')
      return
    }
    let capacity
    if (vehicleForm.capacity !== '') {
      capacity = Number(vehicleForm.capacity)
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000) {
        setVehicleError('Capacity must be a whole number between 1 and 1000.')
        return
      }
    }
    setSavingVehicle(true)
    setVehicleError('')
    try {
      await transportAPI.createVehicle({
        plateNumber,
        capacity,
        driverId: vehicleForm.driverId ? Number(vehicleForm.driverId) : undefined,
      })
      notifySuccess('Vehicle added.')
      setVehicleModal(false)
      await load({ silent: true })
    } catch (err) {
      setVehicleError(apiErrorMessage(err, 'Could not add the vehicle.'))
    } finally {
      setSavingVehicle(false)
    }
  }

  const tabs = isAdmin
    ? [
        { id: 'routes', label: 'Routes', count: routes.length },
        { id: 'drivers', label: 'Drivers', count: drivers.length },
        { id: 'vehicles', label: 'Vehicles', count: vehicles.length },
      ]
    : [{ id: 'routes', label: 'Routes', count: routes.length }]

  const activeSearch = tab === 'routes' ? search : tab === 'drivers' ? driverSearch : vehicleSearch
  const activeSearchPlaceholder = tab === 'routes'
    ? 'Search routes, zones, vehicles, learners…'
    : tab === 'drivers' ? 'Search drivers by name, phone or licence…' : 'Search vehicles by plate, driver…'
  const setActiveSearch = (value) => {
    if (tab === 'routes') setSearch(value)
    else if (tab === 'drivers') setDriverSearch(value)
    else setVehicleSearch(value)
  }

  const passengers = selectedRoute?.students ?? []

  return (
    <Layout>
    <div className="space-y-6">
      <PageHeader
        title="Transport"
        subtitle="Routes, vehicles, drivers, and learner assignments"
        actions={isAdmin && (
          <>
            <Button variant="secondary" className="inline-flex items-center gap-2" onClick={() => openAssignModal()}>
              <UserPlus className="h-4 w-4" />
              Assign Learner
            </Button>
            <Button className="inline-flex items-center gap-2" onClick={openRouteModal}>
              <Plus className="h-4 w-4" />
              New Route
            </Button>
          </>
        )}
      />

      <ErrorBanner onClose={() => setPageError('')}>{pageError}</ErrorBanner>

      {loading ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-[76px]" />
            ))}
          </div>
          <Card>
            <SkeletonTable rows={5} cols={4} />
          </Card>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Routes"
              value={stats.routes}
              icon={MapPin}
              color="brand"
              trend={`${stats.zoned} with a zone`}
            />
            <StatCard
              title="Learners Assigned"
              value={stats.assignedCount}
              icon={Users}
              color="emerald"
              trend={`across ${stats.routes} route${stats.routes === 1 ? '' : 's'}`}
            />
            <StatCard
              title="Vehicles"
              value={stats.vehicles}
              icon={Bus}
              color="violet"
              trend={stats.capacity ? `${stats.capacity} seats total` : 'No capacity set'}
            />
            <StatCard
              title="Drivers"
              value={stats.drivers}
              icon={UserCheck}
              color="amber"
              trend="Registered drivers"
            />
          </div>

          <Card>
            <div className="flex flex-col gap-4 border-b border-surface-200 pb-4">
              <div className="flex flex-wrap items-center gap-2">
                {tabs.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                      tab === item.id
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'bg-surface-100 text-slate-600 hover:bg-surface-200'
                    }`}
                  >
                    {item.label}
                    <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                      tab === item.id ? 'bg-white/20 text-white' : 'bg-white text-slate-500'
                    }`}>
                      {item.count}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <DirectorySearch
                  value={activeSearch}
                  onChange={setActiveSearch}
                  placeholder={activeSearchPlaceholder}
                  className="sm:max-w-sm"
                />
                {isAdmin && tab === 'drivers' && (
                  <Button size="sm" className="inline-flex items-center gap-2 self-start sm:self-auto" onClick={openDriverModal}>
                    <Plus className="h-4 w-4" />
                    Add Driver
                  </Button>
                )}
                {isAdmin && tab === 'vehicles' && (
                  <Button size="sm" className="inline-flex items-center gap-2 self-start sm:self-auto" onClick={openVehicleModal}>
                    <Plus className="h-4 w-4" />
                    Add Vehicle
                  </Button>
                )}
              </div>
            </div>

            <div className="pt-4">
              {tab === 'routes' && (
                pageItems.length === 0 ? (
                  <EmptyState
                    icon={Bus}
                    title={search.trim() ? 'No routes match your search' : 'No transport routes yet'}
                    description={search.trim()
                      ? 'Try a different route name, zone, learner or vehicle.'
                      : 'Create a route, add vehicles and drivers, then assign learners to it.'}
                    action={isAdmin && !search.trim() && (
                      <Button className="inline-flex items-center gap-2" onClick={openRouteModal}>
                        <Plus className="h-4 w-4" />
                        New Route
                      </Button>
                    )}
                  />
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                            <th className="pb-3 pr-4 font-semibold">Route</th>
                            <th className="pb-3 pr-4 font-semibold">Zone</th>
                            <th className="pb-3 pr-4 font-semibold">Fee</th>
                            <th className="pb-3 pr-4 font-semibold">Vehicle / Driver</th>
                            <th className="pb-3 pr-4 font-semibold">Learners</th>
                            <th className="pb-3 text-right font-semibold">View</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100">
                          {pageItems.map(route => (
                            <tr
                              key={route.id}
                              onClick={() => setSelectedRouteId(route.id)}
                              className="cursor-pointer transition-colors hover:bg-surface-50"
                            >
                              <td className="py-3.5 pr-4">
                                <div className="flex items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                                    <Bus className="h-4 w-4" />
                                  </span>
                                  <span className="font-medium text-slate-800">{route.name}</span>
                                </div>
                              </td>
                              <td className="py-3.5 pr-4 text-slate-600">
                                {route.zone || <span className="text-slate-300">—</span>}
                              </td>
                              <td className="py-3.5 pr-4 font-medium text-slate-700">{formatKes(route.fee)}</td>
                              <td className="py-3.5 pr-4">
                                {route.vehicle ? (
                                  <div>
                                    <p className="font-medium text-slate-700">{route.vehicle.plateNumber}</p>
                                    <p className="text-xs text-slate-400">
                                      {route.vehicle.driver?.fullName || 'No driver assigned'}
                                    </p>
                                  </div>
                                ) : (
                                  <Badge variant="gray">Unassigned</Badge>
                                )}
                              </td>
                              <td className="py-3.5 pr-4">
                                <Badge variant={route.students?.length ? 'brand' : 'gray'}>
                                  {route.students?.length ?? 0} learner{route.students?.length === 1 ? '' : 's'}
                                </Badge>
                              </td>
                              <td className="py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={(event) => { event.stopPropagation(); setSelectedRouteId(route.id) }}
                                  aria-label={`View ${route.name}`}
                                  className="inline-flex items-center justify-center rounded-lg p-2 text-slate-400 transition-colors hover:bg-surface-100 hover:text-brand-600"
                                >
                                  <Eye className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="space-y-3 md:hidden">
                      {pageItems.map(route => (
                        <button
                          key={route.id}
                          type="button"
                          onClick={() => setSelectedRouteId(route.id)}
                          className="w-full rounded-xl border border-surface-200 bg-white p-4 text-left transition-colors hover:border-brand-200 hover:bg-surface-50"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                                <Bus className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-800">{route.name}</p>
                                <p className="truncate text-xs text-slate-400">{route.zone || 'No zone set'}</p>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-700">
                              {formatKes(route.fee)}
                            </span>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1 rounded-full bg-surface-100 px-2.5 py-1">
                              <Users className="h-3.5 w-3.5" />
                              {route.students?.length ?? 0} learner{route.students?.length === 1 ? '' : 's'}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-surface-100 px-2.5 py-1">
                              <Bus className="h-3.5 w-3.5" />
                              {route.vehicle?.plateNumber || 'No vehicle'}
                            </span>
                          </div>
                          {route.vehicle?.driver && (
                            <p className="mt-2 text-xs text-slate-400">Driver: {route.vehicle.driver.fullName}</p>
                          )}
                        </button>
                      ))}
                    </div>
                  </>
                )
              )}

              {tab === 'drivers' && (
                pageItems.length === 0 ? (
                  <EmptyState
                    icon={UserCheck}
                    title={driverSearch.trim() ? 'No drivers match your search' : 'No drivers yet'}
                    description={driverSearch.trim()
                      ? 'Try a different name, phone number or licence number.'
                      : 'Add drivers so they can be assigned to school vehicles.'}
                    action={isAdmin && !driverSearch.trim() && (
                      <Button className="inline-flex items-center gap-2" onClick={openDriverModal}>
                        <Plus className="h-4 w-4" />
                        Add Driver
                      </Button>
                    )}
                  />
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                            <th className="pb-3 pr-4 font-semibold">Driver</th>
                            <th className="pb-3 pr-4 font-semibold">Phone</th>
                            <th className="pb-3 pr-4 font-semibold">Licence No.</th>
                            <th className="pb-3 font-semibold">Vehicles</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100">
                          {pageItems.map(driver => (
                            <tr key={driver.id} className="transition-colors hover:bg-surface-50">
                              <td className="py-3.5 pr-4">
                                <div className="flex items-center gap-3">
                                  <PersonAvatar name={driver.fullName} size="sm" />
                                  <span className="font-medium text-slate-800">{driver.fullName}</span>
                                </div>
                              </td>
                              <td className="py-3.5 pr-4 text-slate-600">{driver.phone || '—'}</td>
                              <td className="py-3.5 pr-4 text-slate-600">{driver.licenseNo || '—'}</td>
                              <td className="py-3.5">
                                <Badge variant={driver.vehicles?.length ? 'brand' : 'gray'}>
                                  {driver.vehicles?.length ?? 0} vehicle{driver.vehicles?.length === 1 ? '' : 's'}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="space-y-3 md:hidden">
                      {pageItems.map(driver => (
                        <div key={driver.id} className="rounded-xl border border-surface-200 p-4">
                          <div className="flex items-center gap-3">
                            <PersonAvatar name={driver.fullName} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800">{driver.fullName}</p>
                              <p className="text-xs text-slate-400">{driver.licenseNo || 'No licence number'}</p>
                            </div>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="inline-flex items-center gap-1 rounded-full bg-surface-100 px-2.5 py-1">
                              <Phone className="h-3.5 w-3.5" />
                              {driver.phone || 'No phone'}
                            </span>
                            <span className="rounded-full bg-surface-100 px-2.5 py-1">
                              {driver.vehicles?.length ?? 0} vehicle{driver.vehicles?.length === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )
              )}

              {tab === 'vehicles' && (
                pageItems.length === 0 ? (
                  <EmptyState
                    icon={Bus}
                    title={vehicleSearch.trim() ? 'No vehicles match your search' : 'No vehicles yet'}
                    description={vehicleSearch.trim()
                      ? 'Try a different plate number or driver name.'
                      : 'Add school vehicles and link them to drivers or routes.'}
                    action={isAdmin && !vehicleSearch.trim() && (
                      <Button className="inline-flex items-center gap-2" onClick={openVehicleModal}>
                        <Plus className="h-4 w-4" />
                        Add Vehicle
                      </Button>
                    )}
                  />
                ) : (
                  <>
                    <div className="hidden overflow-x-auto md:block">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-surface-200 text-xs uppercase tracking-wide text-slate-400">
                            <th className="pb-3 pr-4 font-semibold">Vehicle</th>
                            <th className="pb-3 pr-4 font-semibold">Capacity</th>
                            <th className="pb-3 font-semibold">Driver</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-100">
                          {pageItems.map(vehicle => (
                            <tr key={vehicle.id} className="transition-colors hover:bg-surface-50">
                              <td className="py-3.5 pr-4">
                                <div className="flex items-center gap-3">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                                    <Bus className="h-4 w-4" />
                                  </span>
                                  <span className="font-medium text-slate-800">{vehicle.plateNumber}</span>
                                </div>
                              </td>
                              <td className="py-3.5 pr-4 text-slate-600">
                                {vehicle.capacity ? `${vehicle.capacity} seats` : '—'}
                              </td>
                              <td className="py-3.5">
                                {vehicle.driver ? (
                                  <div>
                                    <p className="font-medium text-slate-700">{vehicle.driver.fullName}</p>
                                    <p className="text-xs text-slate-400">{vehicle.driver.phone}</p>
                                  </div>
                                ) : (
                                  <Badge variant="gray">No driver</Badge>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="space-y-3 md:hidden">
                      {pageItems.map(vehicle => (
                        <div key={vehicle.id} className="rounded-xl border border-surface-200 p-4">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                              <Bus className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-slate-800">{vehicle.plateNumber}</p>
                              <p className="text-xs text-slate-400">
                                {vehicle.capacity ? `${vehicle.capacity} seats` : 'Capacity not set'}
                              </p>
                            </div>
                          </div>
                          <p className="mt-3 text-xs text-slate-500">
                            Driver: {vehicle.driver?.fullName || 'Not assigned'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </>
                )
              )}

              {pageTotal > PAGE_SIZE && (
                <Pagination
                  totalItems={pageTotal}
                  currentPage={page}
                  pageSize={PAGE_SIZE}
                  onPageChange={setPage}
                />
              )}
            </div>
          </Card>
        </>
      )}

      <DetailDrawer
        open={Boolean(selectedRoute)}
        onClose={() => setSelectedRouteId(null)}
        title={selectedRoute?.name || 'Route'}
        subtitle={selectedRoute?.zone || 'No zone set'}
        leading={(
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Bus className="h-5 w-5" />
          </span>
        )}
        footer={selectedRoute && (
          <>
            <Button variant="secondary" onClick={() => setSelectedRouteId(null)}>Close</Button>
            {isAdmin && (
              <Button className="inline-flex items-center gap-2" onClick={() => openAssignModal(selectedRoute.id)}>
                <UserPlus className="h-4 w-4" />
                Assign Learner
              </Button>
            )}
          </>
        )}
      >
        {selectedRoute && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <InfoField label="Zone">{selectedRoute.zone || null}</InfoField>
              <InfoField label="Fee">{formatKes(selectedRoute.fee)}</InfoField>
              <InfoField label="Vehicle">
                {selectedRoute.vehicle ? selectedRoute.vehicle.plateNumber : null}
              </InfoField>
              <InfoField label="Capacity">
                {selectedRoute.vehicle?.capacity ? `${selectedRoute.vehicle.capacity} seats` : null}
              </InfoField>
              <InfoField label="Driver">
                {selectedRoute.vehicle?.driver?.fullName || null}
              </InfoField>
              <InfoField label="Driver phone">
                {selectedRoute.vehicle?.driver?.phone || null}
              </InfoField>
            </div>

            <div>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-800">
                  Learners on this route
                </h3>
                <Badge variant={passengers.length ? 'brand' : 'gray'}>
                  {passengers.length}
                </Badge>
              </div>
              {passengers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-surface-300 px-4 py-8 text-center">
                  <Users className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                  <p className="text-sm font-medium text-slate-600">No learners assigned yet</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Assign learners to this route so they appear on the passenger list.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {passengers.map(entry => {
                    const student = entry.student
                    return (
                      <li
                        key={entry.id ?? entry.studentId}
                        className="flex items-center gap-3 rounded-xl border border-surface-200 px-3 py-2.5"
                      >
                        <PersonAvatar name={student?.fullName} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-800">
                            {student?.fullName || `Learner #${entry.studentId}`}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            {student?.admissionNo || 'No admission no.'}
                            {entry.pickupPoint ? ` · ${entry.pickupPoint}` : ''}
                          </p>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </>
        )}
      </DetailDrawer>

      <Modal
        isOpen={routeModal}
        onClose={() => setRouteModal(false)}
        title="New transport route"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setRouteModal(false)} disabled={savingRoute}>Cancel</Button>,
          <Button key="save" type="submit" form="route-form" disabled={savingRoute}>
            {savingRoute ? 'Saving…' : 'Create Route'}
          </Button>,
        ]}
      >
        <form id="route-form" onSubmit={handleCreateRoute} className="space-y-4">
          <ErrorBanner onClose={() => setRouteError('')}>{routeError}</ErrorBanner>
          <Input
            label="Route name"
            required
            value={routeForm.name}
            onChange={event => setRouteForm(current => ({ ...current, name: event.target.value }))}
            placeholder="e.g. Kasarani – Main Campus"
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Zone"
              value={routeForm.zone}
              onChange={event => setRouteForm(current => ({ ...current, zone: event.target.value }))}
              placeholder="e.g. Kasarani"
            />
            <Input
              label="Fee (KES)"
              type="number"
              min="0"
              step="1"
              value={routeForm.fee}
              onChange={event => setRouteForm(current => ({ ...current, fee: event.target.value }))}
              placeholder="0"
            />
          </div>
          <SearchSelect
            label="Vehicle (optional)"
            value={routeForm.vehicleId}
            onChange={value => setRouteForm(current => ({ ...current, vehicleId: value }))}
            options={vehicleOptions}
            placeholder="Choose a vehicle…"
          />
        </form>
      </Modal>

      <Modal
        isOpen={assignModal}
        onClose={() => setAssignModal(false)}
        title="Assign learner to route"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setAssignModal(false)} disabled={assigning}>Cancel</Button>,
          <Button key="save" type="submit" form="assign-route-form" disabled={assigning}>
            {assigning ? 'Assigning…' : 'Assign Learner'}
          </Button>,
        ]}
      >
        <form id="assign-route-form" onSubmit={handleAssignStudent} className="space-y-4">
          <ErrorBanner onClose={() => setAssignError('')}>{assignError}</ErrorBanner>
          <StudentPicker
            label="Learner"
            required
            value={assignForm.studentId}
            onChange={value => setAssignForm(current => ({ ...current, studentId: value }))}
          />
          <SearchSelect
            label="Route"
            required
            value={assignForm.routeId}
            onChange={value => setAssignForm(current => ({ ...current, routeId: value }))}
            options={routeOptions}
            placeholder="Choose a route…"
          />
          <Input
            label="Pickup point"
            value={assignForm.pickupPoint}
            onChange={event => setAssignForm(current => ({ ...current, pickupPoint: event.target.value }))}
            placeholder="e.g. Kasarani stage"
          />
          <p className="text-xs text-slate-400">
            Each learner belongs to one route. Assigning them again moves them to the selected route.
          </p>
        </form>
      </Modal>

      <Modal
        isOpen={driverModal}
        onClose={() => setDriverModal(false)}
        title="Add driver"
        size="sm"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setDriverModal(false)} disabled={savingDriver}>Cancel</Button>,
          <Button key="save" type="submit" form="driver-form" disabled={savingDriver}>
            {savingDriver ? 'Saving…' : 'Add Driver'}
          </Button>,
        ]}
      >
        <form id="driver-form" onSubmit={handleCreateDriver} className="space-y-4">
          <ErrorBanner onClose={() => setDriverError('')}>{driverError}</ErrorBanner>
          <Input
            label="Full name"
            required
            value={driverForm.fullName}
            onChange={event => setDriverForm(current => ({ ...current, fullName: event.target.value }))}
            placeholder="Driver's full name"
          />
          <Input
            label="Phone"
            required
            value={driverForm.phone}
            onChange={event => setDriverForm(current => ({ ...current, phone: event.target.value }))}
            placeholder="e.g. 0712 345 678"
          />
          <Input
            label="Licence number"
            value={driverForm.licenseNo}
            onChange={event => setDriverForm(current => ({ ...current, licenseNo: event.target.value }))}
            placeholder="Optional"
          />
        </form>
      </Modal>

      <Modal
        isOpen={vehicleModal}
        onClose={() => setVehicleModal(false)}
        title="Add vehicle"
        size="sm"
        actions={[
          <Button key="cancel" variant="secondary" onClick={() => setVehicleModal(false)} disabled={savingVehicle}>Cancel</Button>,
          <Button key="save" type="submit" form="vehicle-form" disabled={savingVehicle}>
            {savingVehicle ? 'Saving…' : 'Add Vehicle'}
          </Button>,
        ]}
      >
        <form id="vehicle-form" onSubmit={handleCreateVehicle} className="space-y-4">
          <ErrorBanner onClose={() => setVehicleError('')}>{vehicleError}</ErrorBanner>
          <Input
            label="Plate number"
            required
            value={vehicleForm.plateNumber}
            onChange={event => setVehicleForm(current => ({ ...current, plateNumber: event.target.value }))}
            placeholder="e.g. KDA 123B"
          />
          <Input
            label="Capacity"
            type="number"
            min="1"
            max="1000"
            step="1"
            value={vehicleForm.capacity}
            onChange={event => setVehicleForm(current => ({ ...current, capacity: event.target.value }))}
            placeholder="Number of seats"
          />
          <SearchSelect
            label="Driver (optional)"
            value={vehicleForm.driverId}
            onChange={value => setVehicleForm(current => ({ ...current, driverId: value }))}
            options={driverOptions}
            placeholder="Choose a driver…"
          />
        </form>
      </Modal>
    </div>
    </Layout>
  )
}
