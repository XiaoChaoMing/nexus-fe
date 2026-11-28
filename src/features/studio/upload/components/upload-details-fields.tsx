import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Switch } from '@/components/ui/switch'
import { CategoryPicker } from '@/features/studio/components/category-picker'
import { UPLOAD_DESCRIPTION_MAX, UPLOAD_TITLE_MAX, type DetailsErrors, type UploadDetails } from '@/features/studio/upload/lib/upload-file'
import type { UploadVisibility } from '@/lib/upload-client'
import { cn } from '@/lib/utils'

const field = 'w-full rounded-lg border border-transparent bg-background px-3 text-[13px] leading-5 text-foreground outline-none placeholder:text-subtle-foreground focus:border-primary'

/** Tiêu đề /140 · Mô tả /5000 · Danh mục · Nội dung 18+ · Hiển thị (upload dialog step 2 and the edit sheet). */
export function UploadDetailsFields({ values, onChange, errors }: { values: UploadDetails; onChange: (next: UploadDetails) => void; errors: DetailsErrors }) {
  const { t } = useTranslation('studio')
  const id = useId()
  const set = <K extends keyof UploadDetails>(key: K, value: UploadDetails[K]) => onChange({ ...values, [key]: value })
  const titleLength = [...values.title].length
  const descriptionLength = [...values.description].length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={`${id}-title`} className="text-[13px] font-medium text-foreground">
            {t('upload.form.title')}
          </label>
          <span className={cn('text-body-sm tabular-nums', errors.title ? 'text-destructive-text' : 'text-subtle-foreground')}>
            {titleLength}/{UPLOAD_TITLE_MAX}
          </span>
        </div>
        <input
          id={`${id}-title`}
          value={values.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder={t('upload.form.titlePlaceholder')}
          aria-invalid={errors.title || undefined}
          aria-describedby={errors.title ? `${id}-title-err` : undefined}
          className={cn(field, 'h-10 max-md:h-11', errors.title && 'border-destructive')}
          data-testid="upload-title"
        />
        {errors.title && (
          <p id={`${id}-title-err`} className="text-body-sm text-destructive-text">
            {t('upload.form.titleError')}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={`${id}-desc`} className="text-[13px] font-medium text-foreground">
            {t('upload.form.description')}
          </label>
          <span className={cn('text-body-sm tabular-nums', errors.description ? 'text-destructive-text' : 'text-subtle-foreground')}>
            {descriptionLength}/{UPLOAD_DESCRIPTION_MAX}
          </span>
        </div>
        <textarea
          id={`${id}-desc`}
          rows={4}
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
          placeholder={t('upload.form.descriptionPlaceholder')}
          aria-invalid={errors.description || undefined}
          className={cn(field, 'resize-y py-2.5', errors.description && 'border-destructive')}
          data-testid="upload-description"
        />
        {errors.description && <p className="text-body-sm text-destructive-text">{t('upload.form.descriptionError')}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <span id={`${id}-cat`} className="text-[13px] font-medium text-foreground">
          {t('upload.form.category')}
        </span>
        <CategoryPicker value={values.categoryId} onChange={(v) => set('categoryId', v)} labelId={`${id}-cat`} />
      </div>

      <div className="flex items-center gap-3 rounded-lg bg-background p-3">
        <label htmlFor={`${id}-mature`} className="flex flex-1 flex-col gap-0.5">
          <span className="text-[13px] font-semibold text-foreground">{t('upload.form.mature')}</span>
          <span className="text-body-sm text-subtle-foreground">{t('upload.form.matureHint')}</span>
        </label>
        <Switch id={`${id}-mature`} checked={values.isMature} onCheckedChange={(v) => set('isMature', v)} data-testid="upload-mature" />
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-[13px] font-medium text-foreground">{t('upload.form.visibility')}</legend>
        {(['PUBLIC', 'HIDDEN'] as const satisfies readonly UploadVisibility[]).map((v) => (
          <label
            key={v}
            className={cn(
              'flex min-h-10 cursor-pointer items-center gap-2.5 rounded-control px-2.5 text-body-md text-foreground hover:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-ring max-md:min-h-12',
              values.visibility === v && 'bg-background font-semibold',
            )}
          >
            <input type="radio" name={`${id}-visibility`} value={v} checked={values.visibility === v} onChange={() => set('visibility', v)} className="sr-only" data-testid={`upload-visibility-${v.toLowerCase()}`} />
            <span className={cn('grid size-4.5 shrink-0 place-items-center rounded-full outline-2 -outline-offset-2', values.visibility === v ? 'outline-primary' : 'outline-muted-foreground')} aria-hidden>
              {values.visibility === v && <span className="size-2 rounded-full bg-primary" />}
            </span>
            {v === 'PUBLIC' ? t('upload.form.public') : t('upload.form.hidden')}
          </label>
        ))}
      </fieldset>
    </div>
  )
}
