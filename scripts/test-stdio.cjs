// Drive the release executable directly, including LSP byte framing. This
// test needs only Node and the built binary, with no editor or client library.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { once } = require('node:events')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { pathToFileURL } = require('node:url')

const root = path.resolve(__dirname, '..')
const binary = path.join(root, 'editors/vscode/bin/heme-jp-patent-lsp')
const file = path.join(root, 'examples/dew.jppat')
const example = readFileSync(file, 'utf8')
const language = 'heme-patent-jp'

async function *frames(stream) {
  let bytes = Buffer.alloc(0)
  for await (const chunk of stream) {
    bytes = Buffer.concat([bytes, chunk])
    for (;;) {
      const separator = bytes.indexOf('\r\n\r\n')
      if (separator < 0) break
      const header = bytes.toString('ascii', 0, separator)
      const size = Number(/^Content-Length:\s*(\d+)\s*$/im.exec(header)?.[1])
      assert.ok(Number.isSafeInteger(size) && size > 0, header)
      const start = separator + 4
      if (bytes.length < start + size) break
      yield JSON.parse(bytes.toString('utf8', start, start + size))
      bytes = bytes.subarray(start + size)
    }
  }
  assert.equal(bytes.length, 0, 'Incomplete LSP frame')
}

// JavaScript string offsets match the negotiated UTF-16 positions.
function tokenRange(text, token) {
  const offset = text.indexOf(token)
  assert.ok(offset >= 0)
  const before = text.slice(0, offset).split(/\r\n?|\n/)
  const start = { line: before.length - 1, character: before.at(-1).length }
  return { start, end: { ...start, character: start.character + token.length } }
}

// Change only the publication marker on the preceding line. A cached
// diagnostic or an old code-action context must never authorize an edit.
async function exerciseCitationScope({ send, request, diagnostics }) {
  const uri = 'untitled:scope.jppat'
  const textDocument = { uri }
  const query = (method, params) => request('textDocument/' + method, { textDocument, ...params })
  const context = { diagnostics: [], only: ['quickfix'] }
  const head = '【請求項１】受け皿。\r\n【請求項２】台。\r\n【請求項３】💧'
  const wrap = '\r\n　請求項'
  const tail = 'に記載の装置。\r\n【請求項４】請求項２の灯。'
  const text = head + wrap + '９' + tail
  const range = tokenRange(text, '９')
  const sourcePoint = tokenRange(text, '💧').end
  const marker = '特許文献１（特開平１０－１２３４５６号公報）の'
  let version = 1
  const change = async (range, text) => {
    send('textDocument/didChange', {
      textDocument: { uri, version: ++version }, contentChanges: [range ? { range, text } : { text }]
    })
    return diagnostics(uri, version)
  }
  async function external(position) {
    for (const method of ['hover', 'definition', 'completion', 'references']) {
      assert.equal(await query(method, {
        position, context: method === 'references' ? { includeDeclaration: true } : undefined
      }), null, method)
    }
    assert.deepEqual(await query('codeAction', { range: { start: position, end: position }, context }), [])
  }

  send('textDocument/didOpen', { textDocument: { uri, languageId: language, version, text } })
  const warnings = await diagnostics(uri, version)
  assert.equal(warnings.length, 1)
  assert.deepEqual(warnings[0].range, range)
  assert.equal((await query('codeAction', { range, context })).length, 2)
  assert.deepEqual(await change({ start: sourcePoint, end: sourcePoint }, marker), [])
  await external(range.start)
  assert.deepEqual(await query('codeAction', { range, context: { ...context, diagnostics: warnings } }), [])
  assert.deepEqual(await change(range, ''), [])
  await external(range.start)
  assert.deepEqual(await change({ start: range.start, end: range.start }, '１'), [])
  await external(range.start)
  const symbols = await query('documentSymbol')
  const refs = (index) => query('references', { position: symbols[index].selectionRange.start, context: { includeDeclaration: false } })
  assert.deepEqual(await refs(0), [])
  const local = await refs(1)
  assert.equal(local.length, 1)
  assert.equal(local[0].range.start.line, 4)
  assert.deepEqual(await change(range, '９'), [])
  assert.deepEqual(await change(tokenRange(head + marker, marker), ''), warnings)
  const choices = await query('codeAction', { range, context })
  assert.equal(choices.length, 2)
  assert.ok(choices.every(choice => !choice.isPreferred))
  assert.deepEqual(choices[1].edit.documentChanges, [{ textDocument: { uri, version }, edits: [{ range, newText: '２' }] }])

  for (const intro of [
    '特許文献１の\n請求項', '特許第１２３４５６７号\nの請求項', '特開２０２４－１２３４５６号公報に記載の\n請求項',
    '特公昭６０－１２３４５号の請求項', '特許文献1(特開2024-123456)の請求項', '国際公開第２０２４／１２３４５６号パンフレットの請求項',
    '特許文献１の請求項９、\n又は請求項', '特許文献１の請求項９～\n請求項', '特許文献１の請求項９及び／又は\n請求項'
  ]) {
    const prefix = head + intro
    const position = tokenRange(prefix + tail, 'に記載の装置。').start
    for (const number of ['１０', '１', '']) {
      assert.deepEqual(await change(null, prefix + number + tail), [], intro)
      await external(position)
    }
  }

  for (const label of ['（取り消し）', '〔削除〕', '（本項削除）', '\n【削除】']) {
    const marked = text.replace('台。', label)
    const [warning] = await change(null, marked)
    assert.equal(warning.code, 'missing-claim')
    assert.deepEqual(await query('codeAction', { range: warning.range, context }), [])
    const list = await query('completion', { position: warning.range.start })
    assert.deepEqual(list.items.map(item => item.label), ['請求項１'])
  }
  const [blocked] = await change(null, text.replace('💧', '（取り下げ）💧'))
  assert.deepEqual(await query('codeAction', { range: blocked.range, context }), [])
  assert.equal(await query('completion', { position: blocked.range.start }), null)
}

