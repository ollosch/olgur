import { computed, ref } from 'vue'

const online = ref<boolean>(
  typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true,
)

function setOnline(value: boolean): void {
  online.value = value
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void probe()
  })
  window.addEventListener('offline', () => {
    setOnline(false)
  })
}

async function probe(): Promise<boolean> {
  const url = (import.meta.env.VITE_COOKIE_URL as string | undefined) ?? '/'
  try {
    await fetch(url, { method: 'HEAD', cache: 'no-store' })
    setOnline(true)
  } catch {
    setOnline(false)
  }
  return online.value
}

export function useOnline() {
  const offline = computed(() => !online.value)

  return { online, offline, probe }
}
