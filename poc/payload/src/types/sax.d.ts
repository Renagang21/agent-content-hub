// Minimal typed surface of sax 1.6.1 used by the RSS parser.
declare module 'sax' {
  interface SaxParser {
    onopentag: (tag: {name: string; attributes: Record<string,string>}) => void
    onclosetag: (name: string) => void
    ontext: (value: string) => void
    oncdata: (value: string) => void
    ondoctype: (value: string) => void
    onerror: (error: Error) => void
    write(value: string): SaxParser
    close(): SaxParser
  }
  const sax: {parser(strict: boolean, options?: {strictEntities?: boolean}): SaxParser}
  export default sax
}
