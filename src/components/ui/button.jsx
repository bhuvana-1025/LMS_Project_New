import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'

// shadcn/ui Button pattern with Edu Connect's design tokens.
const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 disabled:pointer-events-none disabled:opacity-50 focus-visible:ring-2',
  {
    variants: {
      variant: {
        default: 'btn primary',
        outline: 'btn',
        destructive: 'btn danger',
        secondary: 'btn soft',
        ghost: 'icon',
        link: 'link',
      },
      size: { default: '', icon: 'size-9', sm: 'text-sm' },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)
export const Button = React.forwardRef(function Button(
  { className, variant, size, asChild = false, ...props },
  ref,
) {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      data-slot="button"
      className={buttonVariants({ variant, size, className })}
      ref={ref}
      {...props}
    />
  )
})
