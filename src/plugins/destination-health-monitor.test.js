import Hapi from '@hapi/hapi'

import { logHealthCheckUrls } from '../service/destination-health.js'
import { DestinationHealthMonitor } from '../tasks/destination-health-monitor.js'
import { destinationHealthMonitor } from './destination-health-monitor.js'

vi.mock('../service/destination-health.js')
vi.mock('../tasks/destination-health-monitor.js')

describe('destinationHealthMonitor plugin', () => {
  test('creates the monitor with the configured intervals', async () => {
    const server = Hapi.server()
    await server.register(destinationHealthMonitor)

    expect(DestinationHealthMonitor).toHaveBeenCalledWith({
      intervalMs: 5 * 60 * 1000,
      retryIntervalMs: 60 * 1000
    })
  })

  test('does not start the monitor when the server is only initialised', async () => {
    const server = Hapi.server()
    await server.register(destinationHealthMonitor)
    await server.initialize()

    const monitor = vi.mocked(DestinationHealthMonitor).mock.instances[0]

    expect(monitor.start).not.toHaveBeenCalled()
    expect(logHealthCheckUrls).not.toHaveBeenCalled()

    await server.stop()
  })

  test('starts the monitor when the server starts and stops it when the server stops', async () => {
    const server = Hapi.server({ port: 0 })
    await server.register(destinationHealthMonitor)

    const monitor = vi.mocked(DestinationHealthMonitor).mock.instances[0]

    await server.start()

    expect(monitor.start).toHaveBeenCalledTimes(1)
    expect(logHealthCheckUrls).toHaveBeenCalledTimes(1)

    await server.stop()

    expect(monitor.stop).toHaveBeenCalledTimes(1)
  })
})
