import type { CollectionConfig } from 'payload'
import { operatorField, operatorOnly, ownProvider, providerRead } from './access'

export const Providers: CollectionConfig = {
  slug: 'providers',
  admin: { useAsTitle: 'name' },
  access: { create: operatorOnly, read: providerRead, update: ownProvider, delete: operatorOnly },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'description', type: 'textarea', required: true },
    { name: 'officialUrl', type: 'text', required: true, validate: (value: string | null | undefined) => {
      try { const u = new URL(value || ''); return u.protocol === 'https:' && !u.username && !u.password ? true : 'Use an HTTPS website without credentials' } catch { return 'Enter a valid website URL' }
    } },
    { name: 'category', type: 'select', required: true, options: ['news', 'education', 'media', 'other'] },
    {
      name: 'status', type: 'select', required: true, defaultValue: 'pending',
      options: ['pending', 'approved', 'disabled'],
      access: { create: operatorField, update: operatorField },
    },
  ],
}
