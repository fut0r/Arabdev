import 'font-awesome/css/font-awesome.min.css';
import './icons.css';

const glyphs = new Set(['chevron-left', 'chevron-right', 'menu-down', 'ok']);

export function Icon({ name, label, className = '', fontSize, color, ...rest }) {
  const family = glyphs.has(name) ? 'glyphicon' : 'fa';
  return (
    <i
      {...rest}
      className={['ad-icon', family, family + '-' + name, className].join(' ')}
      data-size={fontSize}
      data-color={color}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
}
