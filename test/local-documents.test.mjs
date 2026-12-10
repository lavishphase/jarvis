import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, link, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createLocalDocuments, localDocumentsIntent } from '../bridge/local-documents.mjs'

const signal = new AbortController().signal
async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), 'jarvis-docs-'))
  t.after(() => rm(root, {recursive: true, force: true}))
  return root
}
test('requires an explicit docs command and sends summaries only to its local adapter', async t => {
  const root = await workspace(t)
  const name = 'Notes.md'
  await writeFile(join(root,name), 'पहली पंक्ति\nConsideration & <script>\nconsideration for an agreement')
  const find = localDocumentsIntent('Jarvis, docs find "consideration" in "Notes.md"')
  assert.deepEqual(find,{op:'find',query:'consideration',name})
  assert.equal(localDocumentsIntent('summarize Notes.md'),null)
  assert.deepEqual(localDocumentsIntent('docs find " " in "Notes.md"'),{op:'help'})
  const plain = createLocalDocuments({root})
  assert.match((await plain(find,signal)).panel.html, /2 matching lines.*&amp; &lt;script&gt;/s)
  assert.match((await plain({op:'stats',name},signal)).panel.html,/3 extracted lines/)
  assert.match((await plain({op:'summarize',name},signal)).answer, /only available/)
  const local = createLocalDocuments({root,localReply:async messages => {
    assert.match(messages[0].content,/agreement/)
    return {answer:'- <agreement>'}
  }})
  assert.match((await local({op:'summarize',name},signal)).panel.html,/&lt;agreement&gt;/)
})

test('refuses traversal, device names, hard links, and non-PDF data', async t => {
  const root = await workspace(t)
  await writeFile(join(root,'test.md'),'plain')
  await link(join(root,'test.md'),join(root,'link.md'))
  await writeFile(join(root,'fake.pdf'),'plain')
  const docs = createLocalDocuments({root,extract:async () => assert.fail('Not a PDF')})
  for (const name of ['../test.md','C:\\test.md','CON.md']) {
    assert.match((await docs({op:'preview',name},signal)).answer,/Place|Put/)
  }
  assert.match((await docs({op:'preview',name:'link.md'},signal)).answer,/not a link/)
  assert.match((await docs({op:'preview',name:'fake.pdf'},signal)).answer,/header/)
  assert.match((await docs({op:'preview',name:'missing.pdf'},signal)).answer,/not found/)
})

const supportsPdf = (() => { try { execFileSync('pdftotext',['-v'],{stdio:'ignore'}); return true } catch { return false } })()
test('extracts and searches a real local text PDF', {skip: !supportsPdf}, async t => {
  const root = await workspace(t)
  const stream = 'BT /F1 14 Tf 25 80 Td (Contract notes: an agreement) Tj ET'
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objs.map((obj,i) => {
    const offset = pdf.length
    pdf += (i+1) + ' 0 obj\n' + obj + '\nendobj\n'
    return offset
  })
  const start = pdf.length
  pdf += 'xref\n0 6\n0000000000 65535 f \n' + offsets.map(n => String(n).padStart(10,'0') + ' 00000 n \n').join('')
  pdf += 'trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n' + start + '\n%%EOF\n'
  await writeFile(join(root,'law.pdf'),pdf)
  const docs = createLocalDocuments({root})
  const result = await docs({op:'find',name:'law.pdf',query:'agreement'},signal)
  assert.match(result.panel?.html ?? result.answer,/Contract notes: an agreement/)
})
