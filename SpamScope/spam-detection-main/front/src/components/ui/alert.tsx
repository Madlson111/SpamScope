import { type HTMLAttributes } from 'react';

export function Alert({ className = '', children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="alert"
      className={`rounded-lg border border-danger/30 bg-danger-soft/50 p-4 text-sm text-danger ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function AlertDescription({ className = '', ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={`${className}`} {...props} />;
}
