const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vscode = require('vscode')
const manifest = require('./package.json')

const run = (name, ...args) => vscode.commands.executeCommand(`vscode.execute${name}Provider`, ...args)
const diagnostics = doc => vscode.languages.getDiagnostics(doc.uri)
const codeOf = warning => warning.code?.value ?? warning.code
const targetUri = hit => hit.targetUri ?? hit.uri
const targetSelection = hit => hit.targetSelectionRange ?? hit.range

async function waitFor(check, message) {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (check()) return
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  assert.fail(message)
}

const sample = {
  id: 'heme-patent-jp', name: '請求項１', preview: '傾斜板',
  command: 'heme-jp-patent.openExample', title: 'Open Example',
  first: '請求項１に記載', missing: '９', range: '１～３', repair: '２', second: '請求項２', last: '５'
}

async function fixes(doc, selection, kind = 'quickfix') {
  const actions = await run('CodeAction', doc.uri, selection, kind)
  return (actions ?? []).filter(action => action.title.startsWith('引用を請求項'))
}

// VS Code cancels pending actions when its provider registry changes during
// startup. A late cancellation can turn three returned actions into [].
// Bound repeated positive lookups to the same snapshot while providers register.
// https://github.com/microsoft/vscode/blob/5333c1dd678257d8b3d71cbd683e0923ad2d3d0d/src/vs/editor/contrib/codeAction/browser/codeAction.ts#L143-L148
async function offeredFixes(doc, selection) {
  const version = doc.version
  const current = () => !doc.isClosed && doc.version === version && doc.languageId === sample.id
  for (const delay of [0, 40, 80, 160, 320]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay))
    assert.ok(current(), 'The selected draft changed during the Quick Fix probe')
    try {
      const actions = await fixes(doc, selection)
      assert.ok(current(), 'The selected draft changed before the Quick Fix reply')
      if (actions.length) return actions
    } catch (error) {
      if (error?.name !== 'Canceled') throw error
    }
  }
  return []
}

async function exerciseQuickFix(doc, warning, outline) {
  const before = doc.getText()
  const dirty = doc.isDirty
  const { range } = warning
  const numbers = ['１', '２', '３']
  // executeCodeActionProvider omits linked diagnostics. The Blood client
  // separately verifies the complete diagnostic and document version.
  assert.deepEqual(await fixes(doc, range, 'refactor'), [])
  assert.deepEqual(await fixes(doc, outline[4].range), [])
  let selected
  for (const selection of [range, new vscode.Range(range.start, range.start), new vscode.Range(range.end, range.end)]) {
    const actions = await offeredFixes(doc, selection)
    assert.equal(actions.length, 3, `Expected 3 choices for ${sample.id} at ${selection.start.character}`)
    for (const [i, action] of actions.entries()) {
      assert.equal(action.kind?.value, 'quickfix')
      assert.ok(!action.isPreferred && !action.disabled && !action.command)
      assert.equal(action.edit.size, 1)
      const edits = action.edit.get(doc.uri)
      assert.equal(edits.length, 1)
      assert.ok(edits[0].range.isEqual(range))
      assert.equal(edits[0].newText, numbers[i])
      if (edits[0].newText === sample.repair) {
        assert.ok(action.title.includes(sample.second))
        assert.ok(action.title.includes('前記傾斜板'))
        selected = action
      }
    }
    assert.equal(doc.getText(), before)
  }
  assert.ok(selected)
  const fixed = before.slice(0, doc.offsetAt(range.start)) + sample.repair + before.slice(doc.offsetAt(range.end))
  assert.ok(await vscode.workspace.applyEdit(selected.edit))
  assert.equal(doc.getText(), fixed)
  await waitFor(() => diagnostics(doc).length === 0, 'The selected fix should clear the warning')
  assert.deepEqual(await fixes(doc, range), [])
  const target = outline[1].selectionRange
  const definitions = await run('Definition', doc.uri, range.start)
  assert.equal(definitions.length, 1)
  assert.ok(targetSelection(definitions[0]).isEqual(target) && targetUri(definitions[0]).toString() === doc.uri.toString())
  assert.ok(definitions[0].targetRange?.isEqual(outline[1].range))
  assert.ok(definitions[0].originSelectionRange?.isEqual(range))
  const uses = await run('Reference', doc.uri, target.start)
  assert.ok(uses.some(loc => loc.range.isEqual(range) && loc.uri.toString() === doc.uri.toString()))
  assert.ok(uses.some(loc => doc.getText(loc.range) === sample.range))
  await vscode.commands.executeCommand('undo')
  assert.equal(doc.getText(), before)
  assert.equal(doc.isDirty, dirty)
  await waitFor(() => diagnostics(doc).length === 1 && diagnostics(doc)[0].range.isEqual(range) &&
    diagnostics(doc)[0].message === warning.message, 'One Undo should restore the exact warning')
  assert.equal(codeOf(diagnostics(doc)[0]), 'missing-claim')
}

