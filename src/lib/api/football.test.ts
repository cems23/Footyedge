import { formatApiFootballErrors, getFixtureDates, type APIFixture } from './football'

describe('formatApiFootballErrors', () => {
  it('turns API-Football error envelopes into a concise diagnostic', () => {
    expect(formatApiFootballErrors({ token: 'Invalid API key', error: '4xSe' }))
      .toBe('token: Invalid API key; error: 4xSe')
  })

  it('ignores an empty error object', () => {
    expect(formatApiFootballErrors({})).toBeNull()
  })
})

describe('getFixtureDates', () => {
  it('deduplicates valid fixture dates and ignores malformed entries', () => {
    const fixtures = [
      { fixture: { date: '2026-11-29T15:00:00+00:00' } },
      { fixture: { date: '2026-11-30T20:00:00+00:00' } },
      { fixture: { date: '2026-11-29T18:00:00+00:00' } },
      { fixture: { date: 'not-a-date' } },
    ] as APIFixture[]

    expect(getFixtureDates(fixtures)).toEqual(['2026-11-29', '2026-11-30'])
  })
})
