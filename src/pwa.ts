import { useAppStore } from './store/appStore'

/**
 * Registers the service worker that makes DayBloom installable and usable
 * offline. A new version is announced instead of reloading mid-task.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  void import('virtual:pwa-register').then(({ registerSW }) => {
    const update = registerSW({
      onNeedRefresh() {
        useAppStore.getState().toast({ message: 'A new version of DayBloom is ready.', actionLabel: 'Reload', action: () => void update(true) })
      },
      onOfflineReady() {
        useAppStore.getState().toast({ message: 'DayBloom is ready to work offline.', tone: 'success' })
      },
    })
  })
}
