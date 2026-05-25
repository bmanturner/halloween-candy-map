'use client';
const { ActivityIndicator } = require('react-native-css/components/ActivityIndicator') as { ActivityIndicator: typeof import('react-native').ActivityIndicator };
import React from 'react';
import { tva } from '@gluestack-ui/utils/nativewind-utils';
import { styled } from 'nativewind';
const styledAny = styled as (
  component: React.ComponentType<any>,
  options?: any
) => any;


const StyledActivityIndicator = styledAny(ActivityIndicator, {
  className: { target: 'style', nativeStyleToProp: { color: true } },
});
const spinnerStyle = tva({});

const Spinner = React.forwardRef<
  React.ComponentRef<typeof ActivityIndicator>,
  React.ComponentProps<typeof ActivityIndicator>
>(function Spinner(
  {
    className,
    color,
    focusable = false,
    'aria-label': ariaLabel = 'loading',
    ...props
  },
  ref
) {
  return (
    <StyledActivityIndicator
      ref={ref}
      focusable={focusable}
      aria-label={ariaLabel}
      {...props}
      color={color}
      className={spinnerStyle({ class: className })}
    />
  );
});

Spinner.displayName = 'Spinner';

export { Spinner };
