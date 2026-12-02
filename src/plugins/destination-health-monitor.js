import { config } from '../config.js'
import { logHealthCheckUrls } from '../service/destination-health.js'
import { DestinationHealthMonitor } from '../tasks/destination-health-monitor.js'

/**
 * Starts the destination health monitor when the server starts, and stops it
 * when the server stops. The monitor is not started by `server.initialize()`,
 * so tests that only initialise the server do not run it.
 * @satisfies {ServerRegisterPluginObject<void>}
 */
export const destinationHealthMonitor = {
  plugin: {
    name: 'destination-health-monitor',
    version: '1.0.0',
    register(server) {
      const monitor = new DestinationHealthMonitor({
        intervalMs: /** @type {number} */ (
          config.get('destinationHealthCheck.intervalMs')
        ),
        retryIntervalMs: /** @type {number} */ (
          config.get('destinationHealthCheck.retryIntervalMs')
        )
      })

      server.ext('onPostStart', () => {
        logHealthCheckUrls()
        monitor.start()
      })

      server.ext('onPreStop', () => {
        monitor.stop()
      })
    }
  }
}

/**
 * @import { ServerRegisterPluginObject } from '@hapi/hapi'
 */
