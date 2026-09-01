import { requireUser } from "@/lib/auth";
import { logoutAction } from "@/app/actions/auth";
import { Sidebar } from "@/components/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";

/**
 * Shell for every signed-in page: fixed sidebar, thin header, scrolling
 * content. `requireUser` here is what protects the whole (app) route group —
 * an unauthenticated request never reaches a child page.
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex h-11 shrink-0 items-center justify-end gap-3 border-b border-edge bg-panel px-4">
          <ThemeToggle />
          <span className="text-xs text-ink-muted">{user.displayName}</span>
          <form action={logoutAction}>
            <button
              type="submit"
              className="rounded-md px-2 py-1 text-xs text-ink-muted transition-colors hover:bg-panel-raised hover:text-ink"
            >
              Sign out
            </button>
          </form>
        </header>

        <main className="flex-1 overflow-y-auto p-5 print-full">
          {children}
        </main>
      </div>
    </div>
  );
}