async function exerciseSpecification({ send, request, diagnostics }) {
  const specFile = path.join(root, 'examples/collector.jppat')
  const spec = readFileSync(specFile, 'utf8')
  const uri = 'untitled:collector.jppat'
  const textDocument = { uri }
  const query = (method, params) => request('textDocument/' + method, { textDocument, ...params })
  let version = 1
  const change = async (range, text) => {
    send('textDocument/didChange', {
      textDocument: { uri, version: ++version }, contentChanges: [{ range, text }]
    })
    return diagnostics(uri, version)
  }
  send('textDocument/didOpen', { textDocument: { uri, languageId: language, version, text: spec } })
  assert.deepEqual(await diagnostics(uri, version), [])

  const innermost = tokenRange(spec, 'さらに好ましくは')
  const overview = await query('hover', { position: innermost.start })
  assert.match(overview.contents.value, /１８０００ｎｍ.*18 μm.*範囲内/)

  const parentLimit = tokenRange(spec, '２２μｍ以下')
  const digits = { start: parentLimit.start, end: { line: parentLimit.start.line, character: parentLimit.start.character + 2 } }
  const warnings = await change(digits, '１９')
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0].code, 'preference-range')
  assert.deepEqual(warnings[0].range, tokenRange(spec, '１７μｍ以上２０μｍ以下'))
  assert.equal(warnings[0].relatedInformation.length, 1)
  assert.deepEqual(await change(digits, '２２'), [])

  const copper = tokenRange(spec, '銅')
  const copperDefs = await query('definition', { position: copper.start })
  assert.equal(copperDefs.length, 3)
  assert.deepEqual(await query('definition', { position: copperDefs[0].range.start }), [{ uri, range: copper }])

  assert.deepEqual(await change(innermost, 'さらに好'), [])
  const caret = { line: innermost.start.line, character: innermost.start.character + 4 }
  const list = await query('completion', { position: caret, context: { triggerKind: 2, triggerCharacter: '好' } })
  assert.equal(list.items.length, 1)
  assert.equal(list.items[0].textEdit.newText, 'さらに好ましくは')
  assert.deepEqual(await change(list.items[0].textEdit.range, list.items[0].textEdit.newText), [])
  send('textDocument/didClose', { textDocument })
  assert.deepEqual(await diagnostics(uri, version), [])
  assert.equal(readFileSync(specFile, 'utf8'), spec)
}

