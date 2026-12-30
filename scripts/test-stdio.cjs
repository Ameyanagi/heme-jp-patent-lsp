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
  assert.deepEqual(init.capabilities.completionProvider.triggerCharacters, ['項'])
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

  assert.equal(await request('shutdown', null), null)
  send('exit')
  child.stdin.end()
  assert.ok((await replies.next()).done)
  assert.deepEqual(await closed, [0, null])
  assert.equal(readFileSync(file, 'utf8'), example)
})
