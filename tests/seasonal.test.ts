import { describe, expect, it } from 'vitest'
import { isSeasonalWindow, seasonalFooterLine } from '../src/core/utils/seasonal.js'

function local(year: number, month: number, day: number): Date {
  return new Date(year, month - 1, day, 12, 0, 0)
}

describe('isSeasonalWindow', () => {
  it('is off just before Dec 15', () => {
    expect(isSeasonalWindow(local(2026, 12, 14))).toBe(false)
  })

  it('is on from Dec 15 through Dec 31', () => {
    expect(isSeasonalWindow(local(2026, 12, 15))).toBe(true)
    expect(isSeasonalWindow(local(2026, 12, 25))).toBe(true)
    expect(isSeasonalWindow(local(2026, 12, 31))).toBe(true)
  })

  it('is on from Jan 1 through Jan 6', () => {
    expect(isSeasonalWindow(local(2027, 1, 1))).toBe(true)
    expect(isSeasonalWindow(local(2027, 1, 6))).toBe(true)
  })

  it('is off from Jan 7', () => {
    expect(isSeasonalWindow(local(2027, 1, 7))).toBe(false)
    expect(isSeasonalWindow(local(2026, 6, 15))).toBe(false)
  })
})

describe('seasonalFooterLine', () => {
  it('uses season copy in December', () => {
    expect(seasonalFooterLine(local(2026, 12, 20))).toBe("Season's focus")
  })

  it('uses new-year copy in early January', () => {
    expect(seasonalFooterLine(local(2027, 1, 3))).toBe('New year, same focus')
  })
})
