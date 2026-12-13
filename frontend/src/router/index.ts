import { watch } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import authRoutes from '@/router/auth.ts'
import { decideAccess } from '@/router/accessDecision'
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

  const decision = decideAccess(
    {
      name: typeof to.name === 'string' ? to.name : null,
      fullPath: to.fullPath,
      requiresAuth: to.meta.requiresAuth === true,
      requiresGuest: to.meta.requiresGuest === true,
      requiresSystemAccess: to.meta.requiresSystemAccess === true,
      systemId: typeof to.params.systemId === 'string' ? to.params.systemId : null,
    },
    {
      offline: useOnline().offline.value,
      signedIn: authStore.user !== null,
      cachedSystemIds: useCacheStore().cachedSystems.map((system) => system.systemId),
    },
  )

  switch (decision.outcome) {
    case 'allow':
      return true
    case 'login':
      return { name: 'login', query: { redirect: decision.redirect } }
    case 'home':
      return { name: 'home' }
  }
})

export default router
