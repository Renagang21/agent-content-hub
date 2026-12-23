import type { Payload } from 'payload'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { providerSearchSchema, resourceSearchSchema, detailSchema, searchProviders, searchResources, getPublicProvider, getPublicResource } from '../lib/discovery'

const annotations = {readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
const result = (value:unknown) => ({content:[{type:'text' as const,text:JSON.stringify(value)}]})
export function createDiscoveryMcp(payload:Payload) {
  const server = new McpServer({name:'Agent Content Hub',version:'0.3.0'},{
    instructions:'Discover public content providers and metadata. Cite original source URLs. Access conditions are descriptive; never assume rights to retrieve or reproduce restricted materials.',
  })
  server.registerTool('search_providers',{description:'Search approved content businesses by name, description or category.',inputSchema:providerSearchSchema,annotations},
    async args=>result(await searchProviders(payload,args)))
  server.registerTool('get_provider',{description:'Get a public business profile by ID.',inputSchema:detailSchema,annotations},
    async args=>result(await getPublicProvider(payload,args)))
  server.registerTool('search_resources',{description:'Search published resource metadata, optionally by provider ID, content type, language and access condition.',inputSchema:resourceSearchSchema,annotations},
    async args=>result(await searchResources(payload,args)))
  server.registerTool('get_resource',{description:'Get public resource metadata by ID; null if unavailable.',inputSchema:detailSchema,annotations},
    async args=>result(await getPublicResource(payload,args)))
  return server
}
