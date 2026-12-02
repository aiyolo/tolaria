import { ArrowUpRight, CircleNotch as Loader2, FolderOpen, Plus, Rocket } from '@phosphor-icons/react'
import { useEffect, useMemo, useRef } from 'react'
import { OnboardingShell } from './OnboardingShell'
import { Button } from '@/components/ui/button'
import tolariaIcon from '@/assets/tolaria-icon.svg'
import { TOLARIA_FIRST_LAUNCH_DOCS_URL } from '@/constants/feedback'
import { translate, type AppLocale } from '@/lib/i18n'
import { PRODUCT_FEATURES } from '@/lib/productFeatures'
import { openExternalUrl } from '@/utils/url'

interface WelcomeScreenProps {
  mode: 'welcome' | 'vault-missing'
  missingPath?: string
  locale?: AppLocale
  defaultVaultPath: string
  onCreateVault: () => void
  onRetryCreateVault: () => void
  onCreateEmptyVault: () => void
  onOpenFolder: () => void
  isOffline: boolean
  creatingAction: 'template' | 'empty' | null
  error: string | null
  canRetryTemplate: boolean
}

interface WelcomeScreenPresentation {
  openFolderLabel: string
  subtitle: string
  templateDescription: string
  title: string
}

type WelcomeActionButtonRef = React.RefObject<HTMLButtonElement | null>

interface WelcomeAction {
  disabled: boolean
  run: () => void
}

function isWelcomeActivationKey(event: globalThis.KeyboardEvent): boolean {
  return event.key === 'Enter' || event.key === ' '
}

function isWelcomeNavigationKey(event: globalThis.KeyboardEvent): boolean {
  return event.key === 'ArrowDown' || event.key === 'ArrowUp'
}

function primaryWelcomeAction(mode: WelcomeScreenProps['mode'], offline: boolean) {
  if (mode === 'vault-missing') return 'open'
  return PRODUCT_FEATURES.git && !offline ? 'template' : 'empty'
}

function focusBelongsToWelcomeActions(
  activeElement: Element | null,
  actionButtonRefs: WelcomeActionButtonRef[],
): boolean {
  return activeElement === document.body || actionButtonRefs.some(({ current }) => current === activeElement)
}

function getFocusedWelcomeActionIndex(
  activeElement: Element | null,
  actionButtonRefs: WelcomeActionButtonRef[],
): number {
  return Math.max(
    0,
    actionButtonRefs.findIndex(({ current }) => current === activeElement),
  )
}

function focusWelcomeAction(actionButtonRefs: WelcomeActionButtonRef[], actionIndex: number): void {
  actionButtonRefs.at(actionIndex)?.current?.focus()
}

function triggerWelcomeAction(actionIndex: number, actions: WelcomeAction[]): void {
  const action = actions.at(actionIndex)
  if (action && !action.disabled) action.run()
}

interface OptionButtonProps {
  icon: React.ReactNode
  iconBg: string
  label: string
  description: string
  loadingLabel?: string
  loadingDescription?: string
  onClick: () => void
  disabled: boolean
  loading?: boolean
  testId: string
  primary?: boolean
  buttonRef?: React.RefObject<HTMLButtonElement | null>
}

function OptionButton(options: OptionButtonProps) {
  const {
    icon,
    iconBg,
    label,
    description,
    loadingLabel,
    loadingDescription,
    onClick,
    disabled,
    loading,
    testId,
    primary,
    buttonRef,
  } = options

  return (
    <Button
      type="button"
      variant="ghost"
      size="lg"
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
      data-primary={primary || undefined}
      className="welcome-option"
      ref={buttonRef}
    >
      <span className="welcome-option-icon" style={{ background: iconBg }} aria-hidden="true">
        {loading ? <Loader2 size={18} className="animate-spin" /> : icon}
      </span>
      <span className="welcome-option-copy">
        <span className="welcome-option-label">{loading ? (loadingLabel ?? label) : label}</span>
        <span className="welcome-option-description">{loading ? (loadingDescription ?? description) : description}</span>
      </span>
    </Button>
  )
}

function getWelcomeScreenPresentation(
  mode: WelcomeScreenProps['mode'],
  defaultVaultPath: string,
  isOffline: boolean,
  locale: AppLocale,
): WelcomeScreenPresentation {
  return {
    openFolderLabel: translate(locale, 'onboarding.welcome.openExisting'),
    subtitle: translate(locale, mode === 'welcome' ? 'onboarding.welcome.subtitle' : 'onboarding.welcome.missingSubtitle'),
    templateDescription: isOffline
      ? translate(locale, 'onboarding.welcome.templateOffline', { path: defaultVaultPath })
      : translate(locale, 'onboarding.welcome.templateDescription'),
    title: translate(locale, 'onboarding.welcome.title'),
  }
}