// Compare the text behind each range. An exact range is checked elsewhere.
function textAt(text, { start, end }) {
  const lines = text.split(/\r\n?|\n/)
  if (start.line === end.line) return lines[start.line].slice(start.character, end.character)
  return [lines[start.line].slice(start.character), ...lines.slice(start.line + 1, end.line),
    lines[end.line].slice(0, end.character)].join('\n')
}

// The claim tree, folds, highlights and selections of the bundled examples.
async function exerciseStructure({ send, request, diagnostics }) {
  const spec = readFileSync(path.join(root, 'examples/collector.jppat'), 'utf8')
  const other = { uri: 'untitled:other-structure.jppat' }
  const drafts = { dew: example, collector: spec }
  // A second draft with the same numbers must never join the results.
  send('textDocument/didOpen', { textDocument: { ...other, languageId: language, version: 1, text: '【請求項１】灯。\n【請求項９】請求項１～５の灯。' } })
  await diagnostics(other.uri, 1)
  for (const [name, text] of Object.entries(drafts)) {
    const textDocument = { uri: `untitled:${name}-structure.jppat` }
    const query = (method, params) => request('textDocument/' + method, { textDocument, ...params })
    send('textDocument/didOpen', { textDocument: { ...textDocument, languageId: language, version: 1, text } })
    await diagnostics(textDocument.uri, 1)
    const folds = await query('foldingRange')
    const line = fragment => tokenRange(text, fragment).start.line
    const folded = (first, last) => folds.some(fold => fold.startLine === line(first) && fold.endLine === line(last))
    assert.ok(folds.every(fold => fold.startLine < fold.endLine))
    if (name === 'collector') {
      assert.ok(folded('【書類名】明細書', '３０　被膜') && folded('【書類名】特許請求の範囲', '前記膜厚が１７μｍ以上'))
      assert.ok(folded('【実施例１】', '金属は銅である') && folded('【比較例１】', '膜厚は３０μｍである'))
      assert.ok(folded('【書類名】要約書', '【選択図】') && folded('【請求項１】', '親水性の被膜とを備える'))
      assert.deepEqual(folds.at(-1), { startLine: 0, endLine: 1, kind: 'comment' })
      const thickness = await query('documentHighlight', { position: tokenRange(text, '１８０００ｎｍ').start })
      assert.ok(thickness.length > 5)
      assert.deepEqual(thickness.filter(item => item.kind === 3).map(item => textAt(text, item.range)), ['１０μｍ以上３０μｍ未満'])
      assert.equal(thickness.filter(item => item.kind === 2).length, thickness.length - 1)
      const copper = await query('documentHighlight', { position: tokenRange(text, '銅').start })
      assert.deepEqual(copper.map(item => [textAt(text, item.range), item.kind]), [['銅', 3], ['銅', 2], ['銅', 2], ['銅', 2]])
      const lines = text.split(/\r\n?|\n/)
      const wholeRange = { start: { line: 0, character: 0 }, end: { line: lines.length - 1, character: lines.at(-1).length } }
      const hints = await query('inlayHint', { range: wholeRange })
      assert.equal(hints.length, 1)
      const nm = tokenRange(text, '１８０００ｎｍ')
      assert.deepEqual(hints[0].position, nm.end)
      assert.equal(hints[0].paddingLeft, true)
      assert.equal(hints[0].label.length, 1)
      assert.equal(hints[0].label[0].value, '= 18 μm')
      assert.deepEqual(hints[0].label[0].location, { uri: textDocument.uri, range: tokenRange(text, '１０μｍ以上３０μｍ未満') })
      assert.match(hints[0].label[0].tooltip, /膜厚の基本範囲.*範囲内/)
      assert.deepEqual(await query('inlayHint', { range: { start: { line: 0, character: 0 }, end: { line: 5, character: 0 } } }), [])
      const [grown] = await query('selectionRange', { positions: [tokenRange(text, '１８０００ｎｍ').start] })
      const steps = []
      for (let step = grown; step; step = step.parent) steps.push(textAt(text, step.range))
      assert.deepEqual(steps.slice(0, 3), ['１８０００', '１８０００ｎｍ', '膜厚は１８０００ｎｍ'])
      assert.ok(steps.some(step => step.startsWith('【実施例２】') && step.endsWith('実施例１と同じとする。')))
      assert.ok(steps.at(-1).startsWith('# 架空の発明'))
    } else {
      const outline = await query('documentSymbol')
      const two = outline[1].selectionRange
      const marks = await query('documentHighlight', { position: two.start })
      assert.deepEqual(marks.map(item => [textAt(text, item.range), item.kind]), [['２', 3], ['１～３', 2]])
      const [item] = await query('prepareCallHierarchy', { position: two.start })
      assert.equal(item.name, '請求項２')
      assert.deepEqual(item.selectionRange, two)
      const incoming = await request('callHierarchy/incomingCalls', { item })
      assert.deepEqual(incoming.map(call => call.from.name), ['請求項４'])
      assert.deepEqual(incoming[0].fromRanges, [tokenRange(text, '１～３')])
      const outgoing = await request('callHierarchy/outgoingCalls', { item: incoming[0].from })
      assert.deepEqual(outgoing.map(call => call.to.name), ['請求項１', '請求項２', '請求項３'])
      assert.ok(outgoing.every(call => call.to.uri === textDocument.uri))
      assert.equal(await query('prepareCallHierarchy', { position: tokenRange(text, '９').start }), null)
      const dewLines = text.split(/\r\n?|\n/)
      assert.deepEqual(await query('inlayHint', { range: { start: { line: 0, character: 0 }, end: { line: dewLines.length - 1, character: dewLines.at(-1).length } } }), [])
      send('textDocument/didClose', { textDocument })
      await diagnostics(textDocument.uri, 1)
      assert.equal(await request('callHierarchy/incomingCalls', { item }), null)
    }
  }
}

