import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { afterEach, describe, it, expect, vi } from 'vitest'
import { McpSetupDialog } from './McpSetupDialog'

if (!CSS.supports) {
  Object.assign(CSS, { supports: () => false })
}

let approveDisconnect = false
const agent = createAgent({ allow: (step) => !step.confirm || approveDisconnect })

afterEach(cleanup)

const MANUAL_CONFIG = JSON.stringify({
  mcpServers: {
    tolaria: {
      type: 'stdio',
      command: 'node',
      args: ['/Applications/Tolaria.app/Contents/Resources/mcp-server/index.js'],
      env: {
        WS_UI_PORT: '9711',
      },
    },
  },
}, null, 2)

const OPENCODE_CONFIG = JSON.stringify({
  $schema: 'https://opencode.ai/config.json',
  mcp: {
    tolaria: {
      type: 'local',
      command: ['node', '/Applications/Tolaria.app/Contents/Resources/mcp-server/index.js'],
      enabled: true,
      environment: {
        WS_UI_PORT: '9711',
      },
    },
  },
}, null, 2)

describe('McpSetupDialog', () => {
  it('renders the explicit setup flow without mutating config by default', () => {
    render(
      <McpSetupDialog
        open={true}
        status="not_installed"
        busyAction={null}
        manualConfigSnippet={MANUAL_CONFIG}
        opencodeManualConfigSnippet={OPENCODE_CONFIG}
        onClose={vi.fn()}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
      />,
    )

    expect(screen.getByText('Set Up External AI Tools')).toBeInTheDocument()
    expect(screen.getByText(/will not touch third-party config files until you confirm here/i)).toBeInTheDocument()
    expect(screen.getByText(/requires Node.js 18\+ or Bun 1\+ on PATH/i)).toBeInTheDocument()
    expect(screen.getByText('Manual MCP configs')).toBeInTheDocument()
    expect(screen.getByText('Claude, Codex, Cursor, and Antigravity')).toBeInTheDocument()
    expect(screen.getByText('OpenCode')).toBeInTheDocument()
    expect(screen.getByTestId('mcp-config-snippet')).toHaveTextContent('"type": "stdio"')
    expect(screen.getByTestId('mcp-config-snippet')).toHaveTextContent('"mcpServers"')
    expect(screen.getByTestId('mcp-config-snippet')).not.toHaveTextContent('"VAULT_PATH"')
    expect(screen.getByTestId('mcp-config-snippet')).toHaveTextContent('"WS_UI_PORT": "9711"')
    expect(screen.getByTestId('mcp-opencode-config-snippet')).toHaveTextContent('"mcp"')
    expect(screen.getByTestId('mcp-opencode-config-snippet')).toHaveTextContent('"type": "local"')
    expect(screen.getByTestId('mcp-opencode-config-snippet')).toHaveTextContent('"command": [')
    expect(screen.getByTestId('mcp-opencode-config-snippet')).not.toHaveTextContent('"mcpServers"')
    expect(screen.getByText('~/.claude.json')).toBeInTheDocument()
    expect(screen.getByText('~/.claude/mcp.json')).toBeInTheDocument()
    expect(screen.getByText('~/.gemini/config/mcp_config.json')).toBeInTheDocument()
    expect(screen.getByText('~/.config/mcp/mcp.json')).toBeInTheDocument()
    expect(screen.getByText('~/.config/opencode/opencode.json')).toBeInTheDocument()
    expect(screen.getByText(/Claude Code CLI reads ~\/\.claude\.json/i)).toBeInTheDocument()
    expect(screen.getByText(/OpenCode reads ~\/\.config\/opencode\/opencode\.json/i)).toBeInTheDocument()
    expect(screen.getByText(/top-level mcp/i)).toBeInTheDocument()
    expect(screen.getByText(/Antigravity CLI needs its own install and sign-in/i)).toBeInTheDocument()
    expect(screen.getByText(/GEMINI\.md/)).toBeInTheDocument()
    expect(screen.getByTestId('mcp-setup-connect')).toHaveTextContent('Connect External AI Tools')
    expect(screen.queryByTestId('mcp-setup-disconnect')).not.toBeInTheDocument()
  })

  it('renders reconnect and disconnect actions for an already connected vault', () => {
    render(
      <McpSetupDialog
        open={true}
        status="installed"
        busyAction={null}
        onClose={vi.fn()}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
      />,
    )

    expect(screen.getByText('Manage External AI Tools')).toBeInTheDocument()
    expect(screen.getByTestId('mcp-setup-connect')).toHaveTextContent('Reconnect External AI Tools')
    expect(screen.getByTestId('mcp-setup-disconnect')).toHaveTextContent('Disconnect')
  })

  it('keeps overflowing setup content inside a scrollable modal body', () => {
    render(
      <McpSetupDialog
        open={true}
        status="not_installed"
        busyAction={null}
        manualConfigSnippet={MANUAL_CONFIG}
        opencodeManualConfigSnippet={OPENCODE_CONFIG}
        onClose={vi.fn()}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
      />,
    )

    expect(screen.getByTestId('mcp-setup-dialog')).toHaveClass(
      'flex',
      'max-h-[calc(100dvh-2rem)]',
      'overflow-hidden',
    )
    expect(screen.getByTestId('mcp-setup-scroll-body')).toHaveClass(
      'min-h-0',
      'flex-1',
      'overflow-y-auto',
      'overscroll-contain',
    )
    expect(screen.getByTestId('mcp-setup-actions')).toHaveClass('shrink-0')
  })

  it('routes actions through the dialog buttons', () => {
    const onClose = vi.fn()
    const onConnect = vi.fn()
    const onCopyManualConfig = vi.fn()
    const onCopyOpenCodeManualConfig = vi.fn()
    const onDisconnect = vi.fn()

    render(
      <McpSetupDialog
        open={true}
        status="installed"
        busyAction={null}
        onClose={onClose}
        onConnect={onConnect}
        onCopyManualConfig={onCopyManualConfig}
        onCopyOpenCodeManualConfig={onCopyOpenCodeManualConfig}
        onDisconnect={onDisconnect}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    fireEvent.click(screen.getByTestId('mcp-copy-config'))
    fireEvent.click(screen.getByTestId('mcp-copy-opencode-config'))
    fireEvent.click(screen.getByTestId('mcp-setup-connect'))
    fireEvent.click(screen.getByTestId('mcp-setup-disconnect'))

    expect(onClose).toHaveBeenCalledOnce()
    expect(onCopyManualConfig).toHaveBeenCalledOnce()
    expect(onCopyOpenCodeManualConfig).toHaveBeenCalledOnce()
    expect(onConnect).toHaveBeenCalledOnce()
    expect(onDisconnect).toHaveBeenCalledOnce()
  })

  it('loads exact manual config when opened', () => {
    const onLoadManualConfig = vi.fn()

    render(
      <McpSetupDialog
        open={true}
        status="not_installed"
        busyAction={null}
        onClose={vi.fn()}
        onConnect={vi.fn()}
        onDisconnect={vi.fn()}
        onLoadManualConfig={onLoadManualConfig}
      />,
    )

    expect(onLoadManualConfig).toHaveBeenCalledOnce()
  })

  it('lets an agent name the dialog, press real actions and gate disconnect behind confirmation', async () => {
    const onConnect = vi.fn()
    const onDisconnect = vi.fn()
    const onCopyManualConfig = vi.fn()
    render(
      <McpSetupDialog
        open
        status="installed"
        busyAction={null}
        manualConfigSnippet={MANUAL_CONFIG}
        onClose={vi.fn()}
        onConnect={onConnect}
        onDisconnect={onDisconnect}
        onCopyManualConfig={onCopyManualConfig}
      />,
    )

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== 'more')
    for (const entry of components) {
      expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy()
    }
    const labels = components.map((entry) => entry.label)
    for (const label of [
      'Manage External AI Tools',
      'Cancel',
      'Disconnect',
      'Reconnect External AI Tools',
      'Copy standard config',
    ]) {
      expect(labels, `${label} is missing from the snapshot`).toContain(label)
    }
    const dialog = components.find((entry) => entry.component === 'dialog')
    expect(dialog, 'MCP setup dialog is missing from the snapshot').toBeTruthy()

    await act(async () => {
      const result = await agent.act({
        steps: [
          { ref: dialog!.ref, action: 'press', args: ['Reconnect External AI Tools'] },
          { ref: dialog!.ref, action: 'press', args: ['Copy standard config'] },
        ],
      })
      expect(result.ok, result.error?.message).toBe(true)
    })
    expect(onConnect).toHaveBeenCalledOnce()
    expect(onCopyManualConfig).toHaveBeenCalledOnce()

    const disconnect = {
      steps: [{ ref: dialog!.ref, action: 'press', args: ['Disconnect'] }],
    }
    let refusedOk = true
    await act(async () => {
      refusedOk = (await agent.act(disconnect)).ok
    })
    expect(refusedOk).toBe(false)
    expect(onDisconnect).not.toHaveBeenCalled()

    approveDisconnect = true
    try {
      await act(async () => {
        const result = await agent.act(disconnect)
        expect(result.ok, result.error?.message).toBe(true)
      })
    } finally {
      approveDisconnect = false
    }
    expect(onDisconnect).toHaveBeenCalledOnce()
  })
})
