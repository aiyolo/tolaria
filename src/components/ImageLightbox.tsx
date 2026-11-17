import { X } from '@phosphor-icons/react'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { translate, type AppLocale } from '../lib/i18n'
import { useMacosDismissableEscapeSurfaceRef } from '../utils/macosDismissableEscapeSurface'
import type { ImageLightboxTarget } from '../utils/imageLightboxTarget'

type ImageLightboxProps = {
  image: ImageLightboxTarget | null
  locale?: AppLocale
  onClose: () => void
}

export function ImageLightbox({ image, locale = 'en', onClose }: ImageLightboxProps) {
  const title = translate(locale, 'editor.imageLightbox.title')
  const open = image !== null
  const surfaceRef = useMacosDismissableEscapeSurfaceRef<HTMLDivElement>()

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose() }}>
      <DialogBackdrop className="fixed inset-0 z-50 bg-black/50" />
      <DialogContent
        ref={surfaceRef}
        data-testid="image-lightbox"
        className="fixed top-[50%] left-[50%] z-50 flex max-h-[90vh] max-w-[90vw] translate-x-[-50%] translate-y-[-50%] items-center justify-center rounded-md bg-transparent p-0 shadow-2xl outline-none"
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        {image && (
          <img
            data-testid="image-lightbox-image"
            src={image.src}
            alt={image.alt || title}
            className="max-h-[90vh] max-w-[90vw] rounded-md object-contain shadow-2xl"
          />
        )}
        <DialogClose
          aria-label="Close"
          className="absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden"
        >
          <X aria-hidden="true" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
