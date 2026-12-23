import type { CollectionConfig } from 'payload'
import { actor, isOperator, operatorOnly, operatorField, ownAccount } from './access'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email' },
  auth: true,
  access: {
    admin: ({ req }) => Boolean(req.user && (isOperator(req.user) || actor(req.user)?.role === 'provider')),
    create: operatorOnly,
    read: ownAccount,
    update: ownAccount,
    delete: operatorOnly,
  },
  fields: [
    {
      name: 'role', type: 'select', required: true, defaultValue: 'provider',
      options: ['operator', 'provider'], access: { create: operatorField, update: operatorField },
    },
    {
      name: 'provider', type: 'relationship', relationTo: 'providers',
      access: { create: operatorField, update: operatorField },
    },
  ],
}
