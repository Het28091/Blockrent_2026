import React, { createContext, useContext, useState, useCallback } from "react";

const ToastContext = createContext();

export function useToast() {
    return useContext(ToastContext);
}

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);

    const showToast = useCallback((message, type = "info") => {
        const id = Date.now() + Math.random().toString(36).substring(2, 9);
        setToasts(prev => [...prev, { id, message, type }]);

        // Auto-remove toast after 4 seconds
        setTimeout(() => {
            setToasts(prev => prev.filter(t => t.id !== id));
        }, 4000);
    }, []);

    const removeToast = useCallback((id) => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, []);

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            <div
                style={{
                    position: 'fixed',
                    top: '80px',
                    right: '20px',
                    zIndex: 9999,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    pointerEvents: 'none'
                }}
            >
                {toasts.map(toast => (
                    <div
                        key={toast.id}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '12px',
                            background: toast.type === 'error' ? 'rgba(255, 51, 102, 0.15)' :
                                toast.type === 'success' ? 'rgba(0, 255, 170, 0.15)' :
                                    'rgba(138, 43, 226, 0.15)',
                            color: 'white',
                            padding: '16px 24px',
                            borderRadius: 'var(--radius-md)',
                            boxShadow: toast.type === 'error' ? '0 10px 30px rgba(255, 51, 102, 0.25), inset 0 0 15px rgba(255, 51, 102, 0.1)' :
                                toast.type === 'success' ? '0 10px 30px rgba(0, 255, 170, 0.2), inset 0 0 15px rgba(0, 255, 170, 0.1)' :
                                    '0 10px 30px rgba(138, 43, 226, 0.25), inset 0 0 15px rgba(138, 43, 226, 0.1)',
                            backdropFilter: 'blur(24px) saturate(180%)',
                            WebkitBackdropFilter: 'blur(24px) saturate(180%)',
                            border: toast.type === 'error' ? '1px solid rgba(255, 51, 102, 0.3)' :
                                toast.type === 'success' ? '1px solid rgba(0, 255, 170, 0.3)' :
                                    '1px solid rgba(138, 43, 226, 0.3)',
                            borderTop: toast.type === 'error' ? '1px solid rgba(255, 51, 102, 0.6)' :
                                toast.type === 'success' ? '1px solid rgba(0, 255, 170, 0.6)' :
                                    '1px solid rgba(138, 43, 226, 0.6)',
                            borderLeft: toast.type === 'error' ? '1px solid rgba(255, 51, 102, 0.6)' :
                                toast.type === 'success' ? '1px solid rgba(0, 255, 170, 0.6)' :
                                    '1px solid rgba(138, 43, 226, 0.6)',
                            fontWeight: 500,
                            letterSpacing: '0.3px',
                            animation: 'slideInRight 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards, fadeOut 0.4s ease-in 3.6s forwards',
                            pointerEvents: 'auto',
                            cursor: 'pointer',
                            maxWidth: '450px',
                            minWidth: '300px',
                            wordWrap: 'break-word',
                            position: 'relative',
                            overflow: 'hidden'
                        }}
                        onClick={() => removeToast(toast.id)}
                    >
                        {toast.type === 'error' ? '❌ ' : toast.type === 'success' ? '✅ ' : 'ℹ️ '}
                        {toast.message}
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
