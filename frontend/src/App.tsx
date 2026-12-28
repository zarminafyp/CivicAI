import { MotionConfig } from 'framer-motion';
import { AuthProvider, ThemeProvider, ToastProvider } from '@/context';
import { AppRouter } from '@/routes';

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <AppRouter />
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}
