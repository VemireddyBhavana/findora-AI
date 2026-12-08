import React, { createContext, useContext, useState } from 'react';

const AuthPreviewContext = createContext(null);

export function AuthPreviewProvider({ children }) {
  // Strictly in-memory UI navigation state; grants zero backend privileges and never stores passwords.
  const [isUiPreview, setIsUiPreview] = useState(false);

  const enterUiPreview = () => setIsUiPreview(true);
  const exitUiPreview = () => setIsUiPreview(false);

  return (
    <AuthPreviewContext.Provider
      value={{
        user: null,
        isAuthenticated: false,
        isUiPreview,
        enterUiPreview,
        exitUiPreview,
      }}
    >
      {children}
    </AuthPreviewContext.Provider>
  );
}

export function useAuthPreview() {
  const ctx = useContext(AuthPreviewContext);
  if (!ctx) {
    throw new Error('useAuthPreview must be used within an AuthPreviewProvider');
  }
  return ctx;
}
