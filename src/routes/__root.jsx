import { HeadContent, Outlet, createRootRoute } from "@tanstack/react-router";
import AppShell from "@/components/layout/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { InvestigationProvider } from "@/lib/store";

export const Route = createRootRoute({ component: RootLayout });

function RootLayout() {
  return (
    <InvestigationProvider>
      <HeadContent />
      <AppShell>
        <Outlet />
      </AppShell>
      <Toaster />
    </InvestigationProvider>
  );
}
