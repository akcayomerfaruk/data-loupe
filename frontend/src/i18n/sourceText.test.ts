import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const root = join(process.cwd(), 'src')
// Örnek CSV dosyalarının içeriği arayüz metni değil, veridir.
const sampleData = ['engine/demo.ts', 'engine/legacyDemo.ts']
// Arayüz metni değil, Türkçe ek kuralı.
const turkishGrammar = 'i18n/suffix.ts'
const spokenAttributes =
  /^(?:aria-label|aria-valuetext|alt|title|label|placeholder|description|text|\w+(?:Label|Placeholder))$/
const turkishLetters = /[çğıöşüÇĞİÖŞÜ]/
const word = /\p{L}{2}/u

function hardcodedTexts(path: string, source: string) {
  const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const found: string[] = []
  const report = (node: ts.Node, text: string) => {
    const { line } = file.getLineAndCharacterOfPosition(node.getStart())
    found.push(`${path}:${line + 1} ${text.trim()}`)
  }
  function visit(node: ts.Node) {
    if (ts.isJsxText(node) && word.test(node.text)) report(node, node.text)
    else if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
      // Tek harf, veri karşılaştırmasıdır ("ı" → "i").
      if (turkishLetters.test(node.text) && node.text.length > 1) report(node, node.text)
      else if (
        ts.isJsxAttribute(node.parent) &&
        spokenAttributes.test(node.parent.name.getText()) &&
        word.test(node.text)
      )
        report(node, node.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

describe('kodda gömülü metin', () => {
  it('denetim gömülü metni yakalar', () => {
    const sample = '<p title="Kapat">Notlar{`${n} satır`}{t("a.b")}</p>'
    expect(hardcodedTexts('x.tsx', sample)).toHaveLength(3)
  })

  it('arayüz metinlerinin tamamı tr.json ve en.json içinde', () => {
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .map((path) => path.split(sep).join('/'))
      .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
      .filter((path) => !sampleData.includes(path) && path !== turkishGrammar)
    expect(files.length).toBeGreaterThan(50)
    const found = files.flatMap((path) =>
      hardcodedTexts(relative(root, join(root, path)), readFileSync(join(root, path), 'utf8')),
    )
    expect(found).toEqual([])
  })
})