async function exercise(doc) {
  const editor = await vscode.window.showTextDocument(doc, { preview: false })
  const uri = doc.uri
  const edit = async (range, text) => assert.ok(await editor.edit(builder => builder.replace(range, text)))
  const warning = diagnostics(doc)[0]
  assert.equal(warning.source, 'heme-jp-patent')
  assert.equal(warning.severity, vscode.DiagnosticSeverity.Warning)
  assert.equal(codeOf(warning), 'missing-claim')
  assert.ok(warning.message.includes('請求項５が引用する請求項９'))
  assert.equal(doc.getText(warning.range), sample.missing)
  assert.ok(doc.lineAt(warning.range.start.line).text.slice(0, warning.range.start.character).includes('💧'))
  const missing = await run('Hover', uri, warning.range.start)
  assert.equal(missing?.length ?? 0, 0, 'The missing link warning should appear just once')

  const outline = await run('DocumentSymbol', uri)
  assert.equal(outline.length, 5)
  assert.equal(outline[0].name, sample.name)
  assert.ok(outline[0].detail.includes(sample.preview))
  assert.ok(outline[0].range.end.line > outline[0].range.start.line)
  assert.equal(doc.getText(outline[4].selectionRange), sample.last)
  await exerciseQuickFix(doc, warning, outline)
  const start = doc.getText().indexOf(sample.first)
  assert.ok(start >= 0)
  const numberAt = sample.first.search(/[1１]/)
  const point = doc.positionAt(start + numberAt)
  // At an adjacent-word boundary VS Code can return the word to the left.
  const word = doc.getWordRangeAtPosition(point.translate(0, 1))
  assert.equal(word && doc.getText(word), sample.first[numberAt], sample.id)
  for (const caret of [point, point.translate(0, 1)]) {
    const hovers = await run('Hover', uri, caret)
    assert.ok(hovers.some(h => h.contents.some(item => item.value.replaceAll('&nbsp;', ' ').includes(sample.preview))))
    assert.ok(hovers.some(h => h.contents.some(item => item.value.includes('**請求項１**'))))
    const definitions = await run('Definition', uri, caret)
    assert.equal(definitions.length, 1)
    assert.equal(targetUri(definitions[0]).toString(), uri.toString())
    assert.ok(targetSelection(definitions[0]).isEqual(outline[0].selectionRange))
    assert.ok(definitions[0].targetRange?.isEqual(outline[0].range))
  }
  const heading = outline[1].selectionRange
  for (const caret of [heading.start, heading.end]) {
    const references = await run('Reference', uri, caret)
    assert.ok(references.some(loc => doc.getText(loc.range) === sample.range))
    assert.ok(references.every(loc => loc.uri.toString() === uri.toString()))
  }

  await edit(warning.range, '')
  await waitFor(() => !diagnostics(doc).length, 'A blank number should clear the missing link')
  const suggestions = await run('CompletionItem', uri, warning.range.start)
  const item = suggestions.items.find(i => i.label === sample.second)
  assert.ok(item, `Expected a completion for ${sample.second}`)
  const replace = item.range?.replacing ?? item.range
  assert.ok(replace.start.isEqual(warning.range.start) && replace.isEmpty)
  assert.equal(item.insertText, sample.repair)
  await edit(replace, item.insertText)
  assert.ok(targetSelection((await run('Definition', uri, warning.range.start))[0]).isEqual(outline[1].selectionRange))

  await edit(outline[4].selectionRange, sample.repair)
  await waitFor(() => diagnostics(doc).some(d => codeOf(d) === 'duplicate-claim'), 'Expected a duplicate heading warning')
  const duplicate = diagnostics(doc).find(d => codeOf(d) === 'duplicate-claim')
  assert.deepEqual(await fixes(doc, duplicate.range), [])
  assert.equal(duplicate.relatedInformation?.length, 1)
  const original = duplicate.relatedInformation[0]
  assert.equal(original.location.uri.toString(), uri.toString())
  assert.ok(original.location.range.isEqual(outline[1].selectionRange))
  assert.equal(original.message, '最初の見出し')
  assert.equal((await run('Definition', uri, warning.range.start)).length, 2)
  await edit(outline[4].selectionRange, sample.last)
  await waitFor(() => diagnostics(doc).length === 0, 'Expected a repaired draft to be quiet')
  await exerciseWrappedLinks(doc, edit)
  await exerciseRangeRepair(doc, edit)
  await exerciseDigitWidths(doc, edit)
  await exerciseExternalCitation(doc, edit)
  await exerciseScopeChanges(doc, edit)
  await vscode.commands.executeCommand('workbench.action.files.revert')
  await waitFor(() => diagnostics(doc).length === 1 && doc.getText(diagnostics(doc)[0].range) === sample.missing,
    'Reverting the draft should restore its original warning')
}

