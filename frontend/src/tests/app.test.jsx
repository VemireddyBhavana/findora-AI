import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import Button from '../components/Button';
import ErrorBoundary from '../components/ErrorBoundary';
import Input from '../components/Input';
import LoadingSpinner from '../components/LoadingSpinner';
import Modal from '../components/Modal';
import Select from '../components/Select';
import Sidebar from '../components/Sidebar';
import Textarea from '../components/Textarea';
import LocationPickerMap from '../components/LocationPickerMap';
import PublicLayout from '../layouts/PublicLayout';
import LandingPage from '../pages/LandingPage';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import { AuthProvider, ToastProvider } from '../context';

vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }) => <div data-testid="mock-map">{children}</div>,
  TileLayer: () => null,
  Marker: () => null,
  useMapEvents: () => null,
}));

function renderWithProviders(ui) {
  return render(
    <ToastProvider>
      <AuthProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

const AXE_OPTIONS = {
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
};

describe('Findora AI Accessibility & UI Interaction Suite', () => {
  it('renders LandingPage inside PublicLayout with skip-to-content landmark and passes axe-core WCAG checks', async () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/Skip to main content/i)).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    const results = await axe.run(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it('renders LoginPage and RegisterPage cleanly with accessible inputs and passes axe-core', async () => {
    const loginView = renderWithProviders(<LoginPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Sign in/i);
    const loginResults = await axe.run(loginView.container, AXE_OPTIONS);
    expect(loginResults.violations).toEqual([]);
    loginView.unmount();

    const regView = renderWithProviders(<RegisterPage />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Create/i);
    const regResults = await axe.run(regView.container, AXE_OPTIONS);
    expect(regResults.violations).toEqual([]);
  });

  it('associates form labels, errors, and password visibility toggles accessibly', async () => {
    const { container } = render(
      <form aria-label="Test form">
        <Input
          name="email"
          label="Email Address"
          type="email"
          required
          error="Please enter a valid email address."
        />
        <Input name="password" label="Password" type="password" required />
        <Select
          name="category"
          label="Category"
          options={['Electronics', 'Accessories']}
          helperText="Choose a category"
        />
        <Textarea name="notes" label="Notes" rows={3} />
        <LoadingSpinner label="Analyzing..." />
        <Button type="submit">Submit</Button>
      </form>
    );

    const emailInput = screen.getByLabelText(/Email Address/i);
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid email address.');
    expect(screen.getByRole('status')).toHaveTextContent('Analyzing...');

    const pwdInput = screen.getByLabelText(/^Password/i);
    expect(pwdInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: /Show password/i }));
    expect(pwdInput).toHaveAttribute('type', 'text');

    const results = await axe.run(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it('handles Modal Escape key closing, aria-labelledby, and passes axe-core', async () => {
    const onClose = vi.fn();
    const { container } = render(
      <Modal isOpen title="Evidence Details" subtitle="Review report fields" onClose={onClose}>
        <p>Item matched using 40/30/20/10 scoring.</p>
      </Modal>
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby');

    const results = await axe.run(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('supports Escape closing on mobile Sidebar drawer and keyboard coordinates on LocationPickerMap', async () => {
    const onCloseMobile = vi.fn();
    render(
      <MemoryRouter>
        <Sidebar collapsed={false} onToggleCollapse={() => {}} mobileOpen onCloseMobile={onCloseMobile} />
      </MemoryRouter>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(onCloseMobile).toHaveBeenCalledTimes(1));

    const onChange = vi.fn();
    const { container } = render(
      <LocationPickerMap latitude={null} longitude={null} onChange={onChange} />
    );
    const latInput = screen.getByLabelText(/Latitude/i);
    fireEvent.change(latInput, { target: { value: '17.4123' } });
    expect(onChange).toHaveBeenCalled();

    const results = await axe.run(container, AXE_OPTIONS);
    expect(results.violations).toEqual([]);
  });

  it('toggles mobile navigation drawer button cleanly in PublicLayout', () => {
    render(
      <MemoryRouter>
        <PublicLayout>
          <h1>Public View</h1>
        </PublicLayout>
      </MemoryRouter>
    );

    const toggle = screen.getByRole('button', { name: /Toggle navigation/i });
    fireEvent.click(toggle);
    expect(screen.getAllByText('Features').length).toBeGreaterThanOrEqual(2);
  });

  it('catches rendering errors gracefully in ErrorBoundary', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function BrokenWidget() {
      throw new Error('Simulated widget crash');
    }
    render(
      <ErrorBoundary>
        <BrokenWidget />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Simulated widget crash');
    spy.mockRestore();
  });
});
