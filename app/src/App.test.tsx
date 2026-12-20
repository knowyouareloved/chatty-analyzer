import { describe, expect, it } from 'vitest';
import { App } from './App';
import { render } from './test/render';

describe('App', () => {
  it('renders a main landmark with the product name', () => {
    const { container } = render(<App />);
    expect(container.querySelector('main h1')?.textContent).toBe('RUMU');
  });
});
