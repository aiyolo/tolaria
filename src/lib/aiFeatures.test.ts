import { describe, expect, it } from 'vitest'
import { areAiFeaturesEnabled } from './aiFeatures'
import { PRODUCT_FEATURES } from './productFeatures'

describe('areAiFeaturesEnabled', () => {
  it('is always disabled in this product build', () => {
    expect(PRODUCT_FEATURES.aiAgents).toBe(false)
    expect(areAiFeaturesEnabled(undefined)).toBe(false)
    expect(areAiFeaturesEnabled({ ai_features_enabled: null })).toBe(false)
    expect(areAiFeaturesEnabled({ ai_features_enabled: true })).toBe(false)
    expect(areAiFeaturesEnabled({ ai_features_enabled: false })).toBe(false)
  })
})
