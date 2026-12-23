import nextVitals from 'eslint-config-next/core-web-vitals'
import nextTypeScript from 'eslint-config-next/typescript'

const config = [
  ...nextVitals,
  ...nextTypeScript,
  { ignores: ['.next/**', 'src/payload-types.ts', 'src/payload-generated-schema.ts', 'next-env.d.ts'] },
]

export default config
