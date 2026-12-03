/**
 * Health endpoint for CDP container. Reports only whether this service is
 * running. The health of the destination APIs is checked separately on a
 * schedule by the destination health monitor, so an unavailable destination
 * does not cause the platform to restart this service.
 */
/** @type {ServerRoute} */
const health = {
  method: 'GET',
  path: '/health',
  options: {
    auth: false
  },
  handler: (_request, h) => {
    return h.response({ message: 'success' })
  }
}

export { health }

/**
 * @import { ServerRoute } from '@hapi/hapi'
 */
