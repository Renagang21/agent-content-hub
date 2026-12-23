import { postgresAdapter } from '@payloadcms/db-postgres'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'

import { Users } from './collections/Users'
import { Providers } from './collections/Providers'
import { Resources } from './collections/Resources'
import { registrationEndpoint } from './lib/registration'
import { discoveryEndpoints } from './lib/discovery-endpoints'
import { AgentKeys } from './collections/AgentKeys'
import { agentKeyIssueEndpoint } from './mcp/keys'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  telemetry: false,
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Users, Providers, Resources, AgentKeys],
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
    },
  }),
  endpoints: [registrationEndpoint, ...discoveryEndpoints, agentKeyIssueEndpoint],
})
