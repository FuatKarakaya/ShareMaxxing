import { Link, type LinkProps } from 'react-router-dom'
import { buttonClasses, type ButtonSize, type ButtonVariant } from './buttonStyles'

type LinkButtonProps = LinkProps & { variant?: ButtonVariant; size?: ButtonSize }

export function LinkButton({ variant, size, className, ...props }: LinkButtonProps) {
  return <Link {...props} className={buttonClasses(variant, className, size)} />
}
