import { expect, test } from 'vitest'
import { checkBouts } from './helpers.js'

// 200 bouts in all, split over four files so they run side by side.
test('50 simulated bouts finish with a sane mix of outcomes', () => checkBouts(expect, 151, 50), 90000)
