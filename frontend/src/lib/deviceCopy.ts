import type { Module, System } from '@/types/domain'

/**
 * Project a cached Module for device-only reading. Only the released-read flag
 * survives, so a stale cached permission can never grant Draft editing,
 * proofreading, publishing, or Module management. The device copy itself
 * remains readable regardless of the current server permissions.
 */
export function deviceReadModule(module: Module): Module {
  const canReadRelease = module.permissions?.['content.view_released'] ?? false
  return {
    ...module,
    permissions: {
      'module.update': false,
      'module.delete': false,
      'content.view_draft': false,
      'content.view_released': canReadRelease,
      'content.edit': false,
      'content.proofread': false,
      'version.publish': false,
      'version.amend_latest': false,
      'subscription.manage': false,
    },
  }
}

/** Project a cached System for device-only reading, dropping management rights. */
export function deviceReadSystem(system: System): System {
  return {
    ...system,
    permissions: {
      'system.manage': false,
      'membership.manage': false,
      'module.create': false,
    },
  }
}
