import { Dialog as Modal } from '@base-ui/react/dialog';
import { Menu as Dropdown } from '@base-ui/react/menu';
import { Popover as Flyout } from '@base-ui/react/popover';
import { Select as Picker } from '@base-ui/react/select';
import { Tabs as SectionTabs } from '@base-ui/react/tabs';
import { Tooltip as Hint } from '@base-ui/react/tooltip';

import { Icon } from './Icon';

export function Dialog({
  open,
  onClose,
  children,
  maxWidth = 'sm',
  fullWidth,
  fullScreen,
  slotProps,
  onClick,
  className = '',
  ...popupProps
}) {
  return (
    <Modal.Root
      open={open}
      disablePointerDismissal={!onClose}
      onOpenChange={(next, details) => {
        if (!next && !onClose) details.cancel();
        else if (!next) onClose();
      }}
      onOpenChangeComplete={(visible) => {
        if (visible) slotProps?.transition?.onEnter?.();
      }}
    >
      <Modal.Portal onClick={onClick}>
        <Modal.Backdrop className="ad-backdrop" />
        <Modal.Popup
          className={`ad-dialog ${className}`}
          data-size={maxWidth}
          data-full={fullWidth || undefined}
          data-screen={fullScreen || undefined}
          {...popupProps}
        >
          {children}
        </Modal.Popup>
      </Modal.Portal>
    </Modal.Root>
  );
}

export function DialogTitle({ className = '', ...props }) {
  return <Modal.Title className={`ad-dialog-title ${className}`} {...props} />;
}

export function DialogContent({ className = '', ...props }) {
  return <div className={`ad-dialog-content ${className}`} {...props} />;
}

export function DialogContentText({ className = '', ...props }) {
  return <Modal.Description className={`ad-dialog-description ${className}`} {...props} />;
}

export function DialogActions({ className = '', ...props }) {
  return <div className={`ad-dialog-actions ${className}`} {...props} />;
}

export function Menu({ anchorEl, open, onClose, children, className = '', ...props }) {
  return (
    <Dropdown.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dropdown.Portal>
        <Dropdown.Positioner anchor={anchorEl} align="end" sideOffset={4} className="ad-floating">
          <Dropdown.Popup
            className={`ad-popup ad-menu ${className}`}
            aria-label={anchorEl?.getAttribute('aria-label')}
            {...props}
          >
            {children}
          </Dropdown.Popup>
        </Dropdown.Positioner>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

export function MenuItem({ value, children, component: Link, className = '', selected, ...props }) {
  if (value !== undefined) {
    return (
      <Picker.Item value={value} className={`ad-option ${className}`} {...props}>
        <Picker.ItemText>{children}</Picker.ItemText>
        <Picker.ItemIndicator>
          <Icon name="check" />
        </Picker.ItemIndicator>
      </Picker.Item>
    );
  }
  const itemProps = { ...props, className: `ad-menu-item ${className}`, 'data-selected': selected || undefined };
  return Link ? (
    <Dropdown.LinkItem render={<Link {...itemProps}>{children}</Link>} />
  ) : (
    <Dropdown.Item {...itemProps}>{children}</Dropdown.Item>
  );
}

export function ListItemIcon({ className = '', ...props }) {
  return <span aria-hidden="true" className={`ad-item-icon ${className}`} {...props} />;
}

export function Popover({ anchorEl, open, onClose, align = 'center', children, className = '', 'aria-label': label }) {
  return (
    <Flyout.Root
      open={open}
      onOpenChange={(next, details) => {
        // The account button toggles on click. Don't also dismiss it on pointer-down.
        if (details.reason === 'outside-press' && anchorEl?.contains(details.event.target)) details.cancel();
        else if (!next) onClose();
      }}
    >
      <Flyout.Portal>
        <Flyout.Positioner className="ad-floating" anchor={anchorEl} align={align} sideOffset={6}>
          <Flyout.Popup className={`ad-popup ${className}`} aria-label={label ?? anchorEl?.getAttribute('aria-label')}>
            {children}
          </Flyout.Popup>
        </Flyout.Positioner>
      </Flyout.Portal>
    </Flyout.Root>
  );
}

export function Tooltip({ title, children, placement = 'top' }) {
  if (!title) return children;
  return (
    <Hint.Root>
      <Hint.Trigger render={children} delay={400} />
      <Hint.Portal>
        <Hint.Positioner className="ad-floating" side={placement} sideOffset={6}>
          <Hint.Popup className="ad-tooltip">{title}</Hint.Popup>
        </Hint.Positioner>
      </Hint.Portal>
    </Hint.Root>
  );
}

export function Tabs({
  value,
  onChange,
  variant,
  allowScrollButtonsMobile,
  className = '',
  style,
  children,
  ...listProps
}) {
  return (
    <SectionTabs.Root
      className={`ad-tabs ${className}`}
      data-full={variant === 'fullWidth' || undefined}
      style={style}
      value={value}
      onValueChange={(next, details) => onChange?.(details.event, next)}
    >
      <SectionTabs.List className="ad-tab-list" data-scrollable={allowScrollButtonsMobile || undefined} {...listProps}>
        {children}
      </SectionTabs.List>
    </SectionTabs.Root>
  );
}

export function Tab({ value, component: Link, to, label, className = '', ...props }) {
  return (
    <SectionTabs.Tab
      className={`ad-tab ${className}`}
      value={value}
      nativeButton={!Link}
      render={Link ? <Link to={to} /> : undefined}
      {...props}
    >
      {label}
    </SectionTabs.Tab>
  );
}