// One server process per test. The capabilities resemble a small editor.
async function start(t, features = {}) {
  const child = spawn(binary, [], { cwd: path.dirname(binary) })
  t.after(() => { if (child.exitCode === null) child.kill() })
  const closed = once(child, 'close')
  const replies = frames(child.stdout)
  let sequence = 0
  function send(method, params, id) {
    const body = JSON.stringify({ jsonrpc: '2.0', id, method, params })
    child.stdin.write('Content-Length: ' + Buffer.byteLength(body) + '\r\n\r\n' + body)
  }
  async function receive() {
    const reply = await replies.next()
    assert.ok(!reply.done, 'Unexpected end of server output')
    assert.equal(reply.value.jsonrpc, '2.0')
    assert.equal(reply.value.error, undefined)
    return reply.value
  }
  async function request(method, params) {
    const id = ++sequence
    send(method, params, id)
    const reply = await receive()
    assert.equal(reply.id, id, JSON.stringify(reply))
    return reply.result
  }
  async function diagnostics(uri, version) {
    const message = await receive()
    assert.equal(message.method, 'textDocument/publishDiagnostics')
    assert.equal(message.params.uri, uri)
    assert.equal(message.params.version, version)
    return message.params.diagnostics
  }

  const init = await request('initialize', {
    processId: process.pid, rootUri: null,
    capabilities: {
      general: { positionEncodings: ['utf-16'] },
      workspace: { workspaceEdit: { documentChanges: true, ...features.workspaceEdit } },
      textDocument: {
        publishDiagnostics: { versionSupport: true, relatedInformation: true },
        documentSymbol: { hierarchicalDocumentSymbolSupport: true },
        codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ['quickfix'] } }, isPreferredSupport: true, ...features.codeAction },
        ...features.textDocument
      }
    }
  })
  assert.equal(init.serverInfo.name, 'Heme JP Patent')
  assert.equal(init.capabilities.positionEncoding, 'utf-16')
  assert.deepEqual(init.capabilities.completionProvider.triggerCharacters,
    ['項', 'ま', 'ら', '好', 'え', '挙', '発', '明', '下', '実'])
  assert.deepEqual(init.capabilities.codeActionProvider.codeActionKinds, ['quickfix'])
  send('initialized', {})

  async function finish() {
    assert.equal(await request('shutdown', null), null)
    send('exit')
    child.stdin.end()
    assert.ok((await replies.next()).done)
    assert.deepEqual(await closed, [0, null])
    assert.equal(readFileSync(file, 'utf8'), example)
  }
  return { init, send, request, diagnostics, finish }
}

