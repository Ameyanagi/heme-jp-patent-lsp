const { readFile } = require('node:fs/promises')
const path = require('node:path')
const vscode = require('vscode')
const { LanguageClient, RevealOutputChannelOn, State, TransportKind } = require('vscode-languageclient/node')

const language = 'heme-patent-jp'
const documentSelector = [
  { language, scheme: 'file' },
  { language, scheme: 'untitled' }
]

async function openExample(file) {
  const content = await readFile(path.join(__dirname, 'examples', file), 'utf8')
  const doc = await vscode.workspace.openTextDocument({ language, content })
  const editor = await vscode.window.showTextDocument(doc, { preview: false })
  if (file === 'collector.jppat') {
    const at = doc.getText().indexOf('さらに好ましくは')
    if (at < 0) return
    const point = doc.positionAt(at)
    editor.selection = new vscode.Selection(point, point)
    editor.revealRange(editor.selection, vscode.TextEditorRevealType.InCenter)
  }
}

function showState(status, state) {
  const starting = state === State.Starting
  const active = state === State.Running
  const { Information, Warning } = vscode.LanguageStatusSeverity
  status.busy = starting
  status.severity = starting || active ? Information : Warning
  status.text = starting ? vscode.l10n.t('Heme JP Patent starting')
    : active ? vscode.l10n.t('Heme JP Patent active') : vscode.l10n.t('Heme JP Patent stopped')
  status.detail = starting || active
    ? vscode.l10n.t('Local checks for ranges, examples and claim references.')
    : vscode.l10n.t('Checks are unavailable. See Heme JP Patent in Output.')
}

// Discard a late response if the document changed while the client
// converted the versioned edit into an editor action.
async function provideCodeActions(document, range, context, token, next) {
  const version = document.version
  const actions = await next(document, range, context, token)
  if (token.isCancellationRequested || document.isClosed || document.version !== version ||
      document.languageId !== language) return []
  return actions
}

// The client library forces notifications on startup failure even with
// revealOutputChannelOn set to Never. Keep errors in Output and Language Status.
class DraftClient extends LanguageClient {
  error(message, data) {
    super.error(message, data, false)
  }
}

let client

exports.activate = async context => {
  const status = vscode.languages.createLanguageStatusItem('heme-jp-patent.status', documentSelector)
  context.subscriptions.push(status,
    vscode.commands.registerCommand('heme-jp-patent.openExample', () => openExample('dew.jppat')),
    vscode.commands.registerCommand('heme-jp-patent.openSpecification', () => openExample('collector.jppat'))
  )
  status.name = 'Heme JP Patent'
  showState(status, State.Starting)

  const command = path.join(__dirname, 'bin', 'heme-jp-patent-lsp')
  client = new DraftClient(
    'heme-jp-patent', 'Heme JP Patent',
    { command, transport: TransportKind.stdio, options: { cwd: path.dirname(command) } },
    {
      documentSelector,
      middleware: { provideCodeActions },
      revealOutputChannelOn: RevealOutputChannelOn.Never,
      initializationFailedHandler: () => false
    }
  )
  context.subscriptions.push(client.onDidChangeState(({ newState }) => showState(status, newState)))
  try {
    await client.start()
  } catch {
    showState(status, State.StartFailed)
  }
}

exports.deactivate = () => client?.needsStop() ? client.stop() : undefined
