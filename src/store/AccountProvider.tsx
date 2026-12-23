import { useReminders } from '../features/settings/useReminders'
import { TripRealtimeClient } from '../api/realtime'
import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react'
import { AppState } from 'react-native'
import NetInfo from '@react-native-community/netinfo'
import { openDatabaseAsync } from 'expo-sqlite'
import { useStore } from 'zustand'
import { api, apiBaseUrl } from '../api'
import { uuid } from '../features/auth/storage'
import { accountRepository } from '../storage/account'
import { createAccountSync } from '../storage/sync'
import { useAuthStore } from './authStore'

type Engine = ReturnType<typeof createAccountSync>
const Context = createContext<{ engine: Engine; reminders: ReturnType<typeof useReminders>; online: boolean; realtime: boolean; userId: string } | null>(null)
export const useAccount = () => useContext(Context)

let connection: ReturnType<typeof openDatabaseAsync> | undefined

export function AccountProvider({ children, interests }: PropsWithChildren<{ interests?: string[] }>) {
  const userId = useAuthStore(s => s.session?.user.id)
  const [online, setOnline] = useState(false)
  const engine = useMemo(() => {
    const connect = async () => {
      connection ??= openDatabaseAsync('travelmate_accounts.db').catch(error => {
        connection = undefined
        throw error
      })
      return accountRepository(await connection, apiBaseUrl + ':' + userId)
    }
    return createAccountSync({
      read: async () => (await connect()).read(),
      write: async data => (await connect()).write(data),
    }, api.sync, uuid, () => !!userId && useAuthStore.getState().session?.user.id === userId)
  }, [userId])
  const reminders = useReminders(engine, userId)
  const [realtime, setRealtime] = useState(false)
  const tripId = useStore(engine.store, s => s.data?.selectedId)
  useEffect(() => {
    if (!userId || !online || !tripId) return
    const refresh = () => { void engine.refreshSnapshot() }
    let timer: ReturnType<typeof setTimeout> | undefined
    const client = new TripRealtimeClient(apiBaseUrl, {
      getTicket: async () => (await api.trips.ticket(uuid())).ticket,
      onConnectionStateChange: state => {
        setRealtime(state === 'connected')
        if (state === 'connected') refresh()
      },
      onEntityChanged: () => {
        // A reorder emits one event per stop. Refresh once for the batch.
        if (!timer) timer = setTimeout(() => { timer = undefined; refresh() }, 120)
      },
      onAccessRevoked: refresh,
    })
    client.connect(tripId)
    return () => { clearTimeout(timer); client.disconnect() }
  }, [engine, userId, online, tripId])
  const ready = useStore(engine.store, s => !!s.data)
  const pending = useStore(engine.store, s => s.data?.outbox.some(row => row.state === 'pending'))
  useEffect(() => {
    if (!userId) return
    void engine.load(interests)
    return NetInfo.addEventListener(info => setOnline(info.isConnected === true && info.isInternetReachable !== false))
  }, [engine, userId])
  useEffect(() => {
    if (!ready || !online) return
    void engine.sync(true)
  }, [online, ready, engine])
  useEffect(() => {
    if (!ready || !online) return
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') void engine.sync()
    })
    const timer = setInterval(() => {
      if (AppState.currentState !== 'background') void engine.sync()
    }, pending ? 5000 : 60000)
    return () => { clearInterval(timer); listener.remove() }
  }, [online, ready, engine, pending])
  return <Context.Provider value={userId ? { engine, online, realtime, reminders, userId } : null}>{children}</Context.Provider>
}