test('Japanese drafts over stdio, including isolation, edits and undo', { timeout: 15000 }, async t => {
  const { init, send, request, diagnostics, finish } = await start(t)
  assert.equal(init.capabilities.documentSymbolProvider, true)

  const range = tokenRange(example, '９')
  const context = { diagnostics: [], only: ['quickfix'] }
  // The next response must be the requested result. Any diagnostics on
  // unrelated opens or changes would be observable here as a notification.
  for (const [uri, languageId] of [
    ['file:///unrelated.uspat', 'heme-patent-us'],
    ['file:///plain.jppat', 'plaintext'],
    ['untitled:other', 'markdown']
  ]) {
    const textDocument = { uri }
    send('textDocument/didOpen', { textDocument: { uri, languageId, version: 1, text: example } })
    assert.equal(await request('textDocument/documentSymbol', { textDocument }), null)
    send('textDocument/didChange', { textDocument: { uri, version: 2 }, contentChanges: [{ range, text: '８' }] })
    for (const method of ['hover', 'definition', 'completion', 'references']) {
      assert.equal(await request('textDocument/' + method, {
        textDocument, position: range.start, context: method === 'references' ? { includeDeclaration: true } : undefined
      }), null)
    }
    assert.equal(await request('textDocument/codeAction', { textDocument, range, context }), null)
    send('textDocument/didClose', { textDocument })
    assert.equal(await request('textDocument/documentSymbol', { textDocument }), null)
  }

  for (const uri of [pathToFileURL(file).href, 'untitled:dew.jppat']) {
    const textDocument = { uri }
    const query = (method, args = {}) => request('textDocument/' + method, { textDocument, ...args })
    const change = (version, text) => send('textDocument/didChange', {
      textDocument: { uri, version }, contentChanges: [{ range, text }]
    })
    send('textDocument/didOpen', { textDocument: { uri, languageId: language, version: 7, text: example } })
    const warnings = await diagnostics(uri, 7)
    assert.equal(warnings.length, 1)
    assert.equal(warnings[0].source, 'heme-jp-patent')
    assert.equal(warnings[0].code, 'missing-claim')
    assert.deepEqual(warnings[0].range, range)
    const outline = await query('documentSymbol')
    assert.deepEqual(outline.map(claim => claim.name), ['請求項１', '請求項２', '請求項３', '請求項４', '請求項５'])
    const heading = outline[1].selectionRange
    const references = () => query('references', { position: heading.start, context: { includeDeclaration: false } })
    const interval = { uri, range: tokenRange(example, '１～３') }
    assert.deepEqual(await references(), [interval])
    const actions = await query('codeAction', { range, context: { ...context, diagnostics: warnings } })
    assert.equal(actions.length, 3)
    for (const [i, action] of actions.entries()) {
      assert.equal(action.kind, 'quickfix')
      assert.ok(!action.isPreferred && !action.disabled && !action.command)
      assert.deepEqual(action.diagnostics, warnings)
      assert.deepEqual(action.edit, { documentChanges: [{
        textDocument: { uri, version: 7 }, edits: [{ range, newText: '１２３'[i] }]
      }] })
    }
    const chosen = actions[1].edit.documentChanges[0]
    assert.match(actions[1].title, /引用を請求項２に変更.*前記傾斜板/)
    change(chosen.textDocument.version + 1, chosen.edits[0].newText)
    assert.deepEqual(await diagnostics(uri, 8), [])
    assert.deepEqual(await query('definition', { position: range.end }), [{ uri, range: heading }])
    assert.match((await query('hover', { position: range.start })).contents.value, /請求項２.*引用2件/)
    assert.deepEqual(await references(), [interval, { uri, range }])
    assert.deepEqual(await query('codeAction', { range, context }), [])
    change(9, '９')
    assert.deepEqual(await diagnostics(uri, 9), warnings)
    assert.deepEqual(await references(), [interval])
    const refreshed = await query('codeAction', { range, context })
    assert.equal(refreshed[1].edit.documentChanges[0].textDocument.version, 9)
  }

  await exerciseCitationScope({ send, request, diagnostics })
  await exerciseSpecification({ send, request, diagnostics })
  await exerciseStructure({ send, request, diagnostics })
  await finish()
})