async function exerciseRangeRepair(doc, edit) {
  const source = [
    '【整理番号】Z-15', '【書類名】特許請求の範囲【請求項１】灯。【請求項２】台。【請求項３】レンズ。',
    '【請求項１０】請求項１乃至９何れか一項に記載の灯。', '【請求項１１】請求項１及び／又は２・３に記載の灯。',
    '【請求項１２】「請求項１又は２」で規定される灯。', '【請求項１３】請求項１および１０から２０ｍｍの板。'
  ]
  await edit(new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), source.join('\n'))
  const prefix = '１乃至'
  await waitFor(() => diagnostics(doc).length === 1 && doc.getText(diagnostics(doc)[0].range) === prefix + sample.missing,
    'Expected the full interval for the first missing interior number')
  const interval = diagnostics(doc)[0].range
  assert.deepEqual(await fixes(doc, interval), [])
  const endpoint = interval.end.translate(0, -1)
  const outline = await run('DocumentSymbol', doc.uri)
  assert.equal(outline.length, 7)
  assert.equal(outline[0].name, sample.name)
  assert.equal(outline[0].detail, '灯。')
  const suggestions = await run('CompletionItem', doc.uri, endpoint)
  const repair = '３'
  const item = suggestions.items.find(i => i.insertText === repair)
  assert.ok(item)
  const replace = item.range?.replacing ?? item.range
  assert.equal(doc.getText(replace), sample.missing)
  await edit(replace, item.insertText)
  await waitFor(() => diagnostics(doc).length === 0, 'Expected the corrected interval to be quiet')
  assert.equal(doc.getText(interval), prefix + repair)
  const previews = await run('Hover', doc.uri, interval.end)
  const lens = 'レンズ。'
  assert.ok(previews.some(h => h.contents.some(item => item.value.replaceAll('&nbsp;', ' ').includes(lens))))
  const defs = await run('Definition', doc.uri, interval.end)
  assert.equal(defs.length, 1)
  assert.ok(targetSelection(defs[0]).isEqual(outline[2].selectionRange))
  const middle = await run('Reference', doc.uri, outline[1].selectionRange.start)
  assert.ok(middle.some(loc => loc.range.isEqual(interval)))
  const last = await run('Reference', doc.uri, outline[2].selectionRange.start)
  assert.ok(last.some(loc => loc.range.isEqual(replace)))
  assert.ok(middle.some(loc => loc.range.start.line === 3 && doc.getText(loc.range) === '２'))
  assert.ok(middle.some(loc => loc.range.start.line === 4 && doc.getText(loc.range) === '２'))
  assert.ok(last.some(loc => loc.range.start.line === 3 && doc.getText(loc.range) === '３'))
}

async function exerciseDigitWidths(doc, edit) {
  const selection = new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length))
  await edit(selection, '【請求項１２３】板。\n【請求項２】請求項【請求項３】別の板。')
  const caret = new vscode.Position(1, 9)
  const empty = await run('CompletionItem', doc.uri, caret, '項')
  assert.equal(empty.isIncomplete, true)
  assert.ok(empty.items.some(item => item.insertText === '１２３'))
  await edit(new vscode.Range(caret, caret), '1')
  const typed = caret.translate(0, 1)
  const ascii = await run('CompletionItem', doc.uri, typed)
  assert.ok(ascii.items.some(item => item.insertText === '123'))
  await edit(new vscode.Range(typed, typed), '２')
  const mixed = await run('CompletionItem', doc.uri, typed.translate(0, 1))
  const suggestion = mixed.items.find(item => item.insertText === '1２３')
  assert.ok(suggestion)
  const range = suggestion.range?.replacing ?? suggestion.range
  assert.equal(doc.getText(range), '1２')
  await edit(range, suggestion.insertText)
  const targets = await run('Definition', doc.uri, caret.translate(0, 3))
  assert.equal(targets.length, 1)
  assert.equal(doc.getText(targetSelection(targets[0])), '１２３')
  assert.ok(doc.lineAt(1).text.includes('請求項1２３【請求項３】'))
}

async function exerciseWrappedLinks(doc, edit) {
  const text = [
    '【整理番号】A-3', '【発明の名称】集露器', '【請求項１】樋。', '【請求項２】請求項１の樋。',
    '【請求項３】請求項１および', '　２に記載の樋。', '【請求項４】請求項１或いは９９に記載の樋。'
  ]
  const selection = new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length))
  await edit(selection, text.join('\n'))
  await waitFor(() => diagnostics(doc).length === 1 && doc.getText(diagnostics(doc)[0].range) === sample.missing.repeat(2),
    'Expected only the two-digit broken citation')
  assert.equal(codeOf(diagnostics(doc)[0]), 'missing-claim')
  const symbols = await run('DocumentSymbol', doc.uri)
  assert.equal(symbols.length, 4)
  const wrapped = new vscode.Position(5, 2)
  const definitions = await run('Definition', doc.uri, wrapped)
  assert.equal(definitions.length, 1)
  assert.ok(targetSelection(definitions[0]).isEqual(symbols[1].selectionRange))
  const choices = await run('CompletionItem', doc.uri, wrapped)
  assert.ok(choices.items.some(i => i.label === sample.second && i.insertText === sample.repair))
}

