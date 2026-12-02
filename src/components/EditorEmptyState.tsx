import { MagnifyingGlass, Plus } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { getAppCommandShortcutDisplay } from '../hooks/appCommandCatalog'
import { APP_COMMAND_EVENT_NAME, APP_COMMAND_IDS, type AppCommandId } from '../hooks/appCommandDispatcher'
import { useDragRegion } from '../hooks/useDragRegion'
import { useTouchInput } from '../hooks/useTouchInput'
import { translate, type AppLocale } from '../lib/i18n'
import { TouchEmptyState } from './TouchEmptyState'

function runEditorCommand(command: AppCommandId) {
  window.dispatchEvent(new CustomEvent(APP_COMMAND_EVENT_NAME, { detail: command }))
}

export function EditorEmptyState({ locale = 'en' }: { locale?: AppLocale }) {
  const { onMouseDown } = useDragRegion()
  const touchInput = useTouchInput()

  return (
    <div className="relative grid min-h-0 flex-1 place-items-center overflow-auto px-4 py-8">
      <div
        aria-hidden="true"
        data-tauri-drag-region
        data-testid="editor-empty-state-drag-region"
        className="absolute inset-x-0 top-0 h-8"
        onMouseDown={onMouseDown}
      />
      {touchInput ? <TouchEmptyState locale={locale} /> : (
        <div className="flex max-w-sm flex-col items-center gap-3 text-center">
          <p className="m-0 text-base font-medium text-foreground">
            {translate(locale, 'editor.empty.selectNote')}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="shadow-none"
              onClick={() => runEditorCommand(APP_COMMAND_IDS.fileQuickOpen)}
            >
              <MagnifyingGlass aria-hidden="true" />
              {translate(locale, 'noteList.searchAction')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => runEditorCommand(APP_COMMAND_IDS.fileNewNote)}
            >
              <Plus aria-hidden="true" />
              {translate(locale, 'noteList.createNote')}
            </Button>
          </div>
          <span className="text-xs text-muted-foreground">
            {translate(locale, 'editor.empty.shortcuts', {
              quickOpen: getAppCommandShortcutDisplay(APP_COMMAND_IDS.fileQuickOpen) ?? '',
              newNote: getAppCommandShortcutDisplay(APP_COMMAND_IDS.fileNewNote) ?? '',
            })}
          </span>
        </div>
      )}
    </div>
  )
}
