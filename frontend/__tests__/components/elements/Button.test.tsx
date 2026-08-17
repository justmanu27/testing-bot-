import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import CustomButton from '@/elements/button';
import { Theme } from '@radix-ui/themes';

// Wrapper component to provide Radix Theme
const ThemeWrapper = ({ children }: { children: React.ReactNode }) => {
  return React.createElement(Theme, null, children);
};

describe('CustomButton', () => {
  it('should render with children text', () => {
    render(
      <ThemeWrapper>
        <CustomButton>Click me</CustomButton>
      </ThemeWrapper>
    );

    expect(screen.getByText('Click me')).toBeInTheDocument();
  });

  it('should call onClick handler when clicked', () => {
    const handleClick = vi.fn();

    render(
      <ThemeWrapper>
        <CustomButton onClick={handleClick}>Click me</CustomButton>
      </ThemeWrapper>
    );

    fireEvent.click(screen.getByText('Click me'));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('should be disabled when disabled prop is true', () => {
    const handleClick = vi.fn();

    render(
      <ThemeWrapper>
        <CustomButton onClick={handleClick} disabled>
          Disabled Button
        </CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Disabled Button').closest('button');
    expect(button).toBeDisabled();

    fireEvent.click(screen.getByText('Disabled Button'));
    expect(handleClick).not.toHaveBeenCalled();
  });

  it('should render with custom className', () => {
    render(
      <ThemeWrapper>
        <CustomButton className="custom-class">Button</CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Button').closest('button');
    expect(button).toHaveClass('custom-class');
  });

  it('should render with full width when isWidth is true', () => {
    render(
      <ThemeWrapper>
        <CustomButton isWidth>Full Width Button</CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Full Width Button').closest('button');
    expect(button).toHaveClass('w-full');
  });

  it('should render with svgIcon when provided', () => {
    const TestIcon = () => React.createElement('svg', { 'data-testid': 'test-icon' });

    render(
      <ThemeWrapper>
        <CustomButton svgIcon={<TestIcon />}>With Icon</CustomButton>
      </ThemeWrapper>
    );

    expect(screen.getByTestId('test-icon')).toBeInTheDocument();
    expect(screen.getByText('With Icon')).toBeInTheDocument();
  });

  it('should apply primary styles when isPrimary is true', () => {
    render(
      <ThemeWrapper>
        <CustomButton isPrimary>Primary Button</CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Primary Button').closest('button');
    expect(button?.className).toContain('text-white');
  });

  it('should apply danger styles when isDanger is true', () => {
    render(
      <ThemeWrapper>
        <CustomButton isDanger>Danger Button</CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Danger Button').closest('button');
    expect(button?.className).toContain('text-danger');
  });

  it('should apply cursor-not-allowed when disabled', () => {
    render(
      <ThemeWrapper>
        <CustomButton disabled>Disabled</CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Disabled').closest('button');
    expect(button?.className).toContain('cursor-not-allowed');
  });

  it('should apply cursor-pointer when not disabled', () => {
    render(
      <ThemeWrapper>
        <CustomButton>Clickable</CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Clickable').closest('button');
    expect(button?.className).toContain('cursor-pointer');
  });

  it('should render with different variants', () => {
    const { rerender } = render(
      <ThemeWrapper>
        <CustomButton variant="solid">Solid</CustomButton>
      </ThemeWrapper>
    );
    expect(screen.getByText('Solid')).toBeInTheDocument();

    rerender(
      <ThemeWrapper>
        <CustomButton variant="outline">Outline</CustomButton>
      </ThemeWrapper>
    );
    expect(screen.getByText('Outline')).toBeInTheDocument();

    rerender(
      <ThemeWrapper>
        <CustomButton variant="ghost">Ghost</CustomButton>
      </ThemeWrapper>
    );
    expect(screen.getByText('Ghost')).toBeInTheDocument();
  });

  it('should render with different colors', () => {
    render(
      <ThemeWrapper>
        <CustomButton color="blue">Blue Button</CustomButton>
      </ThemeWrapper>
    );

    expect(screen.getByText('Blue Button')).toBeInTheDocument();
  });

  it('should have minimum width class', () => {
    render(
      <ThemeWrapper>
        <CustomButton>Min Width</CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Min Width').closest('button');
    expect(button?.className).toContain('min-w-[143px]');
  });

  it('should have flex styling for icon and text alignment', () => {
    render(
      <ThemeWrapper>
        <CustomButton>Flex Button</CustomButton>
      </ThemeWrapper>
    );

    const button = screen.getByText('Flex Button').closest('button');
    expect(button?.className).toContain('flex');
    expect(button?.className).toContain('items-center');
    expect(button?.className).toContain('gap-2');
  });
});
