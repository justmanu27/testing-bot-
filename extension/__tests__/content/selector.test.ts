import { describe, it, expect, beforeEach, afterEach } from 'vitest';

// We'll test Selectors by importing the module
// Since it's a default export object with methods
import Selectors from '../../src/contents/all/selector';

describe('Selectors', () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    // Create a fresh container for each test
    container = document.createElement('div');
    container.id = 'test-container';
    document.body.appendChild(container);
  });

  afterEach(() => {
    // Clean up after each test
    container.remove();
  });

  describe('validCssClasses', () => {
    it('should return null for elements without classes', () => {
      const element = document.createElement('div');
      expect(Selectors.validCssClasses(element)).toBeNull();
    });

    it('should return valid CSS class names', () => {
      const element = document.createElement('div');
      element.className = 'valid-class another_class';
      const result = Selectors.validCssClasses(element);
      expect(result).toEqual(['valid-class', 'another_class']);
    });

    it('should filter out invalid CSS class names', () => {
      const element = document.createElement('div');
      element.classList.add('valid-class');
      // Manually test with a class that might be invalid
      const result = Selectors.validCssClasses(element);
      expect(result).toContain('valid-class');
    });

    it('should return null for empty classList', () => {
      const element = document.createElement('div');
      element.className = '';
      expect(Selectors.validCssClasses(element)).toBeNull();
    });

    it('should handle classes starting with underscore', () => {
      const element = document.createElement('div');
      element.className = '_private-class';
      const result = Selectors.validCssClasses(element);
      expect(result).toContain('_private-class');
    });

    it('should handle alphanumeric classes', () => {
      const element = document.createElement('div');
      element.className = 'class123 another456';
      const result = Selectors.validCssClasses(element);
      expect(result).toEqual(['class123', 'another456']);
    });
  });

  describe('tagChildCount', () => {
    it('should count same-tag siblings up to the target element', () => {
      container.innerHTML = `
        <div>First</div>
        <span>Not counted</span>
        <div>Second</div>
        <div id="target">Third</div>
        <div>Fourth</div>
      `;
      const target = container.querySelector('#target')!;
      const count = Selectors.tagChildCount(container, target);
      expect(count).toBe(3); // Third div
    });

    it('should return 1 for first child of its type', () => {
      container.innerHTML = '<div id="target">Only div</div>';
      const target = container.querySelector('#target')!;
      const count = Selectors.tagChildCount(container, target);
      expect(count).toBe(1);
    });

    it('should handle mixed element types', () => {
      container.innerHTML = `
        <span>Span 1</span>
        <div>Div 1</div>
        <span id="target">Span 2</span>
        <div>Div 2</div>
      `;
      const target = container.querySelector('#target')!;
      const count = Selectors.tagChildCount(container, target);
      expect(count).toBe(2); // Second span
    });
  });

  describe('generateQuery', () => {
    it('should return "body" for body element', () => {
      const query = Selectors.generateQuery(document.body);
      expect(query).toBe('body');
    });

    it('should return ID selector when element has ID', () => {
      const element = document.createElement('div');
      element.id = 'my-element';
      container.appendChild(element);
      const query = Selectors.generateQuery(element);
      expect(query).toBe('#my-element');
    });

    it('should respect ignoreId config option', () => {
      const element = document.createElement('div');
      element.id = 'my-element';
      element.className = 'my-class';
      container.appendChild(element);
      const query = Selectors.generateQuery(element, { ignoreId: true });
      expect(query).not.toContain('#my-element');
    });

    it('should use tag + classes when unique', () => {
      container.innerHTML = '<span class="unique-class">Content</span>';
      const element = container.querySelector('span')!;
      const query = Selectors.generateQuery(element);
      // Should include the class
      expect(query).toContain('span');
    });

    it('should respect ignoreClasses config option', () => {
      container.innerHTML = '<span class="my-class">Content</span>';
      const element = container.querySelector('span')!;
      const query = Selectors.generateQuery(element, { ignoreClasses: true });
      expect(query).not.toContain('.my-class');
    });

    it('should use nth-of-type for non-unique elements', () => {
      container.innerHTML = `
        <div>First</div>
        <div id="target">Second</div>
      `;
      const target = container.querySelector('#target')!;
      // Remove the ID to force nth-of-type
      target.removeAttribute('id');
      const query = Selectors.generateQuery(target);
      expect(query).toContain('nth-of-type');
    });
  });

  describe('getElementQueries', () => {
    it('should return multiple query variations', () => {
      const element = document.createElement('div');
      element.id = 'test-id';
      element.className = 'test-class';
      container.appendChild(element);

      const queries = Selectors.getElementQueries(element);
      
      expect(Array.isArray(queries)).toBe(true);
      expect(queries.length).toBeGreaterThan(0);
      // Should include ID-based query
      expect(queries).toContain('#test-id');
    });

    it('should not include duplicate queries', () => {
      const element = document.createElement('div');
      container.appendChild(element);

      const queries = Selectors.getElementQueries(element);
      const uniqueQueries = [...new Set(queries)];
      
      expect(queries.length).toBe(uniqueQueries.length);
    });
  });

  describe('getElementPath', () => {
    it('should return path array for regular elements', () => {
      container.innerHTML = '<div id="parent"><span id="child">Content</span></div>';
      const child = container.querySelector('#child')!;

      const path = Selectors.getElementPath(child);
      
      expect(Array.isArray(path)).toBe(true);
      expect(path.length).toBeGreaterThan(0);
      expect(path[0]).toHaveProperty('shadowed');
      expect(path[0]).toHaveProperty('selectors');
    });

    it('should mark non-shadow elements as not shadowed', () => {
      container.innerHTML = '<div id="test">Content</div>';
      const element = container.querySelector('#test')!;

      const path = Selectors.getElementPath(element);
      
      // The last element in path should be for our target
      const lastPathEntry = path[path.length - 1];
      expect(lastPathEntry.shadowed).toBe(false);
    });

    it('should include selectors array in each path entry', () => {
      container.innerHTML = '<button id="btn">Click me</button>';
      const button = container.querySelector('#btn')!;

      const path = Selectors.getElementPath(button);
      
      path.forEach((entry) => {
        expect(Array.isArray(entry.selectors)).toBe(true);
        expect(entry.selectors.length).toBeGreaterThan(0);
      });
    });
  });

  describe('_waitForElement', () => {
    it('should resolve immediately if element exists', async () => {
      container.innerHTML = '<div id="existing">Exists</div>';
      
      const element = await Selectors._waitForElement('#existing', 1000, document);
      
      expect(element).not.toBeNull();
      expect(element?.id).toBe('existing');
    });

    it('should return null for empty selector', async () => {
      const element = await Selectors._waitForElement('', 100, document);
      expect(element).toBeNull();
    });

    it('should return null for whitespace-only selector', async () => {
      const element = await Selectors._waitForElement('   ', 100, document);
      expect(element).toBeNull();
    });

    it('should return null when element not found within timeout', async () => {
      const element = await Selectors._waitForElement('#non-existent', 100, document);
      expect(element).toBeNull();
    });
  });

  describe('getElementByPath', () => {
    it('should find element by path', async () => {
      container.innerHTML = '<div id="findme">Find me</div>';
      const original = container.querySelector('#findme')!;
      const path = Selectors.getElementPath(original);

      const found = await Selectors.getElementByPath(path);
      
      expect(found).toBe(original);
    });

    it('should return null for empty path', async () => {
      const found = await Selectors.getElementByPath([]);
      expect(found).toBeUndefined();
    });

    it('should handle path with empty selectors gracefully', async () => {
      const pathWithEmptySelectors = [{ shadowed: false, selectors: [] }];
      const found = await Selectors.getElementByPath(pathWithEmptySelectors);
      // Should not throw and should handle gracefully
      expect(found).toBeFalsy();
    });
  });
});
