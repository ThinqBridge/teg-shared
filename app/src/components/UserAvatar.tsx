import { useState } from 'react'

export function UserAvatar({ image, name }: { image?: null | string; name: string }) {
  const [failedImage, setFailedImage] = useState<null | string>(null)
  const initials = name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
  return (
    <span
      aria-label={`${name} avatar`}
      className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-border-subtle text-small font-medium text-text-primary uppercase"
      role="img"
    >
      {initials}
      {image && image !== failedImage && (
        <img
          alt=""
          className="absolute inset-0 size-full object-cover"
          onError={() => setFailedImage(image)}
          src={image}
        />
      )}
    </span>
  )
}
