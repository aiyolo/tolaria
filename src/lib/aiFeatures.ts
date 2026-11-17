import type { Settings } from '../types'
import { PRODUCT_FEATURES } from './productFeatures'

/** This fork removes AI agents; existing user settings are ignored. */
export function areAiFeaturesEnabled(settings: Pick<Settings, 'ai_features_enabled'> | null | undefined): boolean {
  void settings
  return PRODUCT_FEATURES.aiAgents
}
