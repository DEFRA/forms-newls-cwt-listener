import { getErrorMessage } from '../common/helpers/error-message.js'
import { createLogger } from '../common/helpers/logging/logger.js'
import {
  getConfiguredDestinationNames,
  getDestinationSettings
} from './transmitters/destination-config.js'

const logger = createLogger()

const HEALTH_CHECK_TIMEOUT_MS = 5000

/**
 * @typedef {object} DestinationHealthResult
 * @property {string} name - The destination name
 * @property {boolean} healthy - Whether the destination's health check passed
 * @property {string | null} error - Why the check failed, or null if healthy
 */

/**
 * Probes one destination's health check URL.
 * @param {DestinationSettings} destination
 * @returns {Promise<DestinationHealthResult>}
 */
export async function checkDestination(destination) {
  const { name, handler, healthCheckUrl } = destination

  try {
    const response = await fetch(/** @type {string} */ (healthCheckUrl), {
      method: 'GET',
      headers: handler.authHeaders(destination.apiKey),
      signal: AbortSignal.timeout(HEALTH_CHECK_TIMEOUT_MS)
    })

    if (!response.ok) {
      return {
        name,
        healthy: false,
        error: `Destination "${name}" returned ${response.status} ${response.statusText}`
      }
    }

    return { name, healthy: true, error: null }
  } catch (error) {
    return {
      name,
      healthy: false,
      error: `Destination "${name}" is unreachable: ${getErrorMessage(error)}`
    }
  }
}

/**
 * Probes every destination that has a health check URL configured.
 * Destinations without a health check URL are skipped.
 * @returns {Promise<DestinationHealthResult[]>}
 */
export function checkAllDestinations() {
  const destinations = getConfiguredDestinationNames()
    .map(getDestinationSettings)
    .filter((destination) => destination.healthCheckUrl)

  return Promise.all(destinations.map(checkDestination))
}

/**
 * Logs the health check URL of every configured destination, or that none is
 * set. Intended to be called once at startup, to confirm which URLs the
 * deployed configuration provides.
 */
export function logHealthCheckUrls() {
  for (const name of getConfiguredDestinationNames()) {
    const { healthCheckUrl } = getDestinationSettings(name)

    logger.info(
      `Destination "${name}" health check URL: ${healthCheckUrl ?? 'not set'}`
    )
  }
}

/**
 * @import { DestinationSettings } from './transmitters/destination-config.js'
 */