async function exerciseExternalCitation(doc, edit) {
  for (const group of [
    '特許第１２３４５６７号の請求項１又は請求項９',
    '特許文献１（特開平１０－１２３４５６号公報）の\n　請求項１、\n又は請求項９',
    '国際公開第２０２４／１２３４５６号パンフレットの請求項１～\n請求項９'
  ]) {
    const text = '【請求項１】灯。\n【請求項２】' + group + 'に記載の灯。'
    await edit(new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), text)
    const point = doc.positionAt(text.indexOf('９'))
    const symbols = await run('DocumentSymbol', doc.uri)
    assert.equal(symbols.length, 2)
    await waitFor(() => diagnostics(doc).length === 0, 'An external list cannot create local diagnostics')
    const known = doc.positionAt(text.lastIndexOf('１'))
    assert.equal((await run('Definition', doc.uri, known))?.length ?? 0, 0)
    assert.equal((await run('Definition', doc.uri, point))?.length ?? 0, 0)
    assert.deepEqual(await fixes(doc, new vscode.Range(point, point)), [])
    await edit(new vscode.Range(point, point.translate(0, 1)), '')
    const completions = await run('CompletionItem', doc.uri, point)
    assert.ok(!completions.items.some(item => item.label === sample.name))
  }
}

async function exerciseScopeChanges(doc, edit) {
  const text = '【請求項１】灯。\n【請求項２】台。\n【請求項３】💡\n　請求項９に記載の灯。'
  await edit(new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), text)
  const digit = doc.positionAt(text.indexOf('９'))
  const range = new vscode.Range(digit, digit.translate(0, 1))
  const missing = () => diagnostics(doc).length === 1 && diagnostics(doc)[0].range.isEqual(range)
  await waitFor(missing, 'The local reference should be checked')
  assert.equal((await offeredFixes(doc, range)).length, 2)

  const point = doc.lineAt(2).range.end
  const source = '特許文献１の'
  await edit(new vscode.Range(point, point), source)
  await waitFor(() => diagnostics(doc).length === 0, 'The preceding line supplies an external source')
  assert.deepEqual(await fixes(doc, range), [])
  assert.ok(!(await run('CompletionItem', doc.uri, digit)).items.some(item => item.label === sample.second))
  await edit(new vscode.Range(point, point.translate(0, source.length)), '')
  await waitFor(missing, 'Removing the source should restore the local warning')
  assert.equal((await offeredFixes(doc, range)).length, 2)

  const body = doc.positionAt(text.indexOf('台'))
  const marker = '（取り消し）'
  await edit(new vscode.Range(body, body.translate(0, 2)), marker)
  const choices = await run('CompletionItem', doc.uri, digit)
  assert.ok(choices.items.some(item => item.label === sample.name))
  assert.ok(!choices.items.some(item => item.label === sample.second))
  assert.deepEqual(await fixes(doc, range), [])
  await edit(new vscode.Range(body, body.translate(0, marker.length)), '台。')
  assert.equal((await offeredFixes(doc, range)).length, 2)
  await edit(new vscode.Range(point.translate(0, -2), point), '〔削除〕')
  assert.deepEqual(await fixes(doc, range), [])
  assert.ok(!(await run('CompletionItem', doc.uri, digit)).items.some(item => item.label === sample.name))
}

