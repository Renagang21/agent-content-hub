import 'dotenv/config'
import { getPayload } from 'payload'

const email = process.env.ACH_OPERATOR_EMAIL
const password = process.env.ACH_OPERATOR_PASSWORD
if (!email || !password || password.length < 16) {
  throw new Error('Set ACH_OPERATOR_EMAIL and ACH_OPERATOR_PASSWORD (16+ characters) in your private environment.')
}
if (!process.env.DATABASE_URL || !process.env.PAYLOAD_SECRET || process.env.PAYLOAD_SECRET.length < 32) {
  throw new Error('Set a dedicated DATABASE_URL and a random PAYLOAD_SECRET (32+ characters).')
}
const { default: config } = await import('../src/payload.config')
const payload = await getPayload({ config })
try {
  const users = await payload.count({ collection: 'users', overrideAccess: true })
  if (users.totalDocs !== 0) throw new Error('Bootstrap is only allowed for an empty local POC user table.')
  await payload.create({ collection: 'users', data: { email, password, role: 'operator' }, overrideAccess: true })
  console.log('Initial POC operator created. Remove ACH_OPERATOR_PASSWORD from the environment.')
} finally {
  await payload.destroy()
  await payload.db.pool.end()
}
