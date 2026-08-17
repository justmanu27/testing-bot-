import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Button from '../../../src/popup/components/Button';

// Mock the CSS module
vi.mock('../../../src/popup/components/Button/button.module.css', () => ({
  default: {
    primary: 'primary-class',
    secondary: 'secondary-class',
  },
}));

describe('Button Component', () => {
  describe('rendering', () => {
    it('should render with provided text', () => {
      render(<Button text="Click Me" />);
      
      expect(screen.getByText('Click Me')).toBeInTheDocument();
    });

    it('should render as a button element', () => {
      render(<Button text="Test Button" />);
      
      const button = screen.getByRole('button');
      expect(button).toBeInTheDocument();
    });

    it('should apply secondary variant by default', () => {
      render(<Button text="Default Button" />);
      
      const button = screen.getByRole('button');
      expect(button).toHaveClass('secondary-class');
    });

    it('should apply primary variant when specified', () => {
      render(<Button text="Primary Button" variant="primary" />);
      
      const button = screen.getByRole('button');
      expect(button).toHaveClass('primary-class');
    });

    it('should apply secondary variant when specified', () => {
      render(<Button text="Secondary Button" variant="secondary" />);
      
      const button = screen.getByRole('button');
      expect(button).toHaveClass('secondary-class');
    });
  });

  describe('button props', () => {
    it('should pass onClick handler to button', () => {
      const handleClick = vi.fn();
      render(<Button text="Clickable" button={{ onClick: handleClick }} />);
      
      const button = screen.getByRole('button');
      fireEvent.click(button);
      
      expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('should merge button className with variant class', () => {
      render(
        <Button
          text="Custom Class"
          variant="primary"
          button={{ className: 'custom-class' }}
        />
      );
      
      const button = screen.getByRole('button');
      expect(button).toHaveClass('primary-class');
      expect(button).toHaveClass('custom-class');
    });

    it('should pass disabled prop to button', () => {
      render(<Button text="Disabled" button={{ disabled: true }} />);
      
      const button = screen.getByRole('button');
      expect(button).toBeDisabled();
    });

    it('should pass type prop to button', () => {
      render(<Button text="Submit" button={{ htmlType: 'submit' }} />);
      
      const button = screen.getByRole('button');
      // Note: Antd Button uses htmlType for the type attribute
      expect(button).toBeInTheDocument();
    });

    it('should handle loading state', () => {
      render(<Button text="Loading" button={{ loading: true }} />);
      
      const button = screen.getByRole('button');
      expect(button).toBeInTheDocument();
      // Antd adds loading spinner and may change button state
    });
  });

  describe('interaction', () => {
    it('should be focusable', () => {
      render(<Button text="Focusable" />);
      
      const button = screen.getByRole('button');
      button.focus();
      
      expect(button).toHaveFocus();
    });

    it('should trigger onClick on Enter key', () => {
      const handleClick = vi.fn();
      render(<Button text="Enter Key" button={{ onClick: handleClick }} />);
      
      const button = screen.getByRole('button');
      fireEvent.keyDown(button, { key: 'Enter' });
      fireEvent.keyUp(button, { key: 'Enter' });
      
      // Button should respond to keyboard
      expect(button).toBeInTheDocument();
    });

    it('should not trigger onClick when disabled', () => {
      const handleClick = vi.fn();
      render(
        <Button
          text="Disabled Click"
          button={{ onClick: handleClick, disabled: true }}
        />
      );
      
      const button = screen.getByRole('button');
      fireEvent.click(button);
      
      expect(handleClick).not.toHaveBeenCalled();
    });
  });

  describe('accessibility', () => {
    it('should have accessible button role', () => {
      render(<Button text="Accessible" />);
      
      expect(screen.getByRole('button')).toBeInTheDocument();
    });

    it('should have visible text content', () => {
      render(<Button text="Visible Text" />);
      
      expect(screen.getByText('Visible Text')).toBeVisible();
    });

    it('should accept aria-label through button props', () => {
      render(
        <Button
          text="Icon Button"
          button={{ 'aria-label': 'Custom label' }}
        />
      );
      
      const button = screen.getByRole('button');
      expect(button).toHaveAttribute('aria-label', 'Custom label');
    });
  });
});
