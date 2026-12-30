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

test('Japanese drafts over stdio, including isolation, edits and undo', { timeout: 15000 }, async t => {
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
      workspace: { workspaceEdit: { documentChanges: true } },
      textDocument: {
        publishDiagnostics: { versionSupport: true, relatedInformation: true },
        documentSymbol: { hierarchicalDocumentSymbolSupport: true },
        codeAction: { codeActionLiteralSupport: { codeActionKind: { valueSet: ['quickfix'] } }, isPreferredSupport: true }
      }
    }
  })
  assert.equal(init.serverInfo.name, 'Heme JP Patent')
  assert.equal(init.capabilities.positionEncoding, 'utf-16')
  assert.deepEqual(init.capabilities.completionProvider.triggerCharacters,
    ['項', 'ま', 'ら', '好', 'え', '挙', '発', '明', '下', '実'])
  assert.deepEqual(init.capabilities.codeActionProvider.codeActionKinds, ['quickfix'])
  send('initialized', {})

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
  assert.equal(await request('shutdown', null), null)
  send('exit')
  child.stdin.end()
  assert.ok((await replies.next()).done)
  assert.deepEqual(await closed, [0, null])
  assert.equal(readFileSync(file, 'utf8'), example)
})
