import { watch } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import authRoutes from '@/router/auth.ts'
import { useAuthStore } from '@/stores/auth.ts'
import { useCacheStore } from '@/stores/cacheStore'
import { useOnline } from '@/composables/useOnline'
import HomeView from '@/views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...authRoutes,
    {
      name: 'home',
      path: '/',
      meta: { requiresAuth: true },
      component: HomeView,
    },
    {
      name: 'profile',
      path: '/profile',
      meta: { requiresAuth: true },
      component: () => import('@/views/UserProfileView.vue'),
    },
    {
      name: 'settings',
      path: '/settings',
      meta: { requiresAuth: true },
      component: () => import('@/views/AppSettingsView.vue'),
    },
    {
      name: 'system',
      path: '/systems/:systemId',
      meta: { requiresAuth: true, requiresSystemAccess: true },
      component: () => import('@/views/SystemView.vue'),
      children: [
        // Rule detail view
        {
          path: 'rule/:ruleId',
          name: 'system-rule',
          component: () => import('@/views/RuleDetailView.vue'),
        },
        // Sequence of Play — deep link from search
        {
          path: 'game-data/:gameDatumId',
          name: 'system-game-datum',
          component: () => import('@/views/GameDataView.vue'),
        },
      ],
    },
    {
      name: 'system-details',
      path: '/systems/:systemId/details',
      meta: { requiresAuth: true },
      component: () => import('@/views/SystemDetailView.vue'),
    },
    {
      name: 'system-presentation',
      path: '/systems/:systemId/presentation',
      meta: { requiresAuth: true },
      component: () => import('@/views/SystemPresentationView.vue'),
    },
    {
      name: 'system-module',
      path: '/systems/:systemId/modules/:moduleId',
      meta: { requiresAuth: true },
      component: () => import('@/views/ModuleDetailView.vue'),
    },
    {
      name: 'system-module-edit',
      path: '/systems/:systemId/modules/:moduleId/edit',
      meta: { requiresAuth: true },
      component: () => import('@/views/EditModuleView.vue'),
    },
    {
      name: 'system-edit',
      path: '/systems/:systemId/edit',
      meta: { requiresAuth: true },
      component: () => import('@/views/EditSystemView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: { name: 'home' },
    },
  ],
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()

  // Block the guard until bootstrap has resolved so we never redirect based on
  // a still-null user that is about to be populated by fetchUser().
  if (!authStore.initialized) {
    await new Promise<void>((resolve) => {
      const stop = watch(
        () => authStore.initialized,
        (initialized) => {
          if (initialized) {
            stop()
            resolve()
          }
        },
        { immediate: true },
      )
    })
  }

  const requiresAuth = to.meta.requiresAuth
  const requiresGuest = to.meta.requiresGuest
  const isOffline = useOnline().offline.value

  // Offline is a whitelist: home plus pinned systems (including their child
  // routes via inherited meta). Everything else — login, account screens, and
  // uncached systems — goes back to the cached-systems landing page.
  if (isOffline) {
    if (to.name === 'home') return true

    const requiresSystemAccess = to.meta.requiresSystemAccess === true
    const systemId = to.params['systemId'] as string | undefined
    if (requiresSystemAccess && systemId && useCacheStore().isCached(systemId)) {
      return true
    }

    return { name: 'home' }
  }

  if (requiresAuth && !authStore.user) {
    // Device-local reading remains available when signed out. A guest may open
    // systems already cached on this device (and the cached-systems landing
    // page), but cannot reach uncached systems or account screens.
    const requiresSystemAccess = to.meta.requiresSystemAccess === true
    const systemId = to.params['systemId'] as string | undefined
    if (
      (to.name === 'home' && useCacheStore().cachedSystems.length > 0) ||
      (requiresSystemAccess && systemId && useCacheStore().isCached(systemId))
    ) {
      return true
    }

    return {
      name: 'login',
      query: { redirect: to.fullPath },
    }
  }

  if (requiresGuest && authStore.user) {
    return { name: 'home' }
  }
})

export default router
