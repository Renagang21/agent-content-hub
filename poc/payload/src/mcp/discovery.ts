import { mcpPlugin } from '@payloadcms/plugin-mcp'
import { isOperator, operatorOnly } from '../collections/access'
import { providerSearchSchema, resourceSearchSchema, detailSchema, searchProviders, searchResources, getPublicProvider, getPublicResource } from '../lib/discovery'

export const discoveryMcpPlugin = mcpPlugin({
  // No generic collection CRUD, admin tools, globals, or write capabilities.
  collections:{},
  globals:{},
  overrideApiKeyCollection: collection => ({
    ...collection,
    access:{...collection.access, admin:({req}) => isOperator(req.user),
      create:operatorOnly, read:operatorOnly, update:operatorOnly, delete:operatorOnly, unlock:operatorOnly},
  }),
  mcp:{
    serverOptions:{serverInfo:{name:'Agent Content Hub',version:'0.2.0'},
      instructions:'Discover public content providers and metadata. Cite the original source URL. Access conditions are descriptive; never assume rights to retrieve or reproduce restricted material.'},
    tools:[
      { name:'search_providers', description:'Search approved content businesses by name, description or category.', parameters:providerSearchSchema.shape,
        handler:async (args,req)=>({content:[{type:'text',text:JSON.stringify(await searchProviders(req.payload,args))}]}) },
      { name:'get_provider', description:'Get a public business profile by ID.', parameters:detailSchema.shape,
        handler:async (args,req)=>({content:[{type:'text',text:JSON.stringify(await getPublicProvider(req.payload,args))}]}) },
      { name:'search_resources', description:'Search published resource metadata, optionally by provider ID, content type, language and access condition. Returns original URLs.', parameters:resourceSearchSchema.shape,
        handler:async (args,req)=>({content:[{type:'text',text:JSON.stringify(await searchResources(req.payload,args))}]}) },
      { name:'get_resource', description:'Get public resource metadata by ID; null if unavailable.', parameters:detailSchema.shape,
        handler:async (args,req)=>({content:[{type:'text',text:JSON.stringify(await getPublicResource(req.payload,args))}]}) },
    ],
  },
})
