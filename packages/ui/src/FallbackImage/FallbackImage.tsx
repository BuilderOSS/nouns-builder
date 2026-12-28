import { useFallbackSrc } from '@buildeross/hooks/useFallbackSrc'
import { getFetchableUrls, isPinataGatewayUrl } from '@buildeross/ipfs-service'
import React, { forwardRef, useMemo } from 'react'

type FallbackImageProps = Omit<
  React.ImgHTMLAttributes<HTMLImageElement>,
  'src' | 'srcSet' | 'onError'
> & {
  src?: string | null
  alt?: string
  onImageError?: () => void
  errorFallbackSrc?: string
  loadingPlaceholderSrc?: string
  loadingPlaceholder?: React.ReactNode
}

export const FallbackImage = forwardRef<HTMLImageElement, FallbackImageProps>(
  (
    {
      src: srcProp,
      alt = 'image',
      onImageError,
      errorFallbackSrc,
      loadingPlaceholderSrc,
      loadingPlaceholder,
      ...rest
    },
    ref
  ) => {
    const srcList = useMemo(() => {
      if (!srcProp || srcProp === null) return []
      return getFetchableUrls(srcProp) ?? []
    }, [srcProp])

    const { src, handleError } = useFallbackSrc(srcList, {
      onImageError,
      errorFallbackSrc,
      loadingPlaceholderSrc,
    })

    if (!src) return loadingPlaceholder ?? null

    return (
      <img
        ref={ref}
        alt={alt}
        // Our Pinata gateway only serves allowed sites, and browsers leave the site out of
        // image requests without this. Other hosts may not support it.
        crossOrigin={isPinataGatewayUrl(src) ? 'anonymous' : undefined}
        src={src}
        onError={handleError}
        {...rest}
      />
    )
  }
)

FallbackImage.displayName = 'FallbackImage'
