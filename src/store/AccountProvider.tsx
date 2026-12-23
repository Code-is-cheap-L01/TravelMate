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
const Context = createContext<{ engine: Engine; online: boolean; userId: string } | null>(null)
export const useAccount = () => useContext(Context)

let connection: ReturnType<typeof openDatabaseAsync> | undefined

export function AccountProvider({ children }: PropsWithChildren) {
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
  const ready = useStore(engine.store, s => !!s.data)
  const pending = useStore(engine.store, s => s.data?.outbox.some(row => row.state === 'pending'))
  useEffect(() => {
    if (!userId) return
    void engine.load()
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
  return <Context.Provider value={userId ? { engine, online, userId } : null}>{children}</Context.Provider>
}
