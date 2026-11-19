import type { Settings } from '../types'
import { PRODUCT_FEATURES } from './productFeatures'

export function areGitFeaturesEnabled(settings: Pick<Settings, 'git_enabled'>): boolean {
  return PRODUCT_FEATURES.git && settings.git_enabled !== false
}
