import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';

export function Stack({ component: Element = 'div', direction = 'column', spacing, style, className = '', ...props }) {
  const responsive = typeof direction === 'object';
  return (
    <Element
      className={'ad-stack ' + className}
      data-direction={responsive ? direction.xs : direction}
      data-sm-direction={responsive ? direction.sm : undefined}
      style={spacing === undefined ? style : { '--stack-space': spacing * 8 + 'px', ...style }}
      {...props}
    />
  );
}

export function Link({ component: Element = 'a', color, underline, variant, noWrap, className = '', ...props }) {
  return (
    <Element
      className={'site-link ' + className}
      data-color={color}
      data-underline={underline}
      data-variant={variant}
      data-truncate={noWrap}
      {...props}
    />
  );
}

export function ButtonBase({ component, href, type, disabled, children, className = '', ...props }) {
  const Element = component ?? (href ? 'a' : 'button');
  const native = Element === 'button';
  return (
    <Element
      {...props}
      className={'ad-click ' + className}
      type={native ? (type ?? 'button') : type}
      disabled={native ? disabled : undefined}
      href={href}
      aria-disabled={!native && disabled ? true : undefined}
      onClick={!native && disabled ? (event) => event.preventDefault() : props.onClick}
    >
      {children}
    </Element>
  );
}

export function Button({
  startIcon,
  endIcon,
  loading,
  disabled,
  variant = 'text',
  color = 'primary',
  fullWidth,
  size,
  className = '',
  children,
  ...props
}) {
  return (
    <ButtonBase
      className={'ad-button ' + className}
      data-variant={variant}
      data-color={color}
      data-size={size}
      data-full={fullWidth}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Icon name="hourglass-half" /> : startIcon}
      {children}
      {endIcon}
    </ButtonBase>
  );
}

export function IconButton({ edge, className = '', size, color, loading, disabled, ...props }) {
  return (
    <ButtonBase
      className={'ad-icon-button ' + className}
      data-color={color}
      data-size={size}
      data-edge={edge}
      aria-busy={loading}
      disabled={disabled || loading}
      {...props}
    />
  );
}

export function Avatar({ src, alt, size, children, className = '', style, ...props }) {
  const [failed, setFailed] = useState(null);
  return (
    <span
      className={'ad-avatar ' + className}
      style={{ width: size, height: size, fontSize: size * 0.38, ...style }}
      {...props}
    >
      {src && src !== failed ? (
        <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setFailed(src)} />
      ) : (
        <span aria-label={alt}>{children}</span>
      )}
    </span>
  );
}

export function Chip({
  label,
  icon,
  color,
  clickable,
  onDelete,
  deleteIcon,
  size,
  variant,
  className = '',
  component,
  ...props
}) {
  const { t } = useTranslation();
  const Element = component ?? (clickable || props.onClick ? 'button' : 'span');
  return (
    <Element
      className={'ad-chip ' + className}
      type={Element === 'button' ? 'button' : undefined}
      data-size={size}
      data-color={color}
      data-variant={variant}
      {...props}
    >
      {icon}
      {label}
      {onDelete && (
        <IconButton size="small" aria-label={deleteIcon?.props['aria-label'] ?? t('common.remove')} onClick={onDelete}>
          {deleteIcon ?? <Icon name="times" />}
        </IconButton>
      )}
    </Element>
  );
}

export function Badge({ badgeContent, invisible, max = 99, color, children, className = '', ...props }) {
  return (
    <span className={'ad-badge ' + className} {...props}>
      {children}
      {!invisible && Boolean(badgeContent) && (
        <strong data-color={color}>{badgeContent > max ? max + '+' : badgeContent}</strong>
      )}
    </span>
  );
}

export function Divider({ component: Element = 'div', orientation, flexItem, children, className = '', ...props }) {
  return (
    <Element
      className={'ad-divider ' + className}
      data-vertical={orientation === 'vertical'}
      data-stretch={flexItem}
      role="separator"
      {...props}
    >
      {children}
    </Element>
  );
}

export function Alert({ severity = 'info', icon, variant, action, onClose, children, className = '', ...props }) {
  const { t } = useTranslation();
  return (
    <div
      role={severity === 'error' ? 'alert' : 'status'}
      className={'ad-alert ' + className}
      data-color={severity}
      data-variant={variant}
      {...props}
    >
      {icon}
      <div>{children}</div>
      {action}
      {onClose && (
        <IconButton size="small" aria-label={t('common.close')} onClick={onClose}>
          <Icon name="times" />
        </IconButton>
      )}
    </div>
  );
}
export function AlertTitle(props) {
  return <strong {...props} />;
}
export function Skeleton({ width, height, variant, className = '', style, ...props }) {
  return (
    <span
      aria-hidden
      className={'ad-placeholder ' + className}
      data-shape={variant}
      style={{ width, height, ...style }}
      {...props}
    />
  );
}
export function LinearProgress({ variant, value, color, className = '', ...props }) {
  return (
    <progress
      max={100}
      value={variant === 'determinate' ? value : undefined}
      className={'ad-progress ' + className}
      data-color={color}
      {...props}
    />
  );
}
export function CircularProgress({ size = 20, variant, value, color, className = '', ...props }) {
  if (variant === 'determinate')
    return <LinearProgress {...props} variant={variant} value={value} color={color} className={className} />;
  return (
    <span role="status" className={className} style={{ fontSize: size }} {...props}>
      <Icon name="hourglass-half" />
    </span>
  );
}
