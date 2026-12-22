import { checkAccess, type Point } from '../model'
export const read = (key: string) => localStorage.getItem('live:' + key)
export const write = (key: string, value: string) => localStorage.setItem('live:' + key, value)
export const nativeBuild = false
export const allowAlerts = async () => false
export const allowBackground = async () => false
export async function schedule() {}
export async function register() {}
export const settings = async () => {
  throw Error('browser')
}
export const access = (ask = false) =>
  checkAccess(
    {
      read: async () => {
        const { state } = await navigator.permissions.query({ name: 'geolocation' })
        return { granted: state === 'granted', canAskAgain: state === 'prompt' }
      },
      request: () =>
        new Promise((resolve) =>
          navigator.geolocation.getCurrentPosition(
            () => resolve({ granted: true, canAskAgain: true }),
            () => resolve({ granted: false, canAskAgain: false }),
            { timeout: 8000 },
          ),
        ),
      enabled: async () => true,
    },
    ask,
  )
export async function watch(
  fix: (p: Point & { accuracy: number }) => void,
  error: (terminal: boolean) => void,
) {
  const id = navigator.geolocation.watchPosition(
    (p) => fix(p.coords),
    (e) => error(e.code === 1),
  )
  return { remove: () => navigator.geolocation.clearWatch(id) }
}
