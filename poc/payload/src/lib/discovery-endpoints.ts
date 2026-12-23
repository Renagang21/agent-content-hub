import type { Endpoint, Payload } from 'payload'
import { ZodError } from 'zod'
import { searchProviders, searchResources, getPublicProvider, getPublicResource } from './discovery'

function endpoint(path: string, query: (payload: Payload, input: unknown) => Promise<unknown>): Endpoint {
  return { path, method:'get', handler: async req => {
    try {
      const data = await query(req.payload, Object.fromEntries(new URL(req.url || 'http://localhost').searchParams))
      return Response.json(data, {status:data === null ? 404 : 200, headers:{'Cache-Control':'no-store'}})
    } catch (error) {
      if (error instanceof ZodError) return Response.json({error:'Invalid search parameters'},{status:400})
      return Response.json({error:'Discovery temporarily unavailable'},{status:500})
    }
  }}
}
export const discoveryEndpoints = [
  endpoint('/discovery/providers',searchProviders),
  endpoint('/discovery/resources',searchResources),
  endpoint('/discovery/provider',getPublicProvider),
  endpoint('/discovery/resource',getPublicResource),
]
