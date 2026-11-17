import { CaretDown, Check } from '@phosphor-icons/react'
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from '@ui-sdk/react/select'
import { useId, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { translate, type AppLocale } from '../../lib/i18n'
import { RoleSelect } from './RoleSelect'
import type { ShareFeedback, ShareInvite, ShareScopeChoice } from './useShareInvite'

const SELECT_TRIGGER_CLASS = "flex w-fit items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm whitespace-nowrap shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
const SELECT_CONTENT_CLASS = "z-[12000] max-h-(--available-height) min-w-[8rem] overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
const SELECT_ITEM_CLASS = "relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"

interface ShareInviteFormProps {
  form: ShareInvite
  /** Offer the choice between the note and the whole vault; without a note it is the vault. */
  canShareNote: boolean
  locale: AppLocale
}

function ScopeSelect({ form, locale }: Pick<ShareInviteFormProps, 'form' | 'locale'>) {
  const id = useId()
  const items = [
    { value: 'note', label: translate(locale, 'sharing.scope.note') },
    { value: 'vault', label: translate(locale, 'sharing.scope.vault') },
  ]
  return (
    <Select<string> items={items} value={form.scope} onValueChange={(next) => form.setScope(next as ShareScopeChoice)}>
      <SelectTrigger
        id={id}
        aria-label={translate(locale, 'sharing.scope.label')}
        className={cn(SELECT_TRIGGER_CLASS, "h-9 w-full")}
        data-testid="share-scope"
      >
        <SelectValue />
        <CaretDown className="size-4 opacity-50" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent className={SELECT_CONTENT_CLASS}>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value} label={item.label} className={SELECT_ITEM_CLASS}>
            {item.label}
            <SelectItemIndicator className="absolute right-2 flex size-3.5 items-center justify-center">
              <Check size={14} aria-hidden="true" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function FeedbackLine({ feedback }: { feedback: ShareFeedback | null }) {
  if (!feedback) return null
  const error = feedback.kind === 'error'
  return (
    <p
      role={error ? 'alert' : 'status'}
      data-testid={error ? 'share-error' : 'share-success'}
      className={error ? 'm-0 text-xs text-destructive' : 'm-0 text-xs text-muted-foreground'}
    >
      {feedback.text}
    </p>
  )
}

/** Who to invite, with which role, to the note or the whole vault (TOL-237). */
export function ShareInviteForm({ form, canShareNote, locale }: ShareInviteFormProps) {
  const inputId = useId()
  const submit = (event: FormEvent) => {
    event.preventDefault()
    void form.invite()
  }
  return (
    <form className="flex flex-col gap-2" onSubmit={submit} data-testid="share-invite-form">
      {canShareNote && <ScopeSelect form={form} locale={locale} />}
      <label htmlFor={inputId} className="text-xs font-medium text-foreground">
        {translate(locale, 'sharing.invitee.label')}
      </label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={inputId}
          aria-label={translate(locale, 'sharing.invitee.label')}
          className="h-9 min-w-[12rem] flex-1"
          value={form.invitee}
          onChange={(event) => form.editInvitee(event.target.value)}
          placeholder={translate(locale, 'sharing.invitee.placeholder')}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          data-testid="share-invitee"
        />
        <RoleSelect
          value={form.role}
          onChange={form.setRole}
          label={translate(locale, 'sharing.role.label')}
          testId="share-role"
          locale={locale}
        />
        <Button type="submit" className="h-9" disabled={form.pending || form.invitee.trim() === ''} data-testid="share-invite">
          {translate(locale, 'sharing.invite.submit')}
        </Button>
      </div>
      <FeedbackLine feedback={form.feedback} />
    </form>
  )
}