function serverPids(extension) {
  const app = fs.realpathSync(extension.extensionPath)
  assert.equal(app, fs.realpathSync(process.env.JP_PATENT_TEST_EXTENSION))
  const binary = path.join(app, 'bin', 'heme-jp-patent-lsp')
  // Inspect only the test host's own children. No workspace command,
  // PATH lookup or mock client can pass in place of the bundled executable.
  if (process.platform === 'darwin') {
    const { execFileSync } = require('node:child_process')
    const ids = execFileSync('/bin/ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8' }).trim().split('\n')
    const children = ids.map(line => line.trim().split(/\s+/).map(Number))
      .filter(([pid, ppid]) => ppid === process.pid && Number.isSafeInteger(pid) && pid > 1)
    return children.filter(([pid]) => {
      try {
        const names = execFileSync('/usr/sbin/lsof', ['-nP', '-a', '-p', String(pid), '-d', 'cwd,txt', '-Ffn'],
          { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n')
        return names.includes('p' + pid) && names.includes('n' + binary) &&
          names[names.indexOf('fcwd') + 1] === 'n' + path.dirname(binary)
      } catch { return false }
    }).map(([pid]) => pid)
  }
  const children = fs.readFileSync(`/proc/${process.pid}/task/${process.pid}/children`, 'utf8').trim().split(/\s+/)
  return children.filter(pid => {
    try {
      return fs.readlinkSync(`/proc/${pid}/exe`) === binary &&
        fs.readlinkSync(`/proc/${pid}/cwd`) === path.dirname(binary)
    } catch { return false }
  }).map(Number)
}

function checkServer(extension) {
  const pids = serverPids(extension)
  assert.equal(pids.length, 1, 'Expected one child with the extension-local executable and working directory')
  return pids[0]
}

async function restartServer(extension) {
  // Only the disposable profile's verified direct child can be stopped here.
  const original = checkServer(extension)
  process.kill(original, 'SIGTERM')
  await waitFor(() => {
    const pids = serverPids(extension)
    return pids.length === 1 && pids[0] !== original
  }, 'The language client should replace its stopped child exactly once')
}

function checkDefaults(doc) {
  const editor = vscode.workspace.getConfiguration('editor', doc)
  const japanese = doc.languageId === 'heme-patent-jp'
  const wrap = doc.languageId === 'plaintext' ? 'off' : 'on'
  assert.equal(editor.get('wordWrap'), wrap, doc.languageId)
  if (wrap === 'on') assert.equal(editor.inspect('wordWrap').defaultLanguageValue, 'on')
  assert.equal(editor.get('unicodeHighlight.nonBasicASCII'), japanese ? false : 'inUntrustedWorkspace')
  // VS Code has its own relaxed defaults for plain text.
  if (doc.languageId !== 'plaintext') {
    assert.equal(editor.get('unicodeHighlight.invisibleCharacters'), true)
    assert.equal(editor.get('unicodeHighlight.ambiguousCharacters'), true)
  }
  assert.equal(editor.get('unicodeHighlight.allowedLocales').ja, japanese ? true : undefined)
  const allowed = editor.get('unicodeHighlight.allowedCharacters')
  assert.equal(allowed['\u3000'], japanese ? true : undefined)
  for (const char of ['\u202e', '\u2066', '\u200b']) assert.notEqual(allowed[char], true)
}

function checkCommands(extension) {
  const { activationEvents, contributes, displayName } = extension.packageJSON
  assert.equal(extension.id, 'ameyanagi.heme-jp-patent')
  assert.equal(displayName, 'Heme JP Patent')
  assert.deepEqual([...activationEvents].sort(), [`onLanguage:${sample.id}`, `onCommand:${sample.command}`, 'onCommand:heme-jp-patent.openSpecification'].sort())
  assert.equal(contributes.languages.length, 1)
  assert.equal(contributes.languages[0].id, sample.id)
  assert.deepEqual(contributes.languages[0].extensions, ['.jppat'])
  assert.deepEqual(Object.keys(contributes.configurationDefaults), ['[heme-patent-jp]'])
  assert.equal(contributes.commands.length, 2)
  assert.equal(contributes.commands[1].command, 'heme-jp-patent.openSpecification')
  const [item] = contributes.commands
  assert.equal(item.command, sample.command)
  assert.equal(item.category, 'Heme JP Patent')
  assert.equal(item.title.original ?? item.title, sample.title)
  const json = name => JSON.parse(fs.readFileSync(path.join(extension.extensionPath, name), 'utf8'))
  const japanese = json('package.nls.ja.json')
  assert.deepEqual(Object.keys(japanese).sort(), Object.keys(json('package.nls.json')).sort())
  assert.equal(japanese[manifest.contributes.commands[0].title.slice(1, -1)], '日本の請求項のサンプルを開く')
  assert.equal(japanese['command.openSpecification'], '明細書のサンプルを開く')
  const messages = json('l10n/bundle.l10n.ja.json')
  assert.equal(messages['Heme JP Patent active'], 'Heme JP Patent 実行中')
  const source = fs.readFileSync(path.join(extension.extensionPath, 'extension.cjs'), 'utf8')
  const labels = [...source.matchAll(/vscode\.l10n\.t\('([^']+)'\)/g)].map(match => match[1])
  assert.deepEqual(Object.keys(messages).sort(), labels.sort())
}

async function switchModes(doc) {
  const original = doc.getText()
  doc = await vscode.languages.setTextDocumentLanguage(doc, sample.id)
  const editor = await vscode.window.showTextDocument(doc, { preview: false })
  assert.equal(doc.languageId, sample.id)
  await waitFor(() => diagnostics(doc).length === 1 && doc.getText(diagnostics(doc)[0].range) === sample.missing,
    'Choosing the Japanese language should enable diagnostics')
  const symbols = await run('DocumentSymbol', doc.uri)
  assert.deepEqual(symbols?.map(s => s.name), [sample.name, sample.second], `Missing Outline after switching ${doc.uri}`)
  checkDefaults(doc)
  const end = doc.lineAt(symbols[0].selectionRange.start.line).range.end
  const suffix = '追記。'
  assert.ok(await editor.edit(builder => builder.insert(end, suffix)))
  const changed = await run('DocumentSymbol', doc.uri)
  assert.equal(changed.length, 2)
  assert.equal(changed[0].detail, symbols[0].detail + suffix)
  await vscode.commands.executeCommand('undo')
  assert.equal(doc.getText(), original)
  const restored = await run('DocumentSymbol', doc.uri)
  assert.equal(restored.length, 2)
  assert.equal(restored[0].detail, symbols[0].detail)

  doc = await vscode.languages.setTextDocumentLanguage(doc, 'plaintext')
  await waitFor(() => diagnostics(doc).length === 0, 'Switching to plain text should clear diagnostics')
  assert.equal((await run('DocumentSymbol', doc.uri))?.length ?? 0, 0)
  assert.equal(doc.getText(), original)
  checkDefaults(doc)
}

async function checkScheme() {
  const scheme = 'heme-jp-patent-test'
  const provider = vscode.workspace.registerTextDocumentContentProvider(scheme, {
    provideTextDocumentContent: () => '【請求項１】灯。\n【請求項２】請求項９の灯。'
  })
  try {
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.parse(`${scheme}:/lamp.jppat`))
    assert.equal(doc.languageId, sample.id)
    await vscode.window.showTextDocument(doc)
    assert.equal((await run('DocumentSymbol', doc.uri))?.length ?? 0, 0)
    assert.equal(diagnostics(doc).length, 0)
  } finally {
    provider.dispose()
  }
}

// The claim tree, highlights, folds and selections come from this server.
async function exerciseStructure(doc, warning, outline) {
  const text = range => doc.getText(range)
  const two = outline[1].selectionRange
  const marks = await vscode.commands.executeCommand('vscode.executeDocumentHighlights', doc.uri, two.start)
  assert.deepEqual(marks.map(item => [text(item.range), item.kind]),
    [['２', vscode.DocumentHighlightKind.Write], [sample.range, vscode.DocumentHighlightKind.Read]])
  const folds = await run('FoldingRange', doc.uri)
  for (const claim of outline) {
    assert.ok(folds.some(fold => fold.start === claim.range.start.line && fold.end === claim.range.end.line), claim.name)
  }
  const [grown] = await run('SelectionRange', doc.uri, [warning.range.start])
  const steps = []
  for (let step = grown; step; step = step.parent) steps.push(text(step.range))
  for (const step of [sample.missing, '請求項９', text(outline[4].range), doc.getText()]) assert.ok(steps.includes(step), step)
  const [item] = await vscode.commands.executeCommand('vscode.prepareCallHierarchy', doc.uri, two.start)
  assert.equal(item.name, sample.second)
  const incoming = await vscode.commands.executeCommand('vscode.provideIncomingCalls', item)
  assert.deepEqual(incoming.map(call => call.from.name), ['請求項４'])
  assert.deepEqual(incoming[0].fromRanges.map(text), [sample.range])
  const outgoing = await vscode.commands.executeCommand('vscode.provideOutgoingCalls', incoming[0].from)
  assert.deepEqual(outgoing.map(call => call.to.name), ['請求項１', '請求項２', '請求項３'])
  assert.ok(outgoing.every(call => call.to.uri.toString() === doc.uri.toString()))
}

async function openExamples(extension, folder) {
  const uris = new Set()
  const original = fs.readFileSync(path.join(folder, 'dew.jppat'), 'utf8')
  for (let i = 0; i < 2; i++) {
    await vscode.commands.executeCommand(sample.command)
    const editor = vscode.window.activeTextEditor
    const doc = editor.document
    assert.ok(extension.isActive && doc.isUntitled && doc.isDirty)
    assert.equal(doc.languageId, sample.id)
    assert.equal(doc.getText(), original)
    assert.equal(uris.has(doc.uri.toString()), false, 'Every command opens a fresh copy')
    uris.add(doc.uri.toString())
    checkDefaults(doc)
    await waitFor(() => diagnostics(doc).length === 1, 'Expected an unsaved sample warning')
    const outline = await run('DocumentSymbol', doc.uri)
    assert.equal(outline.length, 5)
    const warning = diagnostics(doc)[0]
    assert.equal(warning.source, 'heme-jp-patent')
    assert.equal(doc.getText(warning.range), sample.missing)
    await exerciseStructure(doc, warning, outline)
    await exerciseQuickFix(doc, warning, outline)
  }
}

function token(doc, text) {
  const at = doc.getText().indexOf(text)
  assert.ok(at >= 0, 'Expected passage ' + text)
  return new vscode.Range(doc.positionAt(at), doc.positionAt(at + text.length))
}

async function specHover(doc, range) {
  const results = await run('Hover', doc.uri, range.start)
  // The language client escapes ASCII spaces in a plain-text hover for Markdown.
  return results.flatMap(item => item.contents.map(part => part.value ?? part)).join('\n').replaceAll('&nbsp;', ' ')
}

async function exerciseSpecification(folder) {
  const original = fs.readFileSync(path.join(folder, 'collector.jppat'), 'utf8')
  // A snippet or an argument supplied by another extension cannot choose a file.
  await vscode.commands.executeCommand('heme-jp-patent.openSpecification', '../unrelated.uspat')
  const editor = vscode.window.activeTextEditor
  const doc = editor.document
  assert.ok(doc.isUntitled && doc.isDirty && doc.languageId === sample.id)
  assert.equal(doc.getText(), original)
  const innermost = token(doc, 'さらに好ましくは')
  assert.ok(editor.selection.active.isEqual(innermost.start))
  const outlines = await run('DocumentSymbol', doc.uri)
  assert.equal(outlines.filter(item => item.name.startsWith('請求項')).length, 4)
  assert.equal(diagnostics(doc).length, 0)
  const overview = await specHover(doc, innermost)
  for (const fragment of ['１８０００ｎｍ', '18 μm', '実施例３', '範囲内', '比較例１', '請求項４']) {
    assert.ok(overview.includes(fragment), fragment + ' missing from ' + overview)
  }
  const main = token(doc, '１０μｍ以上３０μｍ未満')
  assert.match(await specHover(doc, main), /上限を含まない/)
  const example = token(doc, '１８０００ｎｍ')
  const wholeDoc = new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length))
  const hints = await run('InlayHint', doc.uri, wholeDoc)
  assert.equal(hints.length, 1)
  assert.ok(hints[0].position.isEqual(example.end))
  assert.equal(hints[0].paddingLeft, true)
  assert.equal(hints[0].label.length, 1)
  assert.equal(hints[0].label[0].value, '= 18 μm')
  assert.ok(hints[0].label[0].location.range.isEqual(main) && hints[0].label[0].location.uri.toString() === doc.uri.toString())
  assert.match(hints[0].label[0].tooltip, /膜厚の基本範囲.*範囲内/)
  assert.equal((await run('InlayHint', doc.uri, new vscode.Range(0, 0, 5, 0))).length, 0)
  const defs = await run('Definition', doc.uri, example.start)
  assert.equal(defs.length, 1)
  assert.ok(targetSelection(defs[0]).isEqual(main))
  assert.ok(defs[0].targetRange?.isEqual(token(doc, '膜厚は１０μｍ以上３０μｍ未満')))
  assert.ok(defs[0].originSelectionRange?.isEqual(example))
  const refs = await run('Reference', doc.uri, main.start)
  assert.ok(refs.some(item => item.range.isEqual(example)))
  assert.ok(refs.every(item => item.uri.toString() === doc.uri.toString()))
  const parentValue = token(doc, '２２μｍ以下')
  const digits = new vscode.Range(parentValue.start, parentValue.start.translate(0, 2))
  assert.ok(await editor.edit(change => change.replace(digits, '１９')))
  await waitFor(() => diagnostics(doc).some(d => codeOf(d) === 'preference-range'), 'No narrowing warning')
  const [warning] = diagnostics(doc)
  assert.equal(diagnostics(doc).length, 1)
  assert.equal(doc.getText(warning.range), '１７μｍ以上２０μｍ以下')
  assert.ok(warning.message.includes('１９μｍ') && warning.message.includes('上限'))
  assert.equal(doc.getText(warning.relatedInformation[0].location.range), '１５μｍ以上１９μｍ以下')
  assert.deepEqual(await fixes(doc, warning.range), [])
  await vscode.commands.executeCommand('undo')
  assert.equal(doc.getText(), original)
  await waitFor(() => diagnostics(doc).length === 0, 'Narrowing warning stayed after undo')
  const cue = token(doc, '例えば')
  const list = await specHover(doc, cue)
  for (const phrase of ['金属の例示', '銅', '実施例１', '実施例３', '比較例１', 'アルミニウム', '実施例２',
    'チタン', '例示のみ（実施例の記載なし）']) assert.ok(list.includes(phrase), phrase + ' missing from ' + list)
  const copper = token(doc, '銅')
  const matches = await run('Definition', doc.uri, copper.start)
  assert.equal(matches.length, 3)
  for (const match of matches) {
    assert.equal(targetUri(match).toString(), doc.uri.toString())
    assert.equal(doc.getText(targetSelection(match)), '銅')
    assert.equal(doc.getText(match.targetRange), '金属は銅である')
    assert.ok(targetSelection(match).start.isAfter(copper.start))
    const [source] = await run('Definition', doc.uri, targetSelection(match).start)
    assert.ok(targetSelection(source).isEqual(copper))
    assert.ok(source.targetRange?.isEqual(token(doc, '金属としては、例えば、銅、アルミニウム及びチタンが挙げられる')))
  }
  assert.equal((await run('Reference', doc.uri, cue.start)).length, 7)
  const titanium = token(doc, 'チタン')
  assert.equal((await run('Definition', doc.uri, titanium.start)).length, 0)
  assert.ok(await editor.edit(change => change.replace(targetSelection(matches[0]), 'チタン')))
  assert.match(await specHover(doc, titanium), /実施例１/)
  assert.equal((await run('Definition', doc.uri, titanium.start)).length, 1)
  await vscode.commands.executeCommand('undo')
  assert.equal(doc.getText(), original)
  assert.match(await specHover(doc, titanium), /例示のみ/)
  console.log('Specification ranges, exact units, linked warning, alternatives, reverse definitions and Undo passed')

  for (const [passage, prefix, trigger] of [[innermost, 'さらに好', '好'], [cue, '例え', 'え']]) {
    assert.ok(await editor.edit(change => change.replace(passage, prefix)))
    const point = passage.start.translate(0, prefix.length)
    for (const mode of [undefined, trigger]) {
      const items = await run('CompletionItem', doc.uri, point, mode)
      const suggestion = items.items.find(item => item.detail === '明細書の表現')
      assert.ok(suggestion, 'No suggestion for ' + prefix + ' with ' + mode)
      const range = suggestion.range?.replacing ?? suggestion.range
      assert.equal(doc.getText(range), prefix)
      assert.ok(range.end.isEqual(point))
      if (mode) {
        assert.ok(await editor.edit(change => change.replace(range, suggestion.insertText)))
        assert.equal(doc.getText(), original, 'Completion should preserve the following number or comma')
      }
    }
    await vscode.commands.executeCommand('undo')
    assert.equal(doc.getText(new vscode.Range(passage.start, point)), prefix)
    await vscode.commands.executeCommand('undo')
    assert.equal(doc.getText(), original)
  }
  console.log('Specification phrase completion preserves measurements and punctuation, triggered or invoked')
}