function useWelcomeActionButtons({
  mode,
  busy,
  isOffline,
  onCreateEmptyVault,
  onOpenFolder,
  onCreateVault,
}: Pick<WelcomeScreenProps, 'mode' | 'isOffline' | 'onCreateEmptyVault' | 'onOpenFolder' | 'onCreateVault'> & {
  busy: boolean
}) {
  const templateActionRef = useRef<HTMLButtonElement>(null)
  const createEmptyActionRef = useRef<HTMLButtonElement>(null)
  const openFolderActionRef = useRef<HTMLButtonElement>(null)
  const actionButtonRefs = useMemo(() => PRODUCT_FEATURES.git
    ? [templateActionRef, createEmptyActionRef, openFolderActionRef]
    : [createEmptyActionRef, openFolderActionRef], [])
  const actions = useMemo<WelcomeAction[]>(
    () => [
      ...(PRODUCT_FEATURES.git ? [{ disabled: isOffline, run: onCreateVault }] : []),
      { disabled: false, run: onCreateEmptyVault },
      { disabled: false, run: onOpenFolder },
    ],
    [isOffline, onCreateEmptyVault, onCreateVault, onOpenFolder],
  )

  useEffect(() => {
    if (busy) return
    const preferred = primaryWelcomeAction(mode, isOffline)
    const ref = preferred === 'open' ? openFolderActionRef
      : preferred === 'template' ? templateActionRef : createEmptyActionRef
    ref.current?.focus()
  }, [busy, isOffline, mode])

  useEffect(() => {
    if (busy) return

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      const activeElement = document.activeElement
      if (!focusBelongsToWelcomeActions(activeElement, actionButtonRefs)) return

      const actionIndex = getFocusedWelcomeActionIndex(activeElement, actionButtonRefs)
      if (isWelcomeNavigationKey(event)) {
        event.preventDefault()
        const enabled = actions.flatMap((action, index) => action.disabled ? [] : [index])
        const current = enabled.indexOf(actionIndex)
        const direction = event.key === 'ArrowUp' ? -1 : 1
        const next = current < 0 ? 0 : (current + direction + enabled.length) % enabled.length
        focusWelcomeAction(actionButtonRefs, enabled[next])
        return
      }

      if (!isWelcomeActivationKey(event)) return

      event.preventDefault()
      triggerWelcomeAction(actionIndex, actions)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [actionButtonRefs, actions, busy])

  return {
    templateActionRef,
    createEmptyActionRef,
    openFolderActionRef,
  }
}

function WelcomeHeader({ presentation }: { presentation: WelcomeScreenPresentation }) {
  return (
    <header className="welcome-intro">
      <img src={tolariaIcon} alt="Tolaria icon" width={40} height={40} />
      <div>
        <h1>{presentation.title}</h1>
        <p>{presentation.subtitle}</p>
      </div>
    </header>
  )
}

function WelcomeActions(
  options: Pick<
    WelcomeScreenProps,
    'mode' | 'creatingAction' | 'isOffline' | 'onCreateEmptyVault' | 'onCreateVault' | 'onOpenFolder'
  > & {
    busy: boolean
    createEmptyActionRef: WelcomeActionButtonRef
    locale: AppLocale
    openFolderActionRef: WelcomeActionButtonRef
    presentation: WelcomeScreenPresentation
    templateActionRef: WelcomeActionButtonRef
  },
) {
  const {
    busy,
    createEmptyActionRef,
    creatingAction,
    isOffline,
    locale,
    mode,
    onCreateEmptyVault,
    onCreateVault,
    onOpenFolder,
    openFolderActionRef,
    presentation,
    templateActionRef,
  } = options
  const primary = primaryWelcomeAction(mode, isOffline)
  return (
    <div className="welcome-actions">
      {PRODUCT_FEATURES.git && <OptionButton
        icon={<Rocket size={18} style={{ color: 'var(--accent-purple)' }} />}
        iconBg="var(--accent-purple-light)"
        label={translate(locale, 'onboarding.welcome.templateTitle')}
        description={presentation.templateDescription}
        loadingLabel={translate(locale, 'onboarding.welcome.templateLoading')}
        loadingDescription={translate(locale, 'onboarding.welcome.templateLoadingDescription')}
        onClick={onCreateVault}
        disabled={busy || isOffline}
        loading={creatingAction === 'template'}
        testId="welcome-create-vault"
        primary={primary === 'template'}
        buttonRef={templateActionRef}
      />}

      <OptionButton
        icon={<Plus size={18} style={{ color: 'var(--accent-blue)' }} />}
        iconBg="var(--accent-blue-light)"
        label={translate(locale, 'onboarding.welcome.createEmpty')}
        description={translate(locale, 'onboarding.welcome.createEmptyDescription')}
        loadingLabel={translate(locale, 'onboarding.welcome.createEmptyLoading')}
        loadingDescription={translate(locale, 'onboarding.welcome.createEmptyLoadingDescription')}
        onClick={onCreateEmptyVault}
        disabled={busy}
        loading={creatingAction === 'empty'}
        testId="welcome-create-new"
        primary={primary === 'empty'}
        buttonRef={createEmptyActionRef}
      />

      <OptionButton
        icon={<FolderOpen size={18} style={{ color: 'var(--accent-green)' }} />}
        iconBg="var(--accent-green-light)"
        label={presentation.openFolderLabel}
        description={translate(locale, 'onboarding.welcome.openExistingDescription')}
        onClick={onOpenFolder}
        disabled={busy}
        testId="welcome-open-folder"
        primary={primary === 'open'}
        buttonRef={openFolderActionRef}
      />
    </div>
  )
}

function WelcomeTemplateStatus({
  creatingAction,
  locale,
}: Pick<WelcomeScreenProps, 'creatingAction'> & { locale: AppLocale }) {
  if (creatingAction !== 'template') return null

  return (
    <p className="welcome-status" data-testid="welcome-status" role="status" aria-live="polite">
      {translate(locale, 'onboarding.welcome.templateStatus')}
    </p>
  )
}

function WelcomeError({
  canRetryTemplate,
  error,
  locale,
  onRetryCreateVault,
}: Pick<WelcomeScreenProps, 'canRetryTemplate' | 'error' | 'onRetryCreateVault'> & {
  locale: AppLocale
}) {
  if (!error) return null

  return (
    <div className="welcome-error-block">
      <p className="welcome-error" data-testid="welcome-error" role="alert" aria-live="assertive">
        {error}
      </p>
      {canRetryTemplate && (
        <Button
          type="button"
          variant="outline"
          onClick={onRetryCreateVault}
          data-testid="welcome-retry-template"
          className="shadow-none"
        >
          {translate(locale, 'onboarding.welcome.retryDownload')}
        </Button>
      )}
    </div>
  )
}

function WelcomeDocsLink({ locale }: { locale: AppLocale }) {
  return (
    <div className="welcome-docs">
      <span>{translate(locale, 'onboarding.welcome.docsPrompt')}</span>
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-auto gap-1 px-0 py-0 text-xs"
        onClick={() => void openExternalUrl(TOLARIA_FIRST_LAUNCH_DOCS_URL)}
        data-testid="welcome-docs-link"
      >
        {translate(locale, 'onboarding.welcome.docsLink')}
        <ArrowUpRight className="size-3" />
      </Button>
    </div>
  )
}

export function WelcomeScreen(options: WelcomeScreenProps) {
  const {
    mode,
    locale = 'en',
    defaultVaultPath,
    onCreateVault,
    onRetryCreateVault,
    onCreateEmptyVault,
    onOpenFolder,
    isOffline,
    creatingAction,
    error,
    canRetryTemplate,
  } = options
  const busy = creatingAction !== null
  const presentation = getWelcomeScreenPresentation(mode, defaultVaultPath, isOffline, locale)
  const { templateActionRef, createEmptyActionRef, openFolderActionRef } = useWelcomeActionButtons({
    mode,
    busy,
    isOffline,
    onCreateEmptyVault,
    onOpenFolder,
    onCreateVault,
  })

  return (
    <OnboardingShell className="welcome-shell" contentClassName="welcome-content" testId="welcome-screen">
      <WelcomeHeader presentation={presentation} />
      <WelcomeActions
        busy={busy}
        createEmptyActionRef={createEmptyActionRef}
        creatingAction={creatingAction}
        isOffline={isOffline}
        locale={locale}
        mode={mode}
        onCreateEmptyVault={onCreateEmptyVault}
        onCreateVault={onCreateVault}
        onOpenFolder={onOpenFolder}
        openFolderActionRef={openFolderActionRef}
        presentation={presentation}
        templateActionRef={templateActionRef}
      />
      <WelcomeTemplateStatus creatingAction={creatingAction} locale={locale} />
      <WelcomeError
        canRetryTemplate={canRetryTemplate}
        error={error}
        locale={locale}
        onRetryCreateVault={onRetryCreateVault}
      />
      <WelcomeDocsLink locale={locale} />
    </OnboardingShell>
  )
}
