import { createLogContext, runWithLogContext } from '@defra/forms-common'

import { getErrorMessage } from '../common/helpers/error-message.js'
import { createLogger } from '../common/helpers/logging/logger.js'
import { checkAllDestinations } from '../service/destination-health.js'

const logger = createLogger()

/**
 * @typedef {object} DestinationHealthMonitorOptions
 * @property {number} intervalMs - Delay between checks while every destination is healthy
 * @property {number} retryIntervalMs - Delay between checks while any destination is unhealthy
 * @property {() => Promise<DestinationHealthResult[]>} [check] - The check to run, replaceable for testing
 */

/**
 * Periodically checks the health of every destination that has a health check
 * URL. Checks run every `intervalMs` while all destinations are healthy. When a
 * check fails, an error is logged and checks run every `retryIntervalMs` until
 * all destinations are healthy again.
 */
export class DestinationHealthMonitor {
  /**
   * @param {DestinationHealthMonitorOptions} options
   */
  constructor({ intervalMs, retryIntervalMs, check = checkAllDestinations }) {
    this.intervalMs = intervalMs
    this.retryIntervalMs = retryIntervalMs
    this.check = check

    /** @type {NodeJS.Timeout | null} */
    this.timer = null
    this.isRunning = false
    this.isCheckInProgress = false

    /** @type {string[]} */
    this.unhealthyDestinations = []
  }

  /**
   * Whether the last check found an unhealthy destination
   * @returns {boolean}
   */
  get isUnhealthy() {
    return this.unhealthyDestinations.length > 0
  }

  /**
   * Starts the monitor. The first check runs immediately.
   */
  start() {
    if (this.isRunning) {
      logger.warn('[DestinationHealthMonitor] Monitor already started')
      return
    }

    logger.info(
      `[DestinationHealthMonitor] Starting, checking every ${this.intervalMs}ms (every ${this.retryIntervalMs}ms while a destination is unhealthy)`
    )

    this.isRunning = true
    this.schedule(0)
  }

  /**
   * Stops the monitor and cancels any pending check.
   */
  stop() {
    if (!this.isRunning) {
      return
    }

    logger.info('[DestinationHealthMonitor] Stopping')

    this.isRunning = false

    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  /**
   * Runs one check and records which destinations are unhealthy. Each run gets
   * its own correlation ID in the logs.
   * @returns {Promise<void>}
   */
  runOnce() {
    return runWithLogContext(createLogContext(), () => this.runCheck())
  }

  /**
   * @returns {Promise<void>}
   */
  async runCheck() {
    if (this.isCheckInProgress) {
      logger.info(
        '[DestinationHealthMonitor] Check already in progress, skipping'
      )
      return
    }

    this.isCheckInProgress = true

    try {
      const results = await this.check()
      const failures = results.filter((result) => !result.healthy)
      const unhealthy = failures.map((result) => result.name)

      for (const failure of failures) {
        logger.error(
          `[DestinationHealthMonitor] Health check failed. ${failure.error}. Next check in ${this.retryIntervalMs}ms`
        )
      }

      const recovered = this.unhealthyDestinations.filter(
        (name) => !unhealthy.includes(name)
      )

      for (const name of recovered) {
        logger.info(
          `[DestinationHealthMonitor] Destination "${name}" has recovered`
        )
      }

      this.unhealthyDestinations = unhealthy
    } catch (err) {
      logger.error(
        err,
        `[DestinationHealthMonitor] Health check failed to run: ${getErrorMessage(err)}`
      )
    } finally {
      this.isCheckInProgress = false
    }
  }

  /**
   * Schedules the next check after the given delay. Once the check completes,
   * the following check is scheduled using the normal or retry interval
   * depending on the result.
   * @param {number} delayMs
   */
  schedule(delayMs) {
    this.timer = setTimeout(() => {
      this.runOnce()
        .catch((/** @type {unknown} */ err) => {
          logger.error(
            err,
            `[DestinationHealthMonitor] Health check failed to run: ${getErrorMessage(err)}`
          )
        })
        .finally(() => {
          if (this.isRunning) {
            this.schedule(
              this.isUnhealthy ? this.retryIntervalMs : this.intervalMs
            )
          }
        })
    }, delayMs)

    // Do not keep the process alive solely for the health check
    this.timer.unref()
  }
}

/**
 * @import { DestinationHealthResult } from '../service/destination-health.js'
 */
