import {
  checkAllDestinations,
  checkDestination,
  logHealthCheckUrls
} from './destination-health.js'
import { jsonFormDataHandler } from './transmitters/handlers/json-form-data.js'
import {
  getConfiguredDestinationNames,
  getDestinationSettings
} from './transmitters/destination-config.js'

vi.mock('./transmitters/destination-config.js')

const mockLoggerInfo = vi.fn()

vi.mock('../common/helpers/logging/logger.js', () => ({
  createLogger: () => ({
    info: (/** @type {string} */ message) => mockLoggerInfo(message)
  })
}))

const mockFetch = vi.fn()

/**
 * @param {string} name
 * @param {string | null} healthCheckUrl
 * @returns {DestinationSettings}
 */
function destination(name, healthCheckUrl) {
  return {
    name,
    url: 'http://example.com/api',
    apiKey: 'test-api-key',
    healthCheckUrl,
    handler: jsonFormDataHandler,
    retry: { maxAttempts: 1, initialDelayMs: 0, maxDelayMs: 0 }
  }
}

describe('Destination health', () => {
  beforeEach(() => {
    global.fetch = mockFetch
  })

  describe('checkDestination', () => {
    test('reports healthy when the health check URL returns OK', async () => {
      mockFetch.mockResolvedValue(
        /** @type {any} */ ({ ok: true, status: 200 })
      )

      const result = await checkDestination(
        destination('universityApi', 'http://example.com/health-check')
      )

      expect(mockFetch).toHaveBeenCalledWith(
        'http://example.com/health-check',
        expect.objectContaining({
          method: 'GET',
          headers: { 'api-key': 'test-api-key' },
          signal: expect.any(AbortSignal)
        })
      )
      expect(result).toEqual({
        name: 'universityApi',
        healthy: true,
        error: null
      })
    })

    test('reports unhealthy when the health check URL returns non-OK', async () => {
      mockFetch.mockResolvedValue(
        /** @type {any} */ ({
          ok: false,
          status: 500,
          statusText: 'Internal Server Error'
        })
      )

      const result = await checkDestination(
        destination('universityApi', 'http://example.com/health-check')
      )

      expect(result).toEqual({
        name: 'universityApi',
        healthy: false,
        error: 'Destination "universityApi" returned 500 Internal Server Error'
      })
    })

    test('reports unhealthy when the health check URL is unreachable', async () => {
      mockFetch.mockRejectedValue(new Error('ECONNREFUSED'))

      const result = await checkDestination(
        destination('universityApi', 'http://example.com/health-check')
      )

      expect(result).toEqual({
        name: 'universityApi',
        healthy: false,
        error: 'Destination "universityApi" is unreachable: ECONNREFUSED'
      })
    })
  })

  describe('checkAllDestinations', () => {
    test('checks only destinations that have a health check URL', async () => {
      vi.mocked(getConfiguredDestinationNames).mockReturnValue([
        'universityApi',
        'otherApi'
      ])
      vi.mocked(getDestinationSettings).mockImplementation((name) =>
        name === 'universityApi'
          ? destination(name, 'http://example.com/health-check')
          : destination(name, null)
      )
      mockFetch.mockResolvedValue(
        /** @type {any} */ ({ ok: true, status: 200 })
      )

      const results = await checkAllDestinations()

      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(results).toEqual([
        { name: 'universityApi', healthy: true, error: null }
      ])
    })

    test('returns no results when no destination has a health check URL', async () => {
      vi.mocked(getConfiguredDestinationNames).mockReturnValue([
        'universityApi'
      ])
      vi.mocked(getDestinationSettings).mockReturnValue(
        destination('universityApi', null)
      )

      const results = await checkAllDestinations()

      expect(mockFetch).not.toHaveBeenCalled()
      expect(results).toEqual([])
    })
  })

  describe('logHealthCheckUrls', () => {
    test('logs the health check URL of each destination, or that none is set', () => {
      vi.mocked(getConfiguredDestinationNames).mockReturnValue([
        'universityApi',
        'otherApi'
      ])
      vi.mocked(getDestinationSettings).mockImplementation((name) =>
        name === 'universityApi'
          ? destination(name, 'http://example.com/health-check')
          : destination(name, null)
      )

      logHealthCheckUrls()

      expect(mockLoggerInfo).toHaveBeenCalledWith(
        'Destination "universityApi" health check URL: http://example.com/health-check'
      )
      expect(mockLoggerInfo).toHaveBeenCalledWith(
        'Destination "otherApi" health check URL: not set'
      )
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })
})

/**
 * @import { DestinationSettings } from './transmitters/destination-config.js'
 */