// The language client in VS Code offers both annotations and pull requests.
// Expect one described edit and no second source of the same warnings.
test('A described Quick Fix and pushed warnings for a modern editor', { timeout: 15000 }, async t => {
  const { init, send, request, diagnostics, finish } = await start(t, {
    workspaceEdit: { changeAnnotationSupport: { groupsOnLabel: true } },
    codeAction: { honorsChangeAnnotations: true },
    textDocument: {
      diagnostic: { dynamicRegistration: true, relatedDocumentSupport: true },
      documentSymbol: { hierarchicalDocumentSymbolSupport: true, labelSupport: true },
      definition: { linkSupport: true },
      hover: { contentFormat: ['markdown', 'plaintext'] }
    }
  })
  assert.deepEqual(init.capabilities.documentSymbolProvider, { label: '特許請求の範囲' })
  assert.deepEqual(init.capabilities.inlayHintProvider, {})
  assert.equal(init.capabilities.diagnosticProvider, undefined)
  const uri = 'untitled:modern.jppat'
  send('textDocument/didOpen', { textDocument: { uri, languageId: language, version: 1, text: example } })
  const [warning] = await diagnostics(uri, 1)
  const cite1 = tokenRange(example, '請求項１に記載')
  const digit1 = { start: { line: cite1.start.line, character: cite1.start.character + 3 }, end: { line: cite1.start.line, character: cite1.start.character + 4 } }
  const links = await request('textDocument/definition', { textDocument: { uri }, position: digit1.start })
  assert.equal(links.length, 1)
  assert.deepEqual(links[0].originSelectionRange, digit1)
  assert.equal(links[0].targetUri, uri)
  const outline = await request('textDocument/documentSymbol', { textDocument: { uri } })
  assert.deepEqual(links[0].targetRange, outline[0].range)
  assert.deepEqual(links[0].targetSelectionRange, outline[0].selectionRange)
  const mdHover = await request('textDocument/hover', { textDocument: { uri }, position: digit1.start })
  assert.equal(mdHover.contents.kind, 'markdown')
  assert.match(mdHover.contents.value, /\*\*請求項１\*\*.*傾斜板/s)
  const actions = await request('textDocument/codeAction', {
    textDocument: { uri }, range: warning.range, context: { diagnostics: [warning], only: ['quickfix'] }
  })
  assert.equal(actions.length, 3)
  for (const [i, { edit }] of actions.entries()) {
    const [[id, note], ...rest] = Object.entries(edit.changeAnnotations)
    assert.equal(rest.length, 0)
    assert.equal(note.label, '引用番号の変更')
    assert.equal(note.description, `請求項９を請求項${'１２３'[i]}に変更。引用先は原文で確認してください。`)
    assert.ok(!note.needsConfirmation)
    assert.deepEqual(edit.documentChanges, [{
      textDocument: { uri, version: 1 }, edits: [{ range: warning.range, newText: '１２３'[i], annotationId: id }]
    }])
  }
  await finish()
})
