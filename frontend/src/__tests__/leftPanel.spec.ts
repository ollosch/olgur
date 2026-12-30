import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useLeftPanelStore } from '@/stores/leftPanel'
import { useScreenSizeStore } from '@/stores/screenSize'
import { installViewportMatchMedia } from './helpers/responsiveMedia'

describe('left panel store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('toggles expanded module state', () => {
    const store = useLeftPanelStore()

    expect(store.expandedModuleIds.has('core')).toBe(false)

    store.toggleModule('core')
    expect(store.expandedModuleIds.has('core')).toBe(true)

    store.toggleModule('core')
    expect(store.expandedModuleIds.has('core')).toBe(false)
  })

  it('uses one shared 1024px screen size and starts open as a docked side panel on large screens', () => {
    const viewport = installViewportMatchMedia(1200)
    const store = useLeftPanelStore()
    const screenSize = useScreenSizeStore()

    expect(viewport.queries).toContain('(width >= 1024px)')
    expect(screenSize.screenSize).toBe('large')
    expect(store.screenSize).toBe('large')
    expect(store.pinned).toBe(false)
    expect(store.panelOpen).toBe(true)
    expect(store.surface).toBe('docked')
    expect(store.visibility).toBe('side')
  })

  it('toggles small-screen overlay, pin, and unpin states', async () => {
    installViewportMatchMedia(600)
    const store = useLeftPanelStore()
    const appSettings = useAppSettingsStore()

    expect(store.panelOpen).toBe(false)
    expect(store.surface).toBe('overlay')
    expect(store.visibility).toBe('hidden')

    store.toggleOpen()
    expect(store.panelOpen).toBe(true)
    expect(store.visibility).toBe('hover')

    store.togglePin()
    expect(store.pinned).toBe(true)
    expect(appSettings.leftPanelPinned).toBe(true)
    expect(store.panelOpen).toBe(true)
    expect(store.surface).toBe('docked')
    expect(store.visibility).toBe('side')
    await nextTick()
    expect(localStorage.getItem('settings.leftPanelPinned')).toBe('true')

    store.togglePin()
    expect(store.pinned).toBe(false)
    expect(appSettings.leftPanelPinned).toBe(false)
    expect(store.panelOpen).toBe(true)
    expect(store.surface).toBe('overlay')
    expect(store.visibility).toBe('hover')
    await nextTick()
    expect(localStorage.getItem('settings.leftPanelPinned')).toBe('false')

    store.toggleOpen()
    expect(store.panelOpen).toBe(false)
    expect(store.visibility).toBe('hidden')
  })

  it('closes and unpins a pinned small-screen side panel from the hamburger toggle', () => {
    installViewportMatchMedia(600)
    const store = useLeftPanelStore()
    const appSettings = useAppSettingsStore()

    store.togglePin()
    expect(store.pinned).toBe(true)
    expect(store.visibility).toBe('side')

    store.toggleOpen()
    expect(store.pinned).toBe(false)
    expect(appSettings.leftPanelPinned).toBe(false)
    expect(store.panelOpen).toBe(false)
    expect(store.visibility).toBe('hidden')

    store.toggleOpen()
    expect(store.visibility).toBe('hover')
  })

  it('toggles the large-screen side panel without changing the pin preference', () => {
    installViewportMatchMedia(1200)
    localStorage.setItem('settings.leftPanelPinned', 'true')
    setActivePinia(createPinia())
    const store = useLeftPanelStore()
    const appSettings = useAppSettingsStore()

    expect(store.panelOpen).toBe(true)
    expect(store.visibility).toBe('side')

    store.toggleOpen()
    expect(store.panelOpen).toBe(false)
    expect(store.visibility).toBe('hidden')
    expect(appSettings.leftPanelPinned).toBe(true)

    store.toggleOpen()
    expect(store.panelOpen).toBe(true)
    expect(store.visibility).toBe('side')
  })

  it('applies resize transitions with pin staying docked on small screens', async () => {
    const viewport = installViewportMatchMedia(1200)
    const store = useLeftPanelStore()

    expect(store.panelOpen).toBe(true)
    expect(store.visibility).toBe('side')

    viewport.setWidth(600)
    await nextTick()

    expect(store.panelOpen).toBe(false)
    expect(store.pinned).toBe(false)
    expect(store.visibility).toBe('hidden')

    viewport.setWidth(1200)
    await nextTick()
    expect(store.panelOpen).toBe(true)
    expect(store.visibility).toBe('side')

    store.togglePin()
    expect(store.pinned).toBe(true)
    viewport.setWidth(600)
    await nextTick()

    expect(store.panelOpen).toBe(false)
    expect(store.pinned).toBe(true)
    expect(store.visibility).toBe('side')
  })

  it('starts a remembered pinned small-screen panel docked without requesting open', () => {
    installViewportMatchMedia(600)
    localStorage.setItem('settings.leftPanelPinned', 'true')
    setActivePinia(createPinia())

    const store = useLeftPanelStore()

    expect(store.pinned).toBe(true)
    expect(store.panelOpen).toBe(false)
    expect(store.visibility).toBe('side')
    expect(store.surface).toBe('docked')
  })

  it('closes without changing the pin preference', () => {
    installViewportMatchMedia(600)
    const store = useLeftPanelStore()

    store.openToTab('bookmarks')
    store.close()
    expect(store.visibility).toBe('hidden')

    store.openToTab('bookmarks')
    store.togglePin()
    store.close()
    expect(store.pinned).toBe(true)
    expect(store.visibility).toBe('side')
  })

  it('opens, switches, and toggles tabs using visibility on the active screen size', () => {
    installViewportMatchMedia(600)
    const store = useLeftPanelStore()

    expect(store.activeTab).toBe('tree')
    expect(store.visibility).toBe('hidden')

    store.openToTab('bookmarks')
    expect(store.activeTab).toBe('bookmarks')
    expect(store.visibility).toBe('hover')

    expect(store.toggleTab('history')).toBe(true)
    expect(store.activeTab).toBe('history')
    expect(store.visibility).toBe('hover')

    expect(store.toggleTab('history')).toBe(false)
    expect(store.visibility).toBe('hidden')

    expect(store.toggleTab('history')).toBe(true)
    expect(store.visibility).toBe('hover')
  })

  it('closes only an unpinned overlay when a Rule is selected', async () => {
    const viewport = installViewportMatchMedia(600)
    const store = useLeftPanelStore()

    store.openToTab('tree')
    store.closeOverlay()
    expect(store.panelOpen).toBe(false)
    expect(store.visibility).toBe('hidden')

    store.openToTab('tree')
    store.togglePin()
    store.closeOverlay()
    expect(store.pinned).toBe(true)
    expect(store.panelOpen).toBe(true)
    expect(store.visibility).toBe('side')

    viewport.setWidth(1200)
    await nextTick()
    expect(store.visibility).toBe('side')
    store.closeOverlay()
    expect(store.panelOpen).toBe(true)
    expect(store.visibility).toBe('side')
  })
})
