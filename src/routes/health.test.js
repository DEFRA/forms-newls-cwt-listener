import { createServer } from '../server.js'

vi.mock('../tasks/receive-messages.js')

const mockFetch = vi.fn()

describe('Health route', () => {
  /** @type {Server} */
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
  })

  beforeEach(() => {
    global.fetch = mockFetch
  })

  afterAll(() => {
    return server.stop()
  })

  test('GET /health returns 200 success without calling any destination', async () => {
    const response = await server.inject({
      method: 'GET',
      url: '/health'
    })

    expect(mockFetch).not.toHaveBeenCalled()
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('application/json')
    expect(response.result).toEqual({ message: 'success' })
  })
})

/**
 * @import { Server } from '@hapi/hapi'
 */
