import { createLogger } from '../common/helpers/logging/logger.js'
import { DestinationHealthMonitor } from './destination-health-monitor.js'

vi.mock('../common/helpers/logging/logger.js')

const logger = createLogger()

const INTERVAL_MS = 5 * 60 * 1000
const RETRY_INTERVAL_MS = 60 * 1000

const healthy = { name: 'universityApi', healthy: true, error: null }
const unhealthy = {
  name: 'universityApi',
  healthy: false,
  error: 'Destination "universityApi" is unreachable: ECONNREFUSED'
}

describe('DestinationHealthMonitor', () => {
  /** @type {DestinationHealthMonitor} */
  let monitor

  const check = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    check.mockReset()
    monitor = new DestinationHealthMonitor({
      intervalMs: INTERVAL_MS,
      retryIntervalMs: RETRY_INTERVAL_MS,
      check
    })
  })

  afterEach(() => {
    monitor.stop()
    vi.useRealTimers()
  })

  test('runs the first check immediately on start', async () => {
    check.mockResolvedValue([healthy])

    monitor.start()
    await vi.advanceTimersByTimeAsync(0)

    expect(check).toHaveBeenCalledTimes(1)
  })

  test('checks at the normal interval while destinations are healthy', async () => {
    check.mockResolvedValue([healthy])

    monitor.start()
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(INTERVAL_MS - 1)

    expect(check).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(1)

    expect(check).toHaveBeenCalledTimes(2)
    expect(logger.error).not.toHaveBeenCalled()
  })

  test('logs an error and checks at the retry interval while a destination is unhealthy', async () => {
    check.mockResolvedValue([unhealthy])

    monitor.start()
    await vi.advanceTimersByTimeAsync(0)

    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining(
        'Destination "universityApi" is unreachable: ECONNREFUSED'
      )
    )

    await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS)

    expect(check).toHaveBeenCalledTimes(2)
    expect(logger.error).toHaveBeenCalledTimes(2)
  })

  test('returns to the normal interval once the destination recovers', async () => {
    check
      .mockResolvedValueOnce([unhealthy])
      .mockResolvedValueOnce([healthy])
      .mockResolvedValue([healthy])

    monitor.start()
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS)

    expect(check).toHaveBeenCalledTimes(2)
    expect(logger.info).toHaveBeenCalledWith(
      '[DestinationHealthMonitor] Destination "universityApi" has recovered'
    )

    await vi.advanceTimersByTimeAsync(RETRY_INTERVAL_MS)

    expect(check).toHaveBeenCalledTimes(2)

    await vi.advanceTimersByTimeAsync(INTERVAL_MS - RETRY_INTERVAL_MS)

    expect(check).toHaveBeenCalledTimes(3)
  })

  test('logs an error and keeps scheduling when the check itself throws', async () => {
    check.mockRejectedValueOnce(new Error('boom')).mockResolvedValue([healthy])

    monitor.start()
    await vi.advanceTimersByTimeAsync(0)

    expect(logger.error).toHaveBeenCalledWith(
      expect.any(Error),
      '[DestinationHealthMonitor] Health check failed to run: boom'
    )

    await vi.advanceTimersByTimeAsync(INTERVAL_MS)

    expect(check).toHaveBeenCalledTimes(2)
  })

  test('does not run further checks once stopped', async () => {
    check.mockResolvedValue([healthy])

    monitor.start()
    await vi.advanceTimersByTimeAsync(0)
    monitor.stop()
    await vi.advanceTimersByTimeAsync(INTERVAL_MS * 2)

    expect(check).toHaveBeenCalledTimes(1)
  })

  test('ignores a second start', async () => {
    check.mockResolvedValue([healthy])

    monitor.start()
    monitor.start()
    await vi.advanceTimersByTimeAsync(0)

    expect(check).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledWith(
      '[DestinationHealthMonitor] Monitor already started'
    )
  })
})
