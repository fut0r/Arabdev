import { Checkbox as Check } from '@base-ui/react/checkbox';
import { Radio as Choice } from '@base-ui/react/radio';
import { RadioGroup as ChoiceGroup } from '@base-ui/react/radio-group';
import { Select as Picker } from '@base-ui/react/select';
import { Switch as Slider } from '@base-ui/react/switch';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Children, cloneElement, useId } from 'react';

import { Icon } from './Icon';
import './controls.css';

/** Keep the native input ref available to React Hook Form and the reply composer. */
export function InputBase({
  multiline,
  minRows = 1,
  maxRows,
  fullWidth,
  slotProps,
  inputRef,
  ref,
  className = '',
  style,
  ...props
}) {
  const Input = multiline ? 'textarea' : 'input';
  return (
    <Input
      ref={inputRef ?? ref}
      className={`ad-input ${className}`}
      rows={multiline ? minRows : undefined}
      style={{
        width: fullWidth ? '100%' : undefined,
        '--ad-min-rows': multiline ? minRows : undefined,
        '--ad-max-rows': maxRows,
        ...style,
      }}
      {...props}
      {...slotProps?.input}
    />
  );
}

export function InputAdornment({ position, children }) {
  return (
    <span className="ad-affix" data-position={position}>
      {children}
    </span>
  );
}

export function TextField({
  label,
  helperText,
  error,
  select,
  children,
  inputRef,
  ref,
  slotProps,
  fullWidth,
  size,
  id,
  className = '',
  style,
  ...props
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const helpId = helperText ? `${fieldId}-help` : undefined;
  const input = slotProps?.htmlInput;
  const { startAdornment, endAdornment } = slotProps?.input ?? {};
  const fieldProps = {
    id: fieldId,
    'aria-invalid': error || undefined,
    'aria-describedby': helpId,
    ...props,
  };
  return (
    <div
      className={`ad-field ${className}`}
      data-size={size}
      data-invalid={error || undefined}
      data-full={fullWidth || undefined}
      style={style}
    >
      {label && (
        <label htmlFor={fieldId} className="ad-field-label">
          {label}
        </label>
      )}
      {select ? (
        <Select {...fieldProps} size={size} inputProps={input} ref={inputRef ?? ref}>
          {children}
        </Select>
      ) : (
        <div className="ad-input-group" dir={input?.dir === 'ltr' && startAdornment ? 'ltr' : undefined}>
          {startAdornment}
          <InputBase {...fieldProps} {...input} ref={inputRef ?? ref} />
          {endAdornment}
        </div>
      )}
      {helperText && (
        <FormHelperText id={helpId} role={error ? 'alert' : undefined} {...slotProps?.formHelperText}>
          {helperText}
        </FormHelperText>
      )}
    </div>
  );
}

export function Select({
  children,
  value,
  onChange,
  inputProps,
  renderValue,
  disabled,
  size,
  name,
  className = '',
  displayEmpty,
  ...triggerProps
}) {
  const items = Children.toArray(children).map(({ props }) => ({ value: props.value, label: props.children }));
  return (
    <Picker.Root
      items={items}
      name={name}
      value={value}
      disabled={disabled}
      onValueChange={(next) => onChange?.({ target: { name, value: next } })}
    >
      <Picker.Trigger className={`ad-select ${className}`} data-size={size} {...triggerProps} {...inputProps}>
        <Picker.Value className="ad-select-value" placeholder={displayEmpty ? renderValue?.('') : undefined}>
          {renderValue}
        </Picker.Value>
        <Picker.Icon className="ad-select-icon">
          <Icon name="caret-down" />
        </Picker.Icon>
      </Picker.Trigger>
      <Picker.Portal>
        <Picker.Positioner alignItemWithTrigger={false} align="start" sideOffset={3} className="ad-floating">
          <Picker.Popup className="ad-popup ad-options">
            <Picker.List>{children}</Picker.List>
          </Picker.Popup>
        </Picker.Positioner>
      </Picker.Portal>
    </Picker.Root>
  );
}

export function FormControl({ component: Element = 'div', fullWidth, className = '', ...props }) {
  return <Element className={`ad-form-group ${className}`} data-full={fullWidth || undefined} {...props} />;
}

export function FormLabel({ className = '', ...props }) {
  return <div className={`ad-field-label ${className}`} {...props} />;
}

export function FormHelperText({ className = '', ...props }) {
  return <div className={`ad-field-help ${className}`} {...props} />;
}

export function FormControlLabel({ control, label, value, disabled, className = '', ...props }) {
  const labelId = useId();
  return (
    <label className={`ad-choice-label ${className}`} {...props}>
      {cloneElement(control, {
        'aria-labelledby': labelId,
        value: value ?? control.props.value,
        disabled: disabled ?? control.props.disabled,
      })}
      <span id={labelId}>{label}</span>
    </label>
  );
}

export function Checkbox({ ref, onChange, size, className = '', ...props }) {
  return (
    <Check.Root
      className={`ad-checkbox ${className}`}
      inputRef={ref}
      data-size={size}
      onCheckedChange={(checked, details) => onChange?.(details.event, checked)}
      {...props}
    >
      <Check.Indicator>
        <Icon name="check" />
      </Check.Indicator>
    </Check.Root>
  );
}

export function RadioGroup({ onChange, className = '', ...props }) {
  return (
    <ChoiceGroup
      className={`ad-radios ${className}`}
      onValueChange={(value) => onChange?.({ target: { value } })}
      {...props}
    />
  );
}

export function Radio({ size, className = '', ...props }) {
  return (
    <Choice.Root className={`ad-radio ${className}`} data-size={size} {...props}>
      <Choice.Indicator className="ad-radio-dot" />
    </Choice.Root>
  );
}

export function Switch({ className = '', ...props }) {
  return (
    <Slider.Root className={`ad-switch ${className}`} {...props}>
      <Slider.Thumb className="ad-switch-thumb" />
    </Slider.Root>
  );
}

export function ToggleButtonGroup({ value, onChange, exclusive, size, fullWidth, className = '', ...props }) {
  return (
    <ToggleGroup
      className={`ad-toggle-group ${className}`}
      multiple={!exclusive}
      value={exclusive ? [value] : value}
      onValueChange={(next, details) => onChange?.(details.event, exclusive ? (next[0] ?? null) : next)}
      data-size={size}
      data-full={fullWidth || undefined}
      {...props}
    />
  );
}

export function ToggleButton({ selected, size, className = '', ...props }) {
  return <Toggle className={`ad-toggle ${className}`} pressed={selected} data-size={size} {...props} />;
}
