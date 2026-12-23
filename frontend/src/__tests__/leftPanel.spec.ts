import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { useAppSettingsStore } from '@/stores/appSettings'
import { useLeftPanelStore } from '@/stores/leftPanel'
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

  it('toggles pinning and exposes reactive dock predicates', async () => {
    const viewport = installViewportMatchMedia(600)
    const store = useLeftPanelStore()
    const appSettings = useAppSettingsStore()

    expect(store.pinned).toBe(false)
    expect(store.docked).toBe(false)
    expect(store.surface).toBe('overlay')

    store.togglePin()

    expect(store.pinned).toBe(true)
    expect(appSettings.sidebarPinned).toBe(true)
    expect(store.docked).toBe(true)
    expect(store.surface).toBe('docked')
    await nextTick()
    expect(localStorage.getItem('settings.sidebarPinned')).toBe('true')

    store.togglePin()

    expect(store.pinned).toBe(false)
    expect(appSettings.sidebarPinned).toBe(false)
    expect(store.docked).toBe(false)
    expect(store.surface).toBe('overlay')
    await nextTick()
    expect(localStorage.getItem('settings.sidebarPinned')).toBe('false')

    viewport.setWidth(900)

    expect(store.docked).toBe(true)
    expect(store.surface).toBe('docked')
  })

  it('starts open when the remembered pin preference is set', () => {
    localStorage.setItem('settings.sidebarPinned', 'true')
    setActivePinia(createPinia())

    const store = useLeftPanelStore()

    expect(store.pinned).toBe(true)
    expect(store.open).toBe(true)
  })

  it('closes and unpins from the top-bar toggle', () => {
    const store = useLeftPanelStore()
    const appSettings = useAppSettingsStore()

    store.openToTab('index')
    expect(store.open).toBe(true)

    store.toggleOpen()
    expect(store.open).toBe(false)
    expect(appSettings.sidebarPinned).toBe(false)

    store.open = true
    store.togglePin()
    expect(appSettings.sidebarPinned).toBe(true)

    store.toggleOpen()
    expect(store.open).toBe(false)
    expect(appSettings.sidebarPinned).toBe(false)

    store.toggleOpen()
    expect(store.open).toBe(true)
    expect(appSettings.sidebarPinned).toBe(false)
  })

  it('closes without changing the pin preference outside the top-bar toggle', () => {
    const store = useLeftPanelStore()

    store.togglePin()
    store.open = true
    store.close()

    expect(store.open).toBe(false)
    expect(store.pinned).toBe(true)
  })

  it('opens, switches, and toggles tabs', () => {
    const store = useLeftPanelStore()

    expect(store.activeTab).toBe('tree')
    expect(store.open).toBe(false)

    store.openToTab('index')
    expect(store.activeTab).toBe('index')
    expect(store.open).toBe(true)

    expect(store.toggleTab('bookmarks')).toBe(true)
    expect(store.activeTab).toBe('bookmarks')
    expect(store.open).toBe(true)

    expect(store.toggleTab('bookmarks')).toBe(false)
    expect(store.open).toBe(false)

    expect(store.toggleTab('bookmarks')).toBe(true)
    expect(store.open).toBe(true)
  })

  it('dismisses only an unpinned narrow-screen overlay', () => {
    const viewport = installViewportMatchMedia(600)
    const store = useLeftPanelStore()

    store.openToTab('tree')
    store.closeOverlay()
    expect(store.open).toBe(false)

    store.openToTab('tree')
    viewport.setWidth(900)
    store.closeOverlay()
    expect(store.open).toBe(true)

    viewport.setWidth(600)
    store.togglePin()
    store.closeOverlay()
    expect(store.open).toBe(true)
    expect(store.pinned).toBe(true)
  })
})