exports.run = async () => {
  const folder = process.env.JP_PATENT_TEST_SAMPLES
  assert.equal(vscode.workspace.workspaceFolders?.[0].uri.fsPath, folder)
  assert.equal(vscode.workspace.isTrusted, false, 'Expected a workspace in Restricted Mode')
  const extension = vscode.extensions.getExtension(`${manifest.publisher}.${manifest.name}`)
  assert.ok(extension)
  assert.equal(extension.packageJSON.capabilities?.untrustedWorkspaces?.supported, true)
  assert.equal(extension.packageJSON.capabilities?.virtualWorkspaces, false)
  const other = await vscode.workspace.openTextDocument(path.join(folder, 'other.txt'))
  await vscode.window.showTextDocument(other)
  const scratch = await vscode.workspace.openTextDocument({ language: 'plaintext', content: other.getText() })
  await vscode.window.showTextDocument(scratch, { preview: false })
  assert.equal(other.languageId, 'plaintext')
  checkDefaults(other)
  assert.equal((await run('DocumentSymbol', other.uri))?.length ?? 0, 0)
  assert.equal(diagnostics(other).length, 0)
  assert.equal(extension.isActive, false, 'Plain text must not start the extension')

  const unrelated = await vscode.workspace.openTextDocument(path.join(folder, 'unrelated.uspat'))
  await vscode.window.showTextDocument(unrelated, { preview: false })
  assert.equal(unrelated.languageId, 'plaintext')
  checkDefaults(unrelated)
  assert.equal((await run('DocumentSymbol', unrelated.uri))?.length ?? 0, 0)
  assert.equal(diagnostics(unrelated).length, 0)
  assert.equal(extension.isActive, false, 'An unrelated .uspat must not start the extension')
  assert.equal(serverPids(extension).length, 0)

  // Exercise each activation event first in one of the isolated profiles.
  if (process.env.JP_PATENT_TEST_START === 'specification') {
    await exerciseSpecification(folder)
    checkServer(extension)
    assert.equal(vscode.workspace.isTrusted, false)
    console.log('Heme JP Patent passed a cold specification command, links, range checks and drafting')
    return
  }
  if (process.env.JP_PATENT_TEST_START === 'command') {
    await openExamples(extension, folder)
    checkCommands(extension)
    checkServer(extension)
    assert.equal(vscode.workspace.isTrusted, false)
    console.log('Heme JP Patent passed cold commands, unsaved examples, scoped defaults, Quick Fixes and undo')
    return
  }
  const doc = await vscode.workspace.openTextDocument(path.join(folder, 'dew.jppat'))
  assert.equal(doc.languageId, sample.id)
  await vscode.window.showTextDocument(doc, { preview: false })
  await waitFor(() => extension.isActive, 'Opening .jppat must activate the extension')
  await waitFor(() => diagnostics(doc).length === 1, 'Expected a warning in .jppat')
  checkServer(extension)
  await switchModes(other)
  await restartServer(extension)
  await switchModes(scratch)
  checkServer(extension)
  await checkScheme()
  checkCommands(extension)
  checkDefaults(doc)
  await exercise(doc)
  assert.equal(diagnostics(unrelated).length, 0)
  assert.equal((await run('DocumentSymbol', unrelated.uri))?.length ?? 0, 0)
  assert.equal(vscode.workspace.isTrusted, false)
  console.log('Heme JP Patent passed Restricted Mode, isolation, server restart, mode changes, navigation, completion, Quick Fixes and undo')
}
