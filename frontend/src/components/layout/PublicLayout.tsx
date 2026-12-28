import { Outlet } from 'react-router-dom';
import { FloatingAIAssistant } from '@/components/ai';
import { PublicFooter } from './PublicFooter';
import { PublicNavbar } from './PublicNavbar';

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-civic-bg text-civic-text">
      <PublicNavbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <PublicFooter />
      <FloatingAIAssistant />
    </div>
  );
}
