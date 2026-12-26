// Uygulamanın içinde dağıtılan paketler ve onların getirdikleri. Yalnızca geliştirmede
// kullanılanlar yazılmaz. Paket eklenince buraya da eklenir, licenses.test.ts denetler.
const texts = import.meta.glob<string>(
  '/node_modules/{react,react-dom,scheduler,react-router,react-router-dom,cookie,set-cookie-parser,lucide-react,papaparse,jspdf,fflate,fast-png,iobuffer,pako,@babel/runtime,@fontsource-variable/manrope}/LICENSE*',
  { query: '?raw', import: 'default', eager: true },
)

/** Pencerede, paketin adının altında ne işe yaradığı yazar. */
const purposes = {
  react: 'interface',
  'react-dom': 'interface',
  scheduler: 'interface',
  'react-router': 'pages',
  'react-router-dom': 'pages',
  cookie: 'pages',
  'set-cookie-parser': 'pages',
  'lucide-react': 'icons',
  papaparse: 'csv',
  jspdf: 'pdf',
  fflate: 'pdf',
  'fast-png': 'pdf',
  iobuffer: 'pdf',
  pako: 'pdf',
  '@babel/runtime': 'pdf',
  '@fontsource-variable/manrope': 'font',
} as const
type Purpose = (typeof purposes)[keyof typeof purposes]

export const licenses = Object.entries(texts)
  .map(([path, text]) => {
    const name = path.replace(/^\/node_modules\/|\/LICENSE[^/]*$/g, '')
    return { name, purpose: (purposes as Record<string, Purpose>)[name], text: text.trim() }
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'en'))
