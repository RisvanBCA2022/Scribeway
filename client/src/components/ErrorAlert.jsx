import T from 'prop-types';
export function AlertDestructive({ description, variant, title }) { return <div role={variant === 'error' ? 'alert' : 'status'} className={variant === 'error' ? 'field-error' : 'field-success'}><strong>{title}</strong> {description}</div>; }

AlertDestructive.propTypes = { description:T.node, variant:T.string, title:T.string };
