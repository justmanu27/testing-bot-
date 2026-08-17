declare module 'react-loading-spin' {
  import { FC } from 'react';

  interface LoadingSpinProps {
    size?: string;
    primaryColor?: string;
    secondaryColor?: string;
    width?: string;
    numberOfRotationsInAnimation?: number;
    duration?: string;
    timingFunction?: string;
  }

  const LoadingSpin: FC<LoadingSpinProps>;
  export default LoadingSpin;
} 