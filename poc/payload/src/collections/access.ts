import type { Access, FieldAccess, Where } from 'payload'

type Actor = { id: number | string; role?: string; provider?: number | string | { id: number | string } | null }
export const actor = (user: unknown) => user as Actor | null | undefined
export const providerId = (user: unknown) => {
  const value = actor(user)?.provider
  return typeof value === 'object' && value !== null ? value.id : value
}
export const isOperator = (user: unknown) => actor(user)?.role === 'operator'

export const operatorOnly: Access = ({ req }) => isOperator(req.user)
export const operatorField: FieldAccess = ({ req }) => isOperator(req.user)
export const ownAccount: Access = ({ req }) =>
  isOperator(req.user) ? true : req.user ? { id: { equals: req.user.id } } : false

export const providerRead: Access = ({ req }) => {
  if (isOperator(req.user)) return true
  const id = providerId(req.user)
  const approved: Where = { status: { equals: 'approved' } }
  const owned: Where = { id: { equals: id } }
  return id ? { or: [approved, owned] } : approved
}
export const ownProvider: Access = ({ req }) => {
  if (isOperator(req.user)) return true
  const id = providerId(req.user)
  return id ? { id: { equals: id } } : false
}
export const ownResource: Access = ({ req }) => {
  if (isOperator(req.user)) return true
  const id = providerId(req.user)
  return id ? { provider: { equals: id } } : false
}
export const resourceRead: Access = ({ req }) => {
  if (isOperator(req.user)) return true
  const publicResource: Where = { and: [{ status: { equals: 'published' } }, { 'provider.status': { equals: 'approved' } }] }
  const id = providerId(req.user)
  const owned: Where = { provider: { equals: id } }
  return id ? { or: [publicResource, owned] } : publicResource
}
